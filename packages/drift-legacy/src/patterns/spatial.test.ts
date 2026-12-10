/**
 * Tests for spatial/stereo transformations
 */

import { describe, it, expect } from 'vitest';
import { pan, jux, juxBy, juxPrime } from './spatial';
import { sequence, rev, fast } from './primitives';
import { Span, Pattern } from '../types';

describe('Spatial Transformations', () => {
  describe('pan', () => {
    it('should add pan information to events', () => {
      const pattern = sequence([60, 62]);
      const panned = pan(0.75, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = panned(arc);
      
      expect(events).toHaveLength(2);
      expect(events[0].value.value).toBe(60);
      expect(events[0].value.pan).toBe(0.75);
      expect(events[1].value.value).toBe(62);
      expect(events[1].value.pan).toBe(0.75);
    });
  });

  describe('jux', () => {
    it('should create stereo effect with transformation on right', () => {
      const pattern = sequence([60, 62, 64]);
      const juxed = jux((p) => rev(p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = juxed(arc);
      
      // Should have events from both left (original) and right (reversed)
      expect(events.length).toBeGreaterThanOrEqual(6);
      
      // Check that we have events panned left (0) and right (1)
      const leftEvents = events.filter((e) => e.value.pan === 0);
      const rightEvents = events.filter((e) => e.value.pan === 1);
      
      expect(leftEvents.length).toBeGreaterThan(0);
      expect(rightEvents.length).toBeGreaterThan(0);
    });

    it('should keep original pattern on left', () => {
      const pattern = sequence([60, 62]);
      const juxed = jux((p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = juxed(arc);
      
      const leftEvents = events.filter((e) => e.value.pan === 0);
      
      // Left should have original pattern
      expect(leftEvents.length).toBe(2);
      expect(leftEvents[0].value.value).toBe(60);
      expect(leftEvents[1].value.value).toBe(62);
    });
  });

  describe('juxBy', () => {
    it('should create stereo effect with configurable pan amount', () => {
      const pattern = sequence([60]);
      const juxed = juxBy(0.5, (p) => rev(p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = juxed(arc);
      
      // Should have 2 events (left and right)
      expect(events.length).toBe(2);
      
      // With amount 0.5, should be panned at 0.25 and 0.75
      expect(events[0].value.pan).toBe(0.25);
      expect(events[1].value.pan).toBe(0.75);
    });

    it('should center both channels when amount is 0', () => {
      const pattern = sequence([60]);
      const juxed = juxBy(0, (p) => rev(p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = juxed(arc);
      
      // Both should be centered
      events.forEach((e) => {
        expect(e.value.pan).toBe(0.5);
      });
    });
  });

  describe('juxPrime', () => {
    it('should spread multiple transformations across stereo field', () => {
      const pattern = sequence([60]);
      const identity = <T,>(p: Pattern<T>) => p;
      const juxed = juxPrime([identity, rev, (p) => fast(2, p)], pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = juxed(arc);
      
      // Should have events from all three transformations
      expect(events.length).toBeGreaterThanOrEqual(3);
      
      // Check pan positions: 0, 0.5, 1
      const pans = [...new Set(events.map((e) => e.value.pan))].sort();
      expect(pans).toContain(0);
      expect(pans).toContain(0.5);
      expect(pans).toContain(1);
    });

    it('should handle single transformation', () => {
      const pattern = sequence([60]);
      const identity = <T,>(p: Pattern<T>) => p;
      const juxed = juxPrime([identity], pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = juxed(arc);
      
      // Single transformation should be centered
      expect(events.length).toBe(1);
      expect(events[0].value.pan).toBe(0);
    });

    it('should handle empty transforms array', () => {
      const pattern = sequence([60]);
      const juxed = juxPrime([], pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = juxed(arc);
      
      // Should return centered pattern
      expect(events.length).toBe(1);
      expect(events[0].value.pan).toBe(0.5);
    });
  });
});
