/**
 * Drift Pattern Engine - Pattern Combinators
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - src/Sound/Tidal/Pattern.hs: stack, fastcat, slowcat
 * - src/Sound/Tidal/UI.hs: Pattern combination functions
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span } from '../types';

/**
 * Stack patterns - play multiple patterns simultaneously (polyphony)
 * Inspired by TidalCycles' stack function
 * 
 * In TidalCycles, stack combines patterns by overlaying their events.
 * All patterns are queried with the same arc and events are merged.
 * 
 * @param patterns - Array of patterns to stack
 * @returns Combined pattern with all events
 */
export function stack<T>(...patterns: Pattern<T>[]): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const allEvents: Event<T>[] = [];
    
    // Query each pattern with the same arc and collect all events
    for (const pattern of patterns) {
      const events = pattern(arc);
      allEvents.push(...events);
    }
    
    return allEvents;
  };
}

/**
 * Fastcat - concatenate patterns in sequence, cycling through them quickly
 * Inspired by TidalCycles' fastcat
 * 
 * Each pattern gets 1/n of a cycle where n is the number of patterns.
 * Pattern 0 plays in [0, 1/n), pattern 1 in [1/n, 2/n), etc.
 * 
 * @param patterns - Array of patterns to concatenate
 * @returns Sequential pattern
 */
export function fastcat<T>(...patterns: Pattern<T>[]): Pattern<T> {
  if (patterns.length === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<T>[] => {
    const allEvents: Event<T>[] = [];
    const n = patterns.length;
    const stepSize = 1 / n;
    
    // Helper to get cycle number
    const sam = (t: number) => Math.floor(t);
    
    // Find all cycles that overlap with the query arc
    // Match Haskell: [floor s .. ceiling e - 1]
    const firstCycle = Math.floor(arc.begin);
    const lastCycle = Math.ceil(arc.end) - 1;
    
    for (let cycle = firstCycle; cycle <= lastCycle; cycle++) {
      const cycleArc: Span = { begin: cycle, end: cycle + 1 };
      
      // Only process if this cycle overlaps the query arc
      if (cycleArc.end > arc.begin && cycleArc.begin < arc.end) {
        // Query each pattern in its time slot
        for (let i = 0; i < n; i++) {
          const slotStart = cycle + i * stepSize;
          const slotEnd = cycle + (i + 1) * stepSize;
          const slotArc: Span = { begin: slotStart, end: slotEnd };
          
          // Only query if slot overlaps with query arc
          if (slotArc.end > arc.begin && slotArc.begin < arc.end) {
            // Map the slot to a full cycle using absolute time so nested patterns can advance
            const patternArc: Span = {
              begin: cycle + (slotArc.begin - slotStart) / stepSize,
              end: cycle + (slotArc.end - slotStart) / stepSize,
            };
            
            const events = patterns[i](patternArc);
            
            // Map events back to the slot time
            const mappedEvents = events.map((e) => ({
              ...e,
              whole: {
                begin: slotStart + (e.whole.begin - cycle) * stepSize,
                end: slotStart + (e.whole.end - cycle) * stepSize,
              },
              part: {
                begin: slotStart + (e.part.begin - cycle) * stepSize,
                end: slotStart + (e.part.end - cycle) * stepSize,
              },
            })).filter(e => e.part.begin < e.part.end); // Filter out zero-length events
            
            allEvents.push(...mappedEvents);
          }
        }
      }
    }
    
    return allEvents;
  };
}

/**
 * Slowcat - concatenate patterns in sequence, each taking one full cycle
 * Inspired by TidalCycles' slowcat
 * 
 * Pattern 0 plays in cycle 0, pattern 1 in cycle 1, etc.
 * After all patterns play, it loops back to pattern 0.
 * 
 * @param patterns - Array of patterns to concatenate
 * @returns Sequential pattern
 */
export function slowcat<T>(...patterns: Pattern<T>[]): Pattern<T> {
  if (patterns.length === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<T>[] => {
    const allEvents: Event<T>[] = [];
    const n = patterns.length;
    
    // Find all cycles that overlap with the query arc
    const firstCycle = Math.floor(arc.begin);
    const lastCycle = Math.floor(arc.end);
    
    for (let cycle = firstCycle; cycle <= lastCycle; cycle++) {
      const cycleArc: Span = { begin: cycle, end: cycle + 1 };
      
      // Only process if this cycle overlaps the query arc
      if (cycleArc.end > arc.begin && cycleArc.begin < arc.end) {
        // Determine which pattern to play in this cycle
        const patternIndex = cycle % n;
        const pattern = patterns[patternIndex < 0 ? patternIndex + n : patternIndex];
        // Match Strudel's slowcat offset so cycles aren't skipped.
        const offset = cycle - Math.floor(cycle / n);
        const patternArc: Span = {
          begin: Math.max(arc.begin, cycleArc.begin) - offset,
          end: Math.min(arc.end, cycleArc.end) - offset,
        };

        const events = pattern(patternArc).map((event) => ({
          ...event,
          whole: {
            begin: event.whole.begin + offset,
            end: event.whole.end + offset,
          },
          part: {
            begin: event.part.begin + offset,
            end: event.part.end + offset,
          },
        }));
        allEvents.push(...events);
      }
    }
    
    return allEvents;
  };
}

/**
 * Cat - alias for fastcat (common TidalCycles usage)
 */
export const cat = slowcat;

/**
 * Append - concatenate two patterns sequentially
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * append :: Pattern a -> Pattern a -> Pattern a
 * append a b = cat [a, b]
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs
 * 
 * @param a - First pattern
 * @param b - Second pattern
 * @returns Pattern with a in first cycle, b in second cycle
 */
export function append<T>(a: Pattern<T>, b: Pattern<T>): Pattern<T> {
  return slowcat(a, b);
}

/**
 * FastAppend - append but twice as fast
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * fastAppend a b = _fast 2 $ append a b
 * ```
 */
export function fastAppend<T>(a: Pattern<T>, b: Pattern<T>): Pattern<T> {
  // Import fast locally to avoid circular dependency
  return (arc: Span): Event<T>[] => {
    const appended = append(a, b);
    // Query at double speed
    const fastArc: Span = {
      begin: arc.begin * 2,
      end: arc.end * 2,
    };
    const events = appended(fastArc);
    
    // Compress events back to original time
    return events.map(e => ({
      ...e,
      whole: {
        begin: e.whole.begin / 2,
        end: e.whole.end / 2,
      },
      part: {
        begin: e.part.begin / 2,
        end: e.part.end / 2,
      },
    }));
  };
}

/**
 * TimeCat - concatenate patterns with relative durations
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * timeCat tps = setSteps (Just total) $ stack $ 
 *   map (\(s, e, p) -> compressArc (Arc (s / total) (e / total)) p) $ 
 *   arrange 0 $ filter (\(t, _) -> t > 0) $ tps
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs
 * 
 * @param patterns - Array of [duration, pattern] pairs
 * @returns Combined pattern with proportional durations
 * 
 * @example
 * // First pattern takes 1 unit, second takes 2 units
 * timeCat([[1, patternA], [2, patternB]])
 */
export function timeCat<T>(patterns: Array<[number, Pattern<T>]>): Pattern<T> {
  if (patterns.length === 0) return () => [];
  if (patterns.length === 1) return patterns[0][1];
  
  const filtered = patterns.filter(([dur]) => dur > 0);
  if (filtered.length === 0) return () => [];
  
  const total = filtered.reduce((sum, [dur]) => sum + dur, 0);
  
  // Arrange patterns with start/end times
  const arranged: Array<[number, number, Pattern<T>]> = [];
  let currentTime = 0;
  for (const [dur, pattern] of filtered) {
    arranged.push([currentTime, currentTime + dur, pattern]);
    currentTime += dur;
  }
  
  // Compress each pattern into its time slot and stack
  return (arc: Span): Event<T>[] => {
    const allEvents: Event<T>[] = [];
    
    for (const [start, end, pattern] of arranged) {
      const sliceStart = start / total;
      const sliceEnd = end / total;
      const sliceDur = sliceEnd - sliceStart;
      
      // Query pattern at compressed time
      const cycle = Math.floor(arc.begin);
      const queryArc: Span = {
        begin: (arc.begin - cycle) / sliceDur,
        end: (arc.end - cycle) / sliceDur,
      };
      
      const events = pattern(queryArc);
      
      // Map events to compressed time slot
      for (const event of events) {
        const eventCycle = Math.floor(event.whole.begin);
        const eventPos = event.whole.begin - eventCycle;
        const eventDur = event.whole.end - event.whole.begin;
        
        allEvents.push({
          ...event,
          whole: {
            begin: cycle + sliceStart + eventPos * sliceDur,
            end: cycle + sliceStart + (eventPos + eventDur) * sliceDur,
          },
          part: {
            begin: Math.max(arc.begin, cycle + sliceStart + eventPos * sliceDur),
            end: Math.min(arc.end, cycle + sliceStart + (eventPos + eventDur) * sliceDur),
          },
        });
      }
    }
    
    return allEvents;
  };
}

/**
 * Wedge - split cycle between two patterns
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * _wedge t p p' = overlay (_fastGap (1 / t) p) (t `rotR` _fastGap (1 / (1 - t)) p')
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 * 
 * @param ratio - How much of cycle for first pattern (0-1)
 * @param a - First pattern
 * @param b - Second pattern
 * @returns Combined pattern
 * 
 * @example
 * // First pattern in first quarter, second in remaining 3/4
 * wedge(0.25, patternA, patternB)
 */
export function wedge<T>(ratio: number, a: Pattern<T>, b: Pattern<T>): Pattern<T> {
  if (ratio <= 0) return b;
  if (ratio >= 1) return a;
  
  return (arc: Span): Event<T>[] => {
    // First pattern compressed into first portion
    const aFactor = 1 / ratio;
    const aArc: Span = {
      begin: arc.begin * aFactor,
      end: Math.min(arc.end * aFactor, Math.floor(arc.begin) + 1),
    };
    const aEvents = a(aArc);
    const aCompressed = aEvents.map(e => ({
      ...e,
      whole: {
        begin: Math.floor(e.whole.begin) + (e.whole.begin - Math.floor(e.whole.begin)) / aFactor,
        end: Math.floor(e.whole.end) + (e.whole.end - Math.floor(e.whole.end)) / aFactor,
      },
      part: {
        begin: Math.floor(e.part.begin) + (e.part.begin - Math.floor(e.part.begin)) / aFactor,
        end: Math.floor(e.part.end) + (e.part.end - Math.floor(e.part.end)) / aFactor,
      },
    })).filter(e => e.whole.end > arc.begin && e.whole.begin < arc.end);
    
    // Second pattern compressed into remaining portion, shifted
    const bFactor = 1 / (1 - ratio);
    const bArc: Span = {
      begin: (arc.begin - ratio) * bFactor,
      end: (arc.end - ratio) * bFactor,
    };
    const bEvents = b(bArc);
    const bCompressed = bEvents.map(e => ({
      ...e,
      whole: {
        begin: Math.floor(e.whole.begin) + ratio + (e.whole.begin - Math.floor(e.whole.begin)) / bFactor,
        end: Math.floor(e.whole.end) + ratio + (e.whole.end - Math.floor(e.whole.end)) / bFactor,
      },
      part: {
        begin: Math.floor(e.part.begin) + ratio + (e.part.begin - Math.floor(e.part.begin)) / bFactor,
        end: Math.floor(e.part.end) + ratio + (e.part.end - Math.floor(e.part.end)) / bFactor,
      },
    })).filter(e => e.whole.end > arc.begin && e.whole.begin < arc.end);
    
    return [...aCompressed, ...bCompressed];
  };
}

/**
 * Overlay - alias for stack(a, b)
 * Layers two patterns on top of each other
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs
 */
export function overlay<T>(a: Pattern<T>, b: Pattern<T>): Pattern<T> {
  return stack(a, b);
}

/**
 * Unwrap - flatten a pattern of patterns
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * unwrap :: Pattern (Pattern a) -> Pattern a
 * unwrap pp = pp {query = q, pureValue = Nothing}
 *   where
 *     q st =
 *       concatMap
 *         ( \(Event c w p v) ->
 *             mapMaybe (munge c w p) $ query v st {arc = p}
 *         )
 *         (query pp st)
 *     munge oc ow op (Event ic iw ip v') =
 *       do
 *         w' <- subMaybeArc ow iw
 *         p' <- subArc op ip
 *         return (Event (combineContexts [ic, oc]) w' p' v')
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 227)
 */
export function unwrap<T>(patternOfPatterns: Pattern<Pattern<T>>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const outerEvents = patternOfPatterns(arc);
    const result: Event<T>[] = [];
    
    for (const outerEvent of outerEvents) {
      const innerPattern = outerEvent.value;
      const queryArc = outerEvent.part;
      
      const innerEvents = innerPattern(queryArc);
      
      for (const innerEvent of innerEvents) {
        // Munge: combine outer and inner event spans
        const wholeIntersection = intersectSpans(outerEvent.whole, innerEvent.whole);
        const partIntersection = intersectSpans(outerEvent.part, innerEvent.part);
        
        if (wholeIntersection && partIntersection) {
          result.push({
            whole: wholeIntersection,
            part: partIntersection,
            value: innerEvent.value,
          });
        }
      }
    }
    
    return result;
  };
}

/**
 * Helper: Intersect two spans
 */
function intersectSpans(a: Span, b: Span): Span | null {
  const begin = Math.max(a.begin, b.begin);
  const end = Math.min(a.end, b.end);
  
  if (begin >= end) return null;
  
  return { begin, end };
}

/**
 * Patternify - lift a function to work with patterns
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * patternify :: (t1 -> t2 -> Pattern a) -> Pattern t1 -> t2 -> Pattern a
 * patternify f (Pattern _ _ (Just a)) b = f a b
 * patternify f pa p = innerJoin $ (`f` p) <$> pa
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 894)
 */
export function patternify<A, B, C>(
  f: (a: A, b: B) => Pattern<C>
): (a: A | Pattern<A>, b: B) => Pattern<C> {
  return (a: A | Pattern<A>, b: B): Pattern<C> => {
    if (typeof a === 'function') {
      // a is a Pattern<A>
      const pa = a as Pattern<A>;
      return innerJoin((arc: Span) => {
        const events = pa(arc);
        return events.map(e => ({
          ...e,
          value: f(e.value, b),
        }));
      });
    } else {
      // a is a static value
      return f(a as A, b);
    }
  };
}

/**
 * InnerJoin - flatten pattern of patterns, structure from inner
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * innerJoin :: Pattern (Pattern b) -> Pattern b
 * innerJoin pp' = pp' {query = q, pureValue = Nothing}
 *   where
 *     q st = concatMap (\(Event c _ _ v) -> mapMaybe (munge c) $ query v st) (query pp' st)
 *     munge oc (Event ic iw ip v) = Event (combineContexts [ic, oc]) iw ip v <$ subArc (arc st) ip
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 244)
 */
export function innerJoin<T>(patternOfPatterns: Pattern<Pattern<T>>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const outerEvents = patternOfPatterns(arc);
    const result: Event<T>[] = [];
    
    for (const outerEvent of outerEvents) {
      const innerPattern = outerEvent.value;
      // Query inner patterns within the outer event's active span to avoid
      // duplicating events across unrelated outer occurrences.
      const innerEvents = innerPattern(outerEvent.part);
      
      for (const innerEvent of innerEvents) {
        // Only include if inner event's part intersects with query arc
        const partIntersection = intersectSpans(arc, innerEvent.part);
        
        if (partIntersection) {
          result.push({
            whole: innerEvent.whole,
            part: partIntersection,
            value: innerEvent.value,
          });
        }
      }
    }
    
    return result;
  };
}
