/**
 * Drift Pattern Engine - Advanced Conditional Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/UI.hs: while, stitch, unjoin, into
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Span, Event } from '../types';
import { sew } from './sew';
import { overlay, innerJoin } from './combinators';
import { struct } from './filters';
import { inv, withEvent, restart } from './utilities';
import { slow, pure, rotL } from './primitives';

/**
 * _ribbon - internal ribbon helper
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * _ribbon :: Time -> Time -> Pattern a -> Pattern a
 * _ribbon offset cycles pat = restart (_slow cycles $ pure True) $ offset `rotL` pat
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2990)
 */
function _ribbon<T>(offset: number, cycles: number, pattern: Pattern<T>): Pattern<T> {
  const boolPat = slow(cycles, pure(true));
  const rotated = rotL(offset, pattern);
  return restart(boolPat, rotated);
}

/**
 * whileFunc - conditionally apply function based on boolean pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * while :: Pattern Bool -> (Pattern a -> Pattern a) -> Pattern a -> Pattern a
 * while b f pat = sew b (f pat) pat
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2253)
 */
export function whileFunc<T>(
  boolPattern: Pattern<boolean>,
  func: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return sew(boolPattern, func(pattern), pattern);
}

/**
 * stitch - stitch patterns based on boolean structure
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * stitch :: Pattern Bool -> Pattern a -> Pattern a -> Pattern a
 * stitch pb a b = overlay (struct pb a) (struct (inv pb) b)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2242)
 */
export function stitch<T>(
  boolPattern: Pattern<boolean>,
  patternA: Pattern<T>,
  patternB: Pattern<T>
): Pattern<T> {
  const structA = struct(boolPattern, patternA);
  const structB = struct(inv(boolPattern), patternB);
  return overlay(structA, structB);
}

/**
 * unjoin - turn pattern into pattern of patterns based on boolean pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * unjoin :: Pattern Bool -> Pattern b -> Pattern (Pattern b)
 * unjoin pieces pat = withEvent snip pieces
 *   where
 *     -- If true, set value to the part of pattern looped at event boundaries
 *     snip e@Event {value = True} = e {value = _ribbon (wholeStart e) (wholeStop e - wholeStart e) pat}
 *     -- Otherwise, set value to unchanged pattern
 *     snip e = e {value = pat}
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 3003)
 */
export function unjoin<T>(
  boolPattern: Pattern<boolean>,
  pattern: Pattern<T>
): Pattern<Pattern<T>> {
  const snip = (e: Event<boolean>): Event<Pattern<T>> => {
    if (e.value) {
      // If true, use _ribbon to loop the pattern segment
      const offset = e.whole.begin;
      const cycles = e.whole.end - e.whole.begin;
      return {
        ...e,
        value: _ribbon(offset, cycles, pattern),
      };
    } else {
      // If false, use unchanged pattern
      return {
        ...e,
        value: pattern,
      };
    }
  };
  
  return withEvent(snip, boolPattern);
}

/**
 * into - apply function to subcycles defined by boolean pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * into :: Pattern Bool -> (Pattern a -> Pattern b) -> Pattern a -> Pattern b
 * into pieces func pat = innerJoin $ fmap func $ unjoin pieces pat
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 3011)
 */
export function into<A, B>(
  boolPattern: Pattern<boolean>,
  func: (p: Pattern<A>) => Pattern<B>,
  pattern: Pattern<A>
): Pattern<B> {
  // unjoin creates Pattern (Pattern A)
  const unjoined = unjoin(boolPattern, pattern);
  
  // fmap func over it to get Pattern (Pattern B)
  const mapped = (arc: Span): Event<Pattern<B>>[] => {
    const events = unjoined(arc);
    return events.map(e => ({
      ...e,
      value: func(e.value),
    }));
  };
  
  // innerJoin to flatten
  return innerJoin(mapped);
}
