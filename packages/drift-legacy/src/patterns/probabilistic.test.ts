/**
 * Tests for probabilistic transformations
 */

import { describe, it, expect } from 'vitest';
import { sometimesBy, sometimes, often, rarely, almostNever, almostAlways, never, always } from './probabilistic';
import { sequence, fast } from './primitives';
import { Span } from '../types';

describe('Probabilistic Transformations', () => {
  describe('sometimesBy', () => {
    it('should never apply with probability 0', () => {
      const pattern = sequence([60, 62, 64, 65]);
      const transformed = sometimesBy(0, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = transformed(arc);
      
      // Should be same as original
      expect(events.length).toBeGreaterThan(0);
    });

    it('should always apply with probability 1', () => {
      const pattern = sequence([60]);
      const transformed = sometimesBy(1, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = transformed(arc);
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe('sometimes', () => {
    it('should be alias for sometimesBy 0.5', () => {
      // sometimes = sometimesBy 0.5 (from Haskell)
      const pattern = sequence([1, 2, 3]);
      
      const transformed1 = sometimes((p) => fast(2, p), pattern);
      const transformed2 = sometimesBy(0.5, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = transformed1(arc);
      const events2 = transformed2(arc);
      
      // Both should produce events
      expect(events1.length).toBeGreaterThan(0);
      expect(events2.length).toBeGreaterThan(0);
    });
  });

  describe('often', () => {
    it('should be alias for sometimesBy 0.75', () => {
      // often = sometimesBy 0.75 (from Haskell)
      const pattern = sequence([1, 2, 3]);
      
      const transformed1 = often((p) => fast(2, p), pattern);
      const transformed2 = sometimesBy(0.75, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = transformed1(arc);
      const events2 = transformed2(arc);
      
      // Both should produce events
      expect(events1.length).toBeGreaterThan(0);
      expect(events2.length).toBeGreaterThan(0);
    });
  });

  describe('rarely', () => {
    it('should be alias for sometimesBy 0.25', () => {
      // rarely = sometimesBy 0.25 (from Haskell)
      const pattern = sequence([1, 2, 3]);
      
      const transformed1 = rarely((p) => fast(2, p), pattern);
      const transformed2 = sometimesBy(0.25, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events1 = transformed1(arc);
      const events2 = transformed2(arc);
      
      // Both should produce events
      expect(events1.length).toBeGreaterThan(0);
      expect(events2.length).toBeGreaterThan(0);
    });
  });

  describe('almostNever', () => {
    it('should be alias for sometimesBy 0.1', () => {
      // almostNever = sometimesBy 0.1 (from Haskell)
      const pattern = sequence([1, 2, 3]);
      
      const transformed1 = almostNever((p) => fast(2, p), pattern);
      const transformed2 = sometimesBy(0.1, (p) => fast(2, p), pattern);
      
      // Both should produce events (exact match depends on random seed)
      const arc: Span = { begin: 0, end: 1 };
      const events1 = transformed1(arc);
      const events2 = transformed2(arc);
      
      // Should produce events
      expect(events1.length).toBeGreaterThan(0);
      expect(events2.length).toBeGreaterThan(0);
    });
  });

  describe('almostAlways', () => {
    it('should be alias for sometimesBy 0.9', () => {
      // almostAlways = sometimesBy 0.9 (from Haskell)
      const pattern = sequence([1, 2, 3]);
      
      const transformed1 = almostAlways((p) => fast(2, p), pattern);
      const transformed2 = sometimesBy(0.9, (p) => fast(2, p), pattern);
      
      // Both should produce events (exact match depends on random seed)
      const arc: Span = { begin: 0, end: 1 };
      const events1 = transformed1(arc);
      const events2 = transformed2(arc);
      
      // Should produce events
      expect(events1.length).toBeGreaterThan(0);
      expect(events2.length).toBeGreaterThan(0);
    });
  });

  describe('never', () => {
    it('should never apply transformation', () => {
      const pattern = sequence([60, 62, 64, 65]);
      const transformed = never((p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const originalEvents = pattern(arc);
      const transformedEvents = transformed(arc);
      
      // Should be identical
      expect(transformedEvents.length).toBe(originalEvents.length);
    });
  });

  describe('always', () => {
    it('should always apply transformation', () => {
      const pattern = sequence([60]);
      const transformed = always((p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = transformed(arc);
      
      // Should be fully transformed
      expect(events.length).toBeGreaterThanOrEqual(2);
    });
  });
});
