/**
 * Drift Pattern Engine - Quantization Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/UI.hs: quantise, qfloor, qceiling, qround, rangex
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span } from '../types';

/**
 * quantise - quantize values to nearest division
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * quantise :: (Functor f, RealFrac b) => b -> f b -> f b
 * quantise n = fmap ((/ n) . (fromIntegral :: (RealFrac b) => Int -> b) . round . (* n))
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2102)
 */
export function quantise(n: number, pattern: Pattern<number>): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const events = pattern(arc);
    return events.map(e => ({
      ...e,
      value: Math.round(e.value * n) / n,
    }));
  };
}

/**
 * qfloor - quantize using floor
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * qfloor :: (Functor f, RealFrac b) => b -> f b -> f b
 * qfloor n = fmap ((/ n) . (fromIntegral :: (RealFrac b) => Int -> b) . floor . (* n))
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2106)
 */
export function qfloor(n: number, pattern: Pattern<number>): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const events = pattern(arc);
    return events.map(e => ({
      ...e,
      value: Math.floor(e.value * n) / n,
    }));
  };
}

/**
 * qceiling - quantize using ceiling
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * qceiling :: (Functor f, RealFrac b) => b -> f b -> f b
 * qceiling n = fmap ((/ n) . (fromIntegral :: (RealFrac b) => Int -> b) . ceiling . (* n))
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2110)
 */
export function qceiling(n: number, pattern: Pattern<number>): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const events = pattern(arc);
    return events.map(e => ({
      ...e,
      value: Math.ceil(e.value * n) / n,
    }));
  };
}

/**
 * qround - alias for quantise
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * qround :: (Functor f, RealFrac b) => b -> f b -> f b
 * qround = quantise
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2114)
 */
export function qround(n: number, pattern: Pattern<number>): Pattern<number> {
  return quantise(n, pattern);
}

/**
 * _range - helper for range functions
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * _range :: (Functor f, Num b) => b -> b -> f b -> f b
 * _range from to p = (+ from) . (* (to - from)) <$> p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2132)
 */
function _range(from: number, to: number, pattern: Pattern<number>): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const events = pattern(arc);
    return events.map(e => ({
      ...e,
      value: (e.value * (to - from)) + from,
    }));
  };
}

/**
 * rangex - exponential range scaling
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * rangex :: (Functor f, Floating b) => b -> b -> f b -> f b
 * rangex from to p = exp <$> _range (log from) (log to) p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2138)
 */
export function rangex(from: number, to: number, pattern: Pattern<number>): Pattern<number> {
  const logScaled = _range(Math.log(from), Math.log(to), pattern);
  
  return (arc: Span): Event<number>[] => {
    const events = logScaled(arc);
    return events.map(e => ({
      ...e,
      value: Math.exp(e.value),
    }));
  };
}
