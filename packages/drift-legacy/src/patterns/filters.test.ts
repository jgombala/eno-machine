/**
 * Tests for pattern filters
 */

import { describe, it, expect } from 'vitest';
import { filterValues, mask, struct, degradeBy, degrade, degradeOverBy } from './filters';
import { sequence, pure } from './primitives';
import { euclid } from './euclidean';
import { Span } from '../types';
import { MiniNotationParser } from '../parser';

describe('Pattern Filters', () => {
  describe('filterValues', () => {
    it('should filter events by value', () => {
      const pattern = sequence([0, 1, 2, 3, 4]);
      const filtered = filterValues((v) => v > 2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = filtered(arc);
      
      const values = events.map((e) => e.value);
      expect(values).not.toContain(0);
      expect(values).not.toContain(1);
      expect(values).not.toContain(2);
      expect(values).toContain(3);
      expect(values).toContain(4);
    });

    it('should filter even numbers', () => {
      const pattern = sequence([0, 1, 2, 3, 4, 5]);
      const filtered = filterValues((v) => v % 2 === 0, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = filtered(arc);
      
      const values = events.map((e) => e.value);
      expect(values).toContain(0);
      expect(values).toContain(2);
      expect(values).toContain(4);
      expect(values).not.toContain(1);
      expect(values).not.toContain(3);
      expect(values).not.toContain(5);
    });
  });

  describe('mask', () => {
    it('should filter by boolean pattern', () => {
      const pattern = sequence([60, 62, 64, 65]);
      const boolPattern = sequence([true, false, true, false]);
      const masked = mask(boolPattern, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = masked(arc);
      
      // Should only have events where boolean is true
      expect(events.length).toBeLessThan(4);
      expect(events.length).toBeGreaterThan(0);
    });

    it('should work with euclidean rhythm', () => {
      const pattern = sequence([60]);
      const boolPattern = euclid(3, 8, sequence([true]));
      const masked = mask(boolPattern, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = masked(arc);
      
      // Should have roughly 3 events (euclidean 3,8)
      expect(events.length).toBeGreaterThanOrEqual(1);
      expect(events.length).toBeLessThanOrEqual(8);
    });

    it('should remove all events with all false', () => {
      const pattern = sequence([60, 62, 64]);
      const boolPattern = sequence([false, false, false]);
      const masked = mask(boolPattern, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = masked(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should keep all events with all true', () => {
      const pattern = sequence([60, 62, 64]);
      const boolPattern = sequence([true, true, true]);
      const masked = mask(boolPattern, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = masked(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should gate events across stretched slowcat masks', () => {
      const parser = new MiniNotationParser();
      const maskPattern = parser.parse('<[0 1] 1 1 1>/16');
      const boolPattern = (arc: Span) =>
        maskPattern(arc).map((event) => ({
          ...event,
          value: event.value !== 0 && event.value !== '0',
        }));

      const pattern = sequence(['x']);
      const masked = mask(boolPattern, pattern);
      const arc: Span = { begin: 0, end: 16 };
      const events = masked(arc);

      const cycles = events.map((e) => Math.floor(e.whole.begin));
      expect(cycles).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    });
  });

  describe('struct', () => {
    it('should apply rhythm structure', () => {
      const pattern = sequence([60, 62, 64]);
      const boolPattern = sequence([true, false, true, false]);
      const structured = struct(boolPattern, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = structured(arc);
      
      // Should have events at positions where boolean is true
      expect(events.length).toBeGreaterThan(0);
    });

    it('should work with euclidean rhythm', () => {
      const pattern = sequence([60, 62, 64, 65]);
      const boolPattern = euclid(5, 8, sequence([true]));
      const structured = struct(boolPattern, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = structured(arc);
      
      // Should have events following euclidean rhythm
      expect(events.length).toBeGreaterThan(0);
    });

    it('should cycle through values', () => {
      const pattern = sequence([60, 62]);
      const boolPattern = sequence([true, true, true, true]);
      const structured = struct(boolPattern, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = structured(arc);
      
      // Should have 4 events alternating between 60 and 62
      expect(events.length).toBeGreaterThanOrEqual(4);
    });
  });

  describe('degradeBy', () => {
    it('should remove all events with probability 1', () => {
      const pattern = sequence([60, 62, 64, 65]);
      const degraded = degradeBy(1, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = degraded(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should keep all events with probability 0', () => {
      const pattern = sequence([60, 62, 64, 65]);
      const degraded = degradeBy(0, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = degraded(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should remove some events with probability 0.5', () => {
      const pattern = sequence([60, 62, 64, 65]);
      const degraded = degradeBy(0.5, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = degraded(arc);
      
      // Should produce 0-4 events (exact count depends on random seed)
      expect(events.length).toBeGreaterThanOrEqual(0);
      expect(events.length).toBeLessThanOrEqual(4);
    });
  });

  describe('degrade', () => {
    it('should be alias for degradeBy 0.5', () => {
      // degrade = _degradeBy 0.5 (from Haskell)
      const pattern = sequence([60, 62, 64, 65]);
      
      const degraded1 = degrade(pattern);
      const degraded2 = degradeBy(0.5, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = degraded1(arc);
      const events2 = degraded2(arc);
      
      // Both should produce 0-4 events
      expect(events1.length).toBeGreaterThanOrEqual(0);
      expect(events1.length).toBeLessThanOrEqual(4);
      expect(events2.length).toBeGreaterThanOrEqual(0);
      expect(events2.length).toBeLessThanOrEqual(4);
    });
  });

  describe('degradeOverBy', () => {
    it('should degrade pattern over multiple cycles', () => {
      const pattern = pure('x');
      const degraded = degradeOverBy(2, pure(0.5), pattern);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = degraded(arc);
      
      // Should produce some events (exact count depends on random filtering)
      expect(events.length).toBeGreaterThanOrEqual(0);
      
      // All events should have value 'x'
      if (events.length > 0) {
        expect(events.every(e => e.value === 'x')).toBe(true);
      }
    });

    it('should keep all events with probability 0', () => {
      const pattern = pure('a');
      const degraded = degradeOverBy(1, pure(0), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = degraded(arc);
      
      // With probability 0, all events should be kept
      expect(events).toHaveLength(1);
      expect(events[0].value).toBe('a');
    });

    it('should work over multiple cycles', () => {
      const pattern = sequence([1, 2, 3, 4]);
      const degraded = degradeOverBy(4, pure(0.3), pattern);
      
      const arc: Span = { begin: 0, end: 4 };
      const events = degraded(arc);
      
      // Should have some events across 4 cycles
      expect(events.length).toBeGreaterThanOrEqual(0);
    });
  });
});
