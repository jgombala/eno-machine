/**
 * Drift Pattern Engine - Pattern Filters and Transformations
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - tidal-core/src/Sound/Tidal/UI.hs: mask, struct, filterValues
 * - tidal-core/src/Sound/Tidal/Pattern.hs: filterValues, filterJust
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span, Time } from '../types';
import { slow } from './primitives';
import { fastRepeatCycles } from './time';
import { rand, timeToRand } from './signals';

/**
 * Filter events by a test function
 * 
 * Inspired by TidalCycles' filterValues
 * 
 * @param test - Function to test each value
 * @param pattern - Pattern to filter
 * @returns Filtered pattern
 */
export function filterValues<T>(
  test: (value: T) => boolean,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    return events.filter((e) => test(e.value));
  };
}

/**
 * Mask - filter events by a boolean pattern
 * 
 * Only keeps events where the boolean pattern is true at that time.
 * This is one of the most important pattern transformations in TidalCycles.
 * 
 * Inspired by TidalCycles: mask b p = const <$> p <* filterValues id b
 * 
 * @param boolPattern - Pattern of booleans (true = keep, false = remove)
 * @param pattern - Pattern to filter
 * @returns Filtered pattern
 * 
 * @example
 * // Only play every other step
 * mask(sequence([true, false]), pattern)
 * 
 * // Complex rhythm mask
 * mask(euclid(3, 8, sequence([true])), pattern)
 */
export function mask<T>(
  boolPattern: Pattern<boolean>,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const patternEvents = pattern(arc);
    const boolEvents = boolPattern(arc);
    
    const masked: Event<T>[] = [];

    for (const pEvent of patternEvents) {
      for (const bEvent of boolEvents) {
        if (bEvent.value !== true) continue;
        const overlapBegin = Math.max(pEvent.whole.begin, bEvent.whole.begin);
        const overlapEnd = Math.min(pEvent.whole.end, bEvent.whole.end);
        if (overlapBegin >= overlapEnd) continue;

        const partBegin = Math.max(pEvent.part.begin, bEvent.part.begin, arc.begin);
        const partEnd = Math.min(pEvent.part.end, bEvent.part.end, arc.end);
        if (partBegin >= partEnd) continue;

        masked.push({
          ...pEvent,
          whole: { begin: overlapBegin, end: overlapEnd },
          part: { begin: partBegin, end: partEnd },
        });
      }
    }

    return masked;
  };
}

/**
 * Struct - apply a boolean pattern as a rhythmic structure
 * 
 * Similar to mask but the boolean pattern defines the rhythm,
 * and the value pattern provides the values.
 * 
 * @param boolPattern - Pattern defining the rhythm structure
 * @param pattern - Pattern providing values
 * @returns Pattern with rhythm from boolPattern and values from pattern
 */
export function struct<T>(
  boolPattern: Pattern<boolean>,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const boolEvents = boolPattern(arc);
    const valueEvents = pattern(arc);
    
    const result: Event<T>[] = [];
    
    // For each true boolean event, find a value from the pattern
    for (const bEvent of boolEvents) {
      if (!bEvent.value) continue;
      
      // Find overlapping value events
      const overlapping = valueEvents.filter((vEvent) => {
        return (
          vEvent.whole.begin < bEvent.whole.end &&
          vEvent.whole.end > bEvent.whole.begin
        );
      });
      
      if (overlapping.length > 0) {
        // Use the first overlapping value
        const vEvent = overlapping[0];
        result.push({
          ...vEvent,
          whole: bEvent.whole,
          part: bEvent.part,
        });
      }
    }
    
    return result;
  };
}

/**
 * Degrade - randomly remove events
 * 
 * @param probability - Probability of removing each event (0-1)
 * @param pattern - Pattern to degrade
 * @returns Degraded pattern
 */
export function degradeBy<T>(
  probability: number,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    return events.filter((event) => deterministicRand(event.whole.begin) > probability);
  };
}

/**
 * Degrade - remove events with 50% probability
 */
export function degrade<T>(pattern: Pattern<T>): Pattern<T> {
  return degradeBy(0.5, pattern);
}

/**
 * UnDegradeBy - randomly keep events (inverse of degradeBy)
 */
export function unDegradeBy<T>(
  probability: number,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    // Strudel's undegradeBy uses (1 - rand) > probability, i.e. rand < (1 - probability).
    return events.filter((event) => deterministicRand(event.whole.begin) < 1 - probability);
  };
}

function deterministicRand(time: Time): number {
  // Align with Strudel's rand signal (sampled at event start).
  return timeToRand(time);
}

/**
 * DegradeOverBy - degrade pattern over multiple cycles
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * degradeOverBy :: Int -> Pattern Double -> Pattern a -> Pattern a
 * degradeOverBy i tx p = unwrap $ (\x -> fmap fst $ filterValues ((> x) . snd) $ (,) <$> p <* fastRepeatCycles i rand) <$> slow (fromIntegral i) tx
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 380)
 */
export function degradeOverBy<T>(
  cycles: number,
  probabilityPattern: Pattern<number>,
  pattern: Pattern<T>
): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    // Get probability for this time range
    const slowProb = slow(cycles, probabilityPattern);
    const probEvents = slowProb(arc);
    
    if (probEvents.length === 0) return pattern(arc);
    
    const prob = probEvents[0].value;
    
    // Get pattern events
    const patternEvents = pattern(arc);
    
    // Get random values (fast repeated over cycles)
    const fastRand = fastRepeatCycles(cycles, rand());
    const randEvents = fastRand(arc);
    
    // Filter events where random value > probability
    const result: Event<T>[] = [];
    for (const pEvent of patternEvents) {
      const randForEvent = randEvents.find(r => 
        r.part.begin <= pEvent.part.begin && r.part.end >= pEvent.part.end
      ) as Event<number> | undefined;
      
      if (randForEvent && (randForEvent.value as number) > prob) {
        result.push(pEvent);
      }
    }
    
    return result;
  };
}

/**
 * Fade out pattern over time
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * fadeOut :: Time -> Pattern a -> Pattern a
 * fadeOut dur p = innerJoin $ (`_degradeBy` p) <$> _slow dur envL
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 * 
 * @param duration - Duration of fade in cycles
 * @param pattern - Pattern to fade out
 * @returns Pattern that fades out
 */
export function fadeOut<T>(duration: Time, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    // Calculate envelope value for this time
    const t = arc.begin;
    const envValue = Math.max(0, Math.min(t / duration, 1));
    
    return degradeBy(envValue, pattern)(arc);
  };
}

/**
 * Fade out from specific time
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * fadeOutFrom from dur p = innerJoin $ (`_degradeBy` p) <$> (from `rotR` _slow dur envL)
 * ```
 */
export function fadeOutFrom<T>(from: Time, duration: Time, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const t = arc.begin - from;
    if (t < 0) return pattern(arc);
    
    const envValue = Math.max(0, Math.min(t / duration, 1));
    return degradeBy(envValue, pattern)(arc);
  };
}

/**
 * Fade in pattern over time
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * fadeIn :: Time -> Pattern a -> Pattern a
 * fadeIn dur p = innerJoin $ (`_degradeBy` p) <$> _slow dur envLR
 * ```
 * 
 * @param duration - Duration of fade in cycles
 * @param pattern - Pattern to fade in
 * @returns Pattern that fades in
 */
export function fadeIn<T>(duration: Time, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const t = arc.begin;
    const envValue = 1 - Math.max(0, Math.min(t / duration, 1));
    
    return degradeBy(envValue, pattern)(arc);
  };
}

/**
 * Fade in from specific time
 */
export function fadeInFrom<T>(from: Time, duration: Time, pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const t = arc.begin - from;
    if (t < 0) return pattern(arc);
    
    const envValue = 1 - Math.max(0, Math.min(t / duration, 1));
    return degradeBy(envValue, pattern)(arc);
  };
}
