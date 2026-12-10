/**
 * Drift Pattern Engine - Arpeggio and Offset Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - tidal-core/src/Sound/Tidal/UI.hs: arp, rolled, rolledBy, rolledWith, off, offadd
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span, Time } from '../types';
import { pure, rotR } from './primitives';
import { segment } from './transformations';
import { superimpose } from './conditional';
import { innerJoin } from './combinators';

/**
 * Arp - arpeggiate with different modes
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * arp :: Pattern String -> Pattern a -> Pattern a
 * arp = patternify _arp
 * 
 * _arp :: String -> Pattern a -> Pattern a
 * _arp name p = arpWith f p
 *   where
 *     f = fromMaybe id $ lookup name arps
 *     arps :: [(String, [a] -> [a])]
 *     arps =
 *       [ ("up", id),
 *         ("down", reverse),
 *         ("updown", \x -> init x ++ init (reverse x)),
 *         ("downup", \x -> init (reverse x) ++ init x),
 *         ("up&down", \x -> x ++ reverse x),
 *         ("down&up", \x -> reverse x ++ x),
 *         ("converge", converge),
 *         ("diverge", reverse . converge),
 *         ("disconverge", \x -> converge x ++ drop 1 (reverse $ converge x)),
 *         ("pinkyup", pinkyup),
 *         ("pinkyupdown", \x -> init (pinkyup x) ++ init (reverse $ pinkyup x)),
 *         ("thumbup", thumbup),
 *         ("thumbupdown", \x -> init (thumbup x) ++ init (reverse $ thumbup x))
 *       ]
 *     converge [] = []
 *     converge (x : xs) = x : converge' xs
 *     converge' [] = []
 *     converge' xs = last xs : converge (init xs)
 *     pinkyup xs = concatMap (: [pinky]) $ init xs
 *       where pinky = last xs
 *     thumbup xs = concatMap (\x -> [thumb, x]) $ drop 1 xs
 *       where thumb = head xs
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2007)
 */
export function arp<T>(modePattern: Pattern<string>, pattern: Pattern<T>): Pattern<T> {
  // Helper functions for arp modes
  function converge<A>(arr: A[]): A[] {
    if (arr.length === 0) return [];
    const [first, ...rest] = arr;
    return [first, ...convergeAux(rest)];
  }
  
  function convergeAux<A>(arr: A[]): A[] {
    if (arr.length === 0) return [];
    const last = arr[arr.length - 1];
    const init = arr.slice(0, -1);
    return [last, ...converge(init)];
  }
  
  function pinkyup<A>(arr: A[]): A[] {
    if (arr.length === 0) return [];
    const pinky = arr[arr.length - 1];
    const init = arr.slice(0, -1);
    return init.flatMap(x => [x, pinky]);
  }
  
  function thumbup<A>(arr: A[]): A[] {
    if (arr.length === 0) return [];
    const thumb = arr[0];
    const tail = arr.slice(1);
    return tail.flatMap(x => [thumb, x]);
  }
  
  // Arp mode lookup table
  const arpModes: Record<string, <A>(arr: A[]) => A[]> = {
    'up': (arr) => arr,
    'down': (arr) => [...arr].reverse(),
    'updown': (arr) => arr.length <= 1 ? arr : [...arr.slice(0, -1), ...arr.slice(0, -1).reverse()],
    'downup': (arr) => {
      if (arr.length <= 1) return arr;
      const reversed = [...arr].reverse().slice(0, -1);
      const forward = arr.slice(0, -1);
      return [...reversed, ...forward];
    },
    'up&down': (arr) => [...arr, ...[...arr].reverse()],
    'down&up': (arr) => {
      const reversed = [...arr].reverse();
      return [...reversed, ...arr];
    },
    'converge': converge,
    'diverge': (arr) => converge([...arr].reverse()),
    'disconverge': (arr) => {
      const conv = converge(arr);
      return [...conv, ...[...conv].reverse().slice(1)];
    },
    'pinkyup': pinkyup,
    'pinkyupdown': (arr) => arr.length <= 1 ? arr : [...pinkyup(arr).slice(0, -1), ...pinkyup(arr).slice(0, -1).reverse()],
    'thumbup': thumbup,
    'thumbupdown': (arr) => arr.length <= 1 ? arr : [...thumbup(arr).slice(0, -1), ...thumbup(arr).slice(0, -1).reverse()],
  };
  
  return innerJoin((arc: Span): Event<Pattern<T>>[] => {
    const modeEvents = modePattern(arc);
    const result: Event<Pattern<T>>[] = [];
    
    for (const modeEvent of modeEvents) {
      const mode = modeEvent.value;
      const transform = arpModes[mode] || ((arr) => arr);
      
      // Apply arpWith with the transform
      const arped = arpWith(transform, pattern);
      
      result.push({
        ...modeEvent,
        value: arped,
      });
    }
    
    return result;
  });
}

/**
 * ARP WITH - applies transformation to grouped events
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * arpWith :: ([EventF (ArcF Time) a] -> [EventF (ArcF Time) b]) -> Pattern a -> Pattern b
 * arpWith f p = withEvents munge p
 *   where
 *     munge es = concatMap (spreadOut . f) (groupBy (\a b -> whole a == whole b) $ sortOn whole es)
 *     spreadOut xs = mapMaybe (\(n, x) -> shiftIt n (length xs) x) $ enumerate xs
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1979)
 */
export function arpWith<T>(transform: <A>(arr: A[]) => A[], pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    
    // Group events by their whole span
    const groups = new Map<string, Event<T>[]>();
    for (const event of events) {
      const key = `${event.whole.begin},${event.whole.end}`;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(event);
    }
    
    // Apply transformation and spread out each group
    const result: Event<T>[] = [];
    for (const group of groups.values()) {
      if (group.length === 0) continue;
      
      // Apply transformation to values
      const values = group.map(e => e.value);
      const transformed = transform(values);
      
      // Spread out over the group's timespan
      const wholeSpan = group[0].whole;
      const duration = wholeSpan.end - wholeSpan.begin;
      const sliceDur = duration / transformed.length;
      
      for (let i = 0; i < transformed.length; i++) {
        const newBegin = wholeSpan.begin + (sliceDur * i);
        const newEnd = newBegin + sliceDur;
        
        const newWhole: Span = { begin: newBegin, end: newEnd };
        
        // Check if new span intersects with query arc
        if (newEnd > arc.begin && newBegin < arc.end) {
          const part: Span = {
            begin: Math.max(newBegin, arc.begin),
            end: Math.min(newEnd, arc.end),
          };
          
          result.push({
            whole: newWhole,
            part,
            value: transformed[i],
          });
        }
      }
    }
    
    return result;
  };
}

/**
 * Rolled - play notes quickly in order within 1/4 of event length
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * rolled :: Pattern a -> Pattern a
 * rolled = rolledBy (1 / 4)
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2051)
 */
export function rolled<T>(pattern: Pattern<T>): Pattern<T> {
  return rolledBy(pure(1 / 4), pattern);
}

/**
 * RolledBy - rolled with custom fraction
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * rolledBy :: Pattern (Ratio Integer) -> Pattern a -> Pattern a
 * rolledBy pt = patternify rolledWith (segment 1 pt)
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2064)
 */
export function rolledBy<T>(ratioPattern: Pattern<number>, pattern: Pattern<T>): Pattern<T> {
  const segmented = segment(1, ratioPattern);
  
  return innerJoin((arc: Span): Event<Pattern<T>>[] => {
    const ratioEvents = segmented(arc);
    const result: Event<Pattern<T>>[] = [];
    
    for (const ratioEvent of ratioEvents) {
      const ratio = ratioEvent.value;
      const rolled = rolledWith(ratio, pattern);
      
      result.push({
        ...ratioEvent,
        value: rolled,
      });
    }
    
    return result;
  });
}

/**
 * RolledWith - internal implementation of rolled
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * rolledWith :: Ratio Integer -> Pattern a -> Pattern a
 * rolledWith t = withEvents aux
 *   where
 *     aux es = concatMap steppityIn (groupBy (\a b -> whole a == whole b) $ isRev t es)
 *     isRev b = (\x -> if x > 0 then id else reverse) b
 *     steppityIn xs = mapMaybe (\(n, ev) -> timeguard n xs ev t) $ enumerate xs
 *     timeguard _ _ ev 0 = return ev
 *     timeguard n xs ev _ = shiftIt n (length xs) ev
 *     shiftIt n d (Event c (Just (Arc s e)) a' v) = do
 *       a'' <- subArc (Arc newS e) a'
 *       return (Event c (Just $ Arc newS e) a'' v)
 *       where
 *         newS = s + (dur * fromIntegral n)
 *         dur = (e - s) / ((1 / abs t) * fromIntegral d)
 *     shiftIt _ _ ev = return ev
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2067)
 */
export function rolledWith<T>(ratio: number, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    
    // Group events by their whole span
    const groups = new Map<string, Event<T>[]>();
    for (const event of events) {
      const key = `${event.whole.begin},${event.whole.end}`;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(event);
    }
    
    // Process each group
    const result: Event<T>[] = [];
    for (let group of groups.values()) {
      if (group.length === 0) continue;
      
      // Reverse if ratio is negative
      if (ratio < 0) {
        group = [...group].reverse();
      }
      
      const wholeSpan = group[0].whole;
      const s = wholeSpan.begin;
      const e = wholeSpan.end;
      
      // If ratio is 0, keep events as-is
      if (ratio === 0) {
        result.push(...group);
        continue;
      }
      
      // Calculate duration for each note's START offset
      // dur = (e - s) / ((1 / abs t) * fromIntegral d)
      const dur = (e - s) / ((1 / Math.abs(ratio)) * group.length);
      
      for (let i = 0; i < group.length; i++) {
        const event = group[i];
        const newS = s + (dur * i);
        // Keep original end - notes overlap!
        const newE = e;
        
        const newWhole: Span = { begin: newS, end: newE };
        
        // subArc (Arc newS e) a' - intersect with part
        const partBegin = Math.max(newS, event.part.begin);
        const partEnd = Math.min(newE, event.part.end);
        
        if (partBegin < partEnd) {
          // Check intersection with query arc
          if (partEnd > arc.begin && partBegin < arc.end) {
            const part: Span = {
              begin: Math.max(partBegin, arc.begin),
              end: Math.min(partEnd, arc.end),
            };
            
            result.push({
              whole: newWhole,
              part,
              value: event.value,
            });
          }
        }
      }
    }
    
    return result;
  };
}

/**
 * Off - superimpose offset and transformed version
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * off :: Pattern Time -> (Pattern a -> Pattern a) -> Pattern a -> Pattern a
 * off tp f p = innerJoin $ (\tv -> _off tv f p) <$> tp
 * 
 * _off :: Time -> (Pattern a -> Pattern a) -> Pattern a -> Pattern a
 * _off t f p = superimpose (f . (t `rotR`)) p
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2468)
 */
export function off<T>(
  timePattern: Pattern<Time>,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return innerJoin((arc: Span): Event<Pattern<T>>[] => {
    const timeEvents = timePattern(arc);
    const result: Event<Pattern<T>>[] = [];
    
    for (const timeEvent of timeEvents) {
      const t = timeEvent.value;
      // superimpose (f . (t `rotR`)) p
      const offset = superimpose((p) => transform(rotR(t, p)), pattern);
      
      result.push({
        ...timeEvent,
        value: offset,
      });
    }
    
    return result;
  });
}

/**
 * Offadd - offset with addition
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * offadd :: (Num a) => Pattern Time -> Pattern a -> Pattern a -> Pattern a
 * offadd tp pn p = off tp (+ pn) p
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2474)
 */
export function offadd(
  timePattern: Pattern<Time>,
  addPattern: Pattern<number>,
  pattern: Pattern<number>
): Pattern<number> {
  return off(timePattern, (p) => {
    // Add the two patterns
    return (arc: Span): Event<number>[] => {
      const pEvents = p(arc);
      const addEvents = addPattern(arc);
      
      const result: Event<number>[] = [];
      for (const pEvent of pEvents) {
        for (const addEvent of addEvents) {
          // Check if events overlap
          const overlapBegin = Math.max(pEvent.whole.begin, addEvent.whole.begin);
          const overlapEnd = Math.min(pEvent.whole.end, addEvent.whole.end);
          
          if (overlapBegin < overlapEnd) {
            result.push({
              whole: { begin: overlapBegin, end: overlapEnd },
              part: { begin: Math.max(overlapBegin, arc.begin), end: Math.min(overlapEnd, arc.end) },
              value: pEvent.value + addEvent.value,
            });
          }
        }
      }
      
      return result;
    };
  }, pattern);
}
