/**
 * Drift Pattern Engine - Spatial/Stereo Transformations
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/UI.hs: jux, juxBy
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span } from '../types';
import { stack } from './combinators';

/**
 * Value with pan information
 */
export interface PannedValue<T> {
  value: T;
  pan: number; // 0 = left, 0.5 = center, 1 = right
}

/**
 * Set pan position for all events in pattern
 * 
 * @param position - Pan position (0 = left, 1 = right)
 * @param pattern - Pattern to pan
 * @returns Pattern with pan information
 */
export function pan<T>(position: number, pattern: Pattern<T>): Pattern<PannedValue<T>> {
  return (arc: Span): Event<PannedValue<T>>[] => {
    const events = pattern(arc);
    return events.map((e) => ({
      ...e,
      value: {
        value: e.value,
        pan: position,
      },
    }));
  };
}

/**
 * Jux - apply transformation to right channel only
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * juxBy n f p = keepSteps p $ stack [p |+ P.pan 0.5 |- P.pan (n / 2), f $ p |+ P.pan 0.5 |+ P.pan (n / 2)]
 * jux = juxBy 1
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 * 
 * Creates stereo effect by:
 * - Left channel: original pattern panned left
 * - Right channel: transformed pattern panned right
 * 
 * @param transform - Transformation to apply to right channel
 * @param pattern - Pattern to process
 * @returns Pattern with stereo effect
 * 
 * @example
 * // Reverse pattern in right channel only
 * jux(rev, pattern)
 */
export function jux<T>(
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<PannedValue<T>> {
  return juxBy(1, transform, pattern);
}

/**
 * Jux with configurable pan amount
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * juxBy n f p = keepSteps p $ stack [p |+ P.pan 0.5 |- P.pan (n / 2), f $ p |+ P.pan 0.5 |+ P.pan (n / 2)]
 * ```
 * 
 * @param amount - Pan amount (0 = center, 1 = hard left/right)
 * @param transform - Transformation to apply to right channel
 * @param pattern - Pattern to process
 * @returns Pattern with stereo effect
 * 
 * @example
 * // Reverse in right channel, but closer to center (0.25 and 0.75 instead of 0 and 1)
 * juxBy(0.5, rev, pattern)
 */
export function juxBy<T>(
  amount: number,
  transform: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<PannedValue<T>> {
  // Left channel: pan to 0.5 - (amount / 2)
  const left = pan(0.5 - amount / 2, pattern);
  
  // Right channel: transform then pan to 0.5 + (amount / 2)
  const right = pan(0.5 + amount / 2, transform(pattern));
  
  return stack(left, right);
}

/**
 * Jux with multiple transformations spread across stereo field
 * 
 * @param transforms - Array of transformations
 * @param pattern - Pattern to process
 * @returns Pattern with transformations spread across stereo field
 * 
 * @example
 * // Three versions: left (iter 4), center (original), right (rev)
 * juxPrime([iter(4), id, rev], pattern)
 */
export function juxPrime<T>(
  transforms: Array<(p: Pattern<T>) => Pattern<T>>,
  pattern: Pattern<T>
): Pattern<PannedValue<T>> {
  if (transforms.length === 0) {
    return pan(0.5, pattern);
  }
  
  const patterns: Pattern<PannedValue<T>>[] = [];
  
  for (let i = 0; i < transforms.length; i++) {
    // Spread evenly across stereo field
    const position = i / (transforms.length - 1 || 1);
    patterns.push(pan(position, transforms[i](pattern)));
  }
  
  return stack(...patterns);
}
