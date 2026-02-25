/**
 * Drift Pattern Engine - Advanced Pattern Transformations
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/UI.hs: within, chunk
 * - reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs: filterWhen
 * - reference-tidal/tidal-core/src/Sound/Tidal/Time.hs: cyclePos
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Span, Time, Event } from '../types';
import { stack, slowcat, fastcat } from './combinators';
import { late } from './primitives';
import { choose } from './signals';

/**
 * Get position within cycle (0-1)
 * 
 * Inspired by TidalCycles: cyclePos t = t - sam t
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Time.hs
 */
function cyclePos(t: Time): Time {
  return t - Math.floor(t);
}

/**
 * Get start of cycle
 */
function sam(t: Time): Time {
  return Math.floor(t);
}

/**
 * Fast gap - compress pattern into first portion of cycle
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * _fastGap r p =
 *   splitQueries
 *     $ withResultArc
 *       (\(Arc s e) ->
 *           Arc
 *             (sam s + ((s - sam s) / r'))
 *             (sam s + ((e - sam s) / r')))
 *     $ p {query = f}
 *   where
 *     r' = max r 1
 *     mungeQuery t = sam t + min 1 (r' * cyclePos t)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs
 */
function fastGap<T>(factor: number, pattern: Pattern<T>): Pattern<T> {
  if (factor === 0) return () => [];
  
  const r = Math.max(factor, 1);
  
  return (arc: Span): Event<T>[] => {
    // Transform query arc: mungeQuery t = sam t + min 1 (r * cyclePos t)
    const mungeQuery = (t: Time): Time => sam(t) + Math.min(1, r * cyclePos(t));
    
    const queryArc: Span = {
      begin: mungeQuery(arc.begin),
      end: mungeQuery(arc.end),
    };
    
    // Skip zero-width queries at cycle boundary
    if (queryArc.begin === Math.ceil(arc.begin) && queryArc.begin === queryArc.end) {
      return [];
    }
    
    const events = pattern(queryArc);
    
    // Transform result arc: Arc (sam s + ((s - sam s) / r)) (sam s + ((e - sam s) / r))
    return events.map((e) => ({
      ...e,
      whole: {
        begin: sam(e.whole.begin) + (e.whole.begin - sam(e.whole.begin)) / r,
        end: sam(e.whole.end) + (e.whole.end - sam(e.whole.end)) / r,
      },
      part: {
        begin: sam(e.part.begin) + (e.part.begin - sam(e.part.begin)) / r,
        end: sam(e.part.end) + (e.part.end - sam(e.part.end)) / r,
      },
    }));
  };
}

/**
 * Filter events based on time test
 * 
 * Inspired by TidalCycles: filterWhen test p = p {query = filter (test . wholeStart) . query p}
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs
 */
function filterWhen<T>(
  test: (time: Time) => boolean,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span) => {
    const events = pattern(arc);
    return events.filter((e) => test(e.whole.begin));
  };
}

/**
 * Apply transformation within a time window
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * within (s, e) f p =
 *   stack
 *     [ filterWhen (\t -> cyclePos t >= s && cyclePos t < e) $ f p,
 *       filterWhen (\t -> not $ cyclePos t >= s && cyclePos t < e) p
 *     ]
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 * 
 * @param start - Start position in cycle (0-1)
 * @param end - End position in cycle (0-1)
 * @param transform - Transformation to apply
 * @param pattern - Pattern to transform
 * @returns Pattern with transformation applied within window
 * 
 * @example
 * // Apply fast 2 only in the second half of each cycle
 * within(0.5, 1.0, (p) => fast(2, p), pattern)
 */
export function within<T>(
  start: Time,
  end: Time,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  // Events within the window get transformed
  const insideWindow = filterWhen(
    (t) => {
      const pos = cyclePos(t);
      return pos >= start && pos < end;
    },
    transform(pattern)
  );
  
  // Events outside the window remain unchanged
  const outsideWindow = filterWhen(
    (t) => {
      const pos = cyclePos(t);
      return !(pos >= start && pos < end);
    },
    pattern
  );
  
  return stack(insideWindow, outsideWindow);
}

/**
 * Apply transformation within an arc
 * 
 * Inspired by TidalCycles: withinArc (Arc s e) = within (s, e)
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 */
export function withinArc<T>(
  arc: Span,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  return within(arc.begin, arc.end, transform, pattern);
}

/**
 * Divide pattern into chunks and apply transformation to each
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * _chunk n f p
 *   | n >= 0 = cat [withinArc (Arc (i % n) ((i + 1) % n)) f p | i <- [0 .. n - 1]]
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 * 
 * @param n - Number of chunks
 * @param transform - Transformation to apply to each chunk
 * @param pattern - Pattern to chunk
 * @returns Pattern divided into chunks with transformation applied
 * 
 * @example
 * // Divide into 4 chunks, apply fast 2 to each
 * chunk(4, (p) => fast(2, p), pattern)
 */
export function chunk<T>(
  n: number,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  if (n <= 0) return pattern;
  
  const chunks: Pattern<T>[] = [];
  
  for (let i = 0; i < n; i++) {
    const start = i / n;
    const end = (i + 1) / n;
    const transformed = transform(pattern);
    const windowed = filterWhen(
      (t) => {
        const pos = cyclePos(t);
        return pos >= start && pos < end;
      },
      transformed
    );
    chunks.push(windowed);
  }
  
  // Stack all chunks together
  return stack(...chunks);
}

/**
 * Compress pattern into a time window
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * compressArc (Arc s e) p
 *   | s > e = empty
 *   | s > 1 || e > 1 = empty
 *   | s < 0 || e < 0 = empty
 *   | otherwise = s `rotR` _fastGap (1 / (e - s)) p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs
 * 
 * @param start - Start of window (0-1)
 * @param end - End of window (0-1)
 * @param pattern - Pattern to compress
 * @returns Compressed pattern
 */
export function compress<T>(
  start: Time,
  end: Time,
  pattern: Pattern<T>
): Pattern<T> {
  // Validation
  if (start > end || start > 1 || end > 1 || start < 0 || end < 0) {
    return () => [];
  }
  
  const dur = end - start;
  const factor = 1 / dur;
  
  // TidalCycles: s `rotR` _fastGap (1 / (e - s)) p
  // rotR t = late t (shifts forward in time)
  return late(start, fastGap(factor, pattern));
}

/**
 * Zoom into a portion of the pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * zoomArc (Arc s e) p
 *   | s >= e = nothing
 *   | otherwise =
 *       withSteps (* d) $
 *         splitQueries $
 *           withResultArc (mapCycle ((/ d) . subtract s)) $
 *             withQueryArc (mapCycle ((+ s) . (* d))) p
 *   where d = e - s
 * 
 * mapCycle f (Arc s e) = Arc (sam' + f (s - sam')) (sam' + f (e - sam'))
 *   where sam' = sam s
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs
 * 
 * @param start - Start position (0-1)
 * @param end - End position (0-1)
 * @param pattern - Pattern to zoom
 * @returns Zoomed pattern
 */
export function zoom<T>(
  start: Time,
  end: Time,
  pattern: Pattern<T>
): Pattern<T> {
  if (start >= end) {
    return () => [];
  }
  
  const d = end - start;
  
  return (arc: Span) => {
    // Transform query arc using mapCycle ((+ s) . (* d))
    // mapCycle f (Arc s e) = Arc (sam' + f (s - sam')) (sam' + f (e - sam'))
    const samBegin = sam(arc.begin);
    const samEnd = sam(arc.end);
    
    const queryArc: Span = {
      begin: samBegin + start + (arc.begin - samBegin) * d,
      end: samEnd + start + (arc.end - samEnd) * d,
    };
    
    const events = pattern(queryArc);
    
    // Transform result arc using mapCycle ((/ d) . subtract s)
    // First subtract s, then divide by d
    return events.map((e) => {
      const wholeBeginSam = sam(e.whole.begin);
      const wholeEndSam = sam(e.whole.end);
      const partBeginSam = sam(e.part.begin);
      const partEndSam = sam(e.part.end);
      
      return {
        ...e,
        whole: {
          begin: wholeBeginSam + ((e.whole.begin - wholeBeginSam) - start) / d,
          end: wholeEndSam + ((e.whole.end - wholeEndSam) - start) / d,
        },
        part: {
          begin: partBeginSam + ((e.part.begin - partBeginSam) - start) / d,
          end: partEndSam + ((e.part.end - partEndSam) - start) / d,
        },
      };
    });
  };
}

/**
 * Repeat each event n times
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * _ply n pat = squeezeJoin $ _fast n . pure <$> pat
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 * 
 * @param n - Number of repetitions
 * @param pattern - Pattern to repeat
 * @returns Pattern with each event repeated
 */
export function ply<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  if (n <= 1) return pattern;
  
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    const result: Event<T>[] = [];
    
    for (const event of events) {
      const eventDur = event.whole.end - event.whole.begin;
      const subDur = eventDur / n;
      const value = scaleEventValue(event.value, n);
      
      for (let i = 0; i < n; i++) {
        result.push({
          ...event,
          value,
          whole: {
            begin: event.whole.begin + i * subDur,
            end: event.whole.begin + (i + 1) * subDur,
          },
          part: {
            begin: Math.max(event.part.begin, event.whole.begin + i * subDur),
            end: Math.min(event.part.end, event.whole.begin + (i + 1) * subDur),
          },
        });
      }
    }
    
    return result;
  };
}

function scaleEventValue<T>(value: T, factor: number): T {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return value;
  }
  const wrapped = value as Record<string, unknown>;
  const next: Record<string, unknown> = { ...wrapped };

  if (typeof next.legato === 'number') {
    next.legato = next.legato / factor;
  }
  if (next._controls && typeof next._controls === 'object' && !Array.isArray(next._controls)) {
    const controls = { ...(next._controls as Record<string, unknown>) };
    if (controls.legato !== undefined) {
      controls.legato = scaleControl(controls.legato, factor);
    }
    next._controls = controls;
  }

  return next as T;
}

function scaleControl(control: unknown, factor: number): unknown {
  if (typeof control === 'number') {
    return control / factor;
  }
  if (typeof control === 'function') {
    const pattern = control as Pattern<unknown>;
    return (arc: Span): Event<unknown>[] =>
      pattern(arc).map((event) => ({
        ...event,
        value: typeof event.value === 'number' ? event.value / factor : event.value,
      }));
  }
  return control;
}

/**
 * Sample pattern at regular intervals
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * _segment n p = setSteps (Just n) $ _fast n (pure id) <* p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 * 
 * @param n - Number of segments per cycle
 * @param pattern - Pattern to segment
 * @returns Pattern sampled at regular intervals
 */
export function segment<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const result: Event<T>[] = [];

    const valueAtTime = (time: Time): T | undefined => {
      const sampleArc: Span = { begin: time, end: time + 1e-6 };
      const events = pattern(sampleArc);
      if (events.length === 0) {
        return undefined;
      }
      const match = events.find((event) => event.whole.begin <= time && event.whole.end > time);
      return match ? match.value : events[0].value;
    };

    // For each segment in the query arc
    const startSeg = Math.floor(arc.begin * n);
    const endSeg = Math.ceil(arc.end * n);

    for (let i = startSeg; i < endSeg; i++) {
      const segStart = i / n;
      const segEnd = (i + 1) / n;

      const value = valueAtTime(segStart);
      if (value === undefined) {
        continue;
      }

      const segArc: Span = {
        begin: Math.max(arc.begin, segStart),
        end: Math.min(arc.end, segEnd),
      };

      result.push({
        value,
        whole: {
          begin: segStart,
          end: segEnd,
        },
        part: {
          begin: segArc.begin,
          end: segArc.end,
        },
      });
    }

    return result;
  };
}

/**
 * Slice pattern and rearrange
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * _bite n ipat pat = squeezeJoin $ zoomslice <$> ipat
 *   where
 *     zoomslice i = zoom (i' / fromIntegral n, (i' + 1) / fromIntegral n) pat
 *       where i' = fromIntegral $ i `mod` n
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 * 
 * @param n - Number of slices
 * @param indices - Pattern of slice indices to play
 * @param pattern - Pattern to slice
 * @returns Sliced and rearranged pattern
 */
export function bite<T>(n: number, indices: Pattern<number>, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const indexEvents = indices(arc);
    const result: Event<T>[] = [];
    
    for (const indexEvent of indexEvents) {
      const i = Math.floor(indexEvent.value) % n;
      const sliceStart = i / n;
      const sliceEnd = (i + 1) / n;
      
      // Zoom into this slice
      const zoomed = zoom(sliceStart, sliceEnd, pattern);
      
      // Query the zoomed pattern for this event's timespan
      const events = zoomed(indexEvent.part);
      
      // Map events to the index event's timespan
      for (const event of events) {
        const eventPos = (event.whole.begin - Math.floor(event.whole.begin));
        const eventDur = event.whole.end - event.whole.begin;
        
        result.push({
          ...event,
          whole: {
            begin: indexEvent.whole.begin + eventPos * (indexEvent.whole.end - indexEvent.whole.begin),
            end: indexEvent.whole.begin + (eventPos + eventDur) * (indexEvent.whole.end - indexEvent.whole.begin),
          },
          part: {
            begin: Math.max(indexEvent.part.begin, indexEvent.whole.begin + eventPos * (indexEvent.whole.end - indexEvent.whole.begin)),
            end: Math.min(indexEvent.part.end, indexEvent.whole.begin + (eventPos + eventDur) * (indexEvent.whole.end - indexEvent.whole.begin)),
          },
        });
      }
    }
    
    return result;
  };
}

/**
 * Within' - alternative version of within with "split apply combine" paradigm
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * within' :: (Time, Time) -> (Pattern a -> Pattern a) -> Pattern a -> Pattern a
 * within' a@(s, e) f p =
 *   stack
 *     [ filterWhen (\t -> cyclePos t >= s && cyclePos t < e) $ compress a $ f $ zoom a p,
 *       filterWhen (\t -> not $ cyclePos t >= s && cyclePos t < e) p
 *     ]
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 838)
 */
export function withinPrime<T>(
  start: number,
  end: number,
  fn: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  const insideWindow = filterWhen(
    (t: Time) => {
      const pos = cyclePos(t);
      return pos >= start && pos < end;
    },
    compress(start, end, fn(zoom(start, end, pattern)))
  );
  
  const outsideWindow = filterWhen(
    (t: Time) => {
      const pos = cyclePos(t);
      return !(pos >= start && pos < end);
    },
    pattern
  );
  
  return stack(insideWindow, outsideWindow);
}

/**
 * RevArc - reverse the part of the pattern sliced out by the (start, end) pair
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * revArc :: (Time, Time) -> Pattern a -> Pattern a
 * revArc a = within a rev
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 849)
 */
export function revArc<T>(start: number, end: number, pattern: Pattern<T>): Pattern<T> {
  const { rev } = require('./primitives');
  return within(start, end, rev, pattern);
}

/**
 * Spread - apply function with different parameters from list using slowcat
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * spread :: (a -> t -> Pattern b) -> [a] -> t -> Pattern b
 * spread f xs p = slowcat $ map (`f` p) xs
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 631)
 */
export function spread<A, T, B>(
  fn: (param: A, pattern: Pattern<T>) => Pattern<B>,
  params: A[],
  pattern: Pattern<T>
): Pattern<B> {
  const patterns = params.map(param => fn(param, pattern));
  return slowcat(...patterns);
}

/**
 * Slowspread - alias for spread
 */
export function slowspread<A, T, B>(
  fn: (param: A, pattern: Pattern<T>) => Pattern<B>,
  params: A[],
  pattern: Pattern<T>
): Pattern<B> {
  return spread(fn, params, pattern);
}

/**
 * Fastspread - like spread but squashed into single cycle
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * fastspread :: (a -> t -> Pattern b) -> [a] -> t -> Pattern b
 * fastspread f xs p = fastcat $ map (`f` p) xs
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 644)
 */
export function fastspread<A, T, B>(
  fn: (param: A, pattern: Pattern<T>) => Pattern<B>,
  params: A[],
  pattern: Pattern<T>
): Pattern<B> {
  const patterns = params.map(param => fn(param, pattern));
  return fastcat(...patterns);
}

/**
 * SpreadChoose - like spread but picks values at random
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * spreadChoose :: (t -> t1 -> Pattern b) -> [t] -> t1 -> Pattern b
 * spreadChoose f vs p = do
 *   v <- _segment 1 (choose vs)
 *   f v p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 663)
 */
export function spreadChoose<A, T, B>(
  fn: (param: A, pattern: Pattern<T>) => Pattern<B>,
  params: A[],
  pattern: Pattern<T>
): Pattern<B> {
  // Choose a parameter value per cycle
  const paramPattern = segment(1, choose(params));
  
  // Apply function with chosen parameter
  return (arc: Span): Event<B>[] => {
    const paramEvents = paramPattern(arc);
    const result: Event<B>[] = [];
    
    for (const paramEvent of paramEvents) {
      const transformedPattern = fn(paramEvent.value, pattern);
      const events = transformedPattern({
        begin: paramEvent.part.begin,
        end: paramEvent.part.end,
      });
      result.push(...events);
    }
    
    return result;
  };
}

/**
 * Spreadr - alias for spreadChoose
 */
export function spreadr<A, T, B>(
  fn: (param: A, pattern: Pattern<T>) => Pattern<B>,
  params: A[],
  pattern: Pattern<T>
): Pattern<B> {
  return spreadChoose(fn, params, pattern);
}

/**
 * SpreadPrime (spread') - monadic spread with pattern of parameters
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * spread' :: (Monad m) => (a -> b -> m c) -> m a -> b -> m c
 * spread' f vpat pat = vpat >>= \v -> f v pat
 * ```
 * 
 * Takes a pattern of parameters instead of a list, allowing polyphonic parameters.
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 656)
 */
export function spreadPrime<A, T, B>(
  fn: (param: A, pattern: Pattern<T>) => Pattern<B>,
  paramPattern: Pattern<A>,
  pattern: Pattern<T>
): Pattern<B> {
  // Monadic bind: for each parameter value in paramPattern, apply fn
  return (arc: Span): Event<B>[] => {
    const paramEvents = paramPattern(arc);
    const result: Event<B>[] = [];
    
    for (const paramEvent of paramEvents) {
      const transformedPattern = fn(paramEvent.value, pattern);
      const events = transformedPattern({
        begin: paramEvent.part.begin,
        end: paramEvent.part.end,
      });
      result.push(...events);
    }
    
    return result;
  };
}

/**
 * Index - slice pattern into segments and select by index pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * index :: (Real b) => b -> Pattern b -> Pattern c -> Pattern c
 * index sz indexpat pat =
 *   spread' (zoom' $ toRational sz) (toRational . (* (1 - sz)) <$> indexpat) pat
 *   where zoom' tSz s = zoomArc (Arc s (s + tSz))
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1017)
 */
export function index<T>(
  size: number,
  indexPattern: Pattern<number>,
  pattern: Pattern<T>
): Pattern<T> {
  // Create a pattern of start positions: index * (1 - size)
  const startPattern = (arc: Span): Event<number>[] => {
    const indexEvents = indexPattern(arc);
    return indexEvents.map(e => ({
      ...e,
      value: e.value * (1 - size),
    }));
  };
  
  // zoom' function: zoom into arc from s to s+size
  const zoomFn = (start: number, pat: Pattern<T>): Pattern<T> => {
    return zoom(start, start + size, pat);
  };
  
  return spreadPrime(zoomFn, startPattern, pattern);
}

/**
 * compressTo - compress pattern to specified time range (with rotation)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * compressTo :: (Time, Time) -> Pattern a -> Pattern a
 * compressTo (s, e) = compressArcTo (Arc s e)
 * 
 * compressArcTo :: Arc -> Pattern a -> Pattern a
 * compressArcTo (Arc s e) = compressArc (Arc (cyclePos s) (e - sam s))
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 577)
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 665)
 */
export function compressTo<T>(start: number, end: number, pattern: Pattern<T>): Pattern<T> {
  // Haskell: compressArcTo (Arc s e) = compressArc (Arc (cyclePos s) (e - sam s))
  // cyclePos s = s - sam s (position within cycle)
  const sam = Math.floor(start);
  const cyclePos = start - sam;
  const duration = end - sam;
  return compress(cyclePos, duration, pattern);
}
