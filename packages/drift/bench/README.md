# Drift Benchmark Suite

Performance and correctness benchmarks for the Drift pattern engine.

## Directory Structure

```
bench/
├── suite/                      # Benchmark test suites
│   └── coastline/              # Coastline benchmark
│       ├── coastline-bench.ts  # Benchmark runner
│       └── coastline.json      # Test configuration
├── output/                     # Generated output files
│   └── coastline/              # Coastline outputs
│       ├── trace-*.log         # Execution traces
│       ├── osc-*.json          # OSC messages
│       └── summary-*.txt       # Result summaries
└── README.md                   # This file
```

## Running Benchmarks

### Coastline Benchmark

Tests Drift's ability to compile and execute complex patterns with:
- Signal generators (sine, saw, perlin, rand)
- Pattern transformations (struct, mask, segment, chunk, ply)
- Definition references
- LFO modulation
- Multiple stacked layers

```bash
# Build first
npm run build

# Run benchmark
node dist/bench/suite/coastline/coastline-bench.js
```

## Output Files

Each benchmark run generates three files in `bench/output/<benchmark-name>/`:

1. **Trace Log** (`trace-TIMESTAMP.log`)
   - Detailed execution trace with pino JSON logs
   - Compile and execution timing per cycle
   - Debug-level information

2. **OSC Messages** (`osc-TIMESTAMP.json`)
   - All OSC messages that would be sent to SuperDirt
   - Includes timestamps and full parameter sets
   - Useful for debugging pattern output

3. **Summary** (`summary-TIMESTAMP.txt`)
   - Human-readable benchmark results
   - Performance metrics (compile time, execution time, memory)
   - Pattern analysis (instruments, parameters)
   - Errors and warnings

## Performance Metrics

The benchmark tracks:

- **Compile Time**: Time to parse and compile JSON config into patterns
- **Execution Time**: Time to query patterns for all cycles
- **Memory Used**: Heap memory delta (before/after execution)
- **Total Events**: Number of OSC messages generated
- **Avg Events/Cycle**: Average events per cycle
- **Unique Instruments**: Number of different instruments triggered
- **Parameters Covered**: Number of unique SuperDirt parameters used

## Adding New Benchmarks

1. Create a new directory in `bench/suite/<benchmark-name>/`
2. Add your JSON config: `<benchmark-name>.json`
3. Create a benchmark runner: `<benchmark-name>-bench.ts` (follow `coastline-bench.ts` pattern)
4. Outputs will automatically go to `bench/output/<benchmark-name>/`

## Example Output

```
================================================================================
COASTLINE BENCHMARK RESULTS
================================================================================

Status: PASS ✅
Timestamp: 2025-12-08T19:35:00.000Z

--------------------------------------------------------------------------------
PERFORMANCE METRICS
--------------------------------------------------------------------------------
Compile Time:        1.23 ms
Execution Time:      45.67 ms
Memory Used:         2.34 MB
Total Events:        71
Cycles Tested:       4
Avg Events/Cycle:    17.75

--------------------------------------------------------------------------------
PATTERN ANALYSIS
--------------------------------------------------------------------------------
Unique Instruments:  2
  default, gm_acoustic_bass

Parameters Covered:  4
  s, n, bank, gain

--------------------------------------------------------------------------------
OUTPUT FILES
--------------------------------------------------------------------------------
Trace Log:      bench/output/coastline/trace-2025-12-08T19-35-00-000Z.log
OSC Messages:   bench/output/coastline/osc-2025-12-08T19-35-00-000Z.json
Summary:        bench/output/coastline/summary-2025-12-08T19-35-00-000Z.txt

================================================================================
```

## Continuous Integration

Benchmarks can be run in CI to:
- Detect performance regressions
- Verify pattern correctness
- Track memory usage over time
- Ensure no breaking changes

Add to CI pipeline:
```yaml
- name: Run Benchmarks
  run: |
    npm run build
    node dist/bench/suite/coastline/coastline-bench.js
```
