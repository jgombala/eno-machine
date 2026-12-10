/**
 * Tests for DriftEngine
 * Verifies pattern compilation and execution
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DriftEngine } from './engine';
import { OSCClient } from './osc-client';
import pino from 'pino';
import type { Configuration } from './schema';

describe('DriftEngine', () => {
  let engine: DriftEngine;
  let mockOSC: OSCClient;
  let logger: pino.Logger;

  beforeEach(() => {
    logger = pino({ level: 'silent' });
    mockOSC = {
      play: vi.fn(),
      close: vi.fn(),
      getStats: vi.fn(() => ({ messageCount: 0 })),
    } as any;
    engine = new DriftEngine(mockOSC, logger);
  });

  describe('loadConfig', () => {
    it('should compile simple pattern configuration', () => {
      const config: Configuration = {
        meta: { version: '1.0', title: 'Test', cps: 1.0 },
        root: {
          type: 'layer',
          source: { type: 'pattern', pattern: '0 1 2' },
          instrument: 'test',
          params: {},
        },
      };

      engine.loadConfig(config);
      const stats = engine.getStats();

      expect(stats.activePatterns).toBe(1);
    });

    it('should compile stack with multiple layers', () => {
      const config: Configuration = {
        meta: { version: '1.0', title: 'Stack Test' },
        root: {
          type: 'stack',
          children: [
            {
              type: 'layer',
              source: { type: 'pattern', pattern: '0 1' },
              instrument: 'bd',
              params: {},
            },
            {
              type: 'layer',
              source: { type: 'pattern', pattern: '2 3' },
              instrument: 'sn',
              params: {},
            },
          ],
        },
      };

      engine.loadConfig(config);
      const stats = engine.getStats();

      expect(stats.activePatterns).toBe(2);
    });

    it('should apply slow transformation', () => {
      const config: Configuration = {
        meta: { version: '1.0', title: 'Slow Test' },
        root: {
          type: 'layer',
          source: { type: 'pattern', pattern: '0 1 2 3' },
          instrument: 'test',
          params: {},
          transformations: [{ func: 'slow', args: [2] }],
        },
      };

      engine.loadConfig(config);
      
      // Pattern should be slowed down
      engine.tick(0, 1);
      
      // Should have triggered events (exact count depends on slow behavior)
      expect(mockOSC.play).toHaveBeenCalled();
    });

    it('should apply fast transformation', () => {
      const config: Configuration = {
        meta: { version: '1.0', title: 'Fast Test' },
        root: {
          type: 'layer',
          source: { type: 'pattern', pattern: '0 1' },
          instrument: 'test',
          params: {},
          transformations: [{ func: 'fast', args: [2] }],
        },
      };

      engine.loadConfig(config);
      engine.tick(0, 1);
      
      expect(mockOSC.play).toHaveBeenCalled();
    });

    it('should merge parameters', () => {
      const config: Configuration = {
        meta: { version: '1.0', title: 'Params Test' },
        root: {
          type: 'layer',
          source: { type: 'pattern', pattern: '0' },
          instrument: 'test',
          params: { gain: 0.8, pan: 0.5 },
        },
      };

      engine.loadConfig(config);
      engine.tick(0, 0.1);
      
      expect(mockOSC.play).toHaveBeenCalledWith(
        expect.objectContaining({
          s: 'test',
          n: 0,
          gain: 0.8,
          pan: 0.5,
        })
      );
    });

    it('should emit chord arrays even when instrument specifies sample index', () => {
      const config: Configuration = {
        meta: { version: '1.0', title: 'Chord Sample Index' },
        root: {
          type: 'layer',
          source: { type: 'sequence', pattern: "c'maj7" },
          instrument: 'gm_piano:1',
          params: {},
        },
      };

      engine.loadConfig(config);
      engine.tick(0, 1);

      const calls = (mockOSC.play as any).mock.calls;
      expect(calls.length).toBeGreaterThan(1);
      const ns = calls.map((call: any[]) => call[0].n).filter((n: unknown) => typeof n === 'number');
      expect(ns).not.toEqual([1]);
    });
  });

  describe('tick', () => {
    it('should query patterns and send OSC messages', () => {
      const config: Configuration = {
        meta: { version: '1.0', title: 'Tick Test' },
        root: {
          type: 'layer',
          source: { type: 'pattern', pattern: '0 1 2 3' },
          instrument: 'test',
          params: {},
        },
      };

      engine.loadConfig(config);
      engine.tick(0, 1); // Query first cycle
      
      // Should have sent OSC messages for events in [0, 1)
      expect(mockOSC.play).toHaveBeenCalled();
      const callCount = (mockOSC.play as any).mock.calls.length;
      expect(callCount).toBeGreaterThan(0);
    });

    it('should only trigger events starting in window', () => {
      const config: Configuration = {
        meta: { version: '1.0', title: 'Window Test' },
        root: {
          type: 'layer',
          source: { type: 'pattern', pattern: '0 1 2 3' },
          instrument: 'test',
          params: {},
        },
      };

      engine.loadConfig(config);
      
      // Clear any previous calls
      (mockOSC.play as any).mockClear();
      
      // Query second half of cycle
      engine.tick(0.5, 0.5);
      
      // Should only trigger events starting >= 0.5
      expect(mockOSC.play).toHaveBeenCalled();
    });

    it('should handle empty patterns', () => {
      const config: Configuration = {
        meta: { version: '1.0', title: 'Empty Test' },
        root: {
          type: 'layer',
          source: { type: 'pattern', pattern: '~ ~ ~ ~' },
          instrument: 'test',
          params: {},
        },
      };

      engine.loadConfig(config);
      engine.tick(0, 1);
      
      // Should not send any OSC messages for rests
      expect(mockOSC.play).not.toHaveBeenCalled();
    });

    it('should map set+mode root to the specified base note', () => {
      const config: Configuration = {
        meta: { version: '1.0', title: 'Set Mode Test' },
        definitions: {
          chords: { type: 'sequence', pattern: 'Bbm9' },
        },
        root: {
          type: 'layer',
          source: { type: 'sequence', pattern: '0' },
          instrument: 'test',
          transformations: [
            { func: 'set', args: [{ type: 'ref', name: 'chords' }] },
            { func: 'mode', args: ['root:g2'] },
          ],
          params: {},
        },
      };

      engine.loadConfig(config);
      engine.tick(0, 1);

      expect(mockOSC.play).toHaveBeenCalledWith(
        expect.objectContaining({
          s: 'test',
          n: 43,
        })
      );
    });
  });

  describe('getStats', () => {
    it('should return active pattern count', () => {
      const config: Configuration = {
        meta: { version: '1.0', title: 'Stats Test' },
        root: {
          type: 'stack',
          children: [
            {
              type: 'layer',
              source: { type: 'pattern', pattern: '0' },
              instrument: 'a',
              params: {},
            },
            {
              type: 'layer',
              source: { type: 'pattern', pattern: '1' },
              instrument: 'b',
              params: {},
            },
            {
              type: 'layer',
              source: { type: 'pattern', pattern: '2' },
              instrument: 'c',
              params: {},
            },
          ],
        },
      };

      engine.loadConfig(config);
      const stats = engine.getStats();

      expect(stats.activePatterns).toBe(3);
    });
  });
});
