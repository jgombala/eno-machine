/**
 * Drift - Pattern Runtime Engine
 * Copyright (C) 2025 Eno Machine Contributors
 *
 * This implementation is informed by TidalCycles (GPL-3.0)
 * Original TidalCycles: (c) Alex McLean and contributors
 * https://codeberg.org/uzu/tidal
 * Reference: tidal-core/src/Sound/Tidal/UI.hs, Pattern.hs
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span, Time } from '../types';
import { slowcat, fastcat } from './combinators';

// Re-export combinators
export { stack, fastcat, slowcat, cat, timeCat, overlay, unwrap, patternify, innerJoin } from './combinators';
export { inside, outside, loopFirst, fit, fitPrime, randcat, wrandcat, squeeze, select, selectF, mono } from './combinators-advanced';

// Re-export euclidean rhythms
export { bjorklund, euclid, euclidInv, euclidOff, euclidFull, eoff, euclidOffBool, distrib } from './euclidean';

// Re-export filters
export { filterValues, mask, struct, degradeBy, degrade, unDegradeBy, degradeOverBy } from './filters';

// Re-export probabilistic
export { sometimesBy, sometimes, often, rarely, almostNever, almostAlways, never, always, someCyclesBy, someCycles, sometimesByPrime, sometimesPrime, oftenPrime, rarelyPrime, almostNeverPrime, almostAlwaysPrime, somecyclesBy, somecycles } from './probabilistic';

// Re-export signals
export { rand, irand, sine, sine2, cosine, saw, saw2, isaw, tri, tri2, square, square2, perlin, range, choose, wchoose, wchooseBy, chooseBy, cycleChoose, normal, brand, brandBy, perlinWith, envL, envLR, sig, perlin2With, perlin2, xorwise, timeToIntSeed, intSeedToRand, timeToRand, timeToRands } from './signals';

// Re-export conditional
export { when, whenT, every, everyPrime, whenmod, foldEvery, ifp, superimpose } from './conditional';

// Re-export transformations
export { within, withinArc, withinPrime, revArc, chunk, compress, compressTo, zoom, ply, segment, bite, spread, slowspread, fastspread, spreadChoose, spreadr, spreadPrime, index } from './transformations';

// Re-export spatial
export { pan, jux, juxBy, juxPrime, type PannedValue } from './spatial';

// Re-export filters (fade functions)
export { fadeIn, fadeOut, fadeInFrom, fadeOutFrom } from './filters';

// Re-export time functions
export { trunc, linger, swingBy, swing, fastSqueeze, slowSqueeze, repeatCycles, fastRepeatCycles, fastGap, densityGap, spaceOut, ribbon, rib } from './time';

// Re-export pattern replace/rotate functions
export { prrw, prr, preplace, prep, preplace1, preplaceWith, prw, preplaceWith1, prw1, protate, prot, prot1 } from './pattern-replace';

// Re-export arithmetic operations
export { add, subtract, multiply, divide, mod, pow } from './arithmetic';

// Re-export rearrangement functions
export { randrun, shuffle, scramble, toScale, toScalePrime } from './rearrange';

// Re-export utility functions
export { brak, inv, invert, pequal, discretise, toMIDI, beat, enclosingArc, layer, arpeggiate, arpg, pickF, swap, stutter, spreadf, sseq, sseqs, press, pressBy, wedge, snowball, chromaticiseBy, chromaticizeBy, soak } from './utilities';

// Re-export structure functions
export { permstep, substruct, randArcs, randStruct, stripe, slowstripe } from './structure';

// Re-export advanced functions
export { stretch, timeLoop, seqPLoop, seqP, ur, inhabit, flatpat } from './advanced';

// Re-export binary/ascii functions
export { binary, binaryN, ascii, necklace } from './binary';

// Re-export arpeggio functions
export { arp, arpWith, rolled, rolledBy, rolledWith, off, offadd } from './arpeggio';

// Re-export NEW chunking functions (fit, chunk, squeeze already exist elsewhere)
export { chunkPrime, squeezeJoin } from './chunking';

// Re-export sew
export { sew } from './sew';

// Re-export conditional-advanced
export { whileFunc, stitch, unjoin, into } from './conditional-advanced';

/**
 * Get the start of the cycle for a given time
 * Inspired by TidalCycles' sam function
 */
function sam(t: Time): Time {
  return Math.floor(t);
}

/**
 * Generate cycle arcs that overlap with the given arc
 * Inspired by TidalCycles' cycleArcsInArc
 */
function cycleArcsInArc(arc: Span): Span[] {
  const firstCycle = sam(arc.begin);
  const lastCycle = sam(arc.end);
  const cycles: Span[] = [];

  for (let cycle = firstCycle; cycle <= lastCycle; cycle++) {
    const cycleArc: Span = { begin: cycle, end: cycle + 1 };
    // Only include if it overlaps with query arc
    if (cycleArc.end > arc.begin && cycleArc.begin < arc.end) {
      cycles.push(cycleArc);
    }
  }

  return cycles;
}

/**
 * Creates a pattern from a sequence of values
 * Each value occupies an equal portion of the cycle
 * Pattern repeats infinitely across all cycles
 * @param items - Array of values (null represents silence/rest)
 * @returns Pattern that generates events for the sequence
 */
export function sequence<T>(items: (T | null)[]): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const events: Event<T>[] = [];
    const stepSize = 1 / items.length;

    // Generate events for all cycles that overlap with the query arc
    const cycles = cycleArcsInArc(arc);

    cycles.forEach((cycleArc) => {
      const cycleStart = cycleArc.begin;

      items.forEach((item, i) => {
        if (item === null) return; // Skip rests

        // Calculate event position within this cycle
        const start = cycleStart + i * stepSize;
        const end = start + stepSize;

        // Only include events that overlap with the query arc
        if (start < arc.end && end > arc.begin) {
          events.push({
            value: item,
            whole: { begin: start, end },
            part: {
              begin: Math.max(start, arc.begin),
              end: Math.min(end, arc.end),
            },
          });
        }
      });
    });

    return events;
  };
}

/**
 * Slows down a pattern by a factor
 * Stretches time - a factor of 2 makes the pattern take twice as long
 * Inspired by TidalCycles: _slow r = _fast (1/r)
 * @param factor - Speed multiplier (> 1 = slower, < 1 = faster)
 * @param pattern - Pattern to slow down
 * @returns Slowed pattern
 */
export function slow<T>(factor: number, pattern: Pattern<T>): Pattern<T> {
  if (factor === 0) {
    return () => []; // silence
  }
  return fast(1 / factor, pattern);
}

/**
 * Speeds up a pattern by a factor
 * Compresses time - a factor of 2 makes the pattern play twice as fast
 * Inspired by TidalCycles: withQueryTime (* rate) $ withResultTime (/ rate)
 * @param factor - Speed multiplier (> 1 = faster, < 1 = slower)
 * @param pattern - Pattern to speed up
 * @returns Faster pattern
 */
export function fast<T>(factor: number, pattern: Pattern<T>): Pattern<T> {
  if (factor === 0) {
    return () => []; // silence
  }
  
  return (arc: Span): Event<T>[] => {
    // withQueryTime: multiply query arc by factor (query MORE of pattern space)
    const warpedArc: Span = {
      begin: arc.begin * factor,
      end: arc.end * factor,
    };

    // Query the pattern in warped time
    const events = pattern(warpedArc);

    // withResultTime: divide result times by factor (compress back to our time)
    return events.map((e) => ({
      ...e,
      whole: {
        begin: e.whole.begin / factor,
        end: e.whole.end / factor,
      },
      part: {
        begin: e.part.begin / factor,
        end: e.part.end / factor,
      },
    }));
  };
}

/**
 * Shifts a pattern forward in time
 * @param offset - Time offset in cycles
 * @param pattern - Pattern to shift
 * @returns Shifted pattern
 */
export function late<T>(offset: Time, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    // Query the pattern at an earlier time
    const shiftedArc: Span = {
      begin: arc.begin - offset,
      end: arc.end - offset,
    };

    const events = pattern(shiftedArc);

    // Shift events forward
    return events.map((e) => ({
      ...e,
      whole: {
        begin: e.whole.begin + offset,
        end: e.whole.end + offset,
      },
      part: {
        begin: e.part.begin + offset,
        end: e.part.end + offset,
      },
    }));
  };
}

/**
 * Shift pattern backward in time
 */
export function early<T>(offset: number, pattern: Pattern<T>): Pattern<T> {
  return late(-offset, pattern);
}

/**
 * Iterate/rotate pattern
 * 
 * Divides pattern into n parts and rotates each successive part.
 * Inspired by TidalCycles: _iter n p = slowcat $ map (\i -> (i % n) `rotL` p) [0..(n-1)]
 * 
 * @param n - Number of iterations
 * @param pattern - Pattern to iterate
 * @returns Iterated pattern
 * 
 * @example
 * // iter 4 "a b c d" = "a b c d" "b c d a" "c d a b" "d a b c"
 * iter(4, sequence(["a", "b", "c", "d"]))
 */
export function iter<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  if (n <= 0) return pattern;
  
  const patterns: Pattern<T>[] = [];
  
  for (let i = 0; i < n; i++) {
    const rotation = i / n;
    patterns.push(early(rotation, pattern));
  }
  
  return slowcat(...patterns);
}

/**
 * IterPrime - rotate pattern in opposite direction
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * iter' :: Pattern Int -> Pattern c -> Pattern c
 * iter' = patternify' _iter'
 * 
 * _iter' :: Int -> Pattern a -> Pattern a
 * _iter' n p = slowcat $ map (\i -> (fromIntegral i % fromIntegral n) `rotR` p) [0 .. (n - 1)]
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 558)
 */
export function iterPrime<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  if (n <= 0) return pattern;
  
  const patterns: Pattern<T>[] = [];
  
  for (let i = 0; i < n; i++) {
    const rotation = i / n;
    patterns.push(rotR(rotation, pattern));
  }
  
  return slowcat(...patterns);
}

/**
 * Palindrome - play pattern forward then backward
 * 
 * Inspired by TidalCycles: palindrome p = slowAppend p (rev p)
 * 
 * @param pattern - Pattern to palindrome
 * @returns Pattern played forward then backward
 */
export function palindrome<T>(pattern: Pattern<T>): Pattern<T> {
  return slowcat(pattern, rev(pattern));
}

/**
 * Reverse pattern
 * 
 * Mirrors events within each cycle.
 * Inspired by TidalCycles' rev function.
 * 
 * @param pattern - Pattern to reverse
 * @returns Reversed pattern
 */
export function rev<T>(pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    // For each cycle in the arc, mirror the events
    const cycles = cycleArcsInArc(arc);
    const allEvents: Event<T>[] = [];
    
    for (const cycleArc of cycles) {
      const cycleStart = sam(cycleArc.begin);
      const cycleMid = cycleStart + 0.5;
      
      // Mirror the query arc around the cycle midpoint
      const mirroredArc: Span = {
        begin: cycleMid - (cycleArc.end - cycleMid),
        end: cycleMid + (cycleMid - cycleArc.begin),
      };
      
      // Query with mirrored arc
      const events = pattern(mirroredArc);
      
      // Mirror the events back
      for (const event of events) {
        const mirroredWhole: Span = {
          begin: cycleMid - (event.whole.end - cycleMid),
          end: cycleMid + (cycleMid - event.whole.begin),
        };
        
        const mirroredPart: Span = {
          begin: cycleMid - (event.part.end - cycleMid),
          end: cycleMid + (cycleMid - event.part.begin),
        };
        
        // Only include if it overlaps with the original query arc
        if (mirroredWhole.end > arc.begin && mirroredWhole.begin < arc.end) {
          allEvents.push({
            ...event,
            whole: mirroredWhole,
            part: mirroredPart,
          });
        }
      }
    }
    
    // Sort by begin time
    return allEvents.sort((a, b) => a.whole.begin - b.whole.begin);
  };
}

/**
 * Pure - creates a pattern with a single constant value
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * pure v = Pattern q (Just 1) (Just v)
 *   where q (State a _) = map (\a' -> Event (Context []) (Just a') (sect a a') v)
 *                         $ cycleArcsInArc a
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs
 */
export function pure<T>(value: T): Pattern<T> {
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
        events.push({
          whole: { begin: cycle, end: cycle + 1 },
          part: cycleArc,
          value,
        });
      }
    }
    
    return events;
  };
}

/**
 * Atom - alias for pure
 */
export const atom = pure;

/**
 * Silence - empty pattern with no events
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * silence = Pattern (\_ -> []) Nothing Nothing
 * ```
 */
export function silence<T>(): Pattern<T> {
  return () => [];
}

/**
 * Run - generates an ascending sequence from 0 to n-1
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * run n = fastcat $ map pure [0 .. n-1]
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 */
export function run(n: number): Pattern<number> {
  const values = Array.from({ length: n }, (_, i) => i);
  return sequence(values);
}

/**
 * Scan - cumulative sum pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * scan n = fastcat $ map pure $ scanl (+) 0 [0 .. n-1]
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 */
export function scan(n: number): Pattern<number> {
  const values: number[] = [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    values.push(sum);
    sum += i;
  }
  return sequence(values);
}

/**
 * Rot - rotate pattern values by n steps
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * rot :: (Ord a) => Pattern Int -> Pattern a -> Pattern a
 * _rot :: (Ord a) => Int -> Pattern a -> Pattern a
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1145)
 */
export function rot<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    // Get a whole cycle
    const cycleStart = Math.floor(arc.begin);
    const cycleEnd = cycleStart + 1;
    const wholeCycleArc: Span = { begin: cycleStart, end: cycleEnd };
    
    // Query the whole cycle
    const events = pattern(wholeCycleArc);
    if (events.length === 0) return [];
    
    // Sort events by start time
    const sortedEvents = [...events].sort((a, b) => a.whole.begin - b.whole.begin);
    
    // Extract values
    const values = sortedEvents.map(e => e.value);
    
    // Rotate values
    const rotatedValues = n >= 0
      ? [...values.slice(n), ...values.slice(0, n)]
      : [...values.slice(values.length + n), ...values.slice(0, values.length + n)];
    
    // Create new events with rotated values
    const rotatedEvents = sortedEvents.map((e, i) => ({
      ...e,
      value: rotatedValues[i % rotatedValues.length],
    }));
    
    // Filter to requested arc
    return rotatedEvents.filter(e => 
      e.whole.end > arc.begin && e.whole.begin < arc.end
    );
  };
}

/**
 * RotL - rotate left (alias for rot with positive n)
 */
export function rotL<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  return rot(n, pattern);
}

/**
 * RotR - rotate right (alias for rot with negative n)
 */
export function rotR<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  return rot(-n, pattern);
}

/**
 * FromList - turn list into pattern (one value per cycle)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * fromList :: [a] -> Pattern a
 * fromList = cat . map pure
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 270)
 */
export function fromList<T>(values: T[]): Pattern<T> {
  const patterns = values.map(v => pure(v));
  return slowcat(...patterns);
}

/**
 * FastFromList - turn list into pattern (all values per cycle)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * fastFromList :: [a] -> Pattern a
 * fastFromList = fastcat . map pure
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 278)
 */
export function fastFromList<T>(values: T[]): Pattern<T> {
  const patterns = values.map(v => pure(v));
  return fastcat(...patterns);
}

/**
 * ListToPat - alias for fastFromList
 */
export function listToPat<T>(values: T[]): Pattern<T> {
  return fastFromList(values);
}

/**
 * FromMaybes - turn list of optional values into pattern with gaps
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * fromMaybes :: [Maybe a] -> Pattern a
 * fromMaybes = fastcat . map f
 *   where
 *     f Nothing = silence
 *     f (Just x) = pure x
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 291)
 */
export function fromMaybes<T>(values: (T | null | undefined)[]): Pattern<T> {
  const patterns = values.map(v => v == null ? silence<T>() : pure(v));
  return fastcat(...patterns);
}

// Re-export sample utilities
export { pick, samples, samplesPrime } from './sample-utils';


// Re-export zoomArc (zoom already exported from transformations)
export { zoomArc } from './zoom';

// Re-export quantization functions
export { quantise, qfloor, qceiling, qround, rangex } from './quantize';

// Re-export tabby
export { tabby } from './tabby';
