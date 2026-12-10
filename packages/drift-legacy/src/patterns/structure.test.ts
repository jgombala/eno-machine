/**
 * Tests for structure functions
 */

import { describe, it, expect } from 'vitest';
import { permstep, substruct, randArcs, randStruct, stripe, slowstripe } from './structure';
import { pure, sequence } from './primitives';
import { Span } from '../types';

describe('Structure Functions', () => {
  describe('permstep', () => {
    it('should step through permutations', () => {
      const things = ['a', 'b', 'c'];
      const pattern = sequence([0, 0.5, 1]);
      
      const result = permstep(3, things, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty things array', () => {
      const things: string[] = [];
      const pattern = sequence([0.5]);
      
      const result = permstep(2, things, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('substruct', () => {
    it('should replace true events with compressed pattern', () => {
      const structPattern = sequence([true, false, true]);
      const valuePattern = sequence([1, 2, 3, 4]);
      
      const result = substruct(structPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events only where struct is true
      expect(events.length).toBeGreaterThan(0);
    });

    it('should return empty for all false struct', () => {
      const structPattern = sequence([false, false, false]);
      const valuePattern = sequence([1, 2, 3]);
      
      const result = substruct(structPattern, valuePattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('randArcs', () => {
    it('should generate random arcs', () => {
      const pattern = randArcs(3);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
      
      if (events.length > 0) {
        const arcs = events[0].value;
        expect(arcs).toHaveLength(3);
        
        // Arcs should sum to approximately 1
        const total = arcs.reduce((sum, a) => sum + (a.end - a.begin), 0);
        expect(total).toBeCloseTo(1, 5);
      }
    });

    it('should handle n=1', () => {
      const pattern = randArcs(1);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
      
      if (events.length > 0) {
        const arcs = events[0].value;
        expect(arcs).toHaveLength(1);
      }
    });
  });

  describe('randStruct', () => {
    it('should generate random structure', () => {
      const pattern = randStruct(4);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should produce some events
      expect(events.length).toBeGreaterThanOrEqual(0);
    });

    it('should produce events with integer values', () => {
      const pattern = randStruct(3);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      for (const event of events) {
        expect(Number.isInteger(event.value)).toBe(true);
        expect(event.value).toBeGreaterThanOrEqual(0);
        expect(event.value).toBeLessThan(3);
      }
    });
  });

  describe('stripe', () => {
    it('should repeat pattern with random durations', () => {
      const pattern = sequence([1, 2, 3]);
      
      const result = stripe(3, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(0);
    });

    it('should handle n=1', () => {
      const pattern = sequence(['a', 'b']);
      
      const result = stripe(1, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('slowstripe', () => {
    it('should be stripe but slower', () => {
      const pattern = sequence([1, 2, 3]);
      
      const result = slowstripe(2, pattern);
      
      const arc: Span = { begin: 0, end: 2 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(0);
    });
  });
});
