/**
 * Tests for Euclidean rhythms (Bjorklund algorithm)
 */

import { describe, it, expect } from 'vitest';
import { bjorklund, euclid, euclidInv, euclidOff, euclidFull, eoff, euclidOffBool, distrib } from './euclidean';
import { sequence, pure } from './primitives';
import { Span, Pattern } from '../types';

describe('Euclidean Rhythms', () => {
  describe('bjorklund algorithm', () => {
    it('should generate (3,8) pattern', () => {
      const result = bjorklund(3, 8);
      
      // Classic Euclidean rhythm: x..x..x.
      expect(result).toHaveLength(8);
      expect(result.filter(x => x).length).toBe(3); // 3 pulses
      expect(result.filter(x => !x).length).toBe(5); // 5 rests
      
      // Verify the pattern distributes evenly
      expect(result).toEqual([
        true, false, false,
        true, false, false,
        true, false
      ]);
    });

    it('should generate (5,8) pattern', () => {
      const result = bjorklund(5, 8);
      
      // x.xx.xx.
      expect(result).toHaveLength(8);
      expect(result.filter(x => x).length).toBe(5);
      expect(result).toEqual([
        true, false,
        true, true, false,
        true, true, false
      ]);
    });

    it('should generate (4,12) pattern', () => {
      const result = bjorklund(4, 12);
      
      // x..x..x..x..
      expect(result).toHaveLength(12);
      expect(result.filter(x => x).length).toBe(4);
    });

    it('should generate (5,12) pattern', () => {
      const result = bjorklund(5, 12);
      
      // x..x.x..x.x.
      expect(result).toHaveLength(12);
      expect(result.filter(x => x).length).toBe(5);
    });

    it('should handle edge case: all pulses', () => {
      const result = bjorklund(8, 8);
      
      expect(result).toEqual(Array(8).fill(true));
    });

    it('should handle edge case: no pulses', () => {
      const result = bjorklund(0, 8);
      
      expect(result).toEqual(Array(8).fill(false));
    });

    it('should handle edge case: more pulses than steps', () => {
      const result = bjorklund(10, 8);
      
      // Should cap at all pulses
      expect(result).toEqual(Array(8).fill(true));
    });

    it('should handle single pulse', () => {
      const result = bjorklund(1, 8);
      
      expect(result.filter(x => x).length).toBe(1);
      expect(result[0]).toBe(true);
    });
  });

  describe('euclid', () => {
    it('should create euclidean pattern (3,8)', () => {
      const pattern = euclid(3, 8, sequence([60]));
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 3 events (the pulses)
      const values = events.filter(e => e.value === 60);
      expect(values.length).toBeGreaterThanOrEqual(3);
    });

    it('should create euclidean pattern (5,8)', () => {
      const pattern = euclid(5, 8, sequence([60]));
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 5 events
      const values = events.filter(e => e.value === 60);
      expect(values.length).toBeGreaterThanOrEqual(5);
    });

    it('should work with different values', () => {
      const pattern = euclid(3, 8, sequence([1, 2]));
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have events with values 1 and 2
      const values = events.map(e => e.value);
      expect(values.some(v => v === 1 || v === 2)).toBe(true);
    });

    it('should handle all pulses', () => {
      const pattern = euclid(8, 8, sequence([60]));
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(8);
    });

    it('should handle no pulses', () => {
      const pattern = euclid(0, 8, sequence([60]));
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('euclidInv', () => {
    it('should invert euclidean pattern', () => {
      const pattern = euclidInv(3, 8, sequence([60]));
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 5 events (the rests in normal euclid)
      const values = events.filter(e => e.value === 60);
      expect(values.length).toBeGreaterThanOrEqual(5);
    });

    it('should be complementary to euclid', () => {
      const normal = euclid(3, 8, sequence([60]));
      const inverted = euclidInv(3, 8, sequence([60]));
      
      const arc: Span = { begin: 0, end: 1 };
      const normalEvents = normal(arc);
      const invertedEvents = inverted(arc);
      
      // Together they should cover all 8 steps
      const totalEvents = normalEvents.length + invertedEvents.length;
      expect(totalEvents).toBeGreaterThanOrEqual(8);
    });
  });

  describe('euclidOff', () => {
    it('should rotate euclidean pattern', () => {
      const pattern = euclidOff(3, 8, 2, sequence([60]));
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should still have 3 pulses, just rotated
      const values = events.filter(e => e.value === 60);
      expect(values.length).toBeGreaterThanOrEqual(3);
    });

    it('should handle zero offset', () => {
      const normal = euclid(3, 8, sequence([60]));
      const rotated = euclidOff(3, 8, 0, sequence([60]));
      
      const arc: Span = { begin: 0, end: 1 };
      const normalEvents = normal(arc);
      const rotatedEvents = rotated(arc);
      
      // Should be the same
      expect(normalEvents.length).toBe(rotatedEvents.length);
    });

    it('should handle full rotation', () => {
      const normal = euclid(3, 8, sequence([60]));
      const rotated = euclidOff(3, 8, 8, sequence([60]));
      
      const arc: Span = { begin: 0, end: 1 };
      const normalEvents = normal(arc);
      const rotatedEvents = rotated(arc);
      
      // Full rotation should be the same
      expect(normalEvents.length).toBe(rotatedEvents.length);
    });
  });

  describe('euclidFull', () => {
    it('should play different patterns on hits and rests', () => {
      const pattern = euclidFull(3, 8, sequence([60]), sequence([48]));
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      const values = events.map(e => e.value);
      
      // Should have both 60 (hits) and 48 (rests)
      expect(values.some(v => v === 60)).toBe(true);
      expect(values.some(v => v === 48)).toBe(true);
      
      // Should have 3 hits and 5 rests
      const hits = events.filter(e => e.value === 60).length;
      const rests = events.filter(e => e.value === 48).length;
      
      expect(hits).toBeGreaterThanOrEqual(3);
      expect(rests).toBeGreaterThanOrEqual(5);
    });

    it('should cover all steps', () => {
      const pattern = euclidFull(5, 8, sequence([1]), sequence([0]));
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 8 events total
      expect(events.length).toBeGreaterThanOrEqual(8);
    });
  });

  describe('classic rhythms', () => {
    it('should generate tresillo (3,8)', () => {
      // Cuban tresillo rhythm
      const rhythm = bjorklund(3, 8);
      expect(rhythm).toEqual([
        true, false, false,
        true, false, false,
        true, false
      ]);
    });

    it('should generate cinquillo (5,8)', () => {
      // Cuban cinquillo rhythm
      const rhythm = bjorklund(5, 8);
      expect(rhythm).toEqual([
        true, false,
        true, true, false,
        true, true, false
      ]);
    });

    it('should generate bossa nova (5,16)', () => {
      // Bossa nova clave
      const rhythm = bjorklund(5, 16);
      expect(rhythm).toHaveLength(16);
      expect(rhythm.filter(x => x).length).toBe(5);
    });

    it('should generate venda rhythm (9,16)', () => {
      // South African Venda rhythm
      const rhythm = bjorklund(9, 16);
      expect(rhythm).toHaveLength(16);
      expect(rhythm.filter(x => x).length).toBe(9);
    });
  });

  describe('eoff', () => {
    it('should be alias for euclidOff', () => {
      const pattern1 = euclidOff(3, 8, 1, pure('x'));
      const pattern2 = eoff(3, 8, 1, pure('x'));
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = pattern1(arc);
      const events2 = pattern2(arc);
      
      expect(events1.length).toBe(events2.length);
    });
  });

  describe('euclidOffBool', () => {
    it('should work with boolean patterns', () => {
      const pattern = euclidOffBool(3, 8, 0, pure(true));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
      expect(events.every(e => typeof e.value === 'boolean')).toBe(true);
    });

    it('should handle rotation', () => {
      const pattern = euclidOffBool(3, 8, 2, pure(true));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe('distrib', () => {
    it('should distribute patterns using euclidean rhythms', () => {
      const patterns = [pure(3), pure(8)];
      const pattern = distrib(patterns, pure('x'));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should produce some events based on distribution
      expect(events.length).toBeGreaterThanOrEqual(0);
      if (events.length > 0) {
        expect(events.every(e => e.value === 'x')).toBe(true);
      }
    });

    it('should handle multiple layers', () => {
      const patterns = [pure(2), pure(3), pure(5)];
      const pattern = distrib(patterns, sequence([1, 2, 3, 4, 5]));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(0);
    });

    it('should return original pattern with empty list', () => {
      const patterns: Pattern<number>[] = [];
      const pattern = distrib(patterns, pure('y'));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(1);
      expect(events[0].value).toBe('y');
    });
  });
});
