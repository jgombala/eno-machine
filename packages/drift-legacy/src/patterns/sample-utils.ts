/**
 * Drift Pattern Engine - Sample Utility Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/UI.hs: pick, samples, samples'
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span } from '../types';

/**
 * pick - concatenate sample name and index
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * pick :: String -> Int -> String
 * pick name n = name ++ ":" ++ show n
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2376)
 */
export function pick(name: string, n: number): string {
  return `${name}:${n}`;
}

/**
 * samples - combine sample name pattern and index pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * samples :: (Applicative f) => f String -> f Int -> f String
 * samples p p' = pick <$> p <*> p'
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2391)
 */
export function samples(
  namePattern: Pattern<string>,
  indexPattern: Pattern<number>
): Pattern<string> {
  // Haskell: pick <$> p <*> p'
  // This is applicative application: (<*>) :: f (a -> b) -> f a -> f b
  // First map pick over namePattern to get Pattern (Int -> String)
  // Then apply that to indexPattern
  
  return (arc: Span): Event<string>[] => {
    const nameEvents = namePattern(arc);
    const indexEvents = indexPattern(arc);
    const result: Event<string>[] = [];
    
    // Applicative combines all combinations
    for (const nameEvent of nameEvents) {
      for (const indexEvent of indexEvents) {
        // Check if events overlap
        const overlapBegin = Math.max(nameEvent.part.begin, indexEvent.part.begin);
        const overlapEnd = Math.min(nameEvent.part.end, indexEvent.part.end);
        
        if (overlapBegin < overlapEnd) {
          result.push({
            whole: {
              begin: Math.max(nameEvent.whole.begin, indexEvent.whole.begin),
              end: Math.min(nameEvent.whole.end, indexEvent.whole.end),
            },
            part: {
              begin: overlapBegin,
              end: overlapEnd,
            },
            value: pick(nameEvent.value, Math.floor(indexEvent.value)),
          });
        }
      }
    }
    
    return result;
  };
}

/**
 * samples' - combine patterns in reverse order (index pattern evaluated first)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * samples' :: (Applicative f) => f String -> f Int -> f String
 * samples' p p' = flip pick <$> p' <*> p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2399)
 */
export function samplesPrime(
  namePattern: Pattern<string>,
  indexPattern: Pattern<number>
): Pattern<string> {
  // Haskell: flip pick <$> p' <*> p
  // Same as samples but with arguments flipped
  return samples(namePattern, indexPattern);
}
