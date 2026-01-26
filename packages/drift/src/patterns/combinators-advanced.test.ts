/**
 * Tests for advanced combinator functions
 */

import { describe, it, expect } from 'vitest';
import { inside, outside, loopFirst, randcat, wrandcat, fit, fitPrime, squeeze, select, selectF, mono } from './combinators-advanced';
import { sequence, pure, stack, run, fast, rev } from './primitives';
import { Span } from '../types';

describe('Advanced Combinators', () => {
  describe('inside', () => {
    it('should apply function inside a cycle', () => {
      // inside 2 rev "0 1 2 3" should reverse each half: "1 0 3 2"
      const pattern = sequence([0, 1, 2, 3]);
      const result = inside(2, rev, pattern);
      
      const events = result({ begin: 0, end: 1 });
      expect(events).toHaveLength(4);
      
      // First half reversed: 1, 0
      // Second half reversed: 3, 2
      const values = events.map(e => e.value);
      expect(values).toEqual([1, 0, 3, 2]);
    });
  });

  describe('outside', () => {
    it('should apply function outside the cycle', () => {
      // outside is inverse of inside
      const pattern = sequence([0, 1, 2, 3]);
      const result = outside(2, rev, pattern);
      
      const events = result({ begin: 0, end: 1 });
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe('loopFirst', () => {
    it('should loop only the first cycle', () => {
      const pattern = sequence([1, 2, 3]);
      const looped = loopFirst(pattern);
      
      // Cycle 0
      const cycle0 = looped({ begin: 0, end: 1 });
      expect(cycle0).toHaveLength(3);
      expect(cycle0.map(e => e.value)).toEqual([1, 2, 3]);
      
      // Cycle 1 should also be [1, 2, 3] (looping first cycle)
      const cycle1 = looped({ begin: 1, end: 2 });
      expect(cycle1).toHaveLength(3);
      expect(cycle1.map(e => e.value)).toEqual([1, 2, 3]);
    });
  });

  describe('randcat', () => {
    it('should randomly concatenate patterns per cycle', () => {
      const p1 = pure('a');
      const p2 = pure('b');
      const p3 = pure('c');
      
      const result = randcat(p1, p2, p3);
      
      // Should pick one pattern per cycle
      const cycle0 = result({ begin: 0, end: 1 });
      expect(cycle0.length).toBeGreaterThan(0);
      expect(['a', 'b', 'c']).toContain(cycle0[0].value);
      
      const cycle1 = result({ begin: 1, end: 2 });
      expect(cycle1.length).toBeGreaterThan(0);
      expect(['a', 'b', 'c']).toContain(cycle1[0].value);
    });
  });

  describe('wrandcat', () => {
    it('should randomly concatenate with weights', () => {
      const p1 = pure(1);
      const p2 = pure(2);
      
      // p1 has weight 1, p2 has weight 0 (should never pick p2)
      const result = wrandcat([p1, 1], [p2, 0]);
      
      const events = result({ begin: 0, end: 1 });
      expect(events.length).toBeGreaterThan(0);
      // Should always be 1 since p2 has weight 0
      expect(events[0].value).toBe(1);
    });
  });

  describe('fit', () => {
    it('should fit values to pattern indices with offset per cycle', () => {
      const values = ['a', 'b', 'c', 'd', 'e'];
      const pattern = sequence([0, 1, 2]);
      const fitted = fit(3, values, pattern);
      
      // Cycle 0: offset = 3*0 = 0, indices: 0,1,2 -> a,b,c
      const cycle0 = fitted({ begin: 0, end: 1 });
      expect(cycle0).toHaveLength(3);
      expect(cycle0[0].value).toBe('a');
      expect(cycle0[1].value).toBe('b');
      expect(cycle0[2].value).toBe('c');
      
      // Cycle 1: offset = 3*1 = 3, indices: 3,4,5 -> d,e,a (wraps)
      const cycle1 = fitted({ begin: 1, end: 2 });
      expect(cycle1).toHaveLength(3);
      expect(cycle1[0].value).toBe('d');
      expect(cycle1[1].value).toBe('e');
      expect(cycle1[2].value).toBe('a'); // wraps around
    });

    it('should handle empty values list', () => {
      const pattern = sequence([0, 1]);
      const fitted = fit(2, [], pattern);
      const events = fitted({ begin: 0, end: 1 });
      expect(events).toHaveLength(0);
    });
  });

  describe('squeeze', () => {
    it('should choose patterns based on index pattern', () => {
      const p1 = pure('a');
      const p2 = pure('b');
      const p3 = pure('c');
      const indexPat = sequence([0, 1, 2]);
      
      const squeezed = squeeze(indexPat, [p1, p2, p3]);
      const events = squeezed({ begin: 0, end: 1 });
      
      expect(events).toHaveLength(3);
      expect(events[0].value).toBe('a');
      expect(events[1].value).toBe('b');
      expect(events[2].value).toBe('c');
    });

    it('should handle empty pattern list', () => {
      const indexPat = sequence([0, 1]);
      const squeezed = squeeze(indexPat, []);
      const events = squeezed({ begin: 0, end: 1 });
      expect(events).toHaveLength(0);
    });

    it('should wrap indices', () => {
      const p1 = pure(1);
      const p2 = pure(2);
      const indexPat = sequence([0, 1, 2, 3]); // index 2,3 wrap to 0,1
      
      const squeezed = squeeze(indexPat, [p1, p2]);
      const events = squeezed({ begin: 0, end: 1 });
      
      expect(events).toHaveLength(4);
      expect(events[0].value).toBe(1);
      expect(events[1].value).toBe(2);
      expect(events[2].value).toBe(1); // wraps
      expect(events[3].value).toBe(2); // wraps
    });
  });

  describe('select', () => {
    it('should be alias for squeeze', () => {
      const p1 = pure('x');
      const p2 = pure('y');
      const indexPat = sequence([0, 1, 0]);
      
      const selected = select([p1, p2], indexPat);
      const events = selected({ begin: 0, end: 1 });
      
      expect(events).toHaveLength(3);
      expect(events[0].value).toBe('x');
      expect(events[1].value).toBe('y');
      expect(events[2].value).toBe('x');
    });
  });

  describe('selectF', () => {
    it('should select using fractional indices', () => {
      const p1 = pure(10);
      const p2 = pure(20);
      const p3 = pure(30);
      
      // Fractional pattern: 0.0, 0.5, 0.9
      const fracPat = sequence([0.0, 0.5, 0.9]);
      const selected = selectF([p1, p2, p3], fracPat);
      
      const events = selected({ begin: 0, end: 1 });
      expect(events).toHaveLength(3);
      
      // 0.0 * 3 = 0 -> index 0 -> p1
      expect(events[0].value).toBe(10);
      // 0.5 * 3 = 1.5 -> floor = 1 -> p2
      expect(events[1].value).toBe(20);
      // 0.9 * 3 = 2.7 -> floor = 2 -> p3
      expect(events[2].value).toBe(30);
    });
  });

  describe('mono', () => {
    it('should make pattern monophonic by removing overlaps', () => {
      // Create overlapping events
      const p1 = pure('a');
      const p2 = pure('b');
      const stacked = stack(p1, p2);
      
      const monophonic = mono(stacked);
      const events = monophonic({ begin: 0, end: 1 });
      
      // Should only have one event (first one wins)
      expect(events.length).toBeGreaterThan(0);
      // First pattern should win
      expect(events[0].value).toBe('a');
    });

    it('should preserve non-overlapping events', () => {
      const pattern = sequence([1, 2, 3]);
      const monophonic = mono(pattern);
      
      const events = monophonic({ begin: 0, end: 1 });
      
      // Sequential events don't overlap, all should be preserved
      expect(events).toHaveLength(3);
      expect(events[0].value).toBe(1);
      expect(events[1].value).toBe(2);
      expect(events[2].value).toBe(3);
    });
  });

  describe('fitPrime', () => {
    it('should fit pattern segments with cycle parameter', () => {
      const pattern = sequence([1, 2, 3, 4]);
      const from = sequence([0, 1, 2]);
      const to = sequence([0, 1, 0]);
      
      const result = fitPrime(pure(1), 3, from, to, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const from = sequence([0, 1]);
      const to = sequence([0, 1]);
      
      const result = fitPrime(pure(1), 2, from, to, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });
});
