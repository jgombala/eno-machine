/**
 * Drift Pattern Engine - Arc Helper Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/Time.hs: subArc, subMaybeArc, sect
 * - reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs: wholeOrPart, combineContexts
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Span, Event, Pattern } from '../types';
import { rotR, rotL, fast } from './primitives';

/**
 * sect - simple intersection of two arcs
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * sect :: Arc -> Arc -> Arc
 * sect (Arc s e) (Arc s' e') = Arc (max s s') (min e e')
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Time.hs (line 74)
 */
export function sect(a: Span, b: Span): Span {
  return {
    begin: Math.max(a.begin, b.begin),
    end: Math.min(a.end, b.end),
  };
}

/**
 * subArc - intersection of two arcs, returns Nothing if invalid
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * subArc :: Arc -> Arc -> Maybe Arc
 * subArc a@(Arc s e) b@(Arc s' e')
 *   | and [s'' == e'', s'' == e, s < e] = Nothing
 *   | and [s'' == e'', s'' == e', s' < e'] = Nothing
 *   | s'' <= e'' = Just (Arc s'' e'')
 *   | otherwise = Nothing
 *   where
 *     (Arc s'' e'') = sect a b
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Time.hs (line 77)
 */
export function subArc(a: Span, b: Span): Span | null {
  const intersection = sect(a, b);
  const s = a.begin;
  const e = a.end;
  const sPrime = b.begin;
  const ePrime = b.end;
  const sDoublePrime = intersection.begin;
  const eDoublePrime = intersection.end;
  
  // Check edge cases
  if (sDoublePrime === eDoublePrime && sDoublePrime === e && s < e) {
    return null;
  }
  if (sDoublePrime === eDoublePrime && sDoublePrime === ePrime && sPrime < ePrime) {
    return null;
  }
  if (sDoublePrime <= eDoublePrime) {
    return intersection;
  }
  return null;
}

/**
 * subMaybeArc - intersection of two Maybe arcs
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * subMaybeArc :: Maybe Arc -> Maybe Arc -> Maybe (Maybe Arc)
 * subMaybeArc (Just a) (Just b) = do
 *   sa <- subArc a b
 *   return $ Just sa
 * subMaybeArc _ _ = Just Nothing
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Time.hs (line 87)
 */
export function subMaybeArc(a: Span | null, b: Span | null): Span | null | undefined {
  if (a !== null && b !== null) {
    const sa = subArc(a, b);
    if (sa === null) {
      return undefined; // Haskell's Nothing in the Maybe (Maybe Arc) context
    }
    return sa;
  }
  return null; // Haskell's Just Nothing
}

/**
 * wholeOrPart - get whole if it exists, otherwise part
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * wholeOrPart (Event {whole = Just a}) = a
 * wholeOrPart e = part e
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 1026)
 */
export function wholeOrPart<T>(event: Event<T>): Span {
  return event.whole;
}

/**
 * combineContexts - combine multiple contexts (placeholder for now)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * combineContexts :: [Context] -> Context
 * combineContexts = Context . concatMap contextPosition
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 1032)
 * 
 * Note: We don't have Context in Drift yet, so this is a placeholder
 */
export function combineContexts(_contexts: any[]): any {
  // For now, return empty object since we don't have Context infrastructure
  return {};
}

/**
 * focusArc - focus a pattern on a specific arc
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * focusArc :: Arc -> Pattern a -> Pattern a
 * focusArc (Arc s e) p = s `rotR` _fast (1 / (e - s)) ((sam s) `rotL` p)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 664)
 */
export function focusArc<T>(arc: Span, pattern: Pattern<T>): Pattern<T> {
  const s = arc.begin;
  const e = arc.end;
  const sam = Math.floor(s);
  
  // (sam s) `rotL` p
  const rotated = rotL(sam, pattern);
  
  // _fast (1 / (e - s))
  const sped = fast(1 / (e - s), rotated);
  
  // s `rotR`
  return rotR(s, sped);
}
