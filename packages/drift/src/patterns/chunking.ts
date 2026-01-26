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

import { Pattern, Event, Span, Time } from '../types';
import { pure, silence, cat, slow, rev, run } from './primitives';
import { innerJoin } from './combinators';
import { withinArc } from './transformations';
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
 * Chunk - apply function to each chunk of a pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * chunk :: Pattern Int -> (Pattern b -> Pattern b) -> Pattern b -> Pattern b
 * chunk npat f p = innerJoin $ (\n -> _chunk n f p) <$> npat
 * 
 * _chunk :: (Integral a) => a -> (Pattern b -> Pattern b) -> Pattern b -> Pattern b
 * _chunk n f p
 *   | n >= 0 = cat [withinArc (Arc (i % fromIntegral n) ((i + 1) % fromIntegral n)) f p | i <- [0 .. fromIntegral n - 1]]
 *   | otherwise = do
 *       i <- _slow (toRational (-n)) $ rev $ run (fromIntegral (-n))
 *       withinArc (Arc (i % fromIntegral (-n)) ((i + 1) % fromIntegral (-n))) f p
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1591)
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
    // Positive: apply to each chunk in order
    const chunks: Pattern<T>[] = [];
    for (let i = 0; i < n; i++) {
      const arcBegin = i / n;
      const arcEnd = (i + 1) / n;
      chunks.push(withinArc({ begin: arcBegin, end: arcEnd }, transform, pattern));
    }
    return cat(...chunks);
  } else {
    // Negative: apply in reverse order
    // i <- _slow (toRational (-n)) $ rev $ run (fromIntegral (-n))
    const absN = -n;
    const indices = slow(absN, rev(run(absN)));
    
    return innerJoin((arc: Span): Event<Pattern<T>>[] => {
      const indexEvents = indices(arc);
      const result: Event<Pattern<T>>[] = [];
      
      for (const indexEvent of indexEvents) {
        const i = Math.floor(indexEvent.value);
        const arcBegin = i / absN;
        const arcEnd = (i + 1) / absN;
        const chunked = withinArc({ begin: arcBegin, end: arcEnd }, transform, pattern);
        
        result.push({
          ...indexEvent,
          value: chunked,
        });
      }
      
      return result;
    });
  }
}

/**
 * ChunkPrime - deprecated, use chunk with negative numbers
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
