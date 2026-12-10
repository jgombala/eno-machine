/**
 * Tests for quantization functions
 */

import { describe, it, expect } from 'vitest';
import { quantise, qfloor, qceiling, qround, rangex } from './quantize';
import { pure, sequence } from './primitives';
import { Span } from '../types';

describe('Quantization Functions', () => {
  describe('quantise', () => {
    it('should quantize values to nearest division', () => {
      const pattern = sequence([0.1, 0.4, 0.6, 0.9]);
      const result = quantise(2, pattern); // n=2 means round to nearest 0.5
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // quantise 2: multiply by 2, round, divide by 2
      // 0.1*2=0.2 round=0 /2=0
      // 0.4*2=0.8 round=1 /2=0.5
      // 0.6*2=1.2 round=1 /2=0.5
      // 0.9*2=1.8 round=2 /2=1
      expect(events.length).toBe(4);
      expect(events[0].value).toBe(0);
      expect(events[1].value).toBe(0.5);
      expect(events[2].value).toBe(0.5);
      expect(events[3].value).toBe(1);
    });
  });

  describe('qfloor', () => {
    it('should quantize using floor', () => {
      const pattern = sequence([0.1, 0.4, 0.6, 0.9]);
      const result = qfloor(2, pattern); // n=2 means floor to nearest 0.5
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // qfloor 2: multiply by 2, floor, divide by 2
      // 0.1*2=0.2 floor=0 /2=0
      // 0.4*2=0.8 floor=0 /2=0
      // 0.6*2=1.2 floor=1 /2=0.5
      // 0.9*2=1.8 floor=1 /2=0.5
      expect(events.length).toBe(4);
      expect(events[0].value).toBe(0);
      expect(events[1].value).toBe(0);
      expect(events[2].value).toBe(0.5);
      expect(events[3].value).toBe(0.5);
    });
  });

  describe('qceiling', () => {
    it('should quantize using ceiling', () => {
      const pattern = sequence([0.1, 0.4, 0.6, 0.9]);
      const result = qceiling(2, pattern); // n=2 means ceil to nearest 0.5
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // qceiling 2: multiply by 2, ceil, divide by 2
      // 0.1*2=0.2 ceil=1 /2=0.5
      // 0.4*2=0.8 ceil=1 /2=0.5
      // 0.6*2=1.2 ceil=2 /2=1
      // 0.9*2=1.8 ceil=2 /2=1
      expect(events.length).toBe(4);
      expect(events[0].value).toBe(0.5);
      expect(events[1].value).toBe(0.5);
      expect(events[2].value).toBe(1);
      expect(events[3].value).toBe(1);
    });
  });

  describe('qround', () => {
    it('should be alias for quantise', () => {
      const pattern = sequence([0.1, 0.4, 0.6, 0.9]);
      const result = qround(2, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(4);
      expect(events[0].value).toBe(0);
      expect(events[1].value).toBe(0.5);
    });
  });

  describe('rangex', () => {
    it('should scale on logarithmic scale', () => {
      const pattern = pure(0.5);
      const result = rangex(20, 2000, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // rangex 20 2000 0.5 should give 200 (halfway on log scale)
      expect(events.length).toBe(1);
      expect(events[0].value).toBeCloseTo(200, 1);
    });
  });
});
