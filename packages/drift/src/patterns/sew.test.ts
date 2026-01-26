/**
 * Tests for sew function
 * Following EXTREME RIGOR protocol
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2223)
 */

import { describe, it, expect } from 'vitest';
import { sew } from './sew';
import { sequence, pure } from './primitives';
import { Span } from '../types';

describe('sew - RIGOROUS TESTS', () => {
  it('should switch between patterns based on boolean pattern', () => {
    const boolPat = sequence([true, false, true, false]);
    const patA = pure('a');
    const patB = pure('b');
    
    const result = sew(boolPat, patA, patB);
    
    const arc: Span = { begin: 0, end: 1 };
    const events = result(arc);
    
    // Should have 4 events
    expect(events.length).toBe(4);
    // Should alternate a, b, a, b
    expect(events[0].value).toBe('a');
    expect(events[1].value).toBe('b');
    expect(events[2].value).toBe('a');
    expect(events[3].value).toBe('b');
  });

  it('should preserve event timespans from source patterns', () => {
    const boolPat = sequence([true, false]);
    const patA = sequence([1, 2]);
    const patB = sequence([10, 20]);
    
    const result = sew(boolPat, patA, patB);
    
    const arc: Span = { begin: 0, end: 1 };
    const events = result(arc);
    
    // Should have events
    expect(events.length).toBeGreaterThan(0);
    
    // First half should be from patA
    const firstHalf = events.filter((e: any) => e.whole.begin < 0.5);
    firstHalf.forEach((e: any) => {
      expect([1, 2]).toContain(e.value);
    });
    
    // Second half should be from patB
    const secondHalf = events.filter((e: any) => e.whole.begin >= 0.5);
    secondHalf.forEach((e: any) => {
      expect([10, 20]).toContain(e.value);
    });
  });

  it('should handle all true boolean pattern', () => {
    const boolPat = pure(true);
    const patA = sequence([1, 2, 3]);
    const patB = sequence([10, 20, 30]);
    
    const result = sew(boolPat, patA, patB);
    
    const arc: Span = { begin: 0, end: 1 };
    const events = result(arc);
    
    // Should only have events from patA
    expect(events.length).toBe(3);
    events.forEach((e: any) => {
      expect([1, 2, 3]).toContain(e.value);
    });
  });

  it('should handle all false boolean pattern', () => {
    const boolPat = pure(false);
    const patA = sequence([1, 2, 3]);
    const patB = sequence([10, 20, 30]);
    
    const result = sew(boolPat, patA, patB);
    
    const arc: Span = { begin: 0, end: 1 };
    const events = result(arc);
    
    // Should only have events from patB
    expect(events.length).toBe(3);
    events.forEach((e: any) => {
      expect([10, 20, 30]).toContain(e.value);
    });
  });

  it('should handle empty boolean pattern', () => {
    const boolPat = () => [];
    const patA = sequence([1, 2]);
    const patB = sequence([10, 20]);
    
    const result = sew(boolPat, patA, patB);
    
    const arc: Span = { begin: 0, end: 1 };
    const events = result(arc);
    
    expect(events).toHaveLength(0);
  });

  it('should handle empty source patterns', () => {
    const boolPat = sequence([true, false]);
    const patA = () => [];
    const patB = () => [];
    
    const result = sew(boolPat, patA, patB);
    
    const arc: Span = { begin: 0, end: 1 };
    const events = result(arc);
    
    expect(events).toHaveLength(0);
  });

  it('should intersect boolean event parts with source event parts', () => {
    const boolPat = sequence([true, false]);
    const patA = pure('a');
    const patB = pure('b');
    
    const result = sew(boolPat, patA, patB);
    
    const arc: Span = { begin: 0, end: 1 };
    const events = result(arc);
    
    expect(events.length).toBe(2);
    
    // First event should be in first half
    expect(events[0].part.begin).toBe(0);
    expect(events[0].part.end).toBe(0.5);
    expect(events[0].value).toBe('a');
    
    // Second event should be in second half
    expect(events[1].part.begin).toBe(0.5);
    expect(events[1].part.end).toBe(1);
    expect(events[1].value).toBe('b');
  });
});
