/**
 * Tests for Pattern.hs helper functions
 * Following EXTREME RIGOR protocol
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs
 */

import { describe, it, expect } from 'vitest';
import { withEvent, withEvents, filterJust, patternify2, trigJoin, trigZeroJoin, restart } from './pattern-helpers';
import { sequence, pure, fast } from './primitives';
import { Span, Event } from '../types';

describe('Pattern Helpers - RIGOROUS TESTS', () => {
  describe('withEvent', () => {
    it('should transform each event', () => {
      const pattern = sequence([1, 2, 3]);
      // Double each value
      const result = withEvent((e: Event<number>) => ({ ...e, value: e.value * 2 }), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(3);
      expect(events[0].value).toBe(2);
      expect(events[1].value).toBe(4);
      expect(events[2].value).toBe(6);
    });

    it('should preserve event timespans', () => {
      const pattern = sequence([1, 2]);
      const result = withEvent((e: Event<number>) => ({ ...e, value: e.value + 10 }), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events[0].whole.begin).toBe(0);
      expect(events[0].whole.end).toBe(0.5);
      expect(events[1].whole.begin).toBe(0.5);
      expect(events[1].whole.end).toBe(1);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = withEvent((e: any) => ({ ...e, value: e.value * 2 }), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('withEvents', () => {
    it('should transform event list', () => {
      const pattern = sequence([1, 2, 3, 4]);
      // Keep only even-indexed events
      const result = withEvents((events: Event<number>[]) => 
        events.filter((_, i) => i % 2 === 0), 
        pattern
      );
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(2);
      expect(events[0].value).toBe(1);
      expect(events[1].value).toBe(3);
    });

    it('should allow reordering events', () => {
      const pattern = sequence([1, 2, 3]);
      // Reverse the events
      const result = withEvents((events: Event<number>[]) => 
        [...events].reverse(), 
        pattern
      );
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(3);
      expect(events[0].value).toBe(3);
      expect(events[1].value).toBe(2);
      expect(events[2].value).toBe(1);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = withEvents((events: any[]) => events.map(e => ({ ...e, value: e.value * 2 })), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('filterJust', () => {
    it('should filter out null values', () => {
      const pattern = sequence([1, null, 2, null, 3]);
      const result = filterJust(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(3);
      expect(events[0].value).toBe(1);
      expect(events[1].value).toBe(2);
      expect(events[2].value).toBe(3);
    });

    it('should filter out undefined values', () => {
      const pattern = sequence([1, undefined, 2, undefined]);
      const result = filterJust(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(2);
      expect(events[0].value).toBe(1);
      expect(events[1].value).toBe(2);
    });

    it('should preserve event timespans', () => {
      const pattern = sequence([1, null, 2]);
      const result = filterJust(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(2);
      // First event at 0-1/3
      expect(events[0].whole.begin).toBe(0);
      expect(events[0].whole.end).toBe(1/3);
      // Second event at 2/3-1 (null was at 1/3-2/3)
      expect(events[1].whole.begin).toBe(2/3);
      expect(events[1].whole.end).toBe(1);
    });

    it('should handle all null values', () => {
      const pattern = sequence([null, null, null]);
      const result = filterJust(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should handle no null values', () => {
      const pattern = sequence([1, 2, 3]);
      const result = filterJust(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(3);
    });
  });

  describe('patternify2', () => {
    it('should apply function with 2 pattern arguments', () => {
      // Function that takes 2 numbers and a pattern, multiplies pattern values
      const fn = (a: number, b: number, p: any) => fast(a * b, p);
      
      const result = patternify2(fn, pure(2), pure(3), sequence([1, 2]));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // fast(6) should create 6 repetitions per cycle
      expect(events.length).toBeGreaterThanOrEqual(6);
    });

    it('should work with pattern arguments', () => {
      // Function that takes 2 numbers and returns fast(a+b, p)
      const fn = (a: number, b: number, p: any) => fast(a + b, p);
      
      const result = patternify2(fn, sequence([1, 2]), pure(1), pure('x'));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty pattern', () => {
      const fn = (a: number, b: number, p: any) => fast(a * b, p);
      const result = patternify2(fn, pure(2), pure(3), () => []);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('trigJoin', () => {
    it('should join pattern of patterns with trigger behavior', () => {
      // Create a pattern of patterns
      const innerPat1 = sequence([1, 2]);
      const innerPat2 = sequence([3, 4]);
      const outerPat = sequence([innerPat1, innerPat2]);
      
      const result = trigJoin(outerPat);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events from the inner patterns
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty pattern', () => {
      const outerPat = () => [];
      const result = trigJoin(outerPat);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('trigZeroJoin', () => {
    it('should join pattern of patterns with zero-based trigger', () => {
      const innerPat1 = sequence([1, 2]);
      const innerPat2 = sequence([3, 4]);
      const outerPat = sequence([innerPat1, innerPat2]);
      
      const result = trigZeroJoin(outerPat);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty pattern', () => {
      const outerPat = () => [];
      const result = trigZeroJoin(outerPat);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('restart', () => {
    it('should restart pattern on true values', () => {
      const boolPat = sequence([true, false, true, false]);
      const pat = sequence([1, 2, 3, 4]);
      
      const result = restart(boolPat, pat);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle all false values', () => {
      const boolPat = sequence([false, false, false]);
      const pat = sequence([1, 2, 3]);
      
      const result = restart(boolPat, pat);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have no events (all false = silence)
      expect(events).toHaveLength(0);
    });

    it('should handle empty pattern', () => {
      const boolPat = () => [];
      const pat = sequence([1, 2]);
      
      const result = restart(boolPat, pat);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });
});
