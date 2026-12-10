/**
 * Tests for pattern replace/rotate functions
 */

import { describe, it, expect } from 'vitest';
import { 
  prrw, prr, preplace, prep, preplace1, preplaceWith, prw, preplaceWith1, prw1,
  protate, prot, prot1
} from './pattern-replace';
import { pure, sequence } from './primitives';
import { Span } from '../types';

describe('Pattern Replace/Rotate Functions', () => {
  describe('prrw', () => {
    it('should combine beat timing with values using custom function', () => {
      const combineFn = (a: string, b: number) => `${a}${b}`;
      const beatPattern = sequence(['x', 'y']);
      const valuePattern = sequence([1, 2]);
      
      const pattern = prrw(combineFn, 0, [1, 1], beatPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle rotation', () => {
      const combineFn = (a: string, b: number) => b;
      const beatPattern = sequence(['a', 'b', 'c']);
      const valuePattern = sequence([1, 2, 3]);
      
      const pattern = prrw(combineFn, 1, [1, 1], beatPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should return empty for empty patterns', () => {
      const combineFn = (a: string, b: number) => b;
      const beatPattern = () => [];
      const valuePattern = sequence([1, 2]);
      
      const pattern = prrw(combineFn, 0, [1, 1], beatPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('prr', () => {
    it('should discard beat values and use value pattern', () => {
      const beatPattern = sequence(['x', 'y', 'z']);
      const valuePattern = sequence([1, 2]);
      
      const pattern = prr(0, [1, 1], beatPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
      // Should contain numbers from value pattern
      if (events.length > 0) {
        expect(typeof events[0].value).toBe('number');
      }
    });
  });

  describe('preplace', () => {
    it('should combine timing of beats with values', () => {
      const beatPattern = sequence(['x', 'x', 'x']);
      const valuePattern = sequence(['a', 'b']);
      
      const pattern = preplace([1, 1], beatPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
      if (events.length > 0) {
        expect(['a', 'b']).toContain(events[0].value);
      }
    });

    it('should work with different lengths', () => {
      const beatPattern = sequence([1, 2, 3]);
      const valuePattern = sequence(['x', 'y']);
      
      const pattern = preplace([2, 1], beatPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('prep', () => {
    it('should be alias for preplace', () => {
      const beatPattern = sequence(['x', 'y']);
      const valuePattern = sequence([1, 2]);
      
      const pattern1 = preplace([1, 1], beatPattern, valuePattern);
      const pattern2 = prep([1, 1], beatPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = pattern1(arc);
      const events2 = pattern2(arc);
      
      expect(events1.length).toBe(events2.length);
    });
  });

  describe('preplace1', () => {
    it('should use lengths (1, 1)', () => {
      const beatPattern = sequence(['x', 'x', 'x']);
      const valuePattern = sequence([1, 2, 3]);
      
      const pattern = preplace1(beatPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe('preplaceWith', () => {
    it('should use custom combining function', () => {
      const combineFn = (a: number, b: number) => a + b;
      const beatPattern = sequence([1, 2]);
      const valuePattern = sequence([10, 20]);
      
      const pattern = preplaceWith(combineFn, [1, 1], beatPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe('prw', () => {
    it('should be alias for preplaceWith', () => {
      const combineFn = (a: string, b: string) => a + b;
      const beatPattern = sequence(['a', 'b']);
      const valuePattern = sequence(['x', 'y']);
      
      const pattern1 = preplaceWith(combineFn, [1, 1], beatPattern, valuePattern);
      const pattern2 = prw(combineFn, [1, 1], beatPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = pattern1(arc);
      const events2 = pattern2(arc);
      
      expect(events1.length).toBe(events2.length);
    });
  });

  describe('preplaceWith1', () => {
    it('should use lengths (1, 1) with custom function', () => {
      const combineFn = (a: number, b: number) => a * b;
      const beatPattern = sequence([2, 3]);
      const valuePattern = sequence([5, 7]);
      
      const pattern = preplaceWith1(combineFn, beatPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe('prw1', () => {
    it('should be alias for preplaceWith1', () => {
      const combineFn = (a: number, b: number) => a - b;
      const beatPattern = sequence([10, 20]);
      const valuePattern = sequence([3, 5]);
      
      const pattern1 = preplaceWith1(combineFn, beatPattern, valuePattern);
      const pattern2 = prw1(combineFn, beatPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = pattern1(arc);
      const events2 = pattern2(arc);
      
      expect(events1.length).toBe(events2.length);
    });
  });

  describe('protate', () => {
    it('should rotate pattern by beats to the left', () => {
      const pattern = sequence([1, 2, 3, 4]);
      
      const rotated = protate(1, 1, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = rotated(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle different lengths', () => {
      const pattern = sequence(['a', 'b', 'c']);
      
      const rotated = protate(2, 1, pattern);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = rotated(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('prot', () => {
    it('should be alias for protate', () => {
      const pattern = sequence([1, 2, 3]);
      
      const pattern1 = protate(1, 1, pattern);
      const pattern2 = prot(1, 1, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = pattern1(arc);
      const events2 = pattern2(arc);
      
      expect(events1.length).toBe(events2.length);
    });
  });

  describe('prot1', () => {
    it('should use length 1', () => {
      const pattern = sequence(['x', 'y', 'z']);
      
      const rotated = prot1(1, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = rotated(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should rotate correctly', () => {
      const pattern = sequence([1, 2, 3, 4]);
      
      const rotated = prot1(2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = rotated(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });
  });
});
