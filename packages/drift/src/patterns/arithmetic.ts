/**
 * Drift Pattern Engine - Pattern Arithmetic Operations
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/Core.hs: arithmetic operators
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Span, Event } from '../types';

type NumericValue = number | number[];

function toArray(value: NumericValue): number[] {
  return Array.isArray(value) ? value : [value];
}

function applyNumericOp(
  a: NumericValue,
  b: NumericValue,
  op: (x: number, y: number) => number
): NumericValue {
  const isArrayResult = Array.isArray(a) || Array.isArray(b);
  const arrA = toArray(a);
  const arrB = toArray(b);
  const length = Math.max(arrA.length, arrB.length);

  const values = Array.from({ length }, (_, i) => op(arrA[i % arrA.length], arrB[i % arrB.length]));
  return isArrayResult ? values : values[0];
}

function hasZeroDivisor(value: NumericValue): boolean {
  return toArray(value).some((item) => item === 0);
}

/**
 * Add - add two patterns together (structure from both)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * (|+|) :: (Applicative a, Num b) => a b -> a b -> a b
 * a |+| b = (+) <$> a <*> b
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 172)
 */
export function add(
  patternA: Pattern<NumericValue>,
  patternB: Pattern<NumericValue>
): Pattern<NumericValue> {
  return (arc: Span): Event<NumericValue>[] => {
    const eventsA = patternA(arc);
    const eventsB = patternB(arc);
    const result: Event<NumericValue>[] = [];
    
    // Combine events where they overlap
    for (const a of eventsA) {
      for (const b of eventsB) {
        // Check if events overlap
        const overlapStart = Math.max(a.part.begin, b.part.begin);
        const overlapEnd = Math.min(a.part.end, b.part.end);
        
        if (overlapStart < overlapEnd) {
          result.push({
            whole: {
              begin: Math.max(a.whole.begin, b.whole.begin),
              end: Math.min(a.whole.end, b.whole.end),
            },
            part: {
              begin: overlapStart,
              end: overlapEnd,
            },
            value: applyNumericOp(a.value, b.value, (x, y) => x + y),
          });
        }
      }
    }
    
    return result;
  };
}

/**
 * Subtract - subtract pattern B from pattern A (structure from both)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * (|-|) :: (Applicative a, Num b) => a b -> a b -> a b
 * a |-| b = (-) <$> a <*> b
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 200)
 */
export function subtract(
  patternA: Pattern<NumericValue>,
  patternB: Pattern<NumericValue>
): Pattern<NumericValue> {
  return (arc: Span): Event<NumericValue>[] => {
    const eventsA = patternA(arc);
    const eventsB = patternB(arc);
    const result: Event<NumericValue>[] = [];
    
    for (const a of eventsA) {
      for (const b of eventsB) {
        const overlapStart = Math.max(a.part.begin, b.part.begin);
        const overlapEnd = Math.min(a.part.end, b.part.end);
        
        if (overlapStart < overlapEnd) {
          result.push({
            whole: {
              begin: Math.max(a.whole.begin, b.whole.begin),
              end: Math.min(a.whole.end, b.whole.end),
            },
            part: {
              begin: overlapStart,
              end: overlapEnd,
            },
            value: applyNumericOp(a.value, b.value, (x, y) => x - y),
          });
        }
      }
    }
    
    return result;
  };
}

/**
 * Multiply - multiply two patterns (structure from both)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * (|*|) :: (Applicative a, Num b) => a b -> a b -> a b
 * a |*| b = (*) <$> a <*> b
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 184)
 */
export function multiply(
  patternA: Pattern<NumericValue>,
  patternB: Pattern<NumericValue>
): Pattern<NumericValue> {
  return (arc: Span): Event<NumericValue>[] => {
    const eventsA = patternA(arc);
    const eventsB = patternB(arc);
    const result: Event<NumericValue>[] = [];
    
    for (const a of eventsA) {
      for (const b of eventsB) {
        const overlapStart = Math.max(a.part.begin, b.part.begin);
        const overlapEnd = Math.min(a.part.end, b.part.end);
        
        if (overlapStart < overlapEnd) {
          result.push({
            whole: {
              begin: Math.max(a.whole.begin, b.whole.begin),
              end: Math.min(a.whole.end, b.whole.end),
            },
            part: {
              begin: overlapStart,
              end: overlapEnd,
            },
            value: applyNumericOp(a.value, b.value, (x, y) => x * y),
          });
        }
      }
    }
    
    return result;
  };
}

/**
 * Divide - divide pattern A by pattern B (structure from both)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * (|/|) :: (Applicative a, Fractional b) => a b -> a b -> a b
 * a |/| b = (/) <$> a <*> b
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 192)
 */
export function divide(
  patternA: Pattern<NumericValue>,
  patternB: Pattern<NumericValue>
): Pattern<NumericValue> {
  return (arc: Span): Event<NumericValue>[] => {
    const eventsA = patternA(arc);
    const eventsB = patternB(arc);
    const result: Event<NumericValue>[] = [];
    
    for (const a of eventsA) {
      for (const b of eventsB) {
        const overlapStart = Math.max(a.part.begin, b.part.begin);
        const overlapEnd = Math.min(a.part.end, b.part.end);
        
        if (overlapStart < overlapEnd && !hasZeroDivisor(b.value)) {
          result.push({
            whole: {
              begin: Math.max(a.whole.begin, b.whole.begin),
              end: Math.min(a.whole.end, b.whole.end),
            },
            part: {
              begin: overlapStart,
              end: overlapEnd,
            },
            value: applyNumericOp(a.value, b.value, (x, y) => x / y),
          });
        }
      }
    }
    
    return result;
  };
}

/**
 * Modulo - modulo operation on patterns (structure from both)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * (|%|) :: (Applicative a, Moddable b) => a b -> a b -> a b
 * a |%| b = gmod <$> a <*> b
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 211)
 */
export function mod(
  patternA: Pattern<NumericValue>,
  patternB: Pattern<NumericValue>
): Pattern<NumericValue> {
  return (arc: Span): Event<NumericValue>[] => {
    const eventsA = patternA(arc);
    const eventsB = patternB(arc);
    const result: Event<NumericValue>[] = [];
    
    for (const a of eventsA) {
      for (const b of eventsB) {
        const overlapStart = Math.max(a.part.begin, b.part.begin);
        const overlapEnd = Math.min(a.part.end, b.part.end);
        
        if (overlapStart < overlapEnd && !hasZeroDivisor(b.value)) {
          result.push({
            whole: {
              begin: Math.max(a.whole.begin, b.whole.begin),
              end: Math.min(a.whole.end, b.whole.end),
            },
            part: {
              begin: overlapStart,
              end: overlapEnd,
            },
            value: applyNumericOp(a.value, b.value, (x, y) => x % y),
          });
        }
      }
    }
    
    return result;
  };
}

/**
 * Power - raise pattern A to the power of pattern B (structure from both)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * (|**|) :: (Applicative a, Floating b) => a b -> a b -> a b
 * a |**| b = (**) <$> a <*> b
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 223)
 */
export function pow(
  patternA: Pattern<NumericValue>,
  patternB: Pattern<NumericValue>
): Pattern<NumericValue> {
  return (arc: Span): Event<NumericValue>[] => {
    const eventsA = patternA(arc);
    const eventsB = patternB(arc);
    const result: Event<NumericValue>[] = [];
    
    for (const a of eventsA) {
      for (const b of eventsB) {
        const overlapStart = Math.max(a.part.begin, b.part.begin);
        const overlapEnd = Math.min(a.part.end, b.part.end);
        
        if (overlapStart < overlapEnd) {
          result.push({
            whole: {
              begin: Math.max(a.whole.begin, b.whole.begin),
              end: Math.min(a.whole.end, b.whole.end),
            },
            part: {
              begin: overlapStart,
              end: overlapEnd,
            },
            value: applyNumericOp(a.value, b.value, (x, y) => Math.pow(x, y)),
          });
        }
      }
    }
    
    return result;
  };
}
