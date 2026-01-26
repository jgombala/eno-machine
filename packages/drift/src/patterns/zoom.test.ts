/**
 * Tests for zoom functions
 */

import { describe, it, expect } from 'vitest';
import { zoomArc, zoom } from './zoom';
import { pure, sequence } from './primitives';
import { Span } from '../types';

describe('Zoom Functions', () => {
  describe('zoomArc', () => {
    it('should zoom into a specific arc of the pattern', () => {
      const pattern = sequence([1, 2, 3, 4]);
      // Zoom into first quarter [0, 0.25)
      const result = zoomArc({ begin: 0, end: 0.25 }, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      // Should have events (zoomed from first quarter)
      expect(events.length).toBeGreaterThan(0);
    });

    it('should return silence if start >= end', () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = zoomArc({ begin: 0.5, end: 0.5 }, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });

    it('should handle empty pattern', () => {
      const pattern = () => [];
      const result = zoomArc({ begin: 0, end: 0.5 }, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events).toHaveLength(0);
    });
  });

  describe('zoom', () => {
    it('should be alias for zoomArc with tuple', () => {
      const pattern = sequence([1, 2, 3, 4]);
      const result = zoom(0, 0.5, pattern);
      
      const arc: Span = { begin: 0, end: 1 };
      const events = result(arc);
      
      expect(events.length).toBeGreaterThan(0);
    });
  });
});
