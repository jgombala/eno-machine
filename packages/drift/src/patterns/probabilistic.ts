/**
 * Drift Pattern Engine - Probabilistic Pattern Transformations
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - tidal-core/src/Sound/Tidal/UI.hs: sometimes, often, rarely, etc.
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Span, Time } from '../types';
import { degradeBy, unDegradeBy } from './filters';
import { stack } from './combinators';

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
 * Apply a transformation with a given probability
 * 
 * Inspired by TidalCycles: sometimesBy x f pat = overlay (degradeBy x pat) (f $ unDegradeBy x pat)
 * 
 * @param probability - Probability of applying transformation (0-1)
 * @param transform - Transformation function to apply
 * @param pattern - Pattern to transform
 * @returns Pattern with transformation applied probabilistically
 */
export function sometimesBy<T>(
  probability: number,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  // Original pattern, degraded by probability
  const degraded = degradeBy(probability, pattern);
  
  // Transformed pattern, keeping only events that would be removed
  const transformed = transform(unDegradeBy(probability, pattern));
  
  // Overlay both
  return stack(degraded, transformed);
}

/**
 * Apply transformation 50% of the time
 * 
 * @param transform - Transformation to apply
 * @param pattern - Pattern to transform
 * @returns Pattern with transformation applied sometimes
 */
export function sometimes<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return sometimesBy(0.5, transform, pattern);
}

/**
 * Apply transformation 75% of the time
 */
export function often<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return sometimesBy(0.75, transform, pattern);
}

/**
 * Apply transformation 25% of the time
 */
export function rarely<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return sometimesBy(0.25, transform, pattern);
}

/**
 * Apply transformation 10% of the time
 */
export function almostNever<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return sometimesBy(0.1, transform, pattern);
}

/**
 * Apply transformation 90% of the time
 */
export function almostAlways<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return sometimesBy(0.9, transform, pattern);
}

/**
 * Never apply transformation (returns pattern unchanged)
 */
export function never<T>(
  _transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return pattern;
}

/**
 * Always apply transformation
 */
export function always<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return transform(pattern);
}

/**
 * SomeCyclesBy - apply transformation to some cycles with given probability
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * someCyclesBy :: Pattern Double -> (Pattern a -> Pattern a) -> Pattern a -> Pattern a
 * someCyclesBy pprob f pat = innerJoin $ (\prob -> _someCyclesBy prob f pat) <$> pprob
 * 
 * _someCyclesBy :: Double -> (Pattern a -> Pattern a) -> Pattern a -> Pattern a
 * _someCyclesBy prob f pat = splitQueries $ pat {query = q}
 *   where q st | timeToRand (sam $ start $ arc st) < prob = query (f pat) st
 *              | otherwise = query pat st
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 */
export function someCyclesBy<T>(
  probability: number,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span) => {
    const cycle = Math.floor(arc.begin);
    const rand = timeToRand(cycle);
    
    if (rand < probability) {
      return transform(pattern)(arc);
    } else {
      return pattern(arc);
    }
  };
}

/**
 * SomeCycles - apply transformation to some cycles (50% probability)
 */
export function someCycles<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return someCyclesBy(0.5, transform, pattern);
}

/**
 * SometimesBy' - apply transformation before filtering (prime version)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * sometimesBy' :: Pattern Double -> (Pattern a -> Pattern a) -> Pattern a -> Pattern a
 * sometimesBy' x f pat = overlay (degradeBy x pat) (unDegradeBy x $ f pat)
 * ```
 * 
 * The difference from sometimesBy: transformation is applied to entire pattern BEFORE filtering.
 * Less efficient but useful when transformation depends on pattern properties before probabilities.
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 414)
 */
export function sometimesByPrime<T>(
  probability: number,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  // Original pattern, degraded by probability
  const degraded = degradeBy(probability, pattern);
  
  // Transform FIRST, then filter
  const transformed = unDegradeBy(probability, transform(pattern));
  
  // Overlay both
  return stack(degraded, transformed);
}

/**
 * Sometimes' - apply transformation 50% of the time (prime version)
 */
export function sometimesPrime<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return sometimesByPrime(0.5, transform, pattern);
}

/**
 * Often' - apply transformation 75% of the time (prime version)
 */
export function oftenPrime<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return sometimesByPrime(0.75, transform, pattern);
}

/**
 * Rarely' - apply transformation 25% of the time (prime version)
 */
export function rarelyPrime<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return sometimesByPrime(0.25, transform, pattern);
}

/**
 * AlmostNever' - apply transformation 10% of the time (prime version)
 */
export function almostNeverPrime<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return sometimesByPrime(0.1, transform, pattern);
}

/**
 * AlmostAlways' - apply transformation 90% of the time (prime version)
 */
export function almostAlwaysPrime<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return sometimesByPrime(0.9, transform, pattern);
}

/**
 * somecyclesBy - lowercase alias for someCyclesBy
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 484)
 */
export function somecyclesBy<T>(
  probability: number,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return someCyclesBy(probability, transform, pattern);
}

/**
 * somecycles - lowercase alias for someCycles
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 492)
 */
export function somecycles<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return someCycles(transform, pattern);
}

