/**
 * Drift Pattern Engine - Chunking and Fitting Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - tidal-core/src/Sound/Tidal/UI.hs: fit, chunk, chunk', squeeze, squeezeJoin
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span } from '../types';
import { pure, silence, repeatCycles, sequence, early, late } from './primitives';
import { innerJoin, slowcat } from './combinators';
import { focusArc, wholeOrPart, subMaybeArc, subArc } from './arc-helpers';

/**
 * Safe array indexing with wraparound
 */
function wrapIndex<T>(arr: T[], index: number): T {
  if (arr.length === 0) {
    throw new Error('Cannot index into empty array');
  }
  const i = ((index % arr.length) + arr.length) % arr.length;
  return arr[i];
}

/**
 * Fit - pick values from list based on structure pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * fit :: Pattern Int -> [a] -> Pattern Int -> Pattern a
 * fit pint xs p = patternify func pint (xs, p)
 *   where
 *     func i (xs', p') = _fit i xs' p'
 * 
 * _fit :: Int -> [a] -> Pattern Int -> Pattern a
 * _fit perCycle xs p = (xs !!!) <$> (p {query = map (\e -> fmap (+ pos e) e) . query p})
 *   where
 *     pos e = perCycle * floor (start $ part e)
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1238)
 */
export function fit<T>(
  perCyclePattern: Pattern<number>,
  values: T[],
  structurePattern: Pattern<number>
): Pattern<T> {
  if (values.length === 0) {
    return silence();
  }
  
  return innerJoin((arc: Span): Event<Pattern<T>>[] => {
    const perCycleEvents = perCyclePattern(arc);
    const result: Event<Pattern<T>>[] = [];
    
    for (const perCycleEvent of perCycleEvents) {
      const perCycle = Math.floor(perCycleEvent.value);
      
      // Create modified structure pattern with offset indices
      const fitted = (arc2: Span): Event<T>[] => {
        const structEvents = structurePattern(arc2);
        
        return structEvents.map(e => {
          // pos e = perCycle * floor (start $ part e)
          const pos = perCycle * Math.floor(e.part.begin);
          const newIndex = Math.floor(e.value) + pos;
          
          return {
            ...e,
            value: wrapIndex(values, newIndex),
          };
        });
      };
      
      result.push({
        ...perCycleEvent,
        value: fitted,
      });
    }
    
    return result;
  });
}

/**
 * Chunk - apply function to one rotating slice per cycle.
 *
 * Drift matches Strudel's implementation for parity with Strudel REPL behavior.
 * Strudel uses a boolean mask with repeatCycles + iter + when (not Tidal's withinArc),
 * which avoids time-shifted overlaps when the transform moves events (e.g. fast).
 *
 * Reference: _docs/_research/reference-strudel/strudel/packages/core/pattern.mjs
 */
export function chunk<T>(
  nPattern: Pattern<number>,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return innerJoin((arc: Span): Event<Pattern<T>>[] => {
    const nEvents = nPattern(arc);
    const result: Event<Pattern<T>>[] = [];
    
    for (const nEvent of nEvents) {
      const n = Math.floor(nEvent.value);
      const chunked = chunkImpl(n, transform, pattern);
      
      result.push({
        ...nEvent,
        value: chunked,
      });
    }
    
    return result;
  });
}

/**
 * Internal implementation of chunk
 */
function chunkImpl<T>(
  n: number,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  if (n === 0) {
    return pattern;
  }
  
  if (n > 0) {
    const binary = [true, ...Array(Math.max(0, n - 1)).fill(false)];
    const binaryPat = iterPattern(n, sequence(binary), true);
    const repeated = repeatCycles(n, pattern);
    return whenPattern(binaryPat, transform, repeated);
  } else {
    const absN = -n;
    const binary = [true, ...Array(Math.max(0, absN - 1)).fill(false)];
    const binaryPat = iterPattern(absN, sequence(binary), false);
    const repeated = repeatCycles(absN, pattern);
    return whenPattern(binaryPat, transform, repeated);
  }
}

function iterPattern<T>(n: number, pat: Pattern<T>, back: boolean): Pattern<T> {
  const slices: Pattern<T>[] = [];
  for (let i = 0; i < n; i++) {
    const offset = i / n;
    slices.push(back ? late(offset, pat) : early(offset, pat));
  }
  return slowcat(...slices);
}

function whenPattern<T>(
  boolPattern: Pattern<boolean>,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const boolEvents = boolPattern(arc);
    const result: Event<T>[] = [];

    for (const boolEvent of boolEvents) {
      const innerPattern = boolEvent.value ? transform(pattern) : pattern;
      const querySpan = wholeOrPart(boolEvent);
      const innerEvents = innerPattern(querySpan);

      for (const innerEvent of innerEvents) {
        const part = subArc(boolEvent.part, innerEvent.part);
        if (!part) continue;

        result.push({
          value: innerEvent.value,
          whole: innerEvent.whole,
          part,
        });
      }
    }

    return result;
  };
}

/**
 * ChunkPrime - deprecated, use chunk with negative numbers.
 *
 * Drift's negative chunk uses Strudel's reverse ordering (chunkBack) semantics
 * to match Strudel REPL behavior.
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * chunk' :: (Integral a1) => Pattern a1 -> (Pattern a2 -> Pattern a2) -> Pattern a2 -> Pattern a2
 * chunk' npat f p = innerJoin $ (\n -> _chunk' n f p) <$> npat
 * 
 * _chunk' :: (Integral a) => a -> (Pattern b -> Pattern b) -> Pattern b -> Pattern b
 * _chunk' n f p = _chunk (-n) f p
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1602)
 */
export function chunkPrime<T>(
  nPattern: Pattern<number>,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return innerJoin((arc: Span): Event<Pattern<T>>[] => {
    const nEvents = nPattern(arc);
    const result: Event<Pattern<T>>[] = [];
    
    for (const nEvent of nEvents) {
      const n = Math.floor(nEvent.value);
      // chunk' uses negative n
      const chunked = chunkImpl(-n, transform, pattern);
      
      result.push({
        ...nEvent,
        value: chunked,
      });
    }
    
    return result;
  });
}

/**
 * Squeeze - choose from list of patterns based on index pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * squeeze :: Pattern Int -> [Pattern a] -> Pattern a
 * squeeze _ [] = silence
 * squeeze ipat pats = squeezeJoin $ (pats !!!) <$> ipat
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2876)
 */
export function squeeze<T>(
  indexPattern: Pattern<number>,
  patterns: Pattern<T>[]
): Pattern<T> {
  if (patterns.length === 0) {
    return silence();
  }
  
  // Map indices to patterns
  const patternOfPatterns = (arc: Span): Event<Pattern<T>>[] => {
    const indexEvents = indexPattern(arc);
    
    return indexEvents.map(e => ({
      ...e,
      value: wrapIndex(patterns, Math.floor(e.value)),
    }));
  };
  
  return squeezeJoin(patternOfPatterns);
}

/**
 * SqueezeJoin - join pattern of patterns with squeezing
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * squeezeJoin :: Pattern (Pattern a) -> Pattern a
 * squeezeJoin pp = pp {query = q, pureValue = Nothing}
 *   where
 *     q st =
 *       concatMap
 *         ( \e@(Event c w p v) ->
 *             mapMaybe (munge c w p) $ query (focusArc (wholeOrPart e) v) st {arc = p}
 *         )
 *         (query pp st)
 *     munge oContext oWhole oPart (Event iContext iWhole iPart v) =
 *       do
 *         w' <- subMaybeArc oWhole iWhole
 *         p' <- subArc oPart iPart
 *         return (Event (combineContexts [iContext, oContext]) w' p' v)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 279)
 */
export function squeezeJoin<T>(patternOfPatterns: Pattern<Pattern<T>>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const outerEvents = patternOfPatterns(arc);
    const result: Event<T>[] = [];
    
    for (const outerEvent of outerEvents) {
      const oContext = {}; // outerEvent.context (we don't have context yet)
      const oWhole = outerEvent.whole;
      const oPart = outerEvent.part;
      const innerPattern = outerEvent.value;
      
      // focusArc (wholeOrPart e) v
      const focused = focusArc(wholeOrPart(outerEvent), innerPattern);
      
      // query focused pattern with arc = oPart
      const innerEvents = focused(oPart);
      
      // munge each inner event
      for (const innerEvent of innerEvents) {
        const iContext = {}; // innerEvent.context
        const iWhole = innerEvent.whole;
        const iPart = innerEvent.part;
        const v = innerEvent.value;
        
        // w' <- subMaybeArc oWhole iWhole
        const wPrime = subMaybeArc(oWhole, iWhole);
        if (wPrime === undefined) continue; // Nothing case
        if (wPrime === null) continue; // Just Nothing case - skip analog events for now
        
        // p' <- subArc oPart iPart
        const pPrime = subArc(oPart, iPart);
        if (pPrime === null) continue; // Nothing case
        
        // return (Event (combineContexts [iContext, oContext]) w' p' v)
        result.push({
          whole: wPrime,
          part: pPrime,
          value: v,
        });
      }
    }
    
    return result;
  };
}
