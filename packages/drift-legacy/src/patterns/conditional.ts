/**
 * Drift Pattern Engine - Conditional Pattern Transformations
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - tidal-core/src/Sound/Tidal/Core.hs: every, when, whenT
 * - tidal-core/src/Sound/Tidal/UI.hs: whenmod, foldEvery
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Span, Time } from '../types';

/**
 * Apply transformation when cycle test passes
 * 
 * Inspired by TidalCycles' when function
 * 
 * @param test - Test function on cycle number
 * @param transform - Transformation to apply
 * @param pattern - Pattern to transform
 * @returns Conditionally transformed pattern
 */
export function when<T>(
  test: (cycle: number) => boolean,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span) => {
    const cycle = Math.floor(arc.begin);
    
    if (test(cycle)) {
      return transform(pattern)(arc);
    } else {
      return pattern(arc);
    }
  };
}

/**
 * Apply transformation when time test passes
 * 
 * Inspired by TidalCycles' whenT function
 * 
 * @param test - Test function on time
 * @param transform - Transformation to apply
 * @param pattern - Pattern to transform
 * @returns Conditionally transformed pattern
 */
export function whenT<T>(
  test: (time: Time) => boolean,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span) => {
    if (test(arc.begin)) {
      return transform(pattern)(arc);
    } else {
      return pattern(arc);
    }
  };
}

/**
 * Apply transformation every n cycles
 * 
 * Inspired by TidalCycles: _every n f p = when ((== 0) . (`mod` n)) f p
 * 
 * @param n - Apply every n cycles
 * @param transform - Transformation to apply
 * @param pattern - Pattern to transform
 * @returns Pattern with transformation applied every n cycles
 * 
 * @example
 * // Reverse every 4 cycles
 * every(4, rev, pattern)
 */
export function every<T>(
  n: number,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  if (n === 0) return pattern;
  
  return when((cycle) => cycle % n === 0, transform, pattern);
}

/**
 * Apply transformation every n cycles with offset
 * 
 * @param n - Apply every n cycles
 * @param offset - Offset in cycles
 * @param transform - Transformation to apply
 * @param pattern - Pattern to transform
 * @returns Pattern with transformation applied every n cycles with offset
 */
export function everyPrime<T>(
  n: number,
  offset: number,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  if (n === 0) return pattern;
  
  return when((cycle) => (cycle - offset) % n === 0, transform, pattern);
}

/**
 * Apply transformation when (cycle mod a) >= b
 * 
 * Inspired by TidalCycles: _whenmod a b = whenT (\t -> (t `mod'` a) >= b)
 * 
 * @param a - Modulo divisor
 * @param b - Threshold
 * @param transform - Transformation to apply
 * @param pattern - Pattern to transform
 * @returns Conditionally transformed pattern
 * 
 * @example
 * // Apply transformation on 3rd and 4th beats of every 4 beats
 * whenmod(4, 2, transform, pattern)
 */
export function whenmod<T>(
  a: number,
  b: number,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return whenT((t) => (t % a) >= b, transform, pattern);
}

/**
 * Apply different transformations on successive cycles
 * 
 * Inspired by TidalCycles' foldEvery
 * 
 * @param ns - Array of cycle intervals
 * @param transforms - Array of transformations
 * @param pattern - Pattern to transform
 * @returns Pattern with transformations applied in rotation
 * 
 * @example
 * // Apply fast 2 every 3 cycles, rev every 4 cycles, etc.
 * foldEvery([3, 4, 5], [fast(2), rev, slow(2)], pattern)
 */
export function foldEvery<T>(
  ns: number[],
  transforms: Array<(p: Pattern<T>) => Pattern<T>>,
  pattern: Pattern<T>
): Pattern<T> {
  let result = pattern;
  
  for (let i = 0; i < ns.length && i < transforms.length; i++) {
    result = every(ns[i], transforms[i], result);
  }
  
  return result;
}

/**
 * Apply transformation if cycle number passes test
 * 
 * @param test - Test function on cycle number
 * @param transform - Transformation to apply
 * @param elseTransform - Transformation to apply if test fails
 * @param pattern - Pattern to transform
 * @returns Conditionally transformed pattern
 */
export function ifp<T>(
  test: (cycle: number) => boolean,
  transform: (p: Pattern<T>) => Pattern<T>,
  elseTransform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span) => {
    const cycle = Math.floor(arc.begin);
    
    if (test(cycle)) {
      return transform(pattern)(arc);
    } else {
      return elseTransform(pattern)(arc);
    }
  };
}

/**
 * Superimpose - play pattern and transformed version together
 * 
 * Inspired by TidalCycles: superimpose f p = stack [p, f p]
 * 
 * @param transform - Transformation to apply
 * @param pattern - Pattern to transform
 * @returns Pattern with original and transformed version stacked
 */
export function superimpose<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span) => {
    const original = pattern(arc);
    const transformed = transform(pattern)(arc);
    return [...original, ...transformed];
  };
}
