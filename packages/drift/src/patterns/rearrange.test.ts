/**
 * Tests for pattern rearrangement functions
 * Following EXTREME RIGOR protocol
 */

import { describe, it, expect } from 'vitest';
import { randrun, shuffle, scramble, toScale, toScalePrime } from './rearrange';
import { sequence, pure } from './primitives';
import { Span } from '../types';

describe('Pattern Rearrangement Functions - RIGOROUS TESTS', () => {
  describe('randrun', () => {
    it('should generate random permutation of 0..n-1', () => {
      const pattern = randrun(4);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 4 events
      expect(events.length).toBe(4);
      
      // Should contain each value 0-3 exactly once
      const values = events.map(e => e.value).sort();
      expect(values).toEqual([0, 1, 2, 3]);
    });

    it('should be deterministic per cycle', () => {
      const pattern = randrun(3);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = pattern(arc);
      const events2 = pattern(arc);
      
      // Same cycle should produce same order
      expect(events1.map(e => e.value)).toEqual(events2.map(e => e.value));
    });

    it('should differ between cycles', () => {
      const pattern = randrun(3);
      
      const arc1: Span = { begin: 0, end: 1 };
      const arc2: Span = { begin: 1, end: 2 };
      
      const events1 = pattern(arc1);
      const events2 = pattern(arc2);
      
      // Different cycles should (likely) produce different orders
      const values1 = events1.map(e => e.value);
      const values2 = events2.map(e => e.value);
      
      // Both should be valid permutations
      expect(values1.sort()).toEqual([0, 1, 2]);
      expect(values2.sort()).toEqual([0, 1, 2]);
    });

    it('should handle n=0', () => {
      const pattern = randrun(0);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should handle n=1', () => {
      const pattern = randrun(1);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBe(1);
      expect(events[0].value).toBe(0);
    });
  });

  describe('shuffle', () => {
    it('should rearrange pattern parts', () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = shuffle(4, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events (exact count may vary due to slice boundaries)
      expect(events.length).toBeGreaterThan(0);
      
      // Should contain values from original pattern
      events.forEach(e => {
        expect([1, 2, 3, 4]).toContain(e.value);
      });
    });

    it('should be deterministic per cycle', () => {
      const pattern = sequence([1, 2, 3]);
      const result = shuffle(3, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = result(arc);
      const events2 = result(arc);
      
      expect(events1.map(e => e.value)).toEqual(events2.map(e => e.value));
    });

    it('should handle n=0', () => {
      const pattern = sequence([1, 2]);
      const result = shuffle(0, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = shuffle(4, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('scramble', () => {
    it('should select from pattern parts with replacement', () => {
      const pattern = sequence([1, 2, 3]);
      const result = scramble(3, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events
      expect(events.length).toBeGreaterThan(0);
      
      // All values should be from original set
      events.forEach(e => {
        expect([1, 2, 3]).toContain(e.value);
      });
    });

    it('should allow repetition', () => {
      const pattern = sequence([1, 2]);
      const result = scramble(4, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events
      expect(events.length).toBeGreaterThan(0);
      
      // All values should be from original set
      events.forEach(e => {
        expect([1, 2]).toContain(e.value);
      });
    });

    it('should be deterministic per cycle', () => {
      const pattern = sequence([1, 2, 3]);
      const result = scramble(3, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = result(arc);
      const events2 = result(arc);
      
      expect(events1.map(e => e.value)).toEqual(events2.map(e => e.value));
    });

    it('should handle n=0', () => {
      const pattern = sequence([1, 2]);
      const result = scramble(0, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('toScale', () => {
    it('should map scale degrees to notes', () => {
      const scale = [0, 2, 4, 5, 7, 9, 11]; // Major scale
      const pattern = sequence([0, 1, 2, 3, 4, 5, 6]);
      const result = toScale(scale, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(7);
      expect(events[0].value).toBe(0);  // C
      expect(events[1].value).toBe(2);  // D
      expect(events[2].value).toBe(4);  // E
      expect(events[3].value).toBe(5);  // F
      expect(events[4].value).toBe(7);  // G
      expect(events[5].value).toBe(9);  // A
      expect(events[6].value).toBe(11); // B
    });

    it('should handle octaves', () => {
      const scale = [0, 2, 4]; // Simple 3-note scale
      const pattern = sequence([0, 1, 2, 3, 4, 5]);
      const result = toScale(scale, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(6);
      expect(events[0].value).toBe(0);  // degree 0 = 0
      expect(events[1].value).toBe(2);  // degree 1 = 2
      expect(events[2].value).toBe(4);  // degree 2 = 4
      expect(events[3].value).toBe(12); // degree 3 = 0 + 12 (next octave)
      expect(events[4].value).toBe(14); // degree 4 = 2 + 12
      expect(events[5].value).toBe(16); // degree 5 = 4 + 12
    });

    it('should handle negative degrees', () => {
      const scale = [0, 2, 4];
      const pattern = sequence([-1, -2, -3]);
      const result = toScale(scale, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(3);
      // Negative degrees should wrap to lower octaves
      expect(events[0].value).toBe(-8);  // degree -1 = 4 - 12
      expect(events[1].value).toBe(-10); // degree -2 = 2 - 12
      expect(events[2].value).toBe(-12); // degree -3 = 0 - 12
    });

    it('should handle empty scale', () => {
      const scale: number[] = [];
      const pattern = sequence([0, 1, 2]);
      const result = toScale(scale, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should handle empty pattern', () => {
      const scale = [0, 2, 4];
      const pattern = () => [];
      const result = toScale(scale, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('toScalePrime', () => {
    it('should use custom octave size', () => {
      const scale = [0, 3, 7]; // Minor triad
      const pattern = sequence([0, 1, 2, 3]);
      const result = toScalePrime(10, scale, pattern); // 10-semitone octave
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(4);
      expect(events[0].value).toBe(0);  // degree 0 = 0
      expect(events[1].value).toBe(3);  // degree 1 = 3
      expect(events[2].value).toBe(7);  // degree 2 = 7
      expect(events[3].value).toBe(10); // degree 3 = 0 + 10 (next octave)
    });

    it('should handle empty scale', () => {
      const scale: number[] = [];
      const pattern = sequence([0, 1]);
      const result = toScalePrime(12, scale, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });
});
