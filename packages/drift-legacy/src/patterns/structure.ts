/**
 * Drift Pattern Engine - Pattern Structure Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - tidal-core/src/Sound/Tidal/UI.hs: permstep, substruct, randArcs, randStruct, stripe
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span, Time } from '../types';
import { fastFromList, segment, unwrap, choose, pure, slow, rotR, inside } from './primitives';
import { patternify } from './combinators';

/**
 * Permstep - step through permutations of a list
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * permstep :: (RealFrac b) => Int -> [a] -> Pattern b -> Pattern a
 * permstep nSteps things p = unwrap $ (\n -> fastFromList $ concatMap (uncurry replicate) $ zip (ps !! floor (n * fromIntegral (length ps - 1))) things) <$> _segment 1 p
 *   where
 *     ps = permsort (length things) nSteps
 *     deviance avg xs = sum $ map (abs . (avg -) . fromIntegral) xs
 *     permsort n total = map fst $ sortOn snd $ map (\x -> (x, deviance (fromIntegral total / (fromIntegral n :: Double)) x)) $ perms n total
 *     perms 0 _ = []
 *     perms 1 n = [[n]]
 *     perms n total = concatMap (\x -> map (x :) $ perms (n - 1) (total - x)) [1 .. (total - (n - 1))]
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1248)
 */
export function permstep<A, B extends number>(
  nSteps: number,
  things: A[],
  pattern: Pattern<B>
): Pattern<A> {
  const ps = permsort(things.length, nSteps);
  
  // Map pattern values to permutations
  const mapped = (arc: Span): Event<Pattern<A>>[] => {
    const events = segment(1, pattern)(arc);
    return events.map(e => {
      const index = Math.floor(e.value * (ps.length - 1));
      const perm = ps[index];
      
      // Replicate each thing according to the permutation
      const replicated: A[] = [];
      for (let i = 0; i < things.length; i++) {
        for (let j = 0; j < perm[i]; j++) {
          replicated.push(things[i]);
        }
      }
      
      return {
        ...e,
        value: fastFromList(replicated),
      };
    });
  };
  
  return unwrap(mapped);
}

/**
 * Helper: Generate all permutations of n items summing to total
 */
function perms(n: number, total: number): number[][] {
  if (n === 0) return [];
  if (n === 1) return [[total]];
  
  const result: number[][] = [];
  for (let x = 1; x <= total - (n - 1); x++) {
    const subPerms = perms(n - 1, total - x);
    for (const subPerm of subPerms) {
      result.push([x, ...subPerm]);
    }
  }
  return result;
}

/**
 * Helper: Calculate deviance from average
 */
function deviance(avg: number, xs: number[]): number {
  return xs.reduce((sum, x) => sum + Math.abs(avg - x), 0);
}

/**
 * Helper: Sort permutations by deviance from even distribution
 */
function permsort(n: number, total: number): number[][] {
  const allPerms = perms(n, total);
  const avg = total / n;
  
  return allPerms
    .map(perm => ({ perm, dev: deviance(avg, perm) }))
    .sort((a, b) => a.dev - b.dev)
    .map(x => x.perm);
}

/**
 * Substruct - replace each true event with compressed pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * substruct :: Pattern Bool -> Pattern b -> Pattern b
 * substruct s p = p {query = f}
 *   where
 *     f st =
 *       concatMap ((\a' -> queryArc (compressArcTo a' p) a') . wholeOrPart) $ filter value $ query s st
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1292)
 */
export function substruct<T>(
  structPattern: Pattern<boolean>,
  valuePattern: Pattern<T>
): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const structEvents = structPattern(arc).filter(e => e.value === true);
    
    const result: Event<T>[] = [];
    for (const structEvent of structEvents) {
      const targetArc = structEvent.whole;
      const compressed = compressArcTo(targetArc, valuePattern);
      const events = compressed(targetArc);
      result.push(...events);
    }
    
    return result;
  };
}

/**
 * Helper: Compress pattern to fit within arc
 */
function compressArcTo<T>(targetArc: Span, pattern: Pattern<T>): Pattern<T> {
  const duration = targetArc.end - targetArc.begin;
  const start = targetArc.begin;
  
  return (arc: Span): Event<T>[] => {
    // Scale the query arc to unit cycle
    const scaledArc: Span = {
      begin: (arc.begin - start) / duration,
      end: (arc.end - start) / duration,
    };
    
    const events = pattern(scaledArc);
    
    // Scale events back to target arc
    return events.map(e => ({
      ...e,
      whole: {
        begin: e.whole.begin * duration + start,
        end: e.whole.end * duration + start,
      },
      part: {
        begin: e.part.begin * duration + start,
        end: e.part.end * duration + start,
      },
    }));
  };
}

/**
 * RandArcs - generate random arcs that sum to 1 cycle
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * randArcs :: Int -> Pattern [Arc]
 * randArcs n =
 *   do
 *     rs <- mapM (\x -> pure (toRational x / toRational n) <~ choose [1 :: Int, 2, 3]) [0 .. (n - 1)]
 *     let rats = map toRational rs
 *         total = sum rats
 *         pairs = pairUp $ accumulate $ map (/ total) rats
 *     return pairs
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1298)
 */
export function randArcs(n: number): Pattern<Span[]> {
  return (arc: Span): Event<Span[]>[] => {
    // Generate random weights for each segment
    const weights: number[] = [];
    for (let i = 0; i < n; i++) {
      const baseWeight = i / n;
      const choicePattern = choose([1, 2, 3]);
      const choiceEvents = choicePattern({ begin: baseWeight, end: baseWeight + 0.001 });
      const weight = choiceEvents.length > 0 ? choiceEvents[0].value : 1;
      weights.push(weight);
    }
    
    // Normalize weights to sum to 1
    const total = weights.reduce((sum, w) => sum + w, 0);
    const normalized = weights.map(w => w / total);
    
    // Accumulate to get positions
    const positions: number[] = [0];
    let acc = 0;
    for (const w of normalized) {
      acc += w;
      positions.push(acc);
    }
    
    // Create arcs
    const arcs: Span[] = [];
    for (let i = 0; i < positions.length - 1; i++) {
      arcs.push({
        begin: positions[i],
        end: positions[i + 1],
      });
    }
    
    return [{
      whole: arc,
      part: arc,
      value: arcs,
    }];
  };
}

/**
 * RandStruct - random structure pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * randStruct :: Int -> Pattern Int
 * randStruct n = splitQueries $ Pattern f Nothing Nothing
 *   where
 *     f st = map (\(a, b, c) -> Event (Context []) (Just a) (fromJust b) c) $ filter (\(_, x, _) -> isJust x) as
 *       where
 *         as = map (\(i, Arc s' e') -> ...) $ enumerate $ value $ head $ queryArc (randArcs n) (Arc (sam s) (nextSam s))
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1315)
 */
export function randStruct(n: number): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const sam = Math.floor(arc.begin);
    const nextSam = sam + 1;
    
    const arcsPattern = randArcs(n);
    const arcsEvents = arcsPattern({ begin: sam, end: nextSam });
    
    if (arcsEvents.length === 0) return [];
    
    const arcs = arcsEvents[0].value;
    const result: Event<number>[] = [];
    
    for (let i = 0; i < arcs.length; i++) {
      const randArc = arcs[i];
      const shiftedArc: Span = {
        begin: randArc.begin + sam,
        end: randArc.end + sam,
      };
      
      // Check if this arc intersects with query arc
      const intersection = intersectSpan(arc, shiftedArc);
      if (intersection) {
        result.push({
          whole: shiftedArc,
          part: intersection,
          value: i,
        });
      }
    }
    
    return result;
  };
}

/**
 * Helper: Intersect two spans
 */
function intersectSpan(a: Span, b: Span): Span | null {
  const begin = Math.max(a.begin, b.begin);
  const end = Math.min(a.end, b.end);
  
  if (begin >= end) return null;
  
  return { begin, end };
}

/**
 * Substruct' - internal version using randStruct
 */
function substructPrime<T>(structPattern: Pattern<number>, valuePattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const structEvents = structPattern(arc);
    const result: Event<T>[] = [];
    
    for (const structEvent of structEvents) {
      const targetArc = structEvent.whole;
      const i = structEvent.value;
      
      // Get all struct events in this cycle to calculate rotation
      const sam = Math.floor(arc.begin);
      const allStructEvents = structPattern({ begin: sam, end: sam + 1 });
      const numEvents = allStructEvents.length;
      
      if (numEvents === 0) continue;
      
      // Compress and rotate the value pattern
      const rotated = rotR(i, inside(1 / numEvents, (p) => p, valuePattern));
      const compressed = compressArcTo(targetArc, rotated);
      const events = compressed(targetArc) as Event<T>[];
      
      result.push(...events);
    }
    
    return result;
  };
}

/**
 * Stripe - repeat pattern n times with random durations
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * stripe :: Pattern Int -> Pattern a -> Pattern a
 * stripe = patternify _stripe
 * 
 * _stripe :: Int -> Pattern a -> Pattern a
 * _stripe = substruct' . randStruct
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1356)
 */
export function stripe<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  return stripeStatic(n, pattern);
}

function stripeStatic<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  return substructPrime(randStruct(n), pattern);
}

/**
 * Slowstripe - stripe but n times slower
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * slowstripe :: Pattern Int -> Pattern a -> Pattern a
 * slowstripe n = slow (toRational <$> n) . stripe n
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1366)
 */
export function slowstripe<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  return slow(n, stripe(n, pattern));
}
