/**
 * Drift Pattern Engine - Zoom Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/Core.hs: zoomArc, zoom
 * - reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs: withQueryArc, withResultArc, splitQueries
 * - reference-tidal/tidal-core/src/Sound/Tidal/Time.hs: mapCycle, arcCycles, arcCyclesZW
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span } from '../types';

/**
 * mapCycle - map function over time relative to cycle
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * mapCycle :: (Time -> Time) -> Arc -> Arc
 * mapCycle f (Arc s e) = Arc (sam' + f (s - sam')) (sam' + f (e - sam'))
 *   where
 *     sam' = sam s
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Time.hs (line 112)
 */
function mapCycle(f: (t: number) => number, arc: Span): Span {
  const sam = Math.floor(arc.begin);
  return {
    begin: sam + f(arc.begin - sam),
    end: sam + f(arc.end - sam),
  };
}

/**
 * arcCycles - split arc into cycles
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * arcCycles :: Arc -> [Arc]
 * arcCycles (Arc s e)
 *   | s >= e = []
 *   | sam s == sam e = [Arc s e]
 *   | otherwise = Arc s (nextSam s) : arcCycles (Arc (nextSam s) e)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Time.hs (line 98)
 */
function arcCycles(arc: Span): Span[] {
  if (arc.begin >= arc.end) return [];
  
  const samBegin = Math.floor(arc.begin);
  const samEnd = Math.floor(arc.end);
  
  if (samBegin === samEnd) {
    return [arc];
  }
  
  const result: Span[] = [];
  let current = arc.begin;
  
  while (current < arc.end) {
    const nextSam = Math.floor(current) + 1;
    const cycleEnd = Math.min(nextSam, arc.end);
    result.push({ begin: current, end: cycleEnd });
    current = nextSam;
  }
  
  return result;
}

/**
 * arcCyclesZW - like arcCycles but returns zero-width arcs
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * arcCyclesZW :: Arc -> [Arc]
 * arcCyclesZW (Arc s e)
 *   | s == e = [Arc s e]
 *   | otherwise = arcCycles (Arc s e)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Time.hs (line 104)
 */
function arcCyclesZW(arc: Span): Span[] {
  if (arc.begin === arc.end) {
    return [arc];
  }
  return arcCycles(arc);
}

/**
 * withQueryArc - apply function to query arc
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * withQueryArc :: (Arc -> Arc) -> Pattern a -> Pattern a
 * withQueryArc f pat = pat {query = query pat . (\(State a m) -> State (f a) m)}
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 1001)
 */
function withQueryArc<T>(f: (arc: Span) => Span, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    return pattern(f(arc));
  };
}

/**
 * withResultArc - apply function to result arcs
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * withResultArc :: (Arc -> Arc) -> Pattern a -> Pattern a
 * withResultArc f pat =
 *   pat
 *     { query = map (\(Event c w p e) -> Event c (f <$> w) (f p) e) . query pat
 *     }
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 1015)
 */
function withResultArc<T>(f: (arc: Span) => Span, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    return events.map(e => ({
      ...e,
      whole: f(e.whole),
      part: f(e.part),
    }));
  };
}

/**
 * splitQueries - split queries by cycle
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * splitQueries :: Pattern a -> Pattern a
 * splitQueries p = p {query = \st -> concatMap (\a -> query p st {arc = a}) $ arcCyclesZW (arc st)}
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 1011)
 */
function splitQueries<T>(pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const cycles = arcCyclesZW(arc);
    const result: Event<T>[] = [];
    
    for (const cycleArc of cycles) {
      result.push(...pattern(cycleArc));
    }
    
    return result;
  };
}

/**
 * withSteps - apply function to steps (placeholder - we don't use steps yet)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * withSteps :: (Rational -> Rational) -> Pattern a -> Pattern a
 * withSteps f p = p {steps = fmap f $ steps p}
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 1024)
 */
function withSteps<T>(f: (n: number) => number, pattern: Pattern<T>): Pattern<T> {
  // We don't have steps infrastructure yet, so just return pattern
  return pattern;
}

/**
 * zoomArc - zoom into a specific arc of the pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * zoomArc :: Arc -> Pattern a -> Pattern a
 * zoomArc (Arc s e) p
 *   | s >= e = nothing
 *   | otherwise =
 *       withSteps (* d) $
 *         splitQueries $
 *           withResultArc (mapCycle ((/ d) . subtract s)) $
 *             withQueryArc (mapCycle ((+ s) . (* d))) p
 *   where
 *     d = e - s
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 534)
 */
export function zoomArc<T>(arc: Span, pattern: Pattern<T>): Pattern<T> {
  const s = arc.begin;
  const e = arc.end;
  
  if (s >= e) {
    return () => []; // nothing/silence
  }
  
  const d = e - s;
  
  // Build the transformation pipeline from inside out:
  // 1. withQueryArc (mapCycle ((+ s) . (* d)))
  const step1 = withQueryArc(
    (queryArc: Span) => mapCycle((t: number) => (t * d) + s, queryArc),
    pattern
  );
  
  // 2. withResultArc (mapCycle ((/ d) . subtract s))
  const step2 = withResultArc(
    (resultArc: Span) => mapCycle((t: number) => (t - s) / d, resultArc),
    step1
  );
  
  // 3. splitQueries
  const step3 = splitQueries(step2);
  
  // 4. withSteps (* d)
  const step4 = withSteps((n: number) => n * d, step3);
  
  return step4;
}

/**
 * zoom - zoom into a specific time range
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * zoom (s, e) = zoomArc (Arc s e)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 529)
 */
export function zoom<T>(start: number, end: number, pattern: Pattern<T>): Pattern<T> {
  return zoomArc({ begin: start, end }, pattern);
}
