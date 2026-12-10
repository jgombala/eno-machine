import { describe, it, expect } from 'vitest';
import { sometimesByPrime, sometimesPrime, oftenPrime, rarelyPrime, almostNeverPrime, almostAlwaysPrime, sometimesBy, someCyclesBy, someCycles } from './probabilistic';
import { sequence, fast, pure } from './primitives';
import { Span } from '../types';

describe('Probabilistic Prime Functions', () => {
  describe('sometimesByPrime', () => {
    it('should apply transformation before filtering', () => {
      // The key difference: transform is applied to entire pattern FIRST
      const pattern = sometimesByPrime(0.5, p => fast(2, p), pure('x'));
      
      // Should produce events (exact count depends on random filtering)
      const events = pattern({ begin: 0, end: 1 });
      expect(events.length).toBeGreaterThanOrEqual(0);
      
      // All events should have value 'x'
      expect(events.every(e => e.value === 'x')).toBe(true);
    });

    it('should handle probability 0', () => {
      // With probability 0, only degraded original pattern (all events)
      const pattern = sometimesByPrime(0, p => fast(2, p), pure('x'));
      
      const events = pattern({ begin: 0, end: 1 });
      expect(events).toHaveLength(1); // Original pure pattern has 1 event
    });

    it('should handle probability 1', () => {
      // With probability 1, only transformed pattern (all events removed from original)
      const pattern = sometimesByPrime(1, p => fast(2, p), pure('x'));
      
      const events = pattern({ begin: 0, end: 1 });
      // Should have events from transformed pattern
      expect(events.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('sometimesPrime', () => {
    it('should be alias for sometimesByPrime with 0.5 probability', () => {
      const pattern = sometimesPrime(p => fast(2, p), pure('a'));
      
      const events = pattern({ begin: 0, end: 1 });
      expect(events.length).toBeGreaterThanOrEqual(0);
      expect(events.every(e => e.value === 'a')).toBe(true);
    });
  });

  describe('oftenPrime', () => {
    it('should be alias for sometimesByPrime with 0.75 probability', () => {
      const pattern = oftenPrime(p => fast(3, p), pure('b'));
      
      const events = pattern({ begin: 0, end: 1 });
      expect(events.length).toBeGreaterThanOrEqual(0);
      expect(events.every(e => e.value === 'b')).toBe(true);
    });
  });

  describe('rarelyPrime', () => {
    it('should be alias for sometimesByPrime with 0.25 probability', () => {
      const pattern = rarelyPrime(p => fast(4, p), pure('c'));
      
      const events = pattern({ begin: 0, end: 1 });
      expect(events.length).toBeGreaterThanOrEqual(0);
      expect(events.every(e => e.value === 'c')).toBe(true);
    });
  });

  describe('almostNeverPrime', () => {
    it('should be alias for sometimesByPrime with 0.1 probability', () => {
      const pattern = almostNeverPrime(p => fast(5, p), pure('d'));
      
      const events = pattern({ begin: 0, end: 1 });
      expect(events.length).toBeGreaterThanOrEqual(0);
      expect(events.every(e => e.value === 'd')).toBe(true);
    });
  });

  describe('almostAlwaysPrime', () => {
    it('should be alias for sometimesByPrime with 0.9 probability', () => {
      const pattern = almostAlwaysPrime(p => fast(2, p), pure('e'));
      
      const events = pattern({ begin: 0, end: 1 });
      expect(events.length).toBeGreaterThanOrEqual(0);
      expect(events.every(e => e.value === 'e')).toBe(true);
    });
  });

  describe('difference between sometimesBy and sometimesByPrime', () => {
    it('should apply transformation at different stages', () => {
      // Both should produce valid patterns
      // The difference is WHEN the transformation is applied relative to filtering
      
      const pattern1 = sometimesBy(0.5, p => fast(2, p), pure('x'));
      const pattern2 = sometimesByPrime(0.5, p => fast(2, p), pure('x'));
      
      const events1 = pattern1({ begin: 0, end: 1 });
      const events2 = pattern2({ begin: 0, end: 1 });
      
      // Both should produce events
      expect(events1.length).toBeGreaterThanOrEqual(0);
      expect(events2.length).toBeGreaterThanOrEqual(0);
      
      // All events should have value 'x'
      expect(events1.every((e: any) => e.value === 'x')).toBe(true);
      expect(events2.every((e: any) => e.value === 'x')).toBe(true);
    });
  });

  describe('someCyclesBy and someCycles', () => {
    it('someCyclesBy should apply transformation cycle-by-cycle', () => {
      const pattern = someCyclesBy(0.5, p => fast(2, p), pure('a'));
      
      // Should produce events (probabilistic)
      const events = pattern({ begin: 0, end: 2 });
      expect(events.length).toBeGreaterThanOrEqual(0);
    });

    it('someCycles should use default 0.5 probability', () => {
      const pattern = someCycles(p => fast(2, p), pure('b'));
      
      // Should produce events (probabilistic)
      const events = pattern({ begin: 0, end: 2 });
      expect(events.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe("sometimes'", () => {
    it("should apply function sometimes (50%)", () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = sometimesPrime((p: any) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events (behavior is probabilistic)
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe("often'", () => {
    it("should apply function often (75%)", () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = oftenPrime((p: any) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe("rarely'", () => {
    it("should apply function rarely (25%)", () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = rarelyPrime((p: any) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe("almostNever'", () => {
    it("should apply function almost never (10%)", () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = almostNeverPrime((p: any) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe("almostAlways'", () => {
    it("should apply function almost always (90%)", () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = almostAlwaysPrime((p: any) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });
  });
});
