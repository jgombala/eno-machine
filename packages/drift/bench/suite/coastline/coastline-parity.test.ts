/**
 * Coastline parity checks for cycle 0.
 * Focuses on timing gates (mask/early) and key layer activation.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import pino from 'pino';
import { DriftEngine } from '../../../src/engine';
import type { Configuration } from '../../../src/schema';
import type { OSCClient } from '../../../src/osc-client';

describe('Coastline parity (cycle 0)', () => {
  let engine: DriftEngine;
  let mockOSC: OSCClient & { events: Record<string, unknown>[] };

  beforeEach(() => {
    const logger = pino({ level: 'silent' });
    mockOSC = {
      events: [],
      play: vi.fn((params: Record<string, unknown>) => {
        mockOSC.events.push(params);
      }),
      close: vi.fn(),
      getStats: vi.fn(() => ({ messageCount: mockOSC.events.length })),
    } as any;
    engine = new DriftEngine(mockOSC, logger);
  });

  it('matches coastline cycle 0 gating and entrances', () => {
    const configPath = path.resolve(
      __dirname,
      'coastline.json'
    );
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Configuration;
    engine.loadConfig(config);

    // Query cycle 0 (0-1 cycles)
    engine.tick(0, 1);

    const events = mockOSC.events;
    const cycle0 = events.filter((e) => typeof e.cycle === 'number' && (e.cycle as number) < 1);

    const bySound = (name: string) =>
      cycle0.filter((e) => e.s === name);

    const cycles = (name: string) =>
      bySound(name).map((e) => e.cycle as number);

    // Drum mask: drums are gated out for the opening cycle
    expect(bySound('bd')).toHaveLength(0);
    expect(bySound('rim')).toHaveLength(0);
    expect(bySound('sd')).toHaveLength(0);
    expect(bySound('hh')).toHaveLength(0);
    expect(bySound('rd')).toHaveLength(0);

    // Melody masked out in cycle 0
    expect(bySound('default')).toHaveLength(0);

    // Chords + bass should be present
    expect(bySound('gm_epiano1')).not.toHaveLength(0);
    expect(bySound('gm_acoustic_bass')).not.toHaveLength(0);
  });

  it('brings drums in on the second half of cycle 1', () => {
    const configPath = path.resolve(
      __dirname,
      'coastline.json'
    );
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Configuration;
    engine.loadConfig(config);

    engine.tick(0, 1);
    engine.tick(1, 1);

    const events = mockOSC.events;
    const cycle1 = events.filter((e) => typeof e.cycle === 'number' && (e.cycle as number) >= 1 && (e.cycle as number) < 2);
    const drumEvents = cycle1.filter((e) => ['bd', 'rim', 'sd', 'hh', 'rd'].includes(String(e.s)));

    expect(drumEvents.length).toBeGreaterThan(0);
    const earliest = Math.min(...drumEvents.map((e) => e.cycle as number));
    expect(earliest).toBeGreaterThanOrEqual(1.5);
  });
});
