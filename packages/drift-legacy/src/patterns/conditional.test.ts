/**
 * Tests for conditional transformations
 */

import { describe, it, expect } from 'vitest';
import { when, whenT, every, everyPrime, whenmod, foldEvery, ifp, superimpose } from './conditional';
import { sequence, fast, rev } from './primitives';
import { Span } from '../types';

describe('Conditional Transformations', () => {
  describe('when', () => {
    it('should apply transformation when test passes', () => {
      const pattern = sequence([60]);
      const transformed = when((cycle) => cycle === 0, (p) => fast(2, p), pattern);
      
      const arc0: Span = { begin: 0, end: 1 };
      const arc1: Span = { begin: 1, end: 2 };
      
      const events0 = transformed(arc0);
      const events1 = transformed(arc1);
      
      // Cycle 0 should be transformed (fast 2)
      expect(events0.length).toBeGreaterThanOrEqual(2);
      
      // Cycle 1 should not be transformed
      expect(events1.length).toBe(1);
    });

    it('should not apply when test fails', () => {
      const pattern = sequence([60, 62]);
      const transformed = when((cycle) => cycle > 10, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = transformed(arc);
      
      // Should be unchanged
      expect(events.length).toBe(2);
    });
  });

  describe('whenT', () => {
    it('should apply transformation based on time', () => {
      const pattern = sequence([60]);
      const transformed = whenT((t) => t >= 1, (p) => fast(2, p), pattern);
      
      const arc0: Span = { begin: 0, end: 1 };
      const arc1: Span = { begin: 1, end: 2 };
      
      const events0 = transformed(arc0);
      const events1 = transformed(arc1);
      
      // Before time 1: not transformed
      expect(events0.length).toBe(1);
      
      // After time 1: transformed
      expect(events1.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('every', () => {
    it('should apply every n cycles', () => {
      const pattern = sequence([60]);
      const transformed = every(2, (p) => fast(2, p), pattern);
      
      const arc0: Span = { begin: 0, end: 1 };
      const arc1: Span = { begin: 1, end: 2 };
      const arc2: Span = { begin: 2, end: 3 };
      
      const events0 = transformed(arc0);
      const events1 = transformed(arc1);
      const events2 = transformed(arc2);
      
      // Cycles 0, 2, 4... should be transformed
      expect(events0.length).toBeGreaterThanOrEqual(2);
      expect(events1.length).toBe(1);
      expect(events2.length).toBeGreaterThanOrEqual(2);
    });

    it('should handle n=0', () => {
      const pattern = sequence([60]);
      const transformed = every(0, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = transformed(arc);
      
      // Should be unchanged
      expect(events.length).toBe(1);
    });
  });

  describe('everyPrime', () => {
    it('should apply every n cycles with offset', () => {
      const pattern = sequence([60]);
      const transformed = everyPrime(2, 1, (p) => fast(2, p), pattern);
      
      const arc0: Span = { begin: 0, end: 1 };
      const arc1: Span = { begin: 1, end: 2 };
      const arc2: Span = { begin: 2, end: 3 };
      
      const events0 = transformed(arc0);
      const events1 = transformed(arc1);
      const events2 = transformed(arc2);
      
      // With offset 1: cycles 1, 3, 5... should be transformed
      expect(events0.length).toBe(1);
      expect(events1.length).toBeGreaterThanOrEqual(2);
      expect(events2.length).toBe(1);
    });
  });

  describe('whenmod', () => {
    it('should apply when (t mod a) >= b', () => {
      const pattern = sequence([60]);
      const transformed = whenmod(4, 2, (p) => fast(2, p), pattern);
      
      const arc0: Span = { begin: 0, end: 1 };
      const arc2: Span = { begin: 2, end: 3 };
      const arc3: Span = { begin: 3, end: 4 };
      
      const events0 = transformed(arc0);
      const events2 = transformed(arc2);
      const events3 = transformed(arc3);
      
      // 0 mod 4 = 0, not >= 2: not transformed
      expect(events0.length).toBe(1);
      
      // 2 mod 4 = 2, >= 2: transformed
      expect(events2.length).toBeGreaterThanOrEqual(2);
      
      // 3 mod 4 = 3, >= 2: transformed
      expect(events3.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('foldEvery', () => {
    it('should apply different transformations', () => {
      const pattern = sequence([60]);
      const transformed = foldEvery(
        [2, 3],
        [(p) => fast(2, p), (p) => fast(3, p)],
        pattern
      );
      
      const arc0: Span = { begin: 0, end: 1 };
      const arc1: Span = { begin: 1, end: 2 };
      const arc2: Span = { begin: 2, end: 3 };
      const arc3: Span = { begin: 3, end: 4 };
      
      const events0 = transformed(arc0);
      const events1 = transformed(arc1);
      const events2 = transformed(arc2);
      const events3 = transformed(arc3);
      
      // Cycle 0: both transformations (0 % 2 === 0 and 0 % 3 === 0)
      expect(events0.length).toBeGreaterThan(1);
      
      // Cycle 1: neither
      expect(events1.length).toBe(1);
      
      // Cycle 2: first transformation (2 % 2 === 0)
      expect(events2.length).toBeGreaterThan(1);
      
      // Cycle 3: second transformation (3 % 3 === 0)
      expect(events3.length).toBeGreaterThan(1);
    });
  });

  describe('ifp', () => {
    it('should apply one of two transformations', () => {
      const pattern = sequence([60]);
      const transformed = ifp(
        (cycle) => cycle % 2 === 0,
        (p) => fast(2, p),
        (p) => fast(3, p),
        pattern
      );
      
      const arc0: Span = { begin: 0, end: 1 };
      const arc1: Span = { begin: 1, end: 2 };
      
      const events0 = transformed(arc0);
      const events1 = transformed(arc1);
      
      // Even cycles: fast 2
      expect(events0.length).toBeGreaterThanOrEqual(2);
      
      // Odd cycles: fast 3
      expect(events1.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('superimpose', () => {
    it('should play original and transformed together', () => {
      const pattern = sequence([60]);
      const transformed = superimpose((p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = transformed(arc);
      
      // Should have original (1) + transformed (2) = 3 events
      expect(events.length).toBeGreaterThanOrEqual(3);
    });

    it('should stack both versions', () => {
      const pattern = sequence([60, 62]);
      const transformed = superimpose((p) => rev(p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = transformed(arc);
      
      // Should have both forward and reversed
      expect(events.length).toBeGreaterThanOrEqual(4);
    });
  });
});
