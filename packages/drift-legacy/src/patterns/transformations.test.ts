/**
 * Tests for advanced transformations
 */

import { describe, it, expect } from 'vitest';
import { within, withinArc, chunk, compress, zoom } from './transformations';
import { sequence, fast } from './primitives';
import { Span } from '../types';

describe('Advanced Transformations', () => {
  describe('within', () => {
    it('should apply transformation only within time window', () => {
      const pattern = sequence([60, 62, 64, 65]);
      // Apply fast 2 only in second half of cycle (0.5-1.0)
      const transformed = within(0.5, 1.0, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = transformed(arc);
      
      // Should have events from both transformed and untransformed parts
      expect(events.length).toBeGreaterThan(4);
      
      // First half should be normal (2 events)
      const firstHalf = events.filter((e) => e.whole.begin < 0.5);
      expect(firstHalf.length).toBe(2);
      
      // Second half should be fast 2 (4 events)
      const secondHalf = events.filter((e) => e.whole.begin >= 0.5);
      expect(secondHalf.length).toBeGreaterThanOrEqual(4);
    });

    it('should handle full cycle window', () => {
      const pattern = sequence([60]);
      const transformed = within(0, 1, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = transformed(arc);
      
      // Entire pattern should be transformed
      expect(events.length).toBeGreaterThanOrEqual(2);
    });

    it('should handle no overlap', () => {
      const pattern = sequence([60]);
      const transformed = within(0.25, 0.5, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = transformed(arc);
      
      // Should have both transformed and untransformed events
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe('withinArc', () => {
    it('should be equivalent to within with arc', () => {
      const pattern = sequence([60, 62]);
      const arc: Span = { begin: 0.25, end: 0.75 };
      
      const withWithin = within(0.25, 0.75, (p) => fast(2, p), pattern);
      const withWithinArc = withinArc(arc, (p) => fast(2, p), pattern);
      
      const queryArc: Span = { begin: 0, end: 1 };
      const events1 = withWithin(queryArc);
      const events2 = withWithinArc(queryArc);
      
      expect(events1.length).toBe(events2.length);
    });
  });

  describe('chunk', () => {
    it('should divide pattern into chunks', () => {
      const pattern = sequence([60]);
      // Divide into 4 chunks, apply fast 2 to each
      const chunked = chunk(4, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = chunked(arc);
      
      // Each chunk gets fast 2 applied
      expect(events.length).toBeGreaterThanOrEqual(4);
    });

    it('should handle n=1', () => {
      const pattern = sequence([60]);
      const chunked = chunk(1, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = chunked(arc);
      
      // Entire pattern transformed
      expect(events.length).toBeGreaterThanOrEqual(2);
    });

    it('should handle n=0', () => {
      const pattern = sequence([60]);
      const chunked = chunk(0, (p) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = chunked(arc);
      
      // Should be unchanged
      expect(events.length).toBe(1);
    });
  });

  describe('compress', () => {
    it('should compress pattern into window', () => {
      const pattern = sequence([60, 62, 64, 65]);
      // Compress into first quarter of cycle
      const compressed = compress(0, 0.25, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = compressed(arc);
      
      // Should have all 4 events compressed into first quarter
      expect(events.length).toBe(4);
      // First 3 events should be within first quarter
      expect(events[0].whole.begin).toBeCloseTo(0, 2);
      expect(events[1].whole.begin).toBeCloseTo(0.063, 2);
      expect(events[2].whole.begin).toBeCloseTo(0.125, 2);
    });

    it('should compress into middle of cycle', () => {
      const pattern = sequence([60, 62]);
      const compressed = compress(0.25, 0.75, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = compressed(arc);
      
      // Should have both events compressed into middle half
      expect(events.length).toBe(2);
      expect(events[0].whole.begin).toBeCloseTo(0.25, 2);
      expect(events[1].whole.begin).toBeCloseTo(0.5, 2);
    });
  });

  describe('zoom', () => {
    it('should zoom into portion of pattern', () => {
      const pattern = sequence([60, 62, 64, 65]);
      // Zoom into second half
      const zoomed = zoom(0.5, 1.0, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = zoomed(arc);
      
      // Should see events from second half, stretched to full cycle
      expect(events.length).toBeGreaterThanOrEqual(2);
      // Values should be from second half (64, 65)
      const values = events.map(e => e.value);
      expect(values).toContain(64);
      expect(values).toContain(65);
    });

    it('should zoom into first quarter', () => {
      const pattern = sequence([60, 62, 64, 65]);
      const zoomed = zoom(0, 0.25, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = zoomed(arc);
      
      // Should see first event, stretched to full cycle
      expect(events.length).toBeGreaterThanOrEqual(1);
      expect(events[0].value).toBe(60);
    });
  });
});
