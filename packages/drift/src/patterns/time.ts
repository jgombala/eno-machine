/**
 * Drift Pattern Engine - Time Manipulation Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/UI.hs: trunc, linger, swingBy
 * - reference-tidal/tidal-core/src/Sound/Tidal/Core.hs: time manipulation
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Span, Time, Event } from '../types';
import { zoom, compress } from './transformations';
import { fast, slow, late, stack, pure, rotL } from './primitives';
import { squeezeJoin } from './chunking';
import { patternify2, restart } from './utilities';

/**
 * Trunc - truncate pattern to first n cycles
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * trunc :: Pattern Time -> Pattern a -> Pattern a
 * trunc = patternify _trunc
 * _trunc :: Time -> Pattern a -> Pattern a
 * _trunc t = compress (0, t/1)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 */
export function trunc<T>(t: number, pattern: Pattern<T>): Pattern<T> {
  return compress(0, t, pattern);
}

/**
 * Linger - zoom into part of pattern and speed up
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * linger :: Pattern Time -> Pattern a -> Pattern a
 * linger = patternify' _linger
 * 
 * _linger :: Time -> Pattern a -> Pattern a
 * _linger n p
 *   | n < 0 = _fast (1 / n) $ zoomArc (Arc (1 + n) 1) p
 *   | otherwise = _fast (1 / n) $ zoomArc (Arc 0 n) p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 786)
 */
export function linger<T>(t: number, pattern: Pattern<T>): Pattern<T> {
  if (t < 0) {
    return fast(1 / t, zoom(1 + t, 1, pattern));
  } else {
    return fast(1 / t, zoom(0, t, pattern));
  }
}

/**
 * SwingBy - add swing to pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * swingBy :: Pattern Time -> Pattern Time -> Pattern a -> Pattern a
 * swingBy x n = inside n (_swingBy x)
 * 
 * _swingBy :: Time -> Pattern a -> Pattern a
 * _swingBy x p = fastcat [_early x p, _late x p]
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 */
export function swingBy<T>(amount: number, n: number, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    const result: Event<T>[] = [];
    
    for (const event of events) {
      const cyclePos = event.whole.begin - Math.floor(event.whole.begin);
      const beatPos = cyclePos * n;
      const beatIndex = Math.floor(beatPos);
      
      // Apply swing on odd beats
      const offset = (beatIndex % 2 === 1) ? amount : -amount;
      
      result.push({
        ...event,
        whole: {
          begin: event.whole.begin + offset,
          end: event.whole.end + offset,
        },
        part: {
          begin: event.part.begin + offset,
          end: event.part.end + offset,
        },
      });
    }
    
    return result;
  };
}

/**
 * Swing - add default swing (1/3 amount, 2 subdivisions)
 */
export function swing<T>(pattern: Pattern<T>): Pattern<T> {
  return swingBy(1/3, 2, pattern);
}

/**
 * FastSqueeze - squeeze pattern into first part of each cycle
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * fastSqueeze :: Pattern Time -> Pattern a -> Pattern a
 * fastSqueeze = patternify _fastSqueeze
 * _fastSqueeze :: Time -> Pattern a -> Pattern a
 * _fastSqueeze t p = _fast t $ trunc (1/t) p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 */
export function fastSqueeze<T>(factor: number, pattern: Pattern<T>): Pattern<T> {
  return fast(factor, trunc(1/factor, pattern));
}

/**
 * SlowSqueeze - squeeze pattern into longer cycles
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * slowSqueeze :: Pattern Time -> Pattern a -> Pattern a
 * slowSqueeze = patternifySqueeze _slow
 * 
 * patternifySqueeze :: (a -> Pattern b -> Pattern c) -> (Pattern a -> Pattern b -> Pattern c)
 * patternifySqueeze f tv p = squeezeJoin $ (`f` p) <$> tv
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 508, 917)
 */
export function slowSqueeze<T>(factorPattern: Pattern<number>, pattern: Pattern<T>): Pattern<T> {
  // Map each factor to a slowed pattern
  const mapped = (arc: Span): Event<Pattern<T>>[] => {
    const factorEvents = factorPattern(arc);
    
    return factorEvents.map(e => ({
      ...e,
      value: slow(e.value, pattern),
    }));
  };
  
  return squeezeJoin(mapped);
}

/**
 * RepeatCycles - repeat pattern n times
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * repeatCycles :: Pattern Int -> Pattern a -> Pattern a
 * repeatCycles = patternify _repeatCycles
 * _repeatCycles :: Int -> Pattern a -> Pattern a
 * _repeatCycles n p = cat (replicate n p)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 580)
 */
export function repeatCycles<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  if (n <= 0) return pattern;

  // Split queries by cycle so we can map each cycle to its source cycle.
  const arcCyclesZW = (arc: Span): Span[] => {
    if (arc.begin === arc.end) {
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
  };

  return (arc: Span): Event<T>[] => {
    const cycles = arcCyclesZW(arc);
    const result: Event<T>[] = [];

    for (const cycleArc of cycles) {
      const cycle = Math.floor(cycleArc.begin);
      const sourceCycle = Math.floor(cycle / n);
      const delta = cycle - sourceCycle;

      const shiftedArc: Span = {
        begin: cycleArc.begin - delta,
        end: cycleArc.end - delta,
      };

      const events = pattern(shiftedArc).map((event) => ({
        ...event,
        whole: {
          begin: event.whole.begin + delta,
          end: event.whole.end + delta,
        },
        part: {
          begin: event.part.begin + delta,
          end: event.part.end + delta,
        },
      }));

      result.push(...events);
    }

    return result;
  };
}

/**
 * FastRepeatCycles - repeat pattern n times (same as repeatCycles)
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 586)
 */
export function fastRepeatCycles<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  return repeatCycles(n, pattern);
}

/**
 * FastGap - like fast but with gaps
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * _fastGap :: Time -> Pattern a -> Pattern a
 * _fastGap 0 _ = silence
 * _fastGap r p = splitQueries $ withResultTime (/ r) $ withQueryTime (* r) p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 550)
 */
export function fastGap<T>(factor: number, pattern: Pattern<T>): Pattern<T> {
  if (factor === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<T>[] => {
    // Query at faster rate
    const queryArc: Span = {
      begin: arc.begin * factor,
      end: arc.end * factor,
    };
    
    const events = pattern(queryArc);
    
    // Scale event times back down
    return events.map(e => ({
      ...e,
      whole: {
        begin: e.whole.begin / factor,
        end: e.whole.end / factor,
      },
      part: {
        begin: e.part.begin / factor,
        end: e.part.end / factor,
      },
    })).filter(e => e.whole.end > arc.begin && e.whole.begin < arc.end);
  };
}

/**
 * DensityGap - alias for fastGap
 */
export function densityGap<T>(factor: number, pattern: Pattern<T>): Pattern<T> {
  return fastGap(factor, pattern);
}

/**
 * SpaceOut - space out events by adding gaps
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * spaceOut :: [Time] -> Pattern a -> Pattern a
 * spaceOut xs p = stack $ map (\x -> x `rotR` p) xs
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 */
export function spaceOut<T>(times: number[], pattern: Pattern<T>): Pattern<T> {
  const patterns = times.map(t => late(t, pattern));
  return stack(...patterns);
}

/**
 * ribbon - loop pattern segment with offset and duration
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * _ribbon :: Time -> Time -> Pattern a -> Pattern a
 * _ribbon offset cycles pat = restart (_slow cycles $ pure True) $ offset `rotL` pat
 * 
 * ribbon :: Pattern Time -> Pattern Time -> Pattern a -> Pattern a
 * ribbon = patternify2 _ribbon
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2990)
 */
export function ribbon<T>(
  offsetPattern: Pattern<number>,
  cyclesPattern: Pattern<number>,
  pattern: Pattern<T>
): Pattern<T> {
  const _ribbon = (offset: number, cycles: number, pat: Pattern<T>): Pattern<T> => {
    const boolPat = slow(cycles, pure(true));
    const rotated = rotL(offset, pat);
    return restart(boolPat, rotated);
  };
  
  return patternify2(_ribbon, offsetPattern, cyclesPattern, pattern);
}

/**
 * rib - shorthand for ribbon
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2999)
 */
export function rib<T>(
  offsetPattern: Pattern<number>,
  cyclesPattern: Pattern<number>,
  pattern: Pattern<T>
): Pattern<T> {
  return ribbon(offsetPattern, cyclesPattern, pattern);
}
