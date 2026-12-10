/**
 * Drift Pattern Engine - Pattern Replace/Rotate Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - tidal-core/src/Sound/Tidal/UI.hs: prrw, preplace, protate
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span, Time } from '../types';
import { stack } from './combinators';
import { pure, slow, fast, rotR } from './primitives';
import { densityGap } from './time';

/**
 * PRRW - Pattern Rotate/Replace With function
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * prrw :: (a -> b -> c) -> Int -> (Time, Time) -> Pattern a -> Pattern b -> Pattern c
 * prrw f rot (blen, vlen) beatPattern valuePattern =
 *   let
 *     ecompare (_,e1,_) (_,e2,_) = compare (fst e1) (fst e2)
 *     beats  = sortBy ecompare $ arc beatPattern (0, blen)
 *     values = fmap thd' . sortBy ecompare $ arc valuePattern (0, vlen)
 *     cycles = blen * (fromIntegral $ lcm (length beats) (length values) `div` (length beats))
 *   in
 *     _slow cycles $ stack $ zipWith
 *     (\( _, (start, end), v') v -> (start `rotR`) $ densityGap (1 / (end - start)) $ pure (f v' v))
 *     (sortBy ecompare $ arc (_fast cycles $ beatPattern) (0, blen))
 *     (drop (rot `mod` length values) $ cycle values)
 * ```
 * 
 * Combines timing of beat pattern with values from value pattern.
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1025)
 */
export function prrw<A, B, C>(
  combineFn: (a: A, b: B) => C,
  rotation: number,
  lengths: [Time, Time],
  beatPattern: Pattern<A>,
  valuePattern: Pattern<B>
): Pattern<C> {
  const [beatLen, valueLen] = lengths;
  
  // Query patterns over their respective lengths
  const beatArc: Span = { begin: 0, end: beatLen };
  const valueArc: Span = { begin: 0, end: valueLen };
  
  const beatEvents = beatPattern(beatArc).sort((a, b) => a.whole.begin - b.whole.begin);
  const valueEvents = valuePattern(valueArc).sort((a, b) => a.whole.begin - b.whole.begin);
  
  if (beatEvents.length === 0 || valueEvents.length === 0) {
    return () => [];
  }
  
  // Extract values
  const values = valueEvents.map(e => e.value);
  
  // Calculate cycles based on LCM
  const lcm = (a: number, b: number): number => {
    const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y));
    return (a * b) / gcd(a, b);
  };
  
  const cycles = beatLen * (lcm(beatEvents.length, values.length) / beatEvents.length);
  
  // Fast the beat pattern by cycles
  const fastedBeatPattern = fast(cycles, beatPattern);
  const fastedBeatEvents = fastedBeatPattern(beatArc).sort((a, b) => a.whole.begin - b.whole.begin);
  
  // Rotate values
  const rotatedValues = [
    ...values.slice(rotation % values.length),
    ...values.slice(0, rotation % values.length)
  ];
  
  // Cycle values to match beat events
  const cycledValues: B[] = [];
  for (let i = 0; i < fastedBeatEvents.length; i++) {
    cycledValues.push(rotatedValues[i % rotatedValues.length]);
  }
  
  // Create patterns for each beat/value pair
  const patterns: Pattern<C>[] = [];
  for (let i = 0; i < fastedBeatEvents.length; i++) {
    const beatEvent = fastedBeatEvents[i];
    const value = cycledValues[i];
    const beatValue = beatEvent.value;
    
    const start = beatEvent.whole.begin;
    const end = beatEvent.whole.end;
    const duration = end - start;
    
    if (duration > 0) {
      // Create pattern: rotR start, densityGap (1/duration), pure (f beatValue value)
      const combined = combineFn(beatValue, value);
      const pattern = rotR(start, densityGap(1 / duration, pure(combined)));
      patterns.push(pattern);
    }
  }
  
  // Stack all patterns and slow by cycles
  return slow(cycles, stack(...patterns));
}

/**
 * PRR - Pattern Rotate/Replace (discards beat pattern values)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * prr :: Int -> (Time, Time) -> Pattern String -> Pattern b -> Pattern b
 * prr = prrw $ flip const
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1039)
 */
export function prr<A, B>(
  rotation: number,
  lengths: [Time, Time],
  beatPattern: Pattern<A>,
  valuePattern: Pattern<B>
): Pattern<B> {
  return prrw((_, b) => b, rotation, lengths, beatPattern, valuePattern);
}

/**
 * PreplaceWith - Replace with custom combining function
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * preplaceWith :: (a -> b -> c) -> (Time, Time) -> Pattern a -> Pattern b -> Pattern c
 * preplaceWith f (blen, plen) = prrw f 0 (blen, plen)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1076)
 */
export function preplaceWith<A, B, C>(
  combineFn: (a: A, b: B) => C,
  lengths: [Time, Time],
  beatPattern: Pattern<A>,
  valuePattern: Pattern<B>
): Pattern<C> {
  return prrw(combineFn, 0, lengths, beatPattern, valuePattern);
}

/**
 * Preplace - Combines timing of beats with values (sequential convolution)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * preplace :: (Time, Time) -> Pattern String -> Pattern b -> Pattern b
 * preplace = preplaceWith $ flip const
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1066)
 */
export function preplace<A, B>(
  lengths: [Time, Time],
  beatPattern: Pattern<A>,
  valuePattern: Pattern<B>
): Pattern<B> {
  return preplaceWith((_, b) => b, lengths, beatPattern, valuePattern);
}

/**
 * Prep - Alias for preplace
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1070)
 */
export function prep<A, B>(
  lengths: [Time, Time],
  beatPattern: Pattern<A>,
  valuePattern: Pattern<B>
): Pattern<B> {
  return preplace(lengths, beatPattern, valuePattern);
}

/**
 * Preplace1 - Preplace with lengths (1, 1)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * preplace1 :: Pattern String -> Pattern b -> Pattern b
 * preplace1 = preplace (1, 1)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1073)
 */
export function preplace1<A, B>(
  beatPattern: Pattern<A>,
  valuePattern: Pattern<B>
): Pattern<B> {
  return preplace([1, 1], beatPattern, valuePattern);
}

/**
 * PRW - Alias for preplaceWith
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1079)
 */
export function prw<A, B, C>(
  combineFn: (a: A, b: B) => C,
  lengths: [Time, Time],
  beatPattern: Pattern<A>,
  valuePattern: Pattern<B>
): Pattern<C> {
  return preplaceWith(combineFn, lengths, beatPattern, valuePattern);
}

/**
 * PreplaceWith1 - PreplaceWith with lengths (1, 1)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * preplaceWith1 :: (a -> b -> c) -> Pattern a -> Pattern b -> Pattern c
 * preplaceWith1 f = prrw f 0 (1, 1)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1082)
 */
export function preplaceWith1<A, B, C>(
  combineFn: (a: A, b: B) => C,
  beatPattern: Pattern<A>,
  valuePattern: Pattern<B>
): Pattern<C> {
  return prrw(combineFn, 0, [1, 1], beatPattern, valuePattern);
}

/**
 * PRW1 - Alias for preplaceWith1
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1085)
 */
export function prw1<A, B, C>(
  combineFn: (a: A, b: B) => C,
  beatPattern: Pattern<A>,
  valuePattern: Pattern<B>
): Pattern<C> {
  return preplaceWith1(combineFn, beatPattern, valuePattern);
}

/**
 * Protate - Rotate pattern by beats to the left
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * protate :: Time -> Int -> Pattern a -> Pattern a
 * protate len rot p = prrw (flip const) rot (len, len) p p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1094)
 */
export function protate<T>(
  length: Time,
  rotation: number,
  pattern: Pattern<T>
): Pattern<T> {
  return prrw((_, b) => b, rotation, [length, length], pattern, pattern);
}

/**
 * Prot - Alias for protate
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1097)
 */
export function prot<T>(
  length: Time,
  rotation: number,
  pattern: Pattern<T>
): Pattern<T> {
  return protate(length, rotation, pattern);
}

/**
 * Prot1 - Protate with length 1
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * prot1 :: Int -> Pattern a -> Pattern a
 * prot1 = protate 1
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1100)
 */
export function prot1<T>(
  rotation: number,
  pattern: Pattern<T>
): Pattern<T> {
  return protate(1, rotation, pattern);
}
