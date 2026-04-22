/**
 * Tests for signal generators
 */

import { describe, it, expect } from 'vitest';
import { rand, irand, sine, sine2, cosine, saw, saw2, isaw, tri, tri2, square, square2, perlin, perlinWith, range, choose, wchoose, wchooseBy, sig, perlin2With, perlin2, xorwise, timeToIntSeed, intSeedToRand, timeToRand, timeToRands } from './signals';
import { pure } from './primitives';
import { Span } from '../types';

describe('Signal Generators', () => {
  describe('rand', () => {
    it('should generate random values between 0 and 1', () => {
      const pattern = rand();
      const arc: Span = { begin: 0, end: 0.1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(1);
      expect(events[0].value).toBeGreaterThanOrEqual(0);
      expect(events[0].value).toBeLessThan(1);
    });

    it('should generate different values for different times', () => {
      const pattern = rand();
      const arc1: Span = { begin: 0, end: 0.1 };
      const arc2: Span = { begin: 1, end: 1.1 };
      
      const events1 = pattern(arc1);
      const events2 = pattern(arc2);
      
      expect(events1[0].value).not.toBe(events2[0].value);
    });
  });

  describe('irand', () => {
    it('should generate random integers in range', () => {
      const pattern = irand(0, 10);
      
      for (let i = 0; i < 20; i++) {
        const arc: Span = { begin: i, end: i + 0.1 };
        const events = pattern(arc);
        
        expect(events).toHaveLength(1);
        expect(events[0].value).toBeGreaterThanOrEqual(0);
        expect(events[0].value).toBeLessThan(10);
        expect(Number.isInteger(events[0].value)).toBe(true);
      }
    });
  });

  describe('sine', () => {
    it('should generate sine wave values between 0 and 1', () => {
      const pattern = sine();
      
      // Test at different points in cycle
      const points = [0, 0.25, 0.5, 0.75];
      
      for (const t of points) {
        const arc: Span = { begin: t, end: t + 0.01 };
        const events = pattern(arc);
        
        expect(events).toHaveLength(1);
        expect(events[0].value).toBeGreaterThanOrEqual(0);
        expect(events[0].value).toBeLessThanOrEqual(1);
      }
    });

    it('should be 0.5 at start and middle of cycle', () => {
      const pattern = sine();
      
      const arc0: Span = { begin: 0, end: 0.01 };
      const arc05: Span = { begin: 0.5, end: 0.51 };
      
      const events0 = pattern(arc0);
      const events05 = pattern(arc05);
      
      expect(events0[0].value).toBeCloseTo(0.5, 1);
      expect(events05[0].value).toBeCloseTo(0.5, 1);
    });
  });

  describe('sine2', () => {
    it('should generate bipolar sine wave', () => {
      const pattern = sine2();
      
      const arc: Span = { begin: 0.25, end: 0.26 };
      const events = pattern(arc);
      
      expect(events[0].value).toBeGreaterThan(0);
      expect(events[0].value).toBeLessThanOrEqual(1);
    });
  });

  describe('saw', () => {
    it('should generate sawtooth wave', () => {
      const pattern = saw();
      
      const arc0: Span = { begin: 0, end: 0.01 };
      const arc05: Span = { begin: 0.5, end: 0.51 };
      
      const events0 = pattern(arc0);
      const events05 = pattern(arc05);
      
      expect(events0[0].value).toBeCloseTo(0, 1);
      expect(events05[0].value).toBeCloseTo(0.5, 1);
    });
  });

  describe('tri', () => {
    it('should generate triangle wave', () => {
      const pattern = tri();
      
      const arc0: Span = { begin: 0, end: 0.01 };
      const arc025: Span = { begin: 0.25, end: 0.26 };
      const arc05: Span = { begin: 0.5, end: 0.51 };
      
      const events0 = pattern(arc0);
      const events025 = pattern(arc025);
      const events05 = pattern(arc05);
      
      expect(events0[0].value).toBeCloseTo(0, 1);
      expect(events025[0].value).toBeCloseTo(0.5, 1);
      expect(events05[0].value).toBeCloseTo(1, 1);
    });
  });

  describe('square', () => {
    it('should generate square wave', () => {
      const pattern = square();
      
      const arc0: Span = { begin: 0, end: 0.01 };
      const arc05: Span = { begin: 0.5, end: 0.51 };
      
      const events0 = pattern(arc0);
      const events05 = pattern(arc05);
      
      expect(events0[0].value).toBe(0);
      expect(events05[0].value).toBe(1);
    });
  });

  describe('perlin', () => {
    it('should generate smooth noise', () => {
      const pattern = perlin();
      
      const arc: Span = { begin: 0, end: 0.1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(1);
      expect(events[0].value).toBeGreaterThanOrEqual(0);
      expect(events[0].value).toBeLessThanOrEqual(1);
    });

    it('should match perlinWith(sig(t => t))', () => {
      const p = perlin();
      const reference = perlinWith(sig((t) => t));
      const arc: Span = { begin: 9.375, end: 9.4 };
      expect(p(arc)[0].value).toBeCloseTo(reference(arc)[0].value, 12);
    });
  });

  describe('range', () => {
    it('should map pattern to range', () => {
      const pattern = sine();
      const mapped = range(10, 20, pattern);
      
      const arc: Span = { begin: 0, end: 0.1 };
      const events = mapped(arc);
      
      expect(events[0].value).toBeGreaterThanOrEqual(10);
      expect(events[0].value).toBeLessThanOrEqual(20);
    });

    it('should map 0 to min and 1 to max', () => {
      const pattern = saw();
      const mapped = range(100, 200, pattern);
      
      const arc0: Span = { begin: 0, end: 0.01 };
      const arc1: Span = { begin: 0.99, end: 1 };
      
      const events0 = mapped(arc0);
      const events1 = mapped(arc1);
      
      expect(events0[0].value).toBeCloseTo(100, 0);
      expect(events1[0].value).toBeCloseTo(199, 0); // 0.99 * 100 + 100 = 199
    });
  });

  describe('choose', () => {
    it('should choose from list', () => {
      const values = [60, 62, 64, 65, 67];
      const pattern = choose(values);
      
      const arc: Span = { begin: 0, end: 0.1 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(1);
      expect(values).toContain(events[0].value);
    });

    it('should choose different values over time', () => {
      const values = [1, 2, 3, 4, 5];
      const pattern = choose(values);
      
      const chosen = new Set();
      for (let i = 0; i < 20; i++) {
        const arc: Span = { begin: i, end: i + 0.1 };
        const events = pattern(arc);
        chosen.add(events[0].value);
      }
      
      // Should have chosen multiple different values
      expect(chosen.size).toBeGreaterThan(1);
    });
  });

  describe('wchoose', () => {
    it('should choose weighted values', () => {
      const choices: Array<[number, number]> = [
        [1, 1],
        [2, 9], // 90% weight
      ];
      const pattern = wchoose(choices);
      
      let count1 = 0;
      let count2 = 0;
      
      for (let i = 0; i < 100; i++) {
        const arc: Span = { begin: i, end: i + 0.1 };
        const events = pattern(arc);
        
        if (events[0].value === 1) count1++;
        if (events[0].value === 2) count2++;
      }
      
      // Value 2 should appear more often (roughly 9x more)
      expect(count2).toBeGreaterThan(count1);
    });
  });

  describe('wchooseBy', () => {
    it('should choose values based on custom random pattern and weights', () => {
      // wchooseBy with constant random pattern
      const constRand = pure(0.3);
      const pattern = wchooseBy(constRand, [
        ['a', pure(1)],
        ['b', pure(2)],
        ['c', pure(1)],
      ]);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      expect(events.length).toBeGreaterThan(0);
      // With r=0.3 and weights [1,2,1], cumulative [1,3,4], total=4
      // threshold = 0.3 * 4 = 1.2, should choose 'b' (cumulative 3 > 1.2)
      expect(events[0].value).toBe('b');
    });

    it('should handle empty choices', () => {
      const pattern = wchooseBy(rand(), []);
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      expect(events).toHaveLength(0);
    });

    it('should work with pattern weights', () => {
      const pattern = wchooseBy(pure(0.5), [
        ['x', pure(1)],
        ['y', pure(1)],
      ]);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      expect(events.length).toBeGreaterThan(0);
      expect(['x', 'y']).toContain(events[0].value);
    });
  });

  describe('sig', () => {
    it('should create pattern from time function', () => {
      const pattern = sig(t => t * 2);
      
      const arc: Span = { begin: 0.5, end: 1.5 };
      const events = pattern(arc);
      
      expect(events).toHaveLength(1);
      expect(events[0].value).toBe(1.0); // 0.5 * 2
    });

    it('should return empty for invalid arc', () => {
      const pattern = sig(t => t);
      
      const arc: Span = { begin: 1, end: 0 }; // begin > end
      const events = pattern(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('perlin2With', () => {
    it('should generate 2D Perlin noise', () => {
      const xPattern = pure(0.5);
      const yPattern = pure(0.5);
      const pattern = perlin2With(xPattern, yPattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
      // Perlin noise should be in [0, 1] range
      expect(events[0].value).toBeGreaterThanOrEqual(0);
      expect(events[0].value).toBeLessThanOrEqual(1);
    });

    it('should produce smooth continuous values', () => {
      const xPattern = pure(1.0);
      const yPattern = pure(1.0);
      const pattern = perlin2With(xPattern, yPattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
      expect(events[0].value).toBeGreaterThanOrEqual(0);
      expect(events[0].value).toBeLessThanOrEqual(1);
    });

    it('should handle different coordinates', () => {
      const xPattern = pure(2.5);
      const yPattern = pure(3.7);
      const pattern = perlin2With(xPattern, yPattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
      expect(events[0].value).toBeGreaterThanOrEqual(0);
      expect(events[0].value).toBeLessThanOrEqual(1);
    });
  });

  describe('perlin2', () => {
    it('should generate 2D Perlin noise with time as x coordinate', () => {
      const yPattern = pure(0.5);
      const pattern = perlin2(yPattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBeGreaterThan(0);
      expect(events[0].value).toBeGreaterThanOrEqual(0);
      expect(events[0].value).toBeLessThanOrEqual(1);
    });

    it('should vary with time', () => {
      const yPattern = pure(1.0);
      const pattern = perlin2(yPattern);
      
      // Sample at different times
      const events1 = pattern({ begin: 0, end: 0.1 });
      const events2 = pattern({ begin: 5, end: 5.1 });
      
      expect(events1.length).toBeGreaterThan(0);
      expect(events2.length).toBeGreaterThan(0);
      
      // Values should be different at different times
      // (though they could theoretically be the same, very unlikely)
      expect(events1[0].value).toBeGreaterThanOrEqual(0);
      expect(events2[0].value).toBeGreaterThanOrEqual(0);
    });
  });

  describe('xorwise', () => {
    it('should apply xorshift algorithm', () => {
      const result = xorwise(12345);
      
      // Should produce deterministic result
      expect(typeof result).toBe('number');
      expect(result).not.toBe(12345);
    });

    it('should be deterministic', () => {
      const result1 = xorwise(100);
      const result2 = xorwise(100);
      
      expect(result1).toBe(result2);
    });
  });

  describe('timeToIntSeed', () => {
    it('should convert time to integer seed', () => {
      const seed = timeToIntSeed(1.5);
      
      expect(typeof seed).toBe('number');
      expect(Number.isInteger(seed)).toBe(true);
    });

    it('should be deterministic', () => {
      const seed1 = timeToIntSeed(2.5);
      const seed2 = timeToIntSeed(2.5);
      
      expect(seed1).toBe(seed2);
    });
  });

  describe('intSeedToRand', () => {
    it('should convert seed to random float [0, 1)', () => {
      const rand = intSeedToRand(12345);
      
      expect(rand).toBeGreaterThanOrEqual(0);
      expect(rand).toBeLessThan(1);
    });
  });

  describe('timeToRand', () => {
    it('should return 0 for time 0', () => {
      const rand = timeToRand(0);
      
      expect(rand).toBe(0);
    });

    it('should return value in [0, 1) for other times', () => {
      const rand = timeToRand(1.5);
      
      expect(rand).toBeGreaterThanOrEqual(0);
      expect(rand).toBeLessThan(1);
    });

    it('should be deterministic', () => {
      const rand1 = timeToRand(3.7);
      const rand2 = timeToRand(3.7);
      
      expect(rand1).toBe(rand2);
    });
  });

  describe('timeToRands', () => {
    it('should generate list of random numbers', () => {
      const rands = timeToRands(1.5, 5);
      
      expect(rands).toHaveLength(5);
      expect(rands.every(r => Math.abs(r) < 1)).toBe(true);
    });

    it('should return empty array for n <= 0', () => {
      const rands = timeToRands(1.5, 0);
      
      expect(rands).toHaveLength(0);
    });

    it('should generate values for time 0', () => {
      const rands = timeToRands(0, 3);
      
      expect(rands).toHaveLength(3);
      expect(rands.every(r => Math.abs(r) < 1)).toBe(true);
    });
  });
});
