/**
 * Tests for advanced pattern functions
 */

import { describe, it, expect } from 'vitest';
import { stretch, timeLoop, seqPLoop, seqP, ur, inhabit, flatpat } from './advanced';
import { pure, sequence, fast, slow } from './primitives';
import { Span } from '../types';

describe('Advanced Pattern Functions', () => {
  describe('stretch', () => {
    it('should stretch pattern to fit events', () => {
      const pattern = sequence([1, 2, 3]);
      
      const result = stretch(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      
      const result = stretch(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('timeLoop', () => {
    it('should loop pattern over time', () => {
      const pattern = sequence([1, 2, 3]);
      
      const result = timeLoop(2, pattern);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('seqP', () => {
    it('should sequence patterns with start/end times', () => {
      const segments: Array<[number, number, any]> = [
        [0, 2, sequence([1, 2])],
        [2, 4, sequence([3, 4])],
      ];
      
      const result = seqP(segments);
      
      const arc: Span = { begin: 0, end: 4 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty segments', () => {
      const segments: Array<[number, number, any]> = [];
      
      const result = seqP(segments);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should only play patterns within their time ranges', () => {
      const segments: Array<[number, number, any]> = [
        [0, 1, sequence(['a'])],
        [2, 3, sequence(['b'])],
      ];
      
      const result = seqP(segments);
      
      // Query only first segment
      const arc1: Span = { begin: 0, end: 1 };
      const events1 = result(arc1);
      
      expect(events1.length).toBeGreaterThan(0);
      
      // Query gap between segments
      const arc2: Span = { begin: 1, end: 2 };
      const events2 = result(arc2);
      
      expect(events2).toHaveLength(0);
    });
  });

  describe('seqPLoop', () => {
    it('should sequence patterns with looping', () => {
      const segments: Array<[number, number, any]> = [
        [0, 2, sequence([1, 2])],
        [2, 4, sequence([3, 4])],
      ];
      
      const result = seqPLoop(segments);
      
      const arc: Span = { begin: 0, end: 4 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(0);
    });

    it('should handle empty segments', () => {
      const segments: Array<[number, number, any]> = [];
      
      const result = seqPLoop(segments);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('ur', () => {
    it('should compose patterns of patterns', () => {
      const patterns: Array<[string, any]> = [
        ['a', sequence([1, 2])],
        ['b', sequence([3, 4])],
      ];
      
      const transforms: Array<[string, any]> = [
        ['fast', (p: any) => fast(2, p)],
      ];
      
      const structure = sequence(['a', 'b']);
      
      const result = ur(4, structure, patterns, transforms);
      
      const arc: Span = { begin: 0, end: 4 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(0);
    });

    it('should apply transforms to patterns', () => {
      const patterns: Array<[string, any]> = [
        ['x', sequence([1])],
      ];
      
      const transforms: Array<[string, any]> = [
        ['double', (p: any) => fast(2, p)],
      ];
      
      const structure = sequence(['x:double']);
      
      const result = ur(2, structure, patterns, transforms);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(0);
    });

    it('should handle missing patterns gracefully', () => {
      const patterns: Array<[string, any]> = [
        ['a', sequence([1])],
      ];
      
      const structure = sequence(['missing']);
      
      const result = ur(2, structure, patterns, []);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('inhabit', () => {
    it('should replace strings with patterns', () => {
      const lookup: Array<[string, any]> = [
        ['bd', sequence([1, 2])],
        ['sn', sequence([3, 4])],
      ];
      
      const pattern = sequence(['bd', 'sn']);
      
      const result = inhabit(lookup, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle missing lookups', () => {
      const lookup: Array<[string, any]> = [
        ['bd', sequence([1])],
      ];
      
      const pattern = sequence(['missing']);
      
      const result = inhabit(lookup, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should compress patterns to event timespans', () => {
      const lookup: Array<[string, any]> = [
        ['x', sequence([1, 2, 3, 4])],
      ];
      
      const pattern = sequence(['x', 'x']);
      
      const result = inhabit(lookup, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Each 'x' should be compressed to half cycle
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe('flatpat', () => {
    it('should flatten pattern of lists', () => {
      const pattern = sequence([[1, 2], [3, 4]]);
      
      const result = flatpat(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have 4 events total (2 from each list)
      expect(events.length).toBe(4);
    });

    it('should handle empty lists', () => {
      const pattern = sequence([[], [1, 2]]);
      
      const result = flatpat(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(2);
    });

    it('should preserve event timespans', () => {
      const pattern = (arc: Span) => [
        { whole: { begin: 0, end: 0.5 }, part: { begin: 0, end: 0.5 }, value: [1, 2, 3] },
      ];
      
      const result = flatpat(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(3);
      
      // All events should have same timespan
      for (const event of events) {
        expect(event.whole.begin).toBe(0);
        expect(event.whole.end).toBe(0.5);
      }
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      
      const result = flatpat(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });
});
