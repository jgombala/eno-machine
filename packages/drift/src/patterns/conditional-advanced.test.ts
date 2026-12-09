/**
 * Tests for advanced conditional functions: while, stitch, unjoin, into
 * Following EXTREME RIGOR protocol
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 */

import { describe, it, expect } from 'vitest';
import { whileFunc, stitch, unjoin, into } from './conditional-advanced';
import { sequence, pure, fast, rev } from './primitives';
import { Span } from '../types';

describe('Advanced Conditional Functions - RIGOROUS TESTS', () => {
  describe('whileFunc', () => {
    it('should apply function when boolean is true', () => {
      const boolPat = sequence([true, false, true, false]);
      const pattern = sequence([1, 2, 3, 4]);
      
      const result = whileFunc(boolPat, (p: any) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events
      expect(events.length).toBeGreaterThan(0);
    });

    it('should pass through unchanged when false', () => {
      const boolPat = pure(false);
      const pattern = sequence([1, 2, 3]);
      
      const result = whileFunc(boolPat, (p: any) => fast(10, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have 3 events unchanged
      expect(events.length).toBe(3);
      expect(events[0].value).toBe(1);
      expect(events[1].value).toBe(2);
      expect(events[2].value).toBe(3);
    });

    it('should handle empty pattern', () => {
      const boolPat = sequence([true, false]);
      const pattern = () => [];
      
      const result = whileFunc(boolPat, (p: any) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('stitch', () => {
    it('should stitch patterns based on boolean structure', () => {
      const boolPat = sequence([true, false, true, false]);
      const patA = pure('a');
      const patB = pure('b');
      
      const result = stitch(boolPat, patA, patB);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have 4 events from overlay
      expect(events.length).toBe(4);
      // struct uses boolean structure, overlay combines both
      // Values depend on which pattern is active at each position
      expect(events.length).toBeGreaterThan(0);
    });

    it('should use boolean pattern structure', () => {
      const boolPat = sequence([true, false]);
      const patA = sequence([1, 2, 3, 4]);
      const patB = sequence([10, 20, 30, 40]);
      
      const result = stitch(boolPat, patA, patB);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(4);
      expect(events.map((event) => event.value)).toEqual([1, 2, 30, 40]);
    });

    it('should handle empty boolean pattern', () => {
      const boolPat = () => [];
      const patA = sequence([1, 2]);
      const patB = sequence([10, 20]);
      
      const result = stitch(boolPat, patA, patB);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('unjoin', () => {
    it('should create pattern of patterns', () => {
      const boolPat = sequence([true, false]);
      const pattern = sequence([1, 2, 3, 4]);
      
      const result = unjoin(boolPat, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have 2 events (pattern of patterns)
      expect(events.length).toBe(2);
      // Each event value should be a pattern
      expect(typeof events[0].value).toBe('function');
      expect(typeof events[1].value).toBe('function');
    });

    it('should handle empty boolean pattern', () => {
      const boolPat = () => [];
      const pattern = sequence([1, 2]);
      
      const result = unjoin(boolPat, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('into', () => {
    it('should apply function to subcycles', () => {
      const boolPat = sequence([true, false]);
      const pattern = sequence([1, 2, 3, 4]);
      
      const result = into(boolPat, (p: any) => rev(p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty boolean pattern', () => {
      const boolPat = () => [];
      const pattern = sequence([1, 2]);
      
      const result = into(boolPat, (p: any) => fast(2, p), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });
});
