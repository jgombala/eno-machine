/**
 * Drift Pattern Engine - Euclidean Rhythms (Bjorklund Algorithm)
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * Original Bjorklund implementation: Copyright (C) 2006-2020 Rohan Drape
 * 
 * Key references from TidalCycles source:
 * - tidal-core/src/Sound/Tidal/Bjorklund.hs: Bjorklund algorithm
 * - tidal-core/src/Sound/Tidal/UI.hs: euclid, euclidFull, euclidOff
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Span, Event } from '../types';
import { fastcat, stack } from './combinators';
import { pure, rotL } from './primitives';
import { filterValues, mask } from './filters';
import { segment } from './transformations';

/**
 * Bjorklund algorithm - generates Euclidean rhythms
 * 
 * Distributes n pulses as evenly as possible across k steps.
 * This is the core algorithm behind Euclidean rhythms.
 * 
 * Based on TidalCycles' Bjorklund.hs
 * 
 * @param pulses - Number of pulses (hits)
 * @param steps - Total number of steps
 * @returns Array of booleans (true = pulse, false = rest)
 * 
 * @example
 * bjorklund(3, 8) // [true, false, false, true, false, false, true, false]
 * bjorklund(5, 8) // [true, false, true, true, false, true, true, false]
 */
export function bjorklund(pulses: number, steps: number): boolean[] {
  if (pulses >= steps) {
    // All pulses
    return Array(steps).fill(true);
  }
  
  if (pulses <= 0) {
    // All rests
    return Array(steps).fill(false);
  }
  
  const rests = steps - pulses;
  
  // Initialize: pulses as [true], rests as [false]
  let groups: boolean[][] = [
    ...Array(pulses).fill(null).map(() => [true]),
    ...Array(rests).fill(null).map(() => [false]),
  ];
  
  // Bjorklund's algorithm: repeatedly pair groups
  let i = pulses;
  let j = rests;
  
  while (Math.min(i, j) > 1) {
    if (i > j) {
      // Pair each rest group with a pulse group
      const paired = groups.slice(0, j).map((group, idx) => 
        [...groups[idx], ...groups[i + idx]]
      );
      const remaining = groups.slice(j, i);
      groups = [...paired, ...remaining];
      i = j;
      j = remaining.length;
    } else {
      // Pair each pulse group with a rest group
      const paired = groups.slice(0, i).map((group, idx) => 
        [...groups[idx], ...groups[j + idx]]
      );
      const remaining = groups.slice(i, j);
      groups = [...paired, ...remaining];
      j = i;
      i = remaining.length;
    }
  }
  
  // Flatten the groups
  return groups.flat();
}

function rhythmToBoolPattern(rhythm: boolean[]): Pattern<boolean> {
  return fastcat(...rhythm.map((hit) => pure(hit)));
}

/**
 * Euclidean rhythm pattern
 * 
 * Creates a pattern where n pulses are distributed as evenly as possible
 * across k steps using the Bjorklund algorithm.
 * 
 * Inspired by TidalCycles' euclid function
 * 
 * @param pulses - Number of pulses (hits)
 * @param steps - Total number of steps
 * @param pattern - Pattern to apply the rhythm to
 * @returns Pattern with Euclidean rhythm applied
 * 
 * @example
 * // 3 pulses in 8 steps: x..x..x.
 * euclid(3, 8, sequence([60]))
 * 
 * // 5 pulses in 8 steps: x.xx.xx.
 * euclid(5, 8, sequence([60]))
 */
export function euclid<T>(
  pulses: number,
  steps: number,
  pattern: Pattern<T>
): Pattern<T> {
  const rhythm = bjorklund(pulses, steps);
  const boolPattern = rhythmToBoolPattern(rhythm);
  const stepPattern = segment(steps, pattern);

  return mask(boolPattern, stepPattern);
}

/**
 * Inverted Euclidean rhythm
 * 
 * Same as euclid but with pulses and rests swapped.
 * 
 * @param pulses - Number of pulses (which become rests)
 * @param steps - Total number of steps
 * @param pattern - Pattern to apply
 * @returns Pattern with inverted Euclidean rhythm
 */
export function euclidInv<T>(
  pulses: number,
  steps: number,
  pattern: Pattern<T>
): Pattern<T> {
  const rhythm = bjorklund(pulses, steps).map((hit) => !hit);
  const boolPattern = rhythmToBoolPattern(rhythm);
  const stepPattern = segment(steps, pattern);

  return mask(boolPattern, stepPattern);
}

/**
 * Euclidean rhythm with offset (rotation)
 * 
 * Like euclid but rotates the pattern by offset steps.
 * 
 * @param pulses - Number of pulses
 * @param steps - Total number of steps
 * @param offset - Rotation amount
 * @param pattern - Pattern to apply
 * @returns Rotated Euclidean pattern
 */
export function euclidOff<T>(
  pulses: number,
  steps: number,
  offset: number,
  pattern: Pattern<T>
): Pattern<T> {
  const rhythm = bjorklund(pulses, steps);
  
  // Rotate the rhythm
  const rotated = [
    ...rhythm.slice(offset % steps),
    ...rhythm.slice(0, offset % steps),
  ];
  
  const boolPattern = rhythmToBoolPattern(rotated);
  const stepPattern = segment(steps, pattern);

  return mask(boolPattern, stepPattern);
}

/**
 * Full Euclidean rhythm - plays one pattern on hits, another on rests
 * 
 * @param pulses - Number of pulses
 * @param steps - Total number of steps
 * @param onPattern - Pattern to play on hits
 * @param offPattern - Pattern to play on rests
 * @returns Combined pattern
 */
export function euclidFull<T>(
  pulses: number,
  steps: number,
  onPattern: Pattern<T>,
  offPattern: Pattern<T>
): Pattern<T> {
  const rhythm = bjorklund(pulses, steps);
  const hitPattern = rhythmToBoolPattern(rhythm);
  const restPattern = rhythmToBoolPattern(rhythm.map((hit) => !hit));
  const onSteps = segment(steps, onPattern);
  const offSteps = segment(steps, offPattern);

  return stack(mask(hitPattern, onSteps), mask(restPattern, offSteps));
}

/**
 * Eoff - alias for euclidOff
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 961)
 */
export function eoff<T>(
  pulses: number,
  steps: number,
  rotation: number,
  pattern: Pattern<T>
): Pattern<T> {
  return euclidOff(pulses, steps, rotation, pattern);
}

/**
 * EuclidOffBool - euclidean rhythm with offset, specialized for boolean patterns
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * euclidOffBool :: Pattern Int -> Pattern Int -> Pattern Int -> Pattern Bool -> Pattern Bool
 * euclidOffBool = patternify3 _euclidOffBool
 * _euclidOffBool :: Int -> Int -> Int -> Pattern Bool -> Pattern Bool
 * _euclidOffBool _ 0 _ _ = silence
 * _euclidOffBool n k s p = setSteps (Just $ toRational k) $ rotL (fromIntegral s % fromIntegral k) ((\a b -> if b then a else not a) <$> _euclidBool n k <*> p)
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 969)
 */
export function euclidOffBool(
  pulses: number,
  steps: number,
  rotation: number,
  pattern: Pattern<boolean>
): Pattern<boolean> {
  if (steps === 0) {
    return () => [];
  }
  
  const rhythm = bjorklund(pulses, steps);
  
  // Create euclidean boolean pattern
  const euclidPattern = euclid(pulses, steps, pure(true));
  
  // Rotate by rotation amount
  const rotated = rotL(rotation / steps, euclidPattern);
  
  // Combine with input pattern: if euclid is true, use pattern value, else invert it
  return (arc: Span): Event<boolean>[] => {
    const euclidEvents = rotated(arc);
    const patternEvents = pattern(arc);
    
    const result: Event<boolean>[] = [];
    
    for (const eEvent of euclidEvents) {
      for (const pEvent of patternEvents) {
        // Check if events overlap
        const overlapBegin = Math.max(eEvent.part.begin, pEvent.part.begin);
        const overlapEnd = Math.min(eEvent.part.end, pEvent.part.end);
        
        if (overlapBegin < overlapEnd) {
          // If euclidean is true, use pattern value; else invert it
          const value = eEvent.value ? pEvent.value : !pEvent.value;
          
          result.push({
            whole: {
              begin: Math.max(eEvent.whole.begin, pEvent.whole.begin),
              end: Math.min(eEvent.whole.end, pEvent.whole.end),
            },
            part: {
              begin: overlapBegin,
              end: overlapEnd,
            },
            value,
          });
        }
      }
    }
    
    return result;
  };
}

/**
 * Distrib - distribute patterns using multiple euclidean rhythms
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * distrib :: [Pattern Int] -> Pattern a -> Pattern a
 * distrib ps p = do
 *   p' <- sequence ps
 *   _distrib p' p
 * 
 * _distrib :: [Int] -> Pattern a -> Pattern a
 * _distrib xs p = boolsToPat (foldr distrib' (replicate (last xs) True) (reverse $ layers xs)) p
 *   where
 *     distrib' :: [Bool] -> [Bool] -> [Bool]
 *     distrib' [] _ = []
 *     distrib' (_ : a) [] = False : distrib' a []
 *     distrib' (True : a) (x : b) = x : distrib' a b
 *     distrib' (False : a) b = False : distrib' a b
 *     layers = map bjorklund . (zip <*> drop 1)
 *     boolsToPat a b' = const id <$> filterValues id (fastFromList a) <* b'
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 976)
 */
export function distrib<T>(
  patterns: Pattern<number>[],
  pattern: Pattern<T>
): Pattern<T> {
  // Monadic bind: sequence the patterns to get pattern of lists
  return (arc: Span): Event<T>[] => {
    // Get events from all patterns and combine them
    const allPatternEvents = patterns.map(p => p(arc));
    
    // For each combination of values, apply _distrib
    const result: Event<T>[] = [];
    
    // Simple case: if no patterns, return original
    if (patterns.length === 0) {
      return pattern(arc);
    }
    
    // Get first event from each pattern to create a list of numbers
    const values: number[] = [];
    for (const events of allPatternEvents) {
      if (events.length > 0) {
        values.push(events[0].value);
      }
    }
    
    if (values.length === 0) {
      return [];
    }
    
    // Apply _distrib with these values
    return distribHelper(values, pattern)(arc);
  };
}

/**
 * Helper function for distrib - implements _distrib
 */
function distribHelper<T>(values: number[], pattern: Pattern<T>): Pattern<T> {
  if (values.length === 0) {
    return pattern;
  }
  
  // Create layers: pairs of consecutive values with bjorklund applied
  const layers: boolean[][] = [];
  for (let i = 0; i < values.length - 1; i++) {
    const rhythm = bjorklund(values[i], values[i + 1]);
    layers.push(rhythm);
  }
  
  // Start with replicate (last values) True
  const lastValue = values[values.length - 1];
  let result: boolean[] = Array(lastValue).fill(true);
  
  // Fold over layers in reverse with distrib'
  for (let i = layers.length - 1; i >= 0; i--) {
    result = distribPrime(layers[i], result);
  }
  
  // Convert boolean list to pattern filter
  return boolsToPattern(result, pattern);
}

/**
 * distrib' - distributes one boolean pattern into another
 */
function distribPrime(a: boolean[], b: boolean[]): boolean[] {
  const result: boolean[] = [];
  let bIndex = 0;
  
  for (let i = 0; i < a.length; i++) {
    if (bIndex >= b.length) {
      // No more b values, fill with false
      result.push(false);
    } else if (a[i]) {
      // If a[i] is true, take value from b
      result.push(b[bIndex]);
      bIndex++;
    } else {
      // If a[i] is false, output false
      result.push(false);
    }
  }
  
  return result;
}

/**
 * Convert boolean list to pattern filter
 */
function boolsToPattern<T>(bools: boolean[], pattern: Pattern<T>): Pattern<T> {
  // Create a pattern from the boolean list using fastcat
  const boolPattern = fastcat(...bools.map(b => pure(b)));
  
  // Filter the pattern: keep events where boolean is true
  return (arc: Span): Event<T>[] => {
    const boolEvents = boolPattern(arc);
    const patternEvents = pattern(arc);
    
    const result: Event<T>[] = [];
    
    for (const pEvent of patternEvents) {
      // Find corresponding boolean event
      for (const bEvent of boolEvents) {
        const overlapBegin = Math.max(pEvent.part.begin, bEvent.part.begin);
        const overlapEnd = Math.min(pEvent.part.end, bEvent.part.end);
        
        if (overlapBegin < overlapEnd && bEvent.value) {
          result.push({
            ...pEvent,
            part: {
              begin: overlapBegin,
              end: overlapEnd,
            },
          });
        }
      }
    }
    
    return result;
  };
}
