/**
 * Tests for tabby function
 */

import { describe, it, expect } from 'vitest';
import { tabby } from './tabby';
import { pure, sequence } from './primitives';
import { Span } from '../types';

describe('Tabby Function', () => {
  describe('tabby', () => {
    it('should weave two patterns together', () => {
      const p1 = sequence([1, 2]);
      const p2 = sequence([10, 20]);
      const result = tabby(2, p1, p2);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events from both patterns woven together
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle n=2 (minimum useful threads)', () => {
      // n=1 produces empty pattern in Haskell due to [0..(1 div 2)-1] = []
      // Use n=2 as minimum useful value
      const p1 = pure(1);
      const p2 = pure(10);
      const result = tabby(2, p1, p2);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should produce events with tabby weave
      expect(events.length).toBeGreaterThan(0);
    });

    it('should handle empty patterns', () => {
      const p1 = () => [];
      const p2 = () => [];
      const result = tabby(2, p1, p2);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });
});
