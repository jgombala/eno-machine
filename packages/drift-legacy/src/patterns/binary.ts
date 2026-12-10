/**
 * Drift Pattern Engine - Binary/ASCII Pattern Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - tidal-core/src/Sound/Tidal/UI.hs: binary, binaryN, ascii, necklace
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span } from '../types';
import { pure, slow, compress } from './primitives';
import { innerJoin } from './combinators';

/**
 * Helper: Convert number to binary boolean array
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * __binary :: (Data.Bits.Bits b) => Int -> b -> [Bool]
 * __binary n num = map (testBit num) $ reverse [0 .. n - 1]
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2913)
 */
function toBinaryArray(bits: number, num: number): boolean[] {
  const result: boolean[] = [];
  for (let i = bits - 1; i >= 0; i--) {
    result.push(((num >> i) & 1) === 1);
  }
  return result;
}

/**
 * Helper: Convert binary array to pattern
 */
function listToPat<T>(items: T[]): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    if (items.length === 0) return [];
    
    const stepSize = 1 / items.length;
    const result: Event<T>[] = [];
    
    const firstCycle = Math.floor(arc.begin);
    const lastCycle = Math.ceil(arc.end);
    
    for (let cycle = firstCycle; cycle < lastCycle; cycle++) {
      for (let i = 0; i < items.length; i++) {
        const start = cycle + (i * stepSize);
        const end = start + stepSize;
        
        const whole: Span = { begin: start, end };
        
        // Check if overlaps with query arc
        if (end > arc.begin && start < arc.end) {
          const part: Span = {
            begin: Math.max(start, arc.begin),
            end: Math.min(end, arc.end),
          };
          
          result.push({
            whole,
            part,
            value: items[i],
          });
        }
      }
    }
    
    return result;
  };
}

/**
 * Binary - convert integers to binary boolean patterns (8 bits)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * binary :: Pattern Int -> Pattern Bool
 * binary = binaryN 8
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2925)
 */
export function binary(pattern: Pattern<number>): Pattern<boolean> {
  return binaryN(pure(8), pattern);
}

/**
 * BinaryN - convert integers to binary boolean patterns with custom bit count
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * binaryN :: Pattern Int -> Pattern Int -> Pattern Bool
 * binaryN n p = patternify _binaryN n p
 * 
 * _binaryN :: Int -> Pattern Int -> Pattern Bool
 * _binaryN n p = setSteps (Just $ toRational n) $ squeezeJoin $ _binary n <$> p
 * 
 * _binary :: (Data.Bits.Bits b) => Int -> b -> Pattern Bool
 * _binary n num = listToPat $ __binary n num
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2922)
 */
export function binaryN(
  bitsPattern: Pattern<number>,
  valuePattern: Pattern<number>
): Pattern<boolean> {
  // innerJoin to combine bits and value patterns
  const combined = innerJoin((arc: Span): Event<Pattern<boolean>>[] => {
    const bitsEvents = bitsPattern(arc);
    const result: Event<Pattern<boolean>>[] = [];
    
    for (const bitsEvent of bitsEvents) {
      const bits = Math.floor(bitsEvent.value);
      
      // Map each number to its binary representation
      const mapped = (arc2: Span): Event<Pattern<boolean>>[] => {
        const events = valuePattern(arc2);
        
        return events.map(e => ({
          ...e,
          value: listToPat(toBinaryArray(bits, Math.floor(e.value))),
        }));
      };
      
      // squeezeJoin - compress each inner pattern to its event's timespan
      const squeezeJoined = (arc2: Span): Event<boolean>[] => {
        const outerEvents = mapped(arc2);
        const innerResult: Event<boolean>[] = [];
        
        for (const outerEvent of outerEvents) {
          const innerPattern = outerEvent.value;
          const compressed = compress(
            outerEvent.whole.begin,
            outerEvent.whole.end,
            innerPattern
          );
          
          const innerEvents = compressed(arc2);
          innerResult.push(...innerEvents);
        }
        
        return innerResult;
      };
      
      result.push({
        ...bitsEvent,
        value: squeezeJoined,
      });
    }
    
    return result;
  });
  
  return combined;
}

/**
 * Ascii - convert string to binary boolean pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * ascii :: Pattern String -> Pattern Bool
 * ascii p = squeezeJoin $ listToPat . concatMap (__binary 8 . ord) <$> p
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2928)
 */
export function ascii(pattern: Pattern<string>): Pattern<boolean> {
  // Map each string to binary representation of its characters
  const mapped = (arc: Span): Event<Pattern<boolean>>[] => {
    const events = pattern(arc);
    
    return events.map(e => {
      // Convert each character to its char code, then to binary
      const binaryBits: boolean[] = [];
      for (const char of e.value) {
        const charCode = char.charCodeAt(0);
        binaryBits.push(...toBinaryArray(8, charCode));
      }
      
      return {
        ...e,
        value: listToPat(binaryBits),
      };
    });
  };
  
  // squeezeJoin - compress each inner pattern to its event's timespan
  return (arc: Span): Event<boolean>[] => {
    const outerEvents = mapped(arc);
    const result: Event<boolean>[] = [];
    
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
 * Necklace - boolean pattern from inter-onset intervals
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * necklace :: Rational -> [Int] -> Pattern Bool
 * necklace perCycle xs = _slow (toRational (sum xs) / perCycle) $ listToPat $ list xs
 *   where
 *     list :: [Int] -> [Bool]
 *     list [] = []
 *     list (x : xs') = (True : replicate (x - 1) False) ++ list xs'
 * ```
 * 
 * Example: necklace(12, [4, 2]) = "t f f f t f t f f f t f"
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2953)
 */
export function necklace(perCycle: number, intervals: number[]): Pattern<boolean> {
  // Build boolean list from intervals
  const bools: boolean[] = [];
  for (const interval of intervals) {
    bools.push(true);
    for (let i = 1; i < interval; i++) {
      bools.push(false);
    }
  }
  
  // Calculate total length and slow factor
  const totalLength = intervals.reduce((sum, x) => sum + x, 0);
  const slowFactor = totalLength / perCycle;
  
  return slow(slowFactor, listToPat(bools));
}
