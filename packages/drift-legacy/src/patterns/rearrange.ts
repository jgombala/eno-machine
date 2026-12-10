/**
 * Drift Pattern Engine - Pattern Rearrangement Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/UI.hs: shuffle, scramble, randrun
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Span, Time, Event } from '../types';
import { zoom } from './transformations';

/**
 * Simple hash function for deterministic randomness
 */
function timeToRand(t: Time): number {
  if (t === 0) return 0.5;
  const seed = Math.floor(t * 1000000);
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

/**
 * Randrun - generate pattern of random integers less than n
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * randrun :: Int -> Pattern Int
 * randrun 0 = silence
 * randrun n' = ...
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1797)
 */
export function randrun(n: number): Pattern<number> {
  if (n === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<number>[] => {
    const events: Event<number>[] = [];
    const startCycle = Math.floor(arc.begin);
    const endCycle = Math.ceil(arc.end);
    
    for (let cycle = startCycle; cycle < endCycle; cycle++) {
      // Generate a random permutation for this cycle
      const indices = Array.from({ length: n }, (_, i) => i);
      
      // Fisher-Yates shuffle using deterministic random
      for (let i = indices.length - 1; i > 0; i--) {
        const rand = timeToRand(cycle * 1000 + i);
        const j = Math.floor(rand * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      
      // Create events for each index
      const stepDuration = 1 / n;
      for (let i = 0; i < n; i++) {
        const eventStart = cycle + i * stepDuration;
        const eventEnd = cycle + (i + 1) * stepDuration;
        
        if (eventEnd > arc.begin && eventStart < arc.end) {
          events.push({
            whole: { begin: eventStart, end: eventEnd },
            part: {
              begin: Math.max(eventStart, arc.begin),
              end: Math.min(eventEnd, arc.end),
            },
            value: indices[i],
          });
        }
      }
    }
    
    return events;
  };
}

/**
 * Shuffle - randomly permute n parts of a pattern each cycle
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * shuffle :: Pattern Int -> Pattern a -> Pattern a
 * shuffle = patternify' _shuffle
 * 
 * _shuffle :: Int -> Pattern a -> Pattern a
 * _shuffle n = _rearrangeWith (randrun n) n
 * ```
 * 
 * Divides cycle into n parts and randomly permutes them (no repetition)
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1771)
 */
export function shuffle<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  if (n === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<T>[] => {
    const events: Event<T>[] = [];
    const startCycle = Math.floor(arc.begin);
    const endCycle = Math.ceil(arc.end);
    
    for (let cycle = startCycle; cycle < endCycle; cycle++) {
      // Generate random permutation for this cycle
      const indices = Array.from({ length: n }, (_, i) => i);
      
      // Fisher-Yates shuffle
      for (let i = indices.length - 1; i > 0; i--) {
        const rand = timeToRand(cycle * 1000 + i);
        const j = Math.floor(rand * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      
      // Query each slice and rearrange
      for (let i = 0; i < n; i++) {
        const sourceIndex = indices[i];
        const sourceStart = sourceIndex / n;
        const sourceEnd = (sourceIndex + 1) / n;
        
        // Zoom into the source slice
        const slicePattern = zoom(sourceStart, sourceEnd, pattern);
        
        // Query the slice
        const sliceArc: Span = {
          begin: cycle + i / n,
          end: cycle + (i + 1) / n,
        };
        
        if (sliceArc.end > arc.begin && sliceArc.begin < arc.end) {
          const sliceEvents = slicePattern(sliceArc);
          events.push(...sliceEvents);
        }
      }
    }
    
    return events;
  };
}

/**
 * Scramble - randomly select from n parts of a pattern (with replacement)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * scramble :: Pattern Int -> Pattern a -> Pattern a
 * scramble = patternify' _scramble
 * 
 * _scramble :: Int -> Pattern a -> Pattern a
 * _scramble n = _rearrangeWith (_segment (fromIntegral n) $ _irand n) n
 * ```
 * 
 * Like shuffle but allows repetition
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1783)
 */
export function scramble<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  if (n === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<T>[] => {
    const events: Event<T>[] = [];
    const startCycle = Math.floor(arc.begin);
    const endCycle = Math.ceil(arc.end);
    
    for (let cycle = startCycle; cycle < endCycle; cycle++) {
      // Generate random selection for this cycle (with replacement)
      const indices: number[] = [];
      for (let i = 0; i < n; i++) {
        const rand = timeToRand(cycle * 1000 + i);
        indices.push(Math.floor(rand * n));
      }
      
      // Query each slice
      for (let i = 0; i < n; i++) {
        const sourceIndex = indices[i];
        const sourceStart = sourceIndex / n;
        const sourceEnd = (sourceIndex + 1) / n;
        
        // Zoom into the source slice
        const slicePattern = zoom(sourceStart, sourceEnd, pattern);
        
        // Query the slice
        const sliceArc: Span = {
          begin: cycle + i / n,
          end: cycle + (i + 1) / n,
        };
        
        if (sliceArc.end > arc.begin && sliceArc.begin < arc.end) {
          const sliceEvents = slicePattern(sliceArc);
          events.push(...sliceEvents);
        }
      }
    }
    
    return events;
  };
}

/**
 * ToScale - map pattern of scale degrees to notes
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * toScale :: (Num a) => [a] -> Pattern Int -> Pattern a
 * toScale = toScale' 12
 * 
 * toScale' :: (Num a) => Int -> [a] -> Pattern Int -> Pattern a
 * toScale' _ [] = const silence
 * toScale' o s = fmap noteInScale
 *   where
 *     octave x = x `div` length s
 *     noteInScale x = (s !!! x) + fromIntegral (o * octave x)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1720)
 */
export function toScale(scale: number[], pattern: Pattern<number>): Pattern<number> {
  return toScalePrime(12, scale, pattern);
}

/**
 * ToScale' - map pattern to scale with custom octave size
 */
export function toScalePrime(octaveSize: number, scale: number[], pattern: Pattern<number>): Pattern<number> {
  if (scale.length === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<number>[] => {
    const events = pattern(arc);
    
    return events.map(e => {
      const degree = Math.floor(e.value);
      const octave = Math.floor(degree / scale.length);
      const scaleIndex = ((degree % scale.length) + scale.length) % scale.length;
      const note = scale[scaleIndex] + octaveSize * octave;
      
      return {
        ...e,
        value: note,
      };
    });
  };
}
