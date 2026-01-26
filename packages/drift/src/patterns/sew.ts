/**
 * Drift Pattern Engine - Sew Function
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/UI.hs: sew
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Span, Event } from '../types';

/**
 * sew - switch between two patterns based on a boolean pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * sew :: Pattern Bool -> Pattern a -> Pattern a -> Pattern a
 * sew pb a b = Pattern pf psteps Nothing
 *   where
 *     psteps = pureValue pb >>= \v -> if v then steps a else steps b
 *     pf st = concatMap match evs
 *       where
 *         evs = query pb st
 *         parts = map part evs
 *         subarc = Arc (minimum $ map start parts) (maximum $ map stop parts)
 *         match ev
 *           | value ev = find (query a st {arc = subarc}) ev
 *           | otherwise = find (query b st {arc = subarc}) ev
 *         find evs' ev = mapMaybe (check ev) evs'
 *         check bev xev = do
 *           newarc <- subArc (part bev) (part xev)
 *           return $ xev {part = newarc}
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2223)
 */
export function sew<T>(
  boolPattern: Pattern<boolean>,
  patternA: Pattern<T>,
  patternB: Pattern<T>
): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    // Query the boolean pattern
    const boolEvents = boolPattern(arc);
    
    if (boolEvents.length === 0) {
      return [];
    }
    
    // Get the parts of all boolean events
    const parts = boolEvents.map(e => e.part);
    
    // Calculate subarc (minimum start, maximum end)
    const starts = parts.map(p => p.begin);
    const ends = parts.map(p => p.end);
    const subarc: Span = {
      begin: Math.min(...starts),
      end: Math.max(...ends),
    };
    
    // For each boolean event, query the appropriate pattern and intersect
    const result: Event<T>[] = [];
    
    for (const boolEvent of boolEvents) {
      // Choose pattern based on boolean value
      const sourcePattern = boolEvent.value ? patternA : patternB;
      
      // Query the source pattern with the subarc
      const sourceEvents = sourcePattern(subarc);
      
      // Intersect each source event with the boolean event's part
      for (const sourceEvent of sourceEvents) {
        const intersectionBegin = Math.max(boolEvent.part.begin, sourceEvent.part.begin);
        const intersectionEnd = Math.min(boolEvent.part.end, sourceEvent.part.end);
        
        // Only include if there's a valid intersection
        if (intersectionBegin < intersectionEnd) {
          result.push({
            ...sourceEvent,
            part: {
              begin: intersectionBegin,
              end: intersectionEnd,
            },
          });
        }
      }
    }
    
    return result;
  };
}
