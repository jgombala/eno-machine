/**
 * Tests for ControlPattern functions
 */

import { describe, it, expect } from 'vitest';
import { unionValueMaps, hash, spin } from './control';
import { VS, VF, VI, ValueMap } from '../types';
import { pure, sequence } from '../patterns/primitives';
import { Span } from '../types';

describe('ControlPattern Functions', () => {
  describe('unionValueMaps', () => {
    it('should perform left-biased union', () => {
      const a: ValueMap = new Map([
        ['sound', VS('bd')],
        ['gain', VF(0.8)],
      ]);
      
      const b: ValueMap = new Map([
        ['sound', VS('sn')], // This should be overridden by a
        ['pan', VF(0.5)],
      ]);
      
      const result = unionValueMaps(a, b);
      
      // a wins for 'sound', b provides 'pan'
      expect(result.get('sound')).toEqual(VS('bd'));
      expect(result.get('gain')).toEqual(VF(0.8));
      expect(result.get('pan')).toEqual(VF(0.5));
    });

    it('should handle empty maps', () => {
      const a: ValueMap = new Map();
      const b: ValueMap = new Map([['sound', VS('bd')]]);
      
      const result = unionValueMaps(a, b);
      
      expect(result.get('sound')).toEqual(VS('bd'));
    });
  });

  describe('hash (#)', () => {
    it('should combine ControlPatterns with structure from left', () => {
      // Pattern with structure
      const a = sequence([
        new Map([['sound', VS('bd')]]),
        new Map([['sound', VS('sn')]]),
      ]);
      
      // Pattern with values
      const b = pure(new Map([['gain', VF(0.8)]]));
      
      const result = hash(a, b);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have 2 events (structure from a)
      expect(events.length).toBe(2);
      
      // Each event should have both sound and gain
      expect(events[0].value.get('sound')).toEqual(VS('bd'));
      expect(events[0].value.get('gain')).toEqual(VF(0.8));
      
      expect(events[1].value.get('sound')).toEqual(VS('sn'));
      expect(events[1].value.get('gain')).toEqual(VF(0.8));
    });

    it('should use right-biased union (b wins)', () => {
      const a = pure(new Map([
        ['sound', VS('bd')],
        ['gain', VF(0.5)],
      ]));
      
      const b = pure(new Map([
        ['gain', VF(0.8)], // This should win
      ]));
      
      const result = hash(a, b);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBe(1);
      expect(events[0].value.get('sound')).toEqual(VS('bd'));
      expect(events[0].value.get('gain')).toEqual(VF(0.8)); // b wins
    });

    it('should handle empty patterns', () => {
      const a = pure(new Map([['sound', VS('bd')]]));
      const b = () => [];
      
      const result = hash(a, b);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // No overlap, no events
      expect(events).toHaveLength(0);
    });
  });

  describe('spin', () => {
    it('should layer and pan pattern copies', () => {
      const pattern = pure(new Map([['sound', VS('bd')]]));
      const result = spin(pure(2), pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have 2 layers
      expect(events.length).toBeGreaterThan(0);
      
      // Should have pan values
      const pans = events.map(e => e.value.get('pan'));
      expect(pans.some(p => p !== undefined)).toBe(true);
    });
  });
});
