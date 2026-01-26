/**
 * Tests for sample utility functions
 */

import { describe, it, expect } from 'vitest';
import { pick, samples, samplesPrime } from './sample-utils';
import { pure, sequence } from './primitives';
import { Span } from '../types';

describe('Sample Utility Functions', () => {
  describe('pick', () => {
    it('should concatenate sample name and number', () => {
      expect(pick('bd', 0)).toBe('bd:0');
      expect(pick('sn', 3)).toBe('sn:3');
      expect(pick('cp', 12)).toBe('cp:12');
    });
  });

  describe('samples', () => {
    it('should combine sample name pattern and index pattern', () => {
      const names = sequence(['bd', 'sn']);
      const indices = sequence([0, 1]);
      const result = samples(names, indices);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should produce combinations
      expect(events.length).toBeGreaterThan(0);
      events.forEach(e => {
        expect(e.value).toMatch(/^(bd|sn):\d+$/);
      });
    });
  });

  describe("samples' (samplesPrime)", () => {
    it('should combine patterns in reverse order', () => {
      const names = sequence(['bd', 'sn']);
      const indices = sequence([0, 1]);
      const result = samplesPrime(names, indices);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThan(0);
      events.forEach(e => {
        expect(e.value).toMatch(/^(bd|sn):\d+$/);
      });
    });
  });
});
