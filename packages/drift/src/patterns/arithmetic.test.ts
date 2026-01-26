/**
 * Tests for pattern arithmetic operations
 */

import { describe, it, expect } from 'vitest';
import { add, subtract, multiply, divide, mod, pow } from './arithmetic';
import { pure, sequence, fromList, fastFromList, listToPat, fromMaybes } from './primitives';

describe('Pattern Arithmetic', () => {
  describe('add', () => {
    it('should add overlapping pattern values', () => {
      const p1 = pure(5);
      const p2 = pure(3);
      const result = add(p1, p2);
      
      const events = result({ begin: 0, end: 1 });
      expect(events).toHaveLength(1);
      expect(events[0].value).toBe(8);
    });

    it('should add arrays element-wise when either side is an array', () => {
      const p1 = pure([1, 2, 3]);
      const p2 = pure(10);
      const result = add(p1, p2);

      const events = result({ begin: 0, end: 1 });
      expect(events).toHaveLength(1);
      expect(events[0].value).toEqual([11, 12, 13]);
    });

    it('should combine structure from both patterns', () => {
      const p1 = sequence([1, 2]);
      const p2 = sequence([10, 20]);
      const result = add(p1, p2);
      
      const events = result({ begin: 0, end: 1 });
      // Should have 4 events from combinations
      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe('subtract', () => {
    it('should subtract overlapping pattern values', () => {
      const p1 = pure(10);
      const p2 = pure(3);
      const result = subtract(p1, p2);
      
      const events = result({ begin: 0, end: 1 });
      expect(events).toHaveLength(1);
      expect(events[0].value).toBe(7);
    });
  });

  describe('multiply', () => {
    it('should multiply overlapping pattern values', () => {
      const p1 = pure(4);
      const p2 = pure(5);
      const result = multiply(p1, p2);
      
      const events = result({ begin: 0, end: 1 });
      expect(events).toHaveLength(1);
      expect(events[0].value).toBe(20);
    });
  });

  describe('divide', () => {
    it('should divide overlapping pattern values', () => {
      const p1 = pure(20);
      const p2 = pure(4);
      const result = divide(p1, p2);
      
      const events = result({ begin: 0, end: 1 });
      expect(events).toHaveLength(1);
      expect(events[0].value).toBe(5);
    });

    it('should skip division by zero', () => {
      const p1 = pure(10);
      const p2 = pure(0);
      const result = divide(p1, p2);
      
      const events = result({ begin: 0, end: 1 });
      expect(events).toHaveLength(0); // No events when dividing by zero
    });
  });

  describe('mod', () => {
    it('should compute modulo of overlapping pattern values', () => {
      const p1 = pure(10);
      const p2 = pure(3);
      const result = mod(p1, p2);
      
      const events = result({ begin: 0, end: 1 });
      expect(events).toHaveLength(1);
      expect(events[0].value).toBe(1);
    });

    it('should skip modulo by zero', () => {
      const p1 = pure(10);
      const p2 = pure(0);
      const result = mod(p1, p2);
      
      const events = result({ begin: 0, end: 1 });
      expect(events).toHaveLength(0);
    });
  });

  describe('pow', () => {
    it('should raise pattern to power', () => {
      const p1 = pure(2);
      const p2 = pure(3);
      const result = pow(p1, p2);
      
      const events = result({ begin: 0, end: 1 });
      expect(events).toHaveLength(1);
      expect(events[0].value).toBe(8); // 2^3 = 8
    });
  });

  describe('fromList', () => {
    it('should create pattern with one value per cycle', () => {
      const pattern = fromList(['a', 'b', 'c']);
      
      // Cycle 0 should have 'a'
      const cycle0 = pattern({ begin: 0, end: 1 });
      expect(cycle0).toHaveLength(1);
      expect(cycle0[0].value).toBe('a');
      
      // Cycle 1 should have 'b'
      const cycle1 = pattern({ begin: 1, end: 2 });
      expect(cycle1).toHaveLength(1);
      expect(cycle1[0].value).toBe('b');
      
      // Cycle 2 should have 'c'
      const cycle2 = pattern({ begin: 2, end: 3 });
      expect(cycle2).toHaveLength(1);
      expect(cycle2[0].value).toBe('c');
    });

    it('should handle empty list', () => {
      const pattern = fromList([]);
      const events = pattern({ begin: 0, end: 1 });
      expect(events).toHaveLength(0);
    });
  });

  describe('fastFromList', () => {
    it('should create pattern with all values in one cycle', () => {
      const pattern = fastFromList([1, 2, 3]);
      
      const events = pattern({ begin: 0, end: 1 });
      expect(events).toHaveLength(3);
      expect(events[0].value).toBe(1);
      expect(events[1].value).toBe(2);
      expect(events[2].value).toBe(3);
    });

    it('should handle empty list', () => {
      const pattern = fastFromList([]);
      const events = pattern({ begin: 0, end: 1 });
      expect(events).toHaveLength(0);
    });
  });

  describe('listToPat', () => {
    it('should be alias for fastFromList', () => {
      const pattern = listToPat(['x', 'y', 'z']);
      
      const events = pattern({ begin: 0, end: 1 });
      expect(events).toHaveLength(3);
      expect(events.map(e => e.value)).toEqual(['x', 'y', 'z']);
    });
  });

  describe('fromMaybes', () => {
    it('should create pattern with gaps for null values', () => {
      const pattern = fromMaybes([1, null, 2, undefined, 3]);
      
      const events = pattern({ begin: 0, end: 1 });
      // fastcat divides cycle into 5 parts, but only 3 have values
      // Each non-null value appears in its time slot
      const values = events.map(e => e.value);
      expect(values).toContain(1);
      expect(values).toContain(2);
      expect(values).toContain(3);
      expect(values).not.toContain(null);
      expect(values).not.toContain(undefined);
    });

    it('should handle all null values', () => {
      const pattern = fromMaybes([null, null, null]);
      const events = pattern({ begin: 0, end: 1 });
      expect(events).toHaveLength(0);
    });

    it('should handle empty list', () => {
      const pattern = fromMaybes([]);
      const events = pattern({ begin: 0, end: 1 });
      expect(events).toHaveLength(0);
    });
  });
});
