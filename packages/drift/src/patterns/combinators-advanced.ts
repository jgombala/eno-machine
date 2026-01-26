/**
 * Drift Pattern Engine - Advanced Pattern Combinators
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/UI.hs: inside, outside, loopFirst
 * - reference-tidal/tidal-core/src/Sound/Tidal/Core.hs: pattern combinators
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Span, Time, Event } from '../types';
import { fast } from './primitives';
import { stretch } from './advanced';
import { mask, filterValues } from './filters';
import { squeezeJoin } from './chunking';

/**
 * Helper: Slow - slow down pattern
 */
function slow<T>(factor: number, pattern: Pattern<T>): Pattern<T> {
  return fast(1 / factor, pattern);
}

/**
 * Inside - apply function inside a cycle
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * inside :: Pattern Time -> (Pattern a1 -> Pattern a) -> Pattern a1 -> Pattern a
 * inside np f p = innerJoin $ (\n -> _inside n f p) <$> np
 * 
 * _inside :: Time -> (Pattern a1 -> Pattern a) -> Pattern a1 -> Pattern a
 * _inside n f p = _fast n $ f (_slow n p)
 * ```
 * 
 * What this does: slow down pattern by n, apply function, then speed up by n
 * Example: inside 2 rev "0 1 2 3" gives "1 0 3 2" (reverses each half)
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1625)
 */
export function inside<T>(
  n: number,
  fn: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return fast(n, fn(slow(n, pattern)));
}

/**
 * Outside - apply function outside the cycle (inverse of inside)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * outside :: Pattern Time -> (Pattern a1 -> Pattern a) -> Pattern a1 -> Pattern a
 * outside np f p = innerJoin $ (\n -> _outside n f p) <$> np
 * 
 * _outside :: Time -> (Pattern a1 -> Pattern a) -> Pattern a1 -> Pattern a
 * _outside n = _inside (1 / n)
 * ```
 * 
 * What this does: speed up pattern by n, apply function, then slow down by n
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1657)
 */
export function outside<T>(
  n: number,
  fn: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return inside(1 / n, fn, pattern);
}

/**
 * LoopFirst - loop only the first cycle of a pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * loopFirst :: Pattern a -> Pattern a
 * loopFirst p = splitQueries $ p {query = f}
 *   where
 *     f st = map (\(Event c w p' v) -> Event c (plus <$> w) (plus p') v)
 *            $ query p (st {arc = minus $ arc st})
 *       where
 *         minus = fmap (subtract (sam s))
 *         plus = fmap (+ sam s)
 *         s = start $ arc st
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1671)
 */
export function loopFirst<T>(pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const cycleStart = Math.floor(arc.begin);
    
    // Query the first cycle (0-1)
    const firstCycleArc: Span = {
      begin: arc.begin - cycleStart,
      end: arc.end - cycleStart,
    };
    
    const events = pattern(firstCycleArc);
    
    // Shift events to the requested cycle
    return events.map(e => ({
      ...e,
      whole: {
        begin: e.whole.begin + cycleStart,
        end: e.whole.end + cycleStart,
      },
      part: {
        begin: e.part.begin + cycleStart,
        end: e.part.end + cycleStart,
      },
    }));
  };
}

/**
 * RandCat - randomly concatenate patterns
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * randcat :: [Pattern a] -> Pattern a
 * randcat ps = segment 1 $ choose ps
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 */
export function randcat<T>(...patterns: Pattern<T>[]): Pattern<T> {
  if (patterns.length === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<T>[] => {
    const events: Event<T>[] = [];
    const startCycle = Math.floor(arc.begin);
    const endCycle = Math.ceil(arc.end);
    
    for (let cycle = startCycle; cycle < endCycle; cycle++) {
      const cycleArc: Span = {
        begin: Math.max(cycle, arc.begin),
        end: Math.min(cycle + 1, arc.end),
      };
      
      if (cycleArc.begin < cycleArc.end) {
        // Use cycle number to deterministically choose pattern
        const seed = Math.floor(cycle * 1000000);
        const x = Math.sin(seed) * 10000;
        const rand = x - Math.floor(x);
        const index = Math.floor(rand * patterns.length);
        
        const chosenPattern = patterns[index % patterns.length];
        const patternEvents = chosenPattern(cycleArc);
        events.push(...patternEvents);
      }
    }
    
    return events;
  };
}

/**
 * WRandCat - weighted random concatenation
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * wrandcat :: [(Pattern a, Double)] -> Pattern a
 * wrandcat ps = segment 1 $ wchoose ps
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 */
export function wrandcat<T>(...patternsWithWeights: [Pattern<T>, number][]): Pattern<T> {
  if (patternsWithWeights.length === 0) {
    return () => [];
  }
  
  // Normalize weights
  const totalWeight = patternsWithWeights.reduce((sum, [_, w]) => sum + w, 0);
  const normalized = patternsWithWeights.map(([p, w]) => [p, w / totalWeight] as [Pattern<T>, number]);
  
  return (arc: Span): Event<T>[] => {
    const events: Event<T>[] = [];
    const startCycle = Math.floor(arc.begin);
    const endCycle = Math.ceil(arc.end);
    
    for (let cycle = startCycle; cycle < endCycle; cycle++) {
      const cycleArc: Span = {
        begin: Math.max(cycle, arc.begin),
        end: Math.min(cycle + 1, arc.end),
      };
      
      if (cycleArc.begin < cycleArc.end) {
        // Generate random value for this cycle
        const seed = Math.floor(cycle * 1000000);
        const x = Math.sin(seed) * 10000;
        const rand = x - Math.floor(x);
        
        // Choose pattern based on cumulative weights
        let cumulative = 0;
        let chosenPattern = normalized[0][0];
        
        for (const [pattern, weight] of normalized) {
          cumulative += weight;
          if (rand < cumulative) {
            chosenPattern = pattern;
            break;
          }
        }
        
        const patternEvents = chosenPattern(cycleArc);
        events.push(...patternEvents);
      }
    }
    
    return events;
  };
}

/**
 * Fit - fit a list of values to a pattern of indices
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1243)
 */
export function fit<T>(perCycle: number, values: T[], pattern: Pattern<number>): Pattern<T> {
  if (values.length === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    
    return events.map(e => {
      const cycle = Math.floor(e.part.begin);
      const offset = perCycle * cycle;
      const index = (Math.floor(e.value) + offset) % values.length;
      const wrappedIndex = ((index % values.length) + values.length) % values.length;
      
      return {
        ...e,
        value: values[wrappedIndex],
      };
    });
  };
}

/**
 * Squeeze - choose from list of patterns using index pattern
 */
export function squeeze<T>(indexPattern: Pattern<number>, patterns: Pattern<T>[]): Pattern<T> {
  if (patterns.length === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<T>[] => {
    const indexEvents = indexPattern(arc);
    const result: Event<T>[] = [];
    
    for (const indexEvent of indexEvents) {
      const index = Math.floor(indexEvent.value) % patterns.length;
      const chosenPattern = patterns[index];
      const patternEvents = chosenPattern({
        begin: indexEvent.part.begin,
        end: indexEvent.part.end,
      });
      result.push(...patternEvents);
    }
    
    return result;
  };
}

/**
 * Select - alias for squeeze
 */
export function select<T>(patterns: Pattern<T>[], indexPattern: Pattern<number>): Pattern<T> {
  return squeeze(indexPattern, patterns);
}

/**
 * SelectF - select using fractional index
 */
export function selectF<T>(patterns: Pattern<T>[], indexPattern: Pattern<number>): Pattern<T> {
  if (patterns.length === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<T>[] => {
    const indexEvents = indexPattern(arc);
    const result: Event<T>[] = [];
    
    for (const indexEvent of indexEvents) {
      const fractionalIndex = indexEvent.value * patterns.length;
      const index = Math.floor(fractionalIndex) % patterns.length;
      const chosenPattern = patterns[index];
      const patternEvents = chosenPattern({
        begin: indexEvent.part.begin,
        end: indexEvent.part.end,
      });
      result.push(...patternEvents);
    }
    
    return result;
  };
}

/**
 * Mono - make pattern monophonic
 */
export function mono<T>(pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    const sorted = events.slice().sort((a, b) => a.whole.begin - b.whole.begin);
    const result: Event<T>[] = [];
    
    for (let i = 0; i < sorted.length; i++) {
      const current = sorted[i];
      let truncated = current;
      
      for (let j = 0; j < result.length; j++) {
        const prev = result[j];
        
        if (current.whole.begin < prev.whole.end) {
          if (current.whole.end <= prev.whole.end) {
            truncated = null as any;
            break;
          } else {
            truncated = {
              ...current,
              whole: {
                begin: prev.whole.end,
                end: current.whole.end,
              },
              part: {
                begin: Math.max(prev.whole.end, current.part.begin),
                end: current.part.end,
              },
            };
          }
        }
      }
      
      if (truncated && truncated.part.begin < truncated.part.end) {
        result.push(truncated);
      }
    }
    
    return result;
  };
}

/**
 * _fit - internal fit helper with position offset
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * _fit :: Int -> [a] -> Pattern Int -> Pattern a
 * _fit perCycle xs p = (xs !!!) <$> (p {query = map (\e -> fmap (+ pos e) e) . query p})
 *   where
 *     pos e = perCycle * floor (start $ part e)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1249)
 */
function _fit<T>(perCycle: number, values: T[], pattern: Pattern<number>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    
    return events.map(e => {
      // Calculate position offset
      const pos = perCycle * Math.floor(e.part.begin);
      // Add offset to index and wrap
      const index = Math.floor(e.value + pos);
      const wrappedIndex = ((index % values.length) + values.length) % values.length;
      
      return {
        ...e,
        value: values[wrappedIndex],
      };
    });
  };
}

/**
 * fitPrime (fit') - fit with cycle parameter
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * fit' :: Pattern Time -> Int -> Pattern Int -> Pattern Int -> Pattern a -> Pattern a
 * fit' cyc n from to p = squeezeJoin $ _fit n mapMasks to
 *   where
 *     mapMasks =
 *       [ stretch $ mask (const True <$> filterValues (== i) from') p'
 *       | i <- [0 .. n - 1]
 *       ]
 *     p' = density cyc p
 *     from' = density cyc from
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1232)
 */
export function fitPrime<T>(
  cyclePattern: Pattern<number>,
  n: number,
  fromPattern: Pattern<number>,
  toPattern: Pattern<number>,
  pattern: Pattern<T>
): Pattern<T> {
  // Create mapMasks array
  const mapMasks: Pattern<T>[] = [];
  
  for (let i = 0; i < n; i++) {
    // p' = density cyc p (density is alias for fast)
    const pPrime = (arc: Span): Event<T>[] => {
      const cycEvents = cyclePattern(arc);
      if (cycEvents.length === 0) return pattern(arc);
      const cycValue = cycEvents[0].value;
      return fast(cycValue, pattern)(arc);
    };
    
    // from' = density cyc from
    const fromPrime = (arc: Span): Event<number>[] => {
      const cycEvents = cyclePattern(arc);
      if (cycEvents.length === 0) return fromPattern(arc);
      const cycValue = cycEvents[0].value;
      return fast(cycValue, fromPattern)(arc);
    };
    
    // const True <$> filterValues (== i) from'
    const boolPat = (arc: Span): Event<boolean>[] => {
      const filtered = filterValues((v: number) => v === i, fromPrime)(arc);
      return filtered.map(e => ({ ...e, value: true }));
    };
    
    // stretch $ mask boolPat p'
    const masked = mask(boolPat, pPrime);
    const stretched = stretch(masked);
    
    mapMasks.push(stretched);
  }
  
  // squeezeJoin $ _fit n mapMasks to
  return squeezeJoin(_fit(n, mapMasks, toPattern));
}
