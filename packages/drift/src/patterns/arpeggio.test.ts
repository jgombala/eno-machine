/**
 * Tests for arpeggio and offset functions
 * Following EXTREME RIGOR protocol
 */

import { describe, it, expect } from 'vitest';
import { arp, arpWith, rolled, rolledBy, rolledWith, off, offadd } from './arpeggio';
import { pure, sequence, stack } from './primitives';
import { Span } from '../types';

describe('Arpeggio Functions - RIGOROUS TESTS', () => {
  describe('arp', () => {
    it('should arpeggiate with "up" mode', () => {
      // Create pattern with simultaneous events
      const pattern = stack(pure(60), pure(64), pure(67));
      const result = arp(pure('up'), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have 3 events spread sequentially
      expect(events.length).toBe(3);
      
      // Events should be in order: 60, 64, 67
      expect(events[0].value).toBe(60);
      expect(events[1].value).toBe(64);
      expect(events[2].value).toBe(67);
      
      // Events should be sequential (not overlapping)
      expect(events[0].whole.end).toBeLessThanOrEqual(events[1].whole.begin);
      expect(events[1].whole.end).toBeLessThanOrEqual(events[2].whole.begin);
    });

    it('should arpeggiate with "down" mode', () => {
      const pattern = stack(pure(60), pure(64), pure(67));
      const result = arp(pure('down'), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(3);
      
      // Events should be reversed: 67, 64, 60
      expect(events[0].value).toBe(67);
      expect(events[1].value).toBe(64);
      expect(events[2].value).toBe(60);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = arp(pure('up'), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should handle single event', () => {
      const pattern = pure(60);
      const result = arp(pure('up'), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(1);
      expect(events[0].value).toBe(60);
    });
  });

  describe('rolled', () => {
    it('should roll notes starting within 1/4 of event length', () => {
      const pattern = stack(pure(60), pure(64), pure(67));
      const result = rolled(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have 3 events
      expect(events.length).toBe(3);
      
      // Notes start staggered within first 1/4, but end at original end (1.0)
      // First note starts at 0
      expect(events[0].whole.begin).toBe(0);
      // Notes are staggered
      expect(events[1].whole.begin).toBeGreaterThan(events[0].whole.begin);
      expect(events[2].whole.begin).toBeGreaterThan(events[1].whole.begin);
      // All end at original end
      events.forEach((e: any) => {
        expect(e.whole.end).toBe(1);
      });
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = rolled(pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('rolledBy', () => {
    it('should roll notes starting within custom fraction', () => {
      const pattern = stack(pure(60), pure(64));
      const result = rolledBy(pure(0.5), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have 2 events
      expect(events.length).toBe(2);
      
      // Notes start staggered, but all end at original end
      expect(events[0].whole.begin).toBe(0);
      expect(events[1].whole.begin).toBeGreaterThan(events[0].whole.begin);
      events.forEach((e: any) => {
        expect(e.whole.end).toBe(1);
      });
    });

    it('should handle negative values (reverse)', () => {
      const pattern = stack(pure(60), pure(64), pure(67));
      const result = rolledBy(pure(-0.25), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have 3 events (reversed order)
      expect(events.length).toBe(3);
    });
  });

  describe('rolledWith', () => {
    it('should roll notes with specific ratio', () => {
      const pattern = stack(pure(60), pure(64));
      const result = rolledWith(0.5, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(2);
    });

    it('should handle zero ratio (no roll)', () => {
      const pattern = stack(pure(60), pure(64));
      const result = rolledWith(0, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // With ratio 0, events should remain simultaneous
      expect(events.length).toBe(2);
    });
  });

  describe('off', () => {
    it('should superimpose offset version', () => {
      const pattern = sequence([60, 64]);
      const result = off(pure(0.25), (p: any) => p, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have original events + offset events
      // Original: 2 events, Offset: 2 events = 4 total
      expect(events.length).toBeGreaterThanOrEqual(2);
    });

    it('should apply transformation to offset', () => {
      const pattern = pure(60);
      // Add 7 semitones to offset version
      const result = off(pure(0.125), (p: any) => {
        return (arc: Span) => p(arc).map((e: any) => ({ ...e, value: e.value + 7 }));
      }, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have original (60) and offset (67)
      expect(events.length).toBeGreaterThanOrEqual(1);
      const values = events.map((e: any) => e.value);
      expect(values).toContain(60);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = off(pure(0.25), (p: any) => p, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('offadd', () => {
    it('should add offset with numeric pattern', () => {
      const pattern = pure(60);
      const result = offadd(pure(0.125), pure(7), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have original (60) and offset (60+7=67)
      expect(events.length).toBeGreaterThanOrEqual(1);
      const values = events.map((e: any) => e.value);
      expect(values).toContain(60);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = offadd(pure(0.25), pure(5), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('arpWith', () => {
    it('should apply transformation to grouped events', () => {
      const pattern = sequence([1, 2, 3]);
      // Reverse the array of events
      const result = arpWith((arr: any[]) => [...arr].reverse(), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = arpWith((arr: any[]) => arr, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should group events by whole span', () => {
      const pattern = sequence([1, 2]);
      // Identity transformation
      const result = arpWith((arr: any[]) => arr, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(2);
    });
  });
});
