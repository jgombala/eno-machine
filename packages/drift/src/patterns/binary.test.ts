/**
 * Tests for binary/ascii pattern functions
 */

import { describe, it, expect } from 'vitest';
import { binary, binaryN, ascii, necklace } from './binary';
import { pure, sequence } from './primitives';
import { Span } from '../types';

describe('Binary/ASCII Pattern Functions', () => {
  describe('binary', () => {
    it('should convert number to 8-bit binary pattern', () => {
      // 5 in binary (8 bits) = 00000101
      const pattern = binary(pure(5));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 8 boolean events
      expect(events.length).toBe(8);
      
      // Check binary representation: 00000101
      expect(events[0].value).toBe(false); // bit 7
      expect(events[1].value).toBe(false); // bit 6
      expect(events[2].value).toBe(false); // bit 5
      expect(events[3].value).toBe(false); // bit 4
      expect(events[4].value).toBe(false); // bit 3
      expect(events[5].value).toBe(true);  // bit 2
      expect(events[6].value).toBe(false); // bit 1
      expect(events[7].value).toBe(true);  // bit 0
    });

    it('should handle 255 (all bits set)', () => {
      const pattern = binary(pure(255));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBe(8);
      // All should be true
      events.forEach(e => expect(e.value).toBe(true));
    });

    it('should handle 0 (no bits set)', () => {
      const pattern = binary(pure(0));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBe(8);
      // All should be false
      events.forEach(e => expect(e.value).toBe(false));
    });

    it('should work with pattern of numbers', () => {
      const pattern = binary(sequence([1, 2]));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 16 events (8 bits × 2 numbers)
      expect(events.length).toBe(16);
    });
  });

  describe('binaryN', () => {
    it('should convert number to custom-bit binary pattern', () => {
      // 5 in binary (4 bits) = 0101
      const pattern = binaryN(pure(4), pure(5));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 4 boolean events
      expect(events.length).toBe(4);
      
      // Check binary representation: 0101
      expect(events[0].value).toBe(false); // bit 3
      expect(events[1].value).toBe(true);  // bit 2
      expect(events[2].value).toBe(false); // bit 1
      expect(events[3].value).toBe(true);  // bit 0
    });

    it('should handle 1 bit', () => {
      const pattern = binaryN(pure(1), pure(1));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBe(1);
      expect(events[0].value).toBe(true);
    });

    it('should handle 16 bits', () => {
      const pattern = binaryN(pure(16), pure(255));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBe(16);
      // First 8 should be false (leading zeros)
      for (let i = 0; i < 8; i++) {
        expect(events[i].value).toBe(false);
      }
      // Last 8 should be true
      for (let i = 8; i < 16; i++) {
        expect(events[i].value).toBe(true);
      }
    });
  });

  describe('ascii', () => {
    it('should convert single character to binary', () => {
      // 'A' = 65 = 01000001
      const pattern = ascii(pure('A'));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 8 boolean events
      expect(events.length).toBe(8);
      
      // Check binary representation of 'A' (65): 01000001
      expect(events[0].value).toBe(false); // bit 7
      expect(events[1].value).toBe(true);  // bit 6
      expect(events[2].value).toBe(false); // bit 5
      expect(events[3].value).toBe(false); // bit 4
      expect(events[4].value).toBe(false); // bit 3
      expect(events[5].value).toBe(false); // bit 2
      expect(events[6].value).toBe(false); // bit 1
      expect(events[7].value).toBe(true);  // bit 0
    });

    it('should convert multi-character string', () => {
      const pattern = ascii(pure('AB'));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 16 boolean events (8 bits × 2 chars)
      expect(events.length).toBe(16);
    });

    it('should handle empty string', () => {
      const pattern = ascii(pure(''));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBe(0);
    });

    it('should work with pattern of strings', () => {
      const pattern = ascii(sequence(['A', 'B']));
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 16 events (8 bits × 2 chars)
      expect(events.length).toBe(16);
    });
  });

  describe('necklace', () => {
    it('should create boolean pattern from intervals', () => {
      // necklace(12, [4, 2]) = "t f f f t f t f f f t f"
      // Total length = 4 + 2 = 6
      // perCycle = 12
      // slowFactor = 6 / 12 = 0.5
      // So pattern should be sped up by 2x, giving 12 events in one cycle
      const pattern = necklace(12, [4, 2]);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 12 events (pattern repeats 2x per cycle)
      expect(events.length).toBe(12);
      
      // Check first repetition: true, false, false, false, true, false
      expect(events[0].value).toBe(true);
      expect(events[1].value).toBe(false);
      expect(events[2].value).toBe(false);
      expect(events[3].value).toBe(false);
      expect(events[4].value).toBe(true);
      expect(events[5].value).toBe(false);
      // Second repetition
      expect(events[6].value).toBe(true);
      expect(events[7].value).toBe(false);
      expect(events[8].value).toBe(false);
      expect(events[9].value).toBe(false);
      expect(events[10].value).toBe(true);
      expect(events[11].value).toBe(false);
    });

    it('should handle single interval', () => {
      const pattern = necklace(4, [4]);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 4 events: true, false, false, false
      expect(events.length).toBe(4);
      expect(events[0].value).toBe(true);
      expect(events[1].value).toBe(false);
      expect(events[2].value).toBe(false);
      expect(events[3].value).toBe(false);
    });

    it('should handle multiple intervals', () => {
      const pattern = necklace(8, [2, 2, 2, 2]);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      // Should have 8 events: t f t f t f t f
      expect(events.length).toBe(8);
      expect(events[0].value).toBe(true);
      expect(events[1].value).toBe(false);
      expect(events[2].value).toBe(true);
      expect(events[3].value).toBe(false);
      expect(events[4].value).toBe(true);
      expect(events[5].value).toBe(false);
      expect(events[6].value).toBe(true);
      expect(events[7].value).toBe(false);
    });

    it('should handle empty intervals', () => {
      const pattern = necklace(4, []);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = pattern(arc);
      
      expect(events.length).toBe(0);
    });
  });
});
