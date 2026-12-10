/**
 * Drift - Pattern Runtime Engine
 * Copyright (C) 2025 Eno Machine Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { describe, it, expect } from 'vitest';
import { sequence, slow, fast, late, early, rev, iter, iterPrime, palindrome, pure, atom, silence, run, scan } from './primitives';
import { Span, Event } from '../types';

describe('Pattern Primitives', () => {
  describe('sequence', () => {
    it('should create events for each item in the sequence', () => {
      const pattern = sequence([0, 1, 2]);
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);

      expect(events).toHaveLength(3);
      expect(events[0].value).toBe(0);
      expect(events[1].value).toBe(1);
      expect(events[2].value).toBe(2);
    });

    it('should divide the cycle equally among items', () => {
      const pattern = sequence([0, 1, 2]);
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);

      expect(events[0].whole).toEqual({ begin: 0, end: 1 / 3 });
      expect(events[1].whole).toEqual({ begin: 1 / 3, end: 2 / 3 });
      expect(events[2].whole).toEqual({ begin: 2 / 3, end: 1 });
    });

    it('should skip null values (rests)', () => {
      const pattern = sequence([0, null, 2]);
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);

      expect(events).toHaveLength(2);
      expect(events[0].value).toBe(0);
      expect(events[1].value).toBe(2);
    });

    it('should only return events within the query arc', () => {
      const pattern = sequence([0, 1, 2]);
      const arc: Span = { begin: 0.5, end: 1 };
      const events = pattern(arc);

      // Only events 1 and 2 overlap with [0.5, 1]
      expect(events).toHaveLength(2);
      expect(events[0].value).toBe(1);
      expect(events[1].value).toBe(2);
    });

    it('should clip event parts to the query arc', () => {
      const pattern = sequence([0, 1, 2]);
      const arc: Span = { begin: 0.5, end: 0.8 };
      const events = pattern(arc);

      // Event 1 should be clipped
      expect(events[0].part.begin).toBe(0.5);
      expect(events[0].part.end).toBeCloseTo(2 / 3);

      // Event 2 should be clipped
      expect(events[1].part.begin).toBeCloseTo(2 / 3);
      expect(events[1].part.end).toBe(0.8);
    });
  });

  describe('slow', () => {
    it('should stretch time by the given factor', () => {
      const basePattern = sequence([0, 1]);
      const slowPattern = slow(2, basePattern);
      const arc: Span = { begin: 0, end: 2 };
      const events = slowPattern(arc);

      // slow(2) makes the pattern take 2 cycles
      // So in arc [0, 2] we get: value 0 at [0, 1], value 1 at [1, 2]
      expect(events).toHaveLength(2);
      expect(events[0].value).toBe(0);
      expect(events[0].whole).toEqual({ begin: 0, end: 1 });
      expect(events[1].value).toBe(1);
      expect(events[1].whole).toEqual({ begin: 1, end: 2 });
    });

    it('should work with fractional factors', () => {
      const basePattern = sequence([0]);
      const slowPattern = slow(0.5, basePattern);
      const arc: Span = { begin: 0, end: 1 };
      const events = slowPattern(arc);

      // slow(0.5) is the same as fast(2) - pattern plays twice as fast
      // In arc [0, 1] we should get 2 events
      expect(events).toHaveLength(2);
      expect(events[0].value).toBe(0);
      expect(events[1].value).toBe(0);
    });
  });

  describe('fast', () => {
    it('should compress time by the given factor', () => {
      const basePattern = sequence([0, 1]);
      const fastPattern = fast(2, basePattern);
      const arc: Span = { begin: 0, end: 1 };
      const events = fastPattern(arc);

      // Should fit 2 complete cycles in 1 cycle
      expect(events).toHaveLength(4);
      expect(events[0].value).toBe(0);
      expect(events[1].value).toBe(1);
      expect(events[2].value).toBe(0);
      expect(events[3].value).toBe(1);
    });
  });

  describe('late', () => {
    it('should shift pattern forward in time', () => {
      const basePattern = sequence([0, 1]);
      const latePattern = late(0.5, basePattern);
      const arc: Span = { begin: 0, end: 1.5 };
      const events = latePattern(arc);

      // Pattern shifted 0.5 forward: first event (value 0) now at [0.5, 1]
      expect(events.length).toBeGreaterThan(0);
      const firstEvent = events.find((e) => e.value === 0);
      expect(firstEvent).toBeDefined();
      expect(firstEvent!.whole.begin).toBe(0.5);
      expect(firstEvent!.whole.end).toBe(1);
    });
  });

  describe('early', () => {
    it('should shift pattern backward in time', () => {
      const basePattern = sequence([0, 1]);
      const earlyPattern = early(0.5, basePattern);
      const arc: Span = { begin: -0.5, end: 1 };
      const events = earlyPattern(arc);

      // Pattern shifted 0.5 backward: first event (value 0) now at [-0.5, 0]
      expect(events.length).toBeGreaterThan(0);
      const firstEvent = events.find((e) => e.value === 0 && e.whole.begin === -0.5);
      expect(firstEvent).toBeDefined();
      expect(firstEvent!.whole.begin).toBe(-0.5);
      expect(firstEvent!.whole.end).toBe(0);
    });
  });

  describe('rev', () => {
    it('should reverse pattern within cycle', () => {
      const pattern = sequence([0, 1, 2, 3]);
      const reversed = rev(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = reversed(arc);
      const values = events.map((e: Event<number>) => e.value);
      
      // Should have same values but in reverse order
      expect(values).toContain(0);
      expect(values).toContain(1);
      expect(values).toContain(2);
      expect(values).toContain(3);
      
      // First event should be what was last
      expect(values[0]).toBe(3);
    });

    it('should reverse timing', () => {
      const pattern = sequence([60, 62]);
      const reversed = rev(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = reversed(arc);
      
      // First half should have 62 (was in second half)
      const firstHalf = events.filter((e: Event<number>) => e.whole.begin < 0.5);
      expect(firstHalf.some((e: Event<number>) => e.value === 62)).toBe(true);
      
      // Second half should have 60 (was in first half)
      const secondHalf = events.filter((e: Event<number>) => e.whole.begin >= 0.5);
      expect(secondHalf.some((e: Event<number>) => e.value === 60)).toBe(true);
    });
  });

  describe('iter', () => {
    it('should rotate pattern over n cycles', () => {
      const pattern = sequence([0, 1, 2, 3]);
      const iterated = iter(4, pattern);
      
      // Each cycle should have the pattern rotated
      const arc0: Span = { begin: 0, end: 1 };
      const arc1: Span = { begin: 1, end: 2 };
      
      const events0 = iterated(arc0);
      const events1 = iterated(arc1);
      
      expect(events0.length).toBeGreaterThan(0);
      expect(events1.length).toBeGreaterThan(0);
    });

    it('should handle n=0', () => {
      const pattern = sequence([0, 1]);
      const iterated = iter(0, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = iterated(arc);
      
      expect(events.length).toBe(2);
    });
  });

  describe('iterPrime', () => {
    it('should rotate pattern in reverse', () => {
      const pattern = sequence([0, 1, 2, 3]);
      const iterated = iterPrime(4, pattern);
      
      const arc: Span = { begin: 0, end: 4 };
      const events = iterated(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe('palindrome', () => {
    it('should play forward then backward', () => {
      const pattern = sequence([0, 1, 2]);
      const palindromed = palindrome(pattern);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = palindromed(arc);
      
      // Should have events from both forward and backward
      expect(events.length).toBeGreaterThan(3);
    });
  });

  describe('pure', () => {
    it('should create a constant pattern', () => {
      const pattern = pure(42);
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(1);
      expect(events[0].value).toBe(42);
      expect(events[0].whole.begin).toBe(0);
      expect(events[0].whole.end).toBe(1);
    });

    it('should repeat across multiple cycles', () => {
      const pattern = pure(42);
      const arc: Span = { begin: 0, end: 3 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(3);
      expect(events.every(e => e.value === 42)).toBe(true);
    });
  });

  describe('atom', () => {
    it('should be an alias for pure', () => {
      expect(atom).toBe(pure);
    });
  });

  describe('silence', () => {
    it('should create an empty pattern', () => {
      const pattern = silence();
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('run', () => {
    it('should generate ascending sequence', () => {
      const pattern = run(4);
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(4);
      expect(events.map(e => e.value)).toEqual([0, 1, 2, 3]);
    });

    it('should work with different lengths', () => {
      const pattern = run(8);
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(8);
      expect(events.map(e => e.value)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    });
  });

  describe('scan', () => {
    it('should generate cumulative sum', () => {
      const pattern = scan(5);
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(5);
      expect(events.map(e => e.value)).toEqual([0, 0, 1, 3, 6]);
    });
  });
});
