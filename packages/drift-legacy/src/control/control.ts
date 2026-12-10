/**
 * Drift Pattern Engine - ControlPattern Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalCycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/Core.hs: union, #, |>, |<
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span, ValueMap } from '../types';
import { pure, stack, rotL, patternify } from '../patterns/primitives';

/**
 * union - left-biased union of ValueMaps
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * instance Unionable ValueMap where
 *   union = Map.union
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 148)
 */
export function unionValueMaps(a: ValueMap, b: ValueMap): ValueMap {
  // Map.union is left-biased in Haskell
  const result = new Map(b);
  for (const [key, value] of a) {
    result.set(key, value);
  }
  return result;
}

/**
 * # operator - combine ControlPatterns (alias for |>)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * (#) :: (Unionable b) => Pattern b -> Pattern b -> Pattern b
 * (#) = (|>)
 * 
 * (|>) :: (Unionable a) => Pattern a -> Pattern a -> Pattern a
 * a |> b = flip union <$> a <* b
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 132, 169)
 */
export function hash(a: Pattern<ValueMap>, b: Pattern<ValueMap>): Pattern<ValueMap> {
  // flip union <$> a <* b
  // Structure from a, values from b, union right-biased (b wins)
  return (arc: Span): Event<ValueMap>[] => {
    const aEvents = a(arc);
    const bEvents = b(arc);
    const result: Event<ValueMap>[] = [];
    
    for (const aEvent of aEvents) {
      // Find overlapping b events
      for (const bEvent of bEvents) {
        const overlapBegin = Math.max(aEvent.part.begin, bEvent.part.begin);
        const overlapEnd = Math.min(aEvent.part.end, bEvent.part.end);
        
        if (overlapBegin < overlapEnd) {
          // Union: b values win (flip union)
          const merged = unionValueMaps(bEvent.value, aEvent.value);
          
          result.push({
            whole: aEvent.whole, // Structure from a
            part: {
              begin: overlapBegin,
              end: overlapEnd,
            },
            value: merged,
          });
        }
      }
    }
    
    return result;
  };
}

// Export as # for convenience (though JavaScript doesn't allow # in function names)
export { hash as pound };

/**
 * pF - create ControlPattern from Double pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * pF :: String -> Pattern Double -> ControlPattern
 * pF name = fmap (Map.singleton name . VF)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Params.hs (line 70)
 */
export function pF(name: string, pattern: Pattern<number>): Pattern<ValueMap> {
  return (arc: Span): Event<ValueMap>[] => {
    const events = pattern(arc);
    return events.map(e => ({
      ...e,
      value: new Map([[name, { type: 'float', value: e.value }]]),
    }));
  };
}

/**
 * pan - set pan parameter
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * pan :: Pattern Double -> ControlPattern
 * pan = pF "pan"
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Params.hs (line 195)
 */
export function pan(pattern: Pattern<number>): Pattern<ValueMap> {
  return pF('pan', pattern);
}

/**
 * spin - layer and pan pattern copies
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * spin :: Pattern Int -> ControlPattern -> ControlPattern
 * spin = patternify _spin
 * 
 * _spin :: Int -> ControlPattern -> ControlPattern
 * _spin copies p =
 *   stack $
 *     map
 *       ( \i ->
 *           let offset = toInteger i % toInteger copies
 *            in offset
 *                 `rotL` p
 *                 # P.pan (pure $ fromRational offset)
 *       )
 *       [0 .. (copies - 1)]
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Control.hs (line 54)
 */
export function spin(copiesPattern: Pattern<number>, pattern: Pattern<ValueMap>): Pattern<ValueMap> {
  
  const _spin = (copies: number, p: Pattern<ValueMap>): Pattern<ValueMap> => {
    const layers: Pattern<ValueMap>[] = [];
    
    for (let i = 0; i < copies; i++) {
      const offset = i / copies;
      const rotated = rotL(offset, p);
      const panned = hash(rotated, pan(pure(offset)));
      layers.push(panned);
    }
    
    return stack(...layers);
  };
  
  return patternify(_spin)(copiesPattern, pattern);
}
