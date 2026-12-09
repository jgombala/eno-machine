/**
 * Tests for mini-notation parser
 */

import { describe, it, expect } from 'vitest';
import { MiniNotationParser } from './parser';
import { Span } from './types';

describe('MiniNotationParser', () => {
  const parser = new MiniNotationParser();

  describe('basic sequences', () => {
    it('should parse simple number sequence', () => {
      const pattern = parser.parse('0 1 2');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
      const values = events.map((e) => e.value);
      expect(values).toContain(0);
      expect(values).toContain(1);
      expect(values).toContain(2);
    });

    it('should handle rests (~)', () => {
      const pattern = parser.parse('0 ~ 2');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      const values = events.map((e) => e.value);
      expect(values).toContain(0);
      expect(values).toContain(2);
      expect(values).not.toContain(null);
    });

    it('should handle negative numbers', () => {
      const pattern = parser.parse('-1 0 1');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      const values = events.map((e) => e.value);
      expect(values).toContain(-1);
      expect(values).toContain(0);
      expect(values).toContain(1);
    });

    it('should handle decimal numbers', () => {
      const pattern = parser.parse('0.5 1.5 2.5');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      const values = events.map((e) => e.value);
      expect(values).toContain(0.5);
      expect(values).toContain(1.5);
      expect(values).toContain(2.5);
    });

    it('should parse word tokens', () => {
      const pattern = parser.parse('bd sn');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);

      const values = events.map((e) => e.value);
      expect(values).toContain('bd');
      expect(values).toContain('sn');
    });

    it('should parse sample index syntax', () => {
      const pattern = parser.parse('sd:<2 3>');
      const arc: Span = { begin: 0, end: 2 };
      const events = pattern(arc);

      const values = events.map((e) => e.value);
      expect(values).toContain('sd:2');
      expect(values).toContain('sd:3');
    });
  });

  describe('subdivision [...]', () => {
    it('should parse subdivision', () => {
      const pattern = parser.parse('[0 1 2]');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThanOrEqual(3);
      const values = events.map((e) => e.value);
      expect(values).toContain(0);
      expect(values).toContain(1);
      expect(values).toContain(2);
    });

    it('should handle mixed subdivision and sequence', () => {
      const pattern = parser.parse('0 [1 2]');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      const values = events.map((e) => e.value);
      expect(values).toContain(0);
      expect(values).toContain(1);
      expect(values).toContain(2);
    });
  });

  describe('alternation <...>', () => {
    it('should parse alternation', () => {
      const pattern = parser.parse('<0 1>');
      const arc: Span = { begin: 0, end: 2 };
      const events = pattern(arc);
      
      // Should alternate: 0 in cycle 0, 1 in cycle 1
      const cycle0 = events.filter((e) => e.whole.begin >= 0 && e.whole.begin < 1);
      const cycle1 = events.filter((e) => e.whole.begin >= 1 && e.whole.begin < 2);
      
      expect(cycle0.some((e) => e.value === 0)).toBe(true);
      expect(cycle1.some((e) => e.value === 1)).toBe(true);
    });

    it('should honor replication weight inside slowcat', () => {
      const pattern = parser.parse('<0!3 1*2>');
      const arc: Span = { begin: 0, end: 2 };
      const events = pattern(arc);
      const spans = events.map((e) => [e.value, e.whole.begin, e.whole.end]);

      expect(spans).toEqual([
        [0, 0, 0.25],
        [0, 0.25, 0.5],
        [0, 0.5, 0.75],
        [1, 0.75, 0.875],
        [1, 0.875, 1],
        [0, 1, 1.25],
        [0, 1.25, 1.5],
        [0, 1.5, 1.75],
        [1, 1.75, 1.875],
        [1, 1.875, 2],
      ]);
    });
  });

  describe('repetition (*)', () => {
    it('should parse repetition modifier', () => {
      const pattern = parser.parse('0*2');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // 0*2 means play 0 twice as fast (2 times in one cycle)
      const zeros = events.filter((e) => e.value === 0);
      expect(zeros.length).toBeGreaterThanOrEqual(2);
    });

    it('should handle fractional repetition', () => {
      const pattern = parser.parse('0*0.5');
      const arc: Span = { begin: 0, end: 2 };
      const events = pattern(arc);
      
      // 0*0.5 means play 0 half as fast (once every 2 cycles)
      expect(events.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('division (/)', () => {
    it('should parse division modifier', () => {
      const pattern = parser.parse('0/2');
      const arc: Span = { begin: 0, end: 2 };
      const events = pattern(arc);
      
      // 0/2 means slow down by 2 (takes 2 cycles)
      expect(events.length).toBeGreaterThanOrEqual(1);
    });

    it('should stretch slowcat groups evenly across the divisor', () => {
      const pattern = parser.parse('<0 1>/4');
      const arc: Span = { begin: 0, end: 8 };
      const events = pattern(arc);
      const spans = events.map((e) => [e.value, e.whole.begin, e.whole.end]);

      expect(spans).toEqual([
        [0, 0, 2],
        [1, 2, 4],
        [0, 4, 6],
        [1, 6, 8],
      ]);
    });
  });

  describe('replication (!)', () => {
    it('should parse replication modifier', () => {
      const pattern = parser.parse('0!3');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // 0!3 means replicate 0 three times
      const zeros = events.filter((e) => e.value === 0);
      expect(zeros.length).toBeGreaterThanOrEqual(3);
    });

    it('should handle replication without number (default 2)', () => {
      const pattern = parser.parse('0!');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      const zeros = events.filter((e) => e.value === 0);
      expect(zeros.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('elongation (@)', () => {
    it('should elongate element duration within a sequence', () => {
      const pattern = parser.parse('0@2 1');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);

      const zero = events.find((e) => e.value === 0);
      const one = events.find((e) => e.value === 1);

      expect(zero).toBeDefined();
      expect(one).toBeDefined();
      expect((zero?.whole.end ?? 0) - (zero?.whole.begin ?? 0)).toBeCloseTo(2 / 3, 4);
      expect(one?.whole.begin ?? 0).toBeCloseTo(2 / 3, 4);
    });

    it('should allow elongation on rests', () => {
      const pattern = parser.parse('~@3 x');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);

      const xEvent = events.find((e) => e.value === 'x');
      expect(xEvent).toBeDefined();
      expect(xEvent?.whole.begin ?? 0).toBeGreaterThan(0.7);
    });
  });

  describe('stack (,)', () => {
    it('should parse stack operator', () => {
      const pattern = parser.parse('0, 1');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have both 0 and 1 playing simultaneously
      const values = events.map((e) => e.value);
      expect(values).toContain(0);
      expect(values).toContain(1);
    });

    it('should handle multiple stacked patterns', () => {
      const pattern = parser.parse('0, 1, 2');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      const values = events.map((e) => e.value);
      expect(values).toContain(0);
      expect(values).toContain(1);
      expect(values).toContain(2);
    });

    it('should allow stacks inside groups', () => {
      const pattern = parser.parse('[rim, sd]');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);

      const values = events.map((e) => e.value);
      expect(values).toContain('rim');
      expect(values).toContain('sd');
    });
  });

  describe('complex patterns', () => {
    it('should handle nested subdivision', () => {
      const pattern = parser.parse('[0 [1 2]]');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      const values = events.map((e) => e.value);
      expect(values).toContain(0);
      expect(values).toContain(1);
      expect(values).toContain(2);
    });

    it('should handle alternation with subdivision', () => {
      const pattern = parser.parse('<[0 1] 2>');
      const arc: Span = { begin: 0, end: 2 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle multiple modifiers', () => {
      const pattern = parser.parse('0*2/2');
      const arc: Span = { begin: 0, end: 2 };
      const events = pattern(arc);
      
      // *2/2 should cancel out
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle stack with modifiers', () => {
      const pattern = parser.parse('0*2, 1/2');
      const arc: Span = { begin: 0, end: 2 };
      const events = pattern(arc);
      
      const values = events.map((e) => e.value);
      expect(values).toContain(0);
      expect(values).toContain(1);
    });

    it('should handle euclidean modifier', () => {
      const pattern = parser.parse('0(3,8)');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);

      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle euclidean modifier with pattern pulses', () => {
      const pattern = parser.parse('0(<3 5>,8)');
      const arc: Span = { begin: 0, end: 2 };
      const events = pattern(arc);

      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle pattern speed factors', () => {
      const pattern = parser.parse('0*<1 2>');
      const arc: Span = { begin: 0, end: 2 };
      const events = pattern(arc);

      expect(events.length).toBeGreaterThan(0);
    });
  });

  describe('edge cases', () => {
    it('should handle empty string', () => {
      const pattern = parser.parse('');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should handle only rests', () => {
      const pattern = parser.parse('~ ~ ~');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should treat invalid tokens as rests', () => {
      const pattern = parser.parse('0 $ 2');
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      const values = events.map((e) => e.value);
      expect(values).toContain(0);
      expect(values).toContain(2);
    });
  });
});
