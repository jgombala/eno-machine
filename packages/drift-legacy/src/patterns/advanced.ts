/**
 * Drift Pattern Engine - Advanced Pattern Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - tidal-core/src/Sound/Tidal/UI.hs: stretch, timeLoop, seqP, ur, inhabit, flatpat
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span, Time } from '../types';
import { stack, pure, slow, rotR, rotL, unwrap, outside, compress } from './primitives';
import { enclosingArc } from './utilities';
import { zoom } from './transformations';
import { loopFirst } from './combinators-advanced';

/**
 * Stretch - stretch pattern to fit events
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * stretch :: Pattern a -> Pattern a
 * stretch p = splitQueries $ p {query = q, pureValue = Nothing}
 *   where
 *     q st = query (zoomArc (cycleArc $ enclosingArc $ map wholeOrPart $ query p (st {arc = Arc (sam s) (nextSam s)})) p) st
 *       where
 *         s = start $ arc st
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1534)
 */
export function stretch<T>(pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const sam = Math.floor(arc.begin);
    const nextSam = sam + 1;
    
    // Query pattern for the cycle
    const cycleEvents = pattern({ begin: sam, end: nextSam });
    
    if (cycleEvents.length === 0) return [];
    
    // Get enclosing arc of all events
    const arcs = cycleEvents.map(e => e.whole);
    const enclosing = enclosingArc(arcs);
    
    // Zoom pattern to fit the enclosing arc into full cycle
    const zoomed = zoom(enclosing.begin, enclosing.end, pattern);
    
    return zoomed(arc);
  };
}

/**
 * TimeLoop - loop pattern over time
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * timeLoop :: Pattern Time -> Pattern a -> Pattern a
 * timeLoop n = outside n loopFirst
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1685)
 */
export function timeLoop<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  return outside(n, loopFirst, pattern);
}

/**
 * SeqPLoop - sequence patterns with looping
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * seqPLoop :: [(Time, Time, Pattern a)] -> Pattern a
 * seqPLoop ps = timeLoop (pure $ maxT - minT) $ minT `rotL` seqP ps
 *   where
 *     minT = minimum $ map (\(x, _, _) -> x) ps
 *     maxT = maximum $ map (\(_, x, _) -> x) ps
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1696)
 */
export function seqPLoop<T>(segments: Array<[Time, Time, Pattern<T>]>): Pattern<T> {
  if (segments.length === 0) return () => [];
  
  const starts = segments.map(([s, _, __]) => s);
  const ends = segments.map(([_, e, __]) => e);
  const minT = Math.min(...starts);
  const maxT = Math.max(...ends);
  
  const loopDuration = maxT - minT;
  const sequenced = seqP(segments);
  const rotated = rotL(minT, sequenced);
  
  return timeLoop(loopDuration, rotated);
}

/**
 * SeqP - sequence patterns with start/end times
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * seqP :: [(Time, Time, Pattern a)] -> Pattern a
 * seqP ps = stack $ map (\(s, e, p) -> playFor s e (sam s `rotR` p)) ps
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1827)
 */
export function seqP<T>(segments: Array<[Time, Time, Pattern<T>]>): Pattern<T> {
  const patterns = segments.map(([start, end, pattern]) => {
    const sam = Math.floor(start);
    const rotated = rotR(sam, pattern);
    return playFor(start, end, rotated);
  });
  
  return stack(...patterns);
}

/**
 * Helper: Play pattern only between start and end times
 */
function playFor<T>(start: Time, end: Time, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    // Only query if arc overlaps with [start, end)
    if (arc.end <= start || arc.begin >= end) {
      return [];
    }
    
    // Clip query arc to [start, end)
    const clippedArc: Span = {
      begin: Math.max(arc.begin, start),
      end: Math.min(arc.end, end),
    };
    
    const events = pattern(clippedArc);
    
    // Filter events to only those within [start, end)
    return events.filter(e => 
      e.whole.begin >= start && e.whole.end <= end
    );
  };
}

/**
 * Ur - patterns of patterns with transformations
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * ur :: Time -> Pattern String -> [(String, Pattern a)] -> [(String, Pattern a -> Pattern a)] -> Pattern a
 * ur t outer_p ps fs = _slow t $ unwrap $ adjust <$> timedValues (getPat . split <$> outer_p)
 *   where
 *     split = wordsBy (== ':')
 *     getPat (s : xs) = (match s, transform xs)
 *     match s = fromMaybe silence $ lookup s ps
 *     transform xs = foldr (.) id $ map (\x -> fromMaybe id $ lookup x fs) xs
 *     adjust (a, (p, f)) = compress a $ f p
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1891)
 */
export function ur<T>(
  totalTime: Time,
  structure: Pattern<string>,
  patterns: Array<[string, Pattern<T>]>,
  transforms: Array<[string, (p: Pattern<T>) => Pattern<T>]>
): Pattern<T> {
  const patternMap = new Map(patterns);
  const transformMap = new Map(transforms);
  
  // Parse structure pattern to get pattern names and transforms
  const parsed = (arc: Span): Event<Pattern<T>>[] => {
    const events = structure(arc);
    
    return events.map(e => {
      const parts = e.value.split(':');
      const patternName = parts[0];
      const transformNames = parts.slice(1);
      
      // Get base pattern
      let pattern = patternMap.get(patternName) || (() => []);
      
      // Apply transforms
      for (const transformName of transformNames) {
        const transform = transformMap.get(transformName);
        if (transform) {
          pattern = transform(pattern);
        }
      }
      
      // Compress to event's timespan
      const compressed = compress(e.whole.begin, e.whole.end, pattern);
      
      return {
        ...e,
        value: compressed,
      };
    });
  };
  
  return slow(totalTime, unwrap(parsed));
}

/**
 * Inhabit - replace strings with patterns from lookup
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * inhabit :: [(String, Pattern a)] -> Pattern String -> Pattern a
 * inhabit ps p = squeezeJoin $ (\s -> fromMaybe silence $ lookup s ps) <$> p
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1929)
 */
export function inhabit<T>(
  lookup: Array<[string, Pattern<T>]>,
  pattern: Pattern<string>
): Pattern<T> {
  const lookupMap = new Map(lookup);
  
  // Map strings to patterns
  const mapped = (arc: Span): Event<Pattern<T>>[] => {
    const events = pattern(arc);
    
    return events.map(e => ({
      ...e,
      value: lookupMap.get(e.value) || (() => []),
    }));
  };
  
  // squeezeJoin = compress each inner pattern to its event's timespan
  return (arc: Span): Event<T>[] => {
    const outerEvents = mapped(arc);
    const result: Event<T>[] = [];
    
    for (const outerEvent of outerEvents) {
      const innerPattern = outerEvent.value;
      const compressed = compress(
        outerEvent.whole.begin,
        outerEvent.whole.end,
        innerPattern
      );
      
      const innerEvents = compressed(arc);
      result.push(...innerEvents);
    }
    
    return result;
  };
}

/**
 * Flatpat - flatten pattern of lists into pattern of values
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * flatpat :: Pattern [a] -> Pattern a
 * flatpat p = p {query = concatMap (\(Event c b b' xs) -> map (Event c b b') xs) . query p, pureValue = Nothing}
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1951)
 */
export function flatpat<T>(pattern: Pattern<T[]>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    const result: Event<T>[] = [];
    
    for (const event of events) {
      const values = event.value;
      for (const value of values) {
        result.push({
          whole: event.whole,
          part: event.part,
          value: value,
        });
      }
    }
    
    return result;
  };
}
