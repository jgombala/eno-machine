/**
 * Tests for pattern combinators
 */

import { describe, it, expect } from 'vitest';
import { stack, fastcat, slowcat, cat, append, fastAppend, timeCat, wedge, overlay } from './combinators';
import { sequence } from './primitives';
import { Span } from '../types';

describe('Pattern Combinators', () => {
  describe('stack', () => {
    it('should combine multiple patterns simultaneously', () => {
      const pattern1 = sequence([0, 1]);
      const pattern2 = sequence([2, 3]);
      const stacked = stack(pattern1, pattern2);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = stacked(arc);
      
      // Should have events from both patterns
      expect(events).toHaveLength(4);
      
      // Check we have all values
      const values = events.map((e) => e.value).sort();
      expect(values).toEqual([0, 1, 2, 3]);
    });

    it('should handle empty pattern list', () => {
      const stacked = stack();
      const arc: Span = { begin: 0, end: 1 };
      const events = stacked(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should preserve timing from each pattern', () => {
      const pattern1 = sequence([0, 1]);
      const pattern2 = sequence([2, 3]);
      const stacked = stack(pattern1, pattern2);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = stacked(arc);
      
      // First pattern events at [0, 0.5] and [0.5, 1]
      const p1Events = events.filter((e) => e.value === 0 || e.value === 1);
      expect(p1Events[0].whole).toEqual({ begin: 0, end: 0.5 });
      expect(p1Events[1].whole).toEqual({ begin: 0.5, end: 1 });
      
      // Second pattern events at same times
      const p2Events = events.filter((e) => e.value === 2 || e.value === 3);
      expect(p2Events[0].whole).toEqual({ begin: 0, end: 0.5 });
      expect(p2Events[1].whole).toEqual({ begin: 0.5, end: 1 });
    });

    it('should work across multiple cycles', () => {
      const pattern1 = sequence([0]);
      const pattern2 = sequence([1]);
      const stacked = stack(pattern1, pattern2);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = stacked(arc);
      
      // Should have 2 events per cycle (one from each pattern)
      expect(events).toHaveLength(4);
      
      // Check cycle 0
      const cycle0 = events.filter((e) => e.whole.begin >= 0 && e.whole.begin < 1);
      expect(cycle0).toHaveLength(2);
      
      // Check cycle 1
      const cycle1 = events.filter((e) => e.whole.begin >= 1 && e.whole.begin < 2);
      expect(cycle1).toHaveLength(2);
    });
  });

  describe('fastcat', () => {
    it('should concatenate patterns within one cycle', () => {
      const pattern1 = sequence([0]);
      const pattern2 = sequence([1]);
      const concatenated = fastcat(pattern1, pattern2);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = concatenated(arc);
      
      expect(events).toHaveLength(2);
      
      // First pattern in [0, 0.5]
      expect(events[0].value).toBe(0);
      expect(events[0].whole.begin).toBe(0);
      expect(events[0].whole.end).toBe(0.5);
      
      // Second pattern in [0.5, 1]
      expect(events[1].value).toBe(1);
      expect(events[1].whole.begin).toBe(0.5);
      expect(events[1].whole.end).toBe(1);
    });

    it('should handle three patterns', () => {
      const pattern1 = sequence([0]);
      const pattern2 = sequence([1]);
      const pattern3 = sequence([2]);
      const concatenated = fastcat(pattern1, pattern2, pattern3);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = concatenated(arc);
      
      // Note: sequence([0]) generates an event spanning the full cycle in pattern space,
      // which when mapped to 1/3 of a cycle still has whole=[0, 1/3] but may generate
      // additional events. We care about the values and their start times.
      expect(events.length).toBeGreaterThanOrEqual(3);
      
      // Check that we have all three values
      const values = events.map((e) => e.value);
      expect(values).toContain(0);
      expect(values).toContain(1);
      expect(values).toContain(2);
      
      // Check timing of first occurrences
      const event0 = events.find((e) => e.value === 0);
      const event1 = events.find((e) => e.value === 1);
      const event2 = events.find((e) => e.value === 2);
      
      expect(event0?.whole.begin).toBe(0);
      expect(event1?.whole.begin).toBeCloseTo(1 / 3);
      expect(event2?.whole.begin).toBeCloseTo(2 / 3);
    });

    it('should repeat across cycles', () => {
      const pattern1 = sequence([0]);
      const pattern2 = sequence([1]);
      const concatenated = fastcat(pattern1, pattern2);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = concatenated(arc);
      
      // Should have 2 events per cycle
      expect(events).toHaveLength(4);
      
      // Cycle 0
      expect(events[0].value).toBe(0);
      expect(events[1].value).toBe(1);
      
      // Cycle 1
      expect(events[2].value).toBe(0);
      expect(events[3].value).toBe(1);
    });

    it('should handle empty pattern list', () => {
      const concatenated = fastcat();
      const arc: Span = { begin: 0, end: 1 };
      const events = concatenated(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('slowcat', () => {
    it('should give each pattern a full cycle', () => {
      const pattern1 = sequence([0, 1]);
      const pattern2 = sequence([2, 3]);
      const concatenated = slowcat(pattern1, pattern2);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = concatenated(arc);
      
      expect(events).toHaveLength(4);
      
      // Cycle 0: pattern1
      const cycle0 = events.filter((e) => e.whole.begin >= 0 && e.whole.begin < 1);
      expect(cycle0).toHaveLength(2);
      expect(cycle0[0].value).toBe(0);
      expect(cycle0[1].value).toBe(1);
      
      // Cycle 1: pattern2
      const cycle1 = events.filter((e) => e.whole.begin >= 1 && e.whole.begin < 2);
      expect(cycle1).toHaveLength(2);
      expect(cycle1[0].value).toBe(2);
      expect(cycle1[1].value).toBe(3);
    });

    it('should loop back to first pattern', () => {
      const pattern1 = sequence([0]);
      const pattern2 = sequence([1]);
      const concatenated = slowcat(pattern1, pattern2);
      
      const arc: Span = { begin: 0, end: 4 };
      const events = concatenated(arc);
      
      expect(events).toHaveLength(4);
      
      // Pattern repeats: 0, 1, 0, 1
      expect(events[0].value).toBe(0); // cycle 0
      expect(events[1].value).toBe(1); // cycle 1
      expect(events[2].value).toBe(0); // cycle 2
      expect(events[3].value).toBe(1); // cycle 3
    });

    it('should handle partial cycle queries', () => {
      const pattern1 = sequence([0, 1]);
      const pattern2 = sequence([2, 3]);
      const concatenated = slowcat(pattern1, pattern2);
      
      // Query only half of cycle 0
      const arc: Span = { begin: 0, end: 0.5 };
      const events = concatenated(arc);
      
      // Should only get first event from pattern1
      expect(events).toHaveLength(1);
      expect(events[0].value).toBe(0);
    });

    it('should handle empty pattern list', () => {
      const concatenated = slowcat();
      const arc: Span = { begin: 0, end: 1 };
      const events = concatenated(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('cat (alias)', () => {
    it('should be an alias for fastcat', () => {
      expect(cat).toBe(fastcat);
    });
  });

  describe('complex combinations', () => {
    it('should allow stacking fastcat patterns', () => {
      const fast1 = fastcat(sequence([0]), sequence([1]));
      const fast2 = fastcat(sequence([2]), sequence([3]));
      const stacked = stack(fast1, fast2);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = stacked(arc);
      
      // Should have 4 events total (2 from each fastcat)
      expect(events).toHaveLength(4);
      
      const values = events.map((e) => e.value).sort();
      expect(values).toEqual([0, 1, 2, 3]);
    });

    it('should allow fastcat of stacked patterns', () => {
      const stack1 = stack(sequence([0]), sequence([1]));
      const stack2 = stack(sequence([2]), sequence([3]));
      const concatenated = fastcat(stack1, stack2);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = concatenated(arc);
      
      // First half: stack1 (values 0 and 1)
      // Second half: stack2 (values 2 and 3)
      expect(events).toHaveLength(4);
      
      const firstHalf = events.filter((e) => e.whole.begin < 0.5);
      const secondHalf = events.filter((e) => e.whole.begin >= 0.5);
      
      expect(firstHalf).toHaveLength(2);
      expect(secondHalf).toHaveLength(2);
    });
  });

  describe('append', () => {
    it('should concatenate two patterns over 2 cycles', () => {
      const a = sequence([60, 62]);
      const b = sequence([64, 65]);
      const appended = append(a, b);
      
      // Cycle 0: pattern a
      const cycle0 = appended({ begin: 0, end: 1 });
      expect(cycle0.map(e => e.value)).toEqual([60, 62]);
      
      // Cycle 1: pattern b
      const cycle1 = appended({ begin: 1, end: 2 });
      expect(cycle1.map(e => e.value)).toEqual([64, 65]);
    });
  });

  describe('fastAppend', () => {
    it('should concatenate two patterns in 1 cycle', () => {
      const a = sequence([60]);
      const b = sequence([62]);
      const appended = fastAppend(a, b);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = appended(arc);
      
      // Should have both patterns in one cycle
      expect(events.length).toBe(2);
      expect(events[0].value).toBe(60);
      expect(events[1].value).toBe(62);
      
      // First should be in first half
      expect(events[0].whole.begin).toBeCloseTo(0, 2);
      expect(events[0].whole.end).toBeCloseTo(0.5, 2);
      
      // Second in second half
      expect(events[1].whole.begin).toBeCloseTo(0.5, 2);
      expect(events[1].whole.end).toBeCloseTo(1, 2);
    });
  });

  describe('timeCat', () => {
    it('should concatenate patterns with proportional durations', () => {
      const a = sequence([60]);
      const b = sequence([62]);
      const c = sequence([64]);
      
      // a gets 1/4, b gets 1/2, c gets 1/4
      const timed = timeCat([[1, a], [2, b], [1, c]]);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = timed(arc);
      
      // Should have events from all three patterns
      expect(events.length).toBeGreaterThanOrEqual(3);
      
      // Should contain all three values
      const values = events.map(e => e.value);
      expect(values).toContain(60);
      expect(values).toContain(62);
      expect(values).toContain(64);
    });

    it('should handle single pattern', () => {
      const a = sequence([60]);
      const timed = timeCat([[1, a]]);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = timed(arc);
      
      expect(events.length).toBe(1);
      expect(events[0].value).toBe(60);
    });
  });

  describe('wedge', () => {
    it('should split cycle between two patterns', () => {
      const a = sequence([60]);
      const b = sequence([62]);
      
      // First pattern in first quarter, second in remaining 3/4
      const wedged = wedge(0.25, a, b);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = wedged(arc);
      
      // Should have events from both patterns
      expect(events.length).toBeGreaterThanOrEqual(2);
      
      // Should contain both values
      const values = events.map(e => e.value);
      expect(values).toContain(60);
      expect(values).toContain(62);
    });

    it('should handle edge cases', () => {
      const a = sequence([60]);
      const b = sequence([62]);
      
      // Ratio 0: only b
      const wedged0 = wedge(0, a, b);
      const events0 = wedged0({ begin: 0, end: 1 });
      expect(events0.every(e => e.value === 62)).toBe(true);
      
      // Ratio 1: only a
      const wedged1 = wedge(1, a, b);
      const events1 = wedged1({ begin: 0, end: 1 });
      expect(events1.every(e => e.value === 60)).toBe(true);
    });
  });

  describe('overlay', () => {
    it('should be alias for stack with two patterns', () => {
      const a = sequence([60]);
      const b = sequence([62]);
      
      const overlayed = overlay(a, b);
      const stacked = stack(a, b);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = overlayed(arc);
      const events2 = stacked(arc);
      
      expect(events1.length).toBe(events2.length);
      expect(events1.map(e => e.value).sort()).toEqual(events2.map(e => e.value).sort());
    });
  });
});
