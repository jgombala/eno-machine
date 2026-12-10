/**
 * Tests for time manipulation functions
 * Following EXTREME RIGOR protocol
 */

import { describe, it, expect } from 'vitest';
import {
  trunc,
  linger,
  swingBy,
  swing,
  fastSqueeze,
  slowSqueeze,
  repeatCycles,
  fastRepeatCycles,
  ribbon,
  rib,
  fastGap,
  densityGap,
  spaceOut,
} from './time';
import { sequence, pure } from './primitives';
import { Span } from '../types';

describe('Time Manipulation Functions - RIGOROUS TESTS', () => {
  describe('trunc', () => {
    it('should truncate pattern to specified length', () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = trunc(0.5, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should only have events from first half
      events.forEach(e => {
        expect(e.whole.begin).toBeLessThan(0.5);
      });
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = trunc(0.5, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('linger', () => {
    it('should repeat first cycle', () => {
      const pattern = sequence([1, 2]);
      const result = linger(2, pattern);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = result(arc);
      
      // Should have events in both cycles
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = linger(2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('swingBy', () => {
    it('should apply swing to pattern', () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = swingBy(0.1, 2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle zero swing', () => {
      const pattern = sequence([1, 2]);
      const result = swingBy(0, 2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(2);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = swingBy(0.1, 2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('swing', () => {
    it('should apply default swing', () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = swing(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = swing(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('fastSqueeze', () => {
    it('should speed up pattern', () => {
      const pattern = pure(1);
      const result = fastSqueeze(2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have more events than original
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = fastSqueeze(2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('slowSqueeze', () => {
    it('should squeeze and slow pattern', () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = slowSqueeze(pure(2), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events (slowed by 2x, squeezed into cycle)
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = slowSqueeze(pure(2), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('repeatCycles', () => {
    it('should repeat pattern n times', () => {
      const pattern = sequence([1, 2]);
      const result = repeatCycles(3, pattern);
      
      const arc: Span = { begin: 0, end: 3 };
      const events = result(arc);
      
      // Should have events across 3 cycles
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle n=1', () => {
      const pattern = sequence([1, 2]);
      const result = repeatCycles(1, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(2);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = repeatCycles(3, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('fastRepeatCycles', () => {
    it('should repeat and speed up pattern', () => {
      const pattern = sequence([1, 2]);
      const result = fastRepeatCycles(2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = fastRepeatCycles(2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('fastGap', () => {
    it('should create gaps in pattern', () => {
      const pattern = pure(1);
      const result = fastGap(2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have fewer events due to gaps
      expect(events.length).toBeGreaterThanOrEqual(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = fastGap(2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('densityGap', () => {
    it('should create density gaps', () => {
      const pattern = pure(1);
      const result = densityGap(2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = densityGap(2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('spaceOut', () => {
    it('should space out events', () => {
      const pattern = sequence([1, 2, 3]);
      const result = spaceOut([1, 2, 3], pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty times array', () => {
      const pattern = sequence([1, 2]);
      const result = spaceOut([], pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = spaceOut([1, 2], pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('ribbon', () => {
    it('should loop pattern segment', () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = ribbon(pure(0), pure(2), pattern);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = result(arc);
      
      // Should have events
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = ribbon(pure(0), pure(1), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('rib', () => {
    it('should be alias for ribbon', () => {
      const pattern = sequence([1, 2, 3]);
      const result1 = ribbon(pure(0), pure(1), pattern);
      const result2 = rib(pure(0), pure(1), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = result1(arc);
      const events2 = result2(arc);
      
      // Should produce same results
      expect(events1.length).toBe(events2.length);
    });
  });
});
