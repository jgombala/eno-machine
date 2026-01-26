/**
 * Coastline Benchmark Test
 * 
 * Tests Drift's ability to compile and execute the complex "Coastline" pattern
 * by @eddyflux from Strudel.
 * 
 * This benchmark validates:
 * - Chord/scale resolution
 * - Signal generators (sine, perlin, rand)
 * - Complex transformations (voicing, anchor, segment, clip)
 * - Nested patterns and euclidean rhythms
 * - LFO modulation of parameters
 */

import { DriftEngine } from '../../../engine';
import { OSCClient } from '../../../osc-client';
import pino from 'pino';
import * as fs from 'fs';
import * as path from 'path';

interface BenchmarkResult {
  success: boolean;
  errors: string[];
  warnings: string[];
  oscMessages: any[];
  stats: {
    totalEvents: number;
    uniqueInstruments: Set<string>;
    parametersCovered: Set<string>;
    cyclesTested: number;
    compileTimeMs: number;
    executionTimeMs: number;
    memoryUsedMB: number;
    avgEventsPerCycle: number;
  };
  outputFiles: {
    trace: string;
    oscMessages: string;
    summary: string;
  };
}

class MockOSCClient extends OSCClient {
  public messages: any[] = [];

  play(params: Record<string, any>): void {
    this.messages.push({
      timestamp: Date.now(),
      params: { ...params }
    });
  }
}

export async function runCoastlineBenchmark(): Promise<BenchmarkResult> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputDir = path.join(__dirname, 'output');
  const startCycle = 16;
  
  // Ensure output directory exists
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const traceFile = path.join(outputDir, `trace-${timestamp}.log`);
  const oscFile = path.join(outputDir, `osc-${timestamp}.json`);
  const summaryFile = path.join(outputDir, `summary-${timestamp}.txt`);

  const logger = pino(
    { level: 'debug' },
    pino.destination({ dest: traceFile, sync: true })
  );

  const result: BenchmarkResult = {
    success: false,
    errors: [],
    warnings: [],
    oscMessages: [],
    stats: {
      totalEvents: 0,
      uniqueInstruments: new Set(),
      parametersCovered: new Set(),
      cyclesTested: 4,
      compileTimeMs: 0,
      executionTimeMs: 0,
      memoryUsedMB: 0,
      avgEventsPerCycle: 0
    },
    outputFiles: {
      trace: traceFile,
      oscMessages: oscFile,
      summary: summaryFile
    }
  };

  // Track memory before
  const memBefore = process.memoryUsage();

  try {
    // Load Coastline configuration
    const configPath = path.join(__dirname, 'coastline.json');
    const configJson = fs.readFileSync(configPath, 'utf-8');
    const config = JSON.parse(configJson);

    logger.info('Loaded Coastline configuration');

    // Create mock OSC client
    const mockOSC = new MockOSCClient(
      { host: '127.0.0.1', port: 57120 },
      logger
    );

    // Create engine
    const engine = new DriftEngine(mockOSC, logger);

    // Load configuration and measure compile time
    const compileStart = performance.now();
    try {
      engine.loadConfig(config);
      result.stats.compileTimeMs = performance.now() - compileStart;
      logger.info({ compileTimeMs: result.stats.compileTimeMs }, 'Configuration loaded successfully');
    } catch (err: any) {
      result.errors.push(`Config load failed: ${err.message}`);
      return result;
    }

    // Query patterns for 4 cycles and measure execution time
    const cps = config.meta?.cps || 1.0;
    const cycleLength = 1.0 / cps;
    const execStart = performance.now();

    for (let cycle = 0; cycle < result.stats.cyclesTested; cycle++) {
      const start = (startCycle + cycle) * cycleLength;
      const cycleStart = performance.now();

      try {
        engine.tick(start, cycleLength);
        const cycleTime = performance.now() - cycleStart;
        logger.debug({ cycle, cycleTimeMs: cycleTime, events: mockOSC.messages.length }, 'Cycle completed');
      } catch (err: any) {
        result.errors.push(`Tick failed at cycle ${cycle}: ${err.message}`);
        logger.error({ cycle, error: err.message }, 'Cycle failed');
      }
    }

    result.stats.executionTimeMs = performance.now() - execStart;

    // Track memory after
    const memAfter = process.memoryUsage();
    result.stats.memoryUsedMB = (memAfter.heapUsed - memBefore.heapUsed) / 1024 / 1024;

    // Collect statistics
    result.oscMessages = mockOSC.messages;
    result.stats.totalEvents = mockOSC.messages.length;
    result.stats.avgEventsPerCycle = result.stats.totalEvents / result.stats.cyclesTested;

    mockOSC.messages.forEach(msg => {
      if (msg.params.s) {
        result.stats.uniqueInstruments.add(msg.params.s);
      }
      Object.keys(msg.params).forEach(key => {
        result.stats.parametersCovered.add(key);
      });
    });

    // Write OSC messages to file
    fs.writeFileSync(oscFile, JSON.stringify(mockOSC.messages, null, 2));
    logger.info({ file: oscFile, messageCount: mockOSC.messages.length }, 'OSC messages written to file');

    // Validate results
    if (result.stats.totalEvents === 0) {
      result.warnings.push('No OSC messages generated');
    }

    if (result.stats.uniqueInstruments.size === 0) {
      result.warnings.push('No instruments triggered');
    }

    // Check for expected features
    const expectedParams = ['fm', 'lpf', 'room', 'delay', 'gain', 'shape', 'phaser', 'lpq'];
    const missingParams = expectedParams.filter(p => !result.stats.parametersCovered.has(p));
    if (missingParams.length > 0) {
      result.warnings.push(`Missing expected parameters: ${missingParams.join(', ')}`);
    }

    // Validate event count (should be 60-120 events across 4 cycles)
    const minEvents = 150;
    const maxEvents = 400;
    if (result.stats.totalEvents < minEvents) {
      result.warnings.push(`Too few events: ${result.stats.totalEvents} (expected ${minEvents}-${maxEvents})`);
    } else if (result.stats.totalEvents > maxEvents) {
      result.warnings.push(`Too many events: ${result.stats.totalEvents} (expected ${minEvents}-${maxEvents})`);
    }

    // Validate instruments (should have at least 5 different instruments)
    const minInstruments = 5;
    if (result.stats.uniqueInstruments.size < minInstruments) {
      result.warnings.push(`Too few instruments: ${result.stats.uniqueInstruments.size} (expected at least ${minInstruments})`);
    }

    // Check for modulation (fm and lpf values should vary)
    const fmValues = new Set(mockOSC.messages.filter(m => m.params.fm).map(m => m.params.fm));
    const lpfValues = new Set(mockOSC.messages.filter(m => m.params.lpf).map(m => m.params.lpf));
    
    if (fmValues.size <= 1 && mockOSC.messages.some(m => m.params.fm)) {
      result.warnings.push('FM modulation not varying (should be sine wave)');
    }
    
    if (lpfValues.size <= 1 && mockOSC.messages.some(m => m.params.lpf)) {
      result.warnings.push('LPF modulation not varying (should be sine wave)');
    }

    // Success only if no errors AND critical parameters present
    const criticalParams = ['fm', 'lpf'];
    const hasCriticalParams = criticalParams.every(p => result.stats.parametersCovered.has(p));
    result.success = result.errors.length === 0 && hasCriticalParams;

    // Write summary to file
    const summary = generateSummary(result);
    fs.writeFileSync(summaryFile, summary);
    logger.info({ file: summaryFile }, 'Summary written to file');

    return result;

  } catch (err: any) {
    result.errors.push(`Benchmark failed: ${err.message}`);
    return result;
  }
}

function generateSummary(result: BenchmarkResult): string {
  const lines: string[] = [];
  
  lines.push('='.repeat(80));
  lines.push('COASTLINE BENCHMARK RESULTS');
  lines.push('='.repeat(80));
  lines.push('');
  lines.push(`Status: ${result.success ? 'PASS ✅' : 'FAIL ❌'}`);
  lines.push(`Timestamp: ${new Date().toISOString()}`);
  lines.push('');
  lines.push('-'.repeat(80));
  lines.push('PERFORMANCE METRICS');
  lines.push('-'.repeat(80));
  lines.push(`Compile Time:        ${result.stats.compileTimeMs.toFixed(2)} ms`);
  lines.push(`Execution Time:      ${result.stats.executionTimeMs.toFixed(2)} ms`);
  lines.push(`Memory Used:         ${result.stats.memoryUsedMB.toFixed(2)} MB`);
  lines.push(`Total Events:        ${result.stats.totalEvents}`);
  lines.push(`Cycles Tested:       ${result.stats.cyclesTested}`);
  lines.push(`Avg Events/Cycle:    ${result.stats.avgEventsPerCycle.toFixed(2)}`);
  lines.push('');
  lines.push('-'.repeat(80));
  lines.push('PATTERN ANALYSIS');
  lines.push('-'.repeat(80));
  lines.push(`Unique Instruments:  ${result.stats.uniqueInstruments.size}`);
  if (result.stats.uniqueInstruments.size > 0) {
    lines.push(`  ${Array.from(result.stats.uniqueInstruments).join(', ')}`);
  }
  lines.push('');
  lines.push(`Parameters Covered:  ${result.stats.parametersCovered.size}`);
  if (result.stats.parametersCovered.size > 0) {
    lines.push(`  ${Array.from(result.stats.parametersCovered).join(', ')}`);
  }
  lines.push('');
  
  if (result.errors.length > 0) {
    lines.push('-'.repeat(80));
    lines.push(`ERRORS (${result.errors.length})`);
    lines.push('-'.repeat(80));
    result.errors.forEach(err => lines.push(`  ❌ ${err}`));
    lines.push('');
  }
  
  if (result.warnings.length > 0) {
    lines.push('-'.repeat(80));
    lines.push(`WARNINGS (${result.warnings.length})`);
    lines.push('-'.repeat(80));
    result.warnings.forEach(warn => lines.push(`  ⚠️  ${warn}`));
    lines.push('');
  }
  
  lines.push('-'.repeat(80));
  lines.push('OUTPUT FILES');
  lines.push('-'.repeat(80));
  lines.push(`Trace Log:      ${result.outputFiles.trace}`);
  lines.push(`OSC Messages:   ${result.outputFiles.oscMessages}`);
  lines.push(`Summary:        ${result.outputFiles.summary}`);
  lines.push('');
  lines.push('='.repeat(80));
  
  return lines.join('\n');
}

// Run if called directly
if (require.main === module) {
  runCoastlineBenchmark().then(result => {
    const summary = generateSummary(result);
    console.log('\n' + summary);
    process.exitCode = result.success ? 0 : 1;
  });
}
