/**
 * Drift Pattern Engine - Pattern Utility Functions
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/UI.hs: brak, palindrome, inv
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Span, Event } from '../types';
import { when, fastcat, silence, late, compress, stack, rotR, pure } from './primitives';
import { segment, spread, compressTo } from './transformations';
import { filterValues } from './filters';
import { innerJoin, patternify, overlay } from './combinators';
import { squeezeJoin } from './chunking';
import { fastGap } from './time';

/**
 * Brak - make a pattern sound a bit like a breakbeat
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * brak :: Pattern a -> Pattern a
 * brak = when ((== 1) . (`mod` 2)) (((1 % 4) `rotR`) . (\x -> fastcat [x, silence]))
 * ```
 * 
 * On every other cycle, it plays the pattern twice as fast and then silence for the second half
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 514)
 */
export function brak<T>(pattern: Pattern<T>): Pattern<T> {
  return when(
    (cycle: number) => cycle % 2 === 1,
    (p: Pattern<T>) => late(0.25, fastcat(p, silence())),
    pattern
  );
}

/**
 * Palindrome - play pattern forwards then backwards
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * palindrome :: Pattern a -> Pattern a
 * palindrome p = slowAppend p (rev p)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 572)
 */
export function palindrome<T>(pattern: Pattern<T>): Pattern<T> {
  const { append, rev } = require('./primitives');
  return append(pattern, rev(pattern));
}

/**
 * Inv - invert boolean pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * inv :: (Functor f) => f Bool -> f Bool
 * inv = (not <$>)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2755)
 */
export function inv(pattern: Pattern<boolean>): Pattern<boolean> {
  return (arc: Span): Event<boolean>[] => {
    const events = pattern(arc);
    return events.map(e => ({
      ...e,
      value: !e.value,
    }));
  };
}

/**
 * Invert - alias for inv
 */
export function invert(pattern: Pattern<boolean>): Pattern<boolean> {
  return inv(pattern);
}

/**
 * Pequal - test if two patterns are equal over a given number of cycles
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * pequal :: Ord a => Time -> Pattern a -> Pattern a -> Bool
 * pequal cycles p1 p2 = (sort $ arc p1 (0, cycles)) == (sort $ arc p2 (0, cycles))
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1120)
 */
export function pequal<T>(
  cycles: number,
  pattern1: Pattern<T>,
  pattern2: Pattern<T>
): boolean {
  const arc: Span = { begin: 0, end: cycles };
  
  const events1 = pattern1(arc).sort((a, b) => {
    if (a.whole.begin !== b.whole.begin) return a.whole.begin - b.whole.begin;
    if (a.whole.end !== b.whole.end) return a.whole.end - b.whole.end;
    return 0;
  });
  
  const events2 = pattern2(arc).sort((a, b) => {
    if (a.whole.begin !== b.whole.begin) return a.whole.begin - b.whole.begin;
    if (a.whole.end !== b.whole.end) return a.whole.end - b.whole.end;
    return 0;
  });
  
  if (events1.length !== events2.length) return false;
  
  for (let i = 0; i < events1.length; i++) {
    const e1 = events1[i];
    const e2 = events2[i];
    
    if (e1.whole.begin !== e2.whole.begin) return false;
    if (e1.whole.end !== e2.whole.end) return false;
    if (e1.part.begin !== e2.part.begin) return false;
    if (e1.part.end !== e2.part.end) return false;
    if (JSON.stringify(e1.value) !== JSON.stringify(e2.value)) return false;
  }
  
  return true;
}

/**
 * Discretise - old (deprecated) name for segment
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * discretise :: Pattern Time -> Pattern a -> Pattern a
 * discretise = segment
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1190)
 */
export function discretise<T>(n: number, pattern: Pattern<T>): Pattern<T> {
  return segment(n, pattern);
}

/**
 * Beat - select a specific beat from a subdivided cycle
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * beat :: Pattern Time -> Pattern Time -> Pattern a -> Pattern a
 * beat = patternify2 $ __beat innerJoin
 * 
 * __beat :: (Pattern (Pattern a) -> Pattern a) -> Time -> Time -> Pattern a -> Pattern a
 * __beat usejoin t d p = usejoin $ compress (s, e) . pure <$> p
 *   where
 *     s = t' / d
 *     e = min 1 $ (t' + 1) / d
 *     t' = t `mod'` d
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1473)
 */
export function beat<T>(
  beatNum: number,
  divisions: number,
  pattern: Pattern<T>
): Pattern<T> {
  // Calculate which slice of the cycle to use
  const tMod = beatNum % divisions;
  const s = tMod / divisions;
  const e = Math.min(1, (tMod + 1) / divisions);
  
  // Compress pattern to the beat slice
  return compress(s, e, pattern);
}

/**
 * EnclosingArc - find the arc that encloses all given arcs
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * enclosingArc :: [Arc] -> Arc
 * enclosingArc [] = Arc 0 1
 * enclosingArc as = Arc (minimum (map start as)) (maximum (map stop as))
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1520)
 */
export function enclosingArc(arcs: Span[]): Span {
  if (arcs.length === 0) {
    return { begin: 0, end: 1 };
  }
  
  const begins = arcs.map(a => a.begin);
  const ends = arcs.map(a => a.end);
  
  return {
    begin: Math.min(...begins),
    end: Math.max(...ends),
  };
}

/**
 * ToMIDI - convert note names to MIDI numbers
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * toMIDI :: Pattern String -> Pattern Int
 * toMIDI p = fromJust <$> (filterValues (isJust) (noteLookup <$> p))
 *   where
 *     noteLookup :: String -> Maybe Int
 *     noteLookup [] = Nothing
 *     noteLookup s | not (last s `elem` ['0' .. '9']) = noteLookup (s ++ "0")
 *                  | not (isLetter (s !! 1)) = noteLookup((head s):'n':(tail s))
 *                  | otherwise = parse s
 *     parse x = (\a b c -> a+b+c) <$> pc x <*> sym x <*> Just(12*digitToInt (last x))
 *     pc x = lookup (head x) [('c',0),('d',2),('e',4),('f',5),('g',7),('a',9),('b',11)]
 *     sym x = lookup (init (tail x)) [("s",1),("f",-1),("n",0),("ss",2),("ff",-2)]
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1212)
 */
export function toMIDI(pattern: Pattern<string>): Pattern<number> {
  const noteLookup = (s: string): number | null => {
    if (s.length === 0) return null;
    
    // Add octave if missing
    if (!/[0-9]$/.test(s)) {
      return noteLookup(s + '0');
    }
    
    // Add 'n' for natural if no accidental
    if (s.length > 1 && !/[a-z]/i.test(s[1])) {
      return noteLookup(s[0] + 'n' + s.slice(1));
    }
    
    // Parse the note
    const pc: { [key: string]: number } = {
      'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11
    };
    
    const sym: { [key: string]: number } = {
      's': 1, 'f': -1, 'n': 0, 'ss': 2, 'ff': -2
    };
    
    const noteName = s[0].toLowerCase();
    const octave = parseInt(s[s.length - 1]);
    const accidental = s.slice(1, -1);
    
    const pitchClass = pc[noteName];
    const accidentalValue = sym[accidental];
    
    if (pitchClass === undefined || accidentalValue === undefined) {
      return null;
    }
    
    return pitchClass + accidentalValue + (12 * octave);
  };
  
  return (arc: Span): Event<number>[] => {
    const events = pattern(arc);
    const result: Event<number>[] = [];
    
    for (const event of events) {
      const midiNote = noteLookup(event.value);
      if (midiNote !== null) {
        result.push({
          ...event,
          value: midiNote,
        });
      }
    }
    
    return result;
  };
}

/**
 * Layer - apply multiple functions to a pattern and stack results
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * layer :: [a -> Pattern b] -> a -> Pattern b
 * layer fs p = stack $ map ($ p) fs
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1966)
 */
export function layer<T>(
  functions: Array<(p: Pattern<T>) => Pattern<T>>,
  pattern: Pattern<T>
): Pattern<T> {
  const patterns = functions.map(f => f(pattern));
  return stack(...patterns);
}

/**
 * Arpeggiate - spread events that share same timespan
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * arpeggiate :: Pattern a -> Pattern a
 * arpeggiate = arpWith id
 * 
 * arpWith :: ([EventF (ArcF Time) a] -> [EventF (ArcF Time) b]) -> Pattern a -> Pattern b
 * arpWith f p = withEvents munge p
 *   where
 *     munge es = concatMap (spreadOut . f) (groupBy (\a b -> whole a == whole b) $ sortOn whole es)
 *     spreadOut xs = mapMaybe (\(n, x) -> shiftIt n (length xs) x) $ enumerate xs
 *     shiftIt n d (Event c (Just (Arc s e)) a' v) =
 *       do
 *         a'' <- subArc (Arc newS newE) a'
 *         return (Event c (Just $ Arc newS newE) a'' v)
 *       where
 *         newS = s + (dur * fromIntegral n)
 *         newE = newS + dur
 *         dur = (e - s) / fromIntegral d
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1972)
 */
export function arpeggiate<T>(pattern: Pattern<T>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    const events = pattern(arc);
    
    // Group events by their whole span
    const groups = new Map<string, Event<T>[]>();
    for (const event of events) {
      const key = `${event.whole.begin},${event.whole.end}`;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(event);
    }
    
    // Spread out each group
    const result: Event<T>[] = [];
    for (const group of groups.values()) {
      if (group.length === 0) continue;
      
      const wholeSpan = group[0].whole;
      const duration = wholeSpan.end - wholeSpan.begin;
      const sliceDur = duration / group.length;
      
      for (let i = 0; i < group.length; i++) {
        const event = group[i];
        const newBegin = wholeSpan.begin + (sliceDur * i);
        const newEnd = newBegin + sliceDur;
        
        const newWhole: Span = { begin: newBegin, end: newEnd };
        
        // Check if new span intersects with query arc
        const intersection = intersectSpan(arc, newWhole);
        if (intersection) {
          result.push({
            whole: newWhole,
            part: intersection,
            value: event.value,
          });
        }
      }
    }
    
    return result;
  };
}

/**
 * Helper: Intersect two spans
 */
function intersectSpan(a: Span, b: Span): Span | null {
  const begin = Math.max(a.begin, b.begin);
  const end = Math.min(a.end, b.end);
  
  if (begin >= end) return null;
  
  return { begin, end };
}

/**
 * Arpg - alias for arpeggiate
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1976)
 */
export function arpg<T>(pattern: Pattern<T>): Pattern<T> {
  return arpeggiate(pattern);
}

// ============================================================================
// PATTERN.HS HELPER FUNCTIONS
// Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs
// ============================================================================

/**
 * withEvent - transform each event in a pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * withEvent :: (Event a -> Event b) -> Pattern a -> Pattern b
 * withEvent f p = p {query = map f . query p, pureValue = Nothing}
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 613)
 */
export function withEvent<A, B>(
  f: (event: Event<A>) => Event<B>,
  pattern: Pattern<A>
): Pattern<B> {
  return (arc: Span): Event<B>[] => {
    const events = pattern(arc);
    return events.map(f);
  };
}

/**
 * withEvents - transform the entire event list
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * withEvents :: ([Event a] -> [Event b]) -> Pattern a -> Pattern b
 * withEvents f p = p {query = f . query p, pureValue = Nothing}
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 623)
 */
export function withEvents<A, B>(
  f: (events: Event<A>[]) => Event<B>[],
  pattern: Pattern<A>
): Pattern<B> {
  return (arc: Span): Event<B>[] => {
    const events = pattern(arc);
    return f(events);
  };
}

/**
 * filterJust - filter out null/undefined values from pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * filterJust :: Pattern (Maybe a) -> Pattern a
 * filterJust p = fromJust <$> filterValues isJust p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 862)
 */
export function filterJust<T>(pattern: Pattern<T | null | undefined>): Pattern<T> {
  return filterValues((v: T | null | undefined) => v != null, pattern) as Pattern<T>;
}

/**
 * patternify2 - lift a function with 2 pattern arguments
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * patternify2 :: (a -> b -> c -> Pattern d) -> Pattern a -> Pattern b -> c -> Pattern d
 * patternify2 f (Pattern _ _ (Just a)) (Pattern _ _ (Just b)) c = f a b c
 * patternify2 f a b p = innerJoin $ (\x y -> f x y p) <$> a <*> b
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 902)
 */
export function patternify2<A, B, C, D>(
  f: (a: A, b: B, c: C) => Pattern<D>,
  pa: Pattern<A>,
  pb: Pattern<B>,
  pc: C
): Pattern<D> {
  // Map over both patterns to create pattern of patterns
  const mapped = (arc: Span): Event<Pattern<D>>[] => {
    const eventsA = pa(arc);
    const eventsB = pb(arc);
    
    const result: Event<Pattern<D>>[] = [];
    
    for (const ea of eventsA) {
      for (const eb of eventsB) {
        // Check if events overlap
        const overlapStart = Math.max(ea.whole.begin, eb.whole.begin);
        const overlapEnd = Math.min(ea.whole.end, eb.whole.end);
        
        if (overlapStart < overlapEnd) {
          result.push({
            whole: { begin: overlapStart, end: overlapEnd },
            part: { begin: overlapStart, end: overlapEnd },
            value: f(ea.value, eb.value, pc),
          });
        }
      }
    }
    
    return result;
  };
  
  return innerJoin(mapped);
}

/**
 * trigJoin - join pattern of patterns with trigger behavior
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * trigJoin :: Pattern (Pattern a) -> Pattern a
 * trigJoin = _trigJoin False
 * 
 * _trigJoin :: Bool -> Pattern (Pattern a) -> Pattern a
 * _trigJoin cycleZero pat_of_pats = pattern q
 *   where
 *     q st = concatMap (catMaybes . (\(Event oc jow op ov) ->
 *       map (\(Event ic iw ip iv) -> do
 *         w <- subMaybeArc jow iw
 *         p <- subArc op ip
 *         return $ Event (combineContexts [ic, oc]) w p iv
 *       ) $ query ((if cycleZero then id else cyclePos) (start (fromJust jow)) `rotR` ov) st
 *     )) (query (filterDigital pat_of_pats) st)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 294)
 */
export function trigJoin<T>(patOfPats: Pattern<Pattern<T>>): Pattern<T> {
  return _trigJoin(false, patOfPats);
}

/**
 * trigZeroJoin - join pattern of patterns with zero-based trigger
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * trigZeroJoin :: Pattern (Pattern a) -> Pattern a
 * trigZeroJoin = _trigJoin True
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 316)
 */
export function trigZeroJoin<T>(patOfPats: Pattern<Pattern<T>>): Pattern<T> {
  return _trigJoin(true, patOfPats);
}

/**
 * restart - restart pattern on true values
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * restart :: Pattern Bool -> Pattern a -> Pattern a
 * restart bp pat = trigZeroJoin $ (\v -> if v then pat else silence) <$> bp
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 325)
 */
export function restart<T>(boolPat: Pattern<boolean>, pattern: Pattern<T>): Pattern<T> {
  // Map boolean pattern to pattern of patterns
  const mapped = (arc: Span): Event<Pattern<T>>[] => {
    const events = boolPat(arc);
    return events.map(e => ({
      ...e,
      value: e.value ? pattern : silence(),
    }));
  };
  
  return trigZeroJoin(mapped);
}

// Internal implementation of trigJoin
function _trigJoin<T>(cycleZero: boolean, patOfPats: Pattern<Pattern<T>>): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    // Get outer events (pattern of patterns)
    const outerEvents = patOfPats(arc);
    
    // Filter to only digital events (those with whole spans)
    const digitalEvents = outerEvents.filter(e => e.whole != null);
    
    const result: Event<T>[] = [];
    
    for (const outerEvent of digitalEvents) {
      const { whole: outerWhole, part: outerPart, value: innerPattern } = outerEvent;
      
      if (!outerWhole) continue;
      
      // Calculate rotation amount
      const startTime = outerWhole.begin;
      const rotation = cycleZero ? 0 : (startTime - Math.floor(startTime));
      
      // Rotate the inner pattern
      const rotatedPattern = rotR(rotation, innerPattern);
      
      // Query the rotated pattern
      const innerEvents = rotatedPattern(arc);
      
      for (const innerEvent of innerEvents) {
        // Calculate intersection of outer and inner spans
        const newWhole = outerWhole && innerEvent.whole ? {
          begin: Math.max(outerWhole.begin, innerEvent.whole.begin),
          end: Math.min(outerWhole.end, innerEvent.whole.end),
        } : null;
        
        if (newWhole && newWhole.begin < newWhole.end) {
          const newPart = {
            begin: Math.max(outerPart.begin, innerEvent.part.begin),
            end: Math.min(outerPart.end, innerEvent.part.end),
          };
          
          if (newPart.begin < newPart.end) {
            result.push({
              whole: newWhole,
              part: newPart,
              value: innerEvent.value,
            });
          }
        }
      }
    }
    
    return result;
  };
}

// ============================================================================
// PRIORITY 1 UI.HS FUNCTIONS
// ============================================================================

/**
 * pickF - pick function from list by pattern index
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * pickF :: Pattern Int -> [Pattern a -> Pattern a] -> Pattern a -> Pattern a
 * pickF pInt fs pat = innerJoin $ (\i -> _pickF i fs pat) <$> pInt
 * 
 * _pickF :: Int -> [Pattern a -> Pattern a] -> Pattern a -> Pattern a
 * _pickF i fs p = (fs !!! i) p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2048)
 */
export function pickF<T>(
  indexPattern: Pattern<number>,
  functions: Array<(p: Pattern<T>) => Pattern<T>>,
  pattern: Pattern<T>
): Pattern<T> {
  // Map index pattern to pattern of patterns
  const mapped = (arc: Span): Event<Pattern<T>>[] => {
    const events = indexPattern(arc);
    return events.map(e => {
      // Wraparound indexing
      const index = ((Math.floor(e.value) % functions.length) + functions.length) % functions.length;
      const fn = functions[index];
      return {
        ...e,
        value: fn(pattern),
      };
    });
  };
  
  return innerJoin(mapped);
}

/**
 * swap - swap values according to lookup table
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * swap :: (Eq a) => [(a, b)] -> Pattern a -> Pattern b
 * swap things p = filterJust $ (`lookup` things) <$> p
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2681)
 */
export function swap<A, B>(
  lookupTable: Array<[A, B]>,
  pattern: Pattern<A>
): Pattern<B> {
  // Map pattern values through lookup table
  const mapped = (arc: Span): Event<B | null>[] => {
    const events = pattern(arc);
    return events.map(e => {
      // Find matching entry in lookup table
      const entry = lookupTable.find(([key]) => key === e.value);
      return {
        ...e,
        value: entry ? entry[1] : null,
      };
    });
  };
  
  return filterJust(mapped);
}

/**
 * stutter - repeat each event n times with time offset
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * stutter :: (Integral i) => i -> Time -> Pattern a -> Pattern a
 * stutter n t p = stack $ map (\i -> (t * fromIntegral i) `rotR` p) [0 .. (n - 1)]
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2670)
 */
export function stutter<T>(n: number, t: number, pattern: Pattern<T>): Pattern<T> {
  const patterns: Pattern<T>[] = [];
  
  for (let i = 0; i < n; i++) {
    patterns.push(rotR(t * i, pattern));
  }
  
  return stack(...patterns);
}

/**
 * spreadf - spread functions over pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * spreadf :: [a -> Pattern b] -> a -> Pattern b
 * spreadf = spread ($)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1598)
 */
export function spreadf<T>(
  functions: Array<(p: Pattern<T>) => Pattern<T>>,
  pattern: Pattern<T>
): Pattern<T> {
  // spread with function application ($)
  return spread((f, p) => f(p), functions, pattern);
}

/**
 * sseq - create pattern from string sequence
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * sseq :: String -> String -> Pattern String
 * sseq s cs = fastcat $ map f cs
 *   where
 *     f c
 *       | c == 'x' = pure s
 *       | isDigit c = pure $ s ++ ":" ++ [c]
 *       | otherwise = silence
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1869)
 */
export function sseq(sound: string, sequence: string): Pattern<string> {
  const patterns: Pattern<string>[] = [];
  
  for (const char of sequence) {
    if (char === 'x') {
      patterns.push(pure(sound));
    } else if (/\d/.test(char)) {
      patterns.push(pure(`${sound}:${char}`));
    } else {
      patterns.push(silence());
    }
  }
  
  return fastcat(...patterns);
}

/**
 * sseqs - stack multiple sseq patterns
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * sseqs :: [(String, String)] -> Pattern String
 * sseqs = stack . map (uncurry sseq)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1880)
 */
export function sseqs(pairs: Array<[string, string]>): Pattern<string> {
  const patterns = pairs.map(([sound, seq]) => sseq(sound, seq));
  return stack(...patterns);
}

/**
 * press - compress pattern to second half of cycle
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * press :: Pattern a -> Pattern a
 * press = _pressBy 0.5
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1897)
 */
export function press<T>(pattern: Pattern<T>): Pattern<T> {
  return _pressBy(0.5, pattern);
}

/**
 * pressBy - compress pattern by specified amount
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * pressBy :: Pattern Time -> Pattern a -> Pattern a
 * pressBy = patternify' _pressBy
 * 
 * _pressBy :: Time -> Pattern a -> Pattern a
 * _pressBy r pat = squeezeJoin $ compressTo (r, 1) . pure <$> pat
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 1904)
 */
export function pressBy<T>(amountPattern: Pattern<number>, pattern: Pattern<T>): Pattern<T> {
  const patternified = patternify(_pressBy);
  return patternified(amountPattern, pattern);
}

function _pressBy<T>(amount: number, pattern: Pattern<T>): Pattern<T> {
  // Haskell: squeezeJoin $ compressTo (r, 1) . pure <$> pat
  // This means: map (compressTo (r, 1) . pure) over pat
  // For each event, create pure(value), then compress it
  const mapped = (arc: Span): Event<Pattern<T>>[] => {
    const events = pattern(arc);
    return events.map(e => ({
      ...e,
      value: compressTo(amount, 1, pure(e.value)),
    }));
  };
  
  // Then squeezeJoin
  return squeezeJoin(mapped);
}

/**
 * wedge - wedge two patterns at specified time point
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * wedge :: Pattern Time -> Pattern a -> Pattern a -> Pattern a
 * wedge pt pa pb = innerJoin $ (\t -> _wedge t pa pb) <$> pt
 * 
 * _wedge :: Time -> Pattern a -> Pattern a -> Pattern a
 * _wedge 0 _ p' = p'
 * _wedge 1 p _ = p
 * _wedge t p p' = overlay (_fastGap (1 / t) p) (t `rotR` _fastGap (1 / (1 - t)) p')
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2830)
 */
export function wedge<T>(
  timePattern: Pattern<number>,
  patternA: Pattern<T>,
  patternB: Pattern<T>
): Pattern<T> {
  const _wedge = (t: number, pa: Pattern<T>, pb: Pattern<T>): Pattern<T> => {
    if (t === 0) return pb;
    if (t === 1) return pa;
    
    const gapA = fastGap(1 / t, pa);
    const gapB = fastGap(1 / (1 - t), pb);
    const rotatedB = rotR(t, gapB);
    
    return overlay(gapA, rotatedB);
  };
  
  // Map time pattern to pattern of patterns
  const mapped = (arc: Span): Event<Pattern<T>>[] => {
    const events = timePattern(arc);
    return events.map(e => ({
      ...e,
      value: _wedge(e.value, patternA, patternB),
    }));
  };
  
  return innerJoin(mapped);
}

/**
 * snowball - iteratively apply function and cat results
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * snowball :: Int -> (Pattern a -> Pattern a -> Pattern a) -> (Pattern a -> Pattern a) -> Pattern a -> Pattern a
 * snowball depth combinationFunction f pat = cat $ take depth $ scanl combinationFunction pat $ drop 1 $ iterate f pat
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2687)
 */
export function snowball<T>(
  depth: number,
  combineFunc: (a: Pattern<T>, b: Pattern<T>) => Pattern<T>,
  transformFunc: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  // iterate f pat: [pat, f(pat), f(f(pat)), ...]
  const iterations: Pattern<T>[] = [pattern];
  let current = pattern;
  for (let i = 1; i < depth; i++) {
    current = transformFunc(current);
    iterations.push(current);
  }
  
  // scanl combinationFunction pat (drop 1 iterations)
  // scanl: [pat, combine(pat, f(pat)), combine(combine(pat, f(pat)), f(f(pat))), ...]
  const scanned: Pattern<T>[] = [pattern];
  let accumulated = pattern;
  for (let i = 1; i < depth; i++) {
    accumulated = combineFunc(accumulated, iterations[i]);
    scanned.push(accumulated);
  }
  
  // take depth and cat
  return fastcat(...scanned.slice(0, depth));
}

/**
 * chromaticiseBy - create chromatic ranges from pattern values
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * chromaticiseBy :: (Num a, Enum a, Ord a) => Pattern a -> Pattern a -> Pattern a
 * chromaticiseBy n pat = innerJoin $ (`_chromaticiseBy` pat) <$> n
 * 
 * _chromaticiseBy :: (Num a, Enum a, Ord a) => a -> Pattern a -> Pattern a
 * _chromaticiseBy n pat =
 *   squeezeJoin $
 *     ( \val ->
 *         fastcat $
 *           map
 *             pure
 *             ( if n >= 0
 *                 then [val .. (val + n)]
 *                 else reverse [(val + n) .. val]
 *             )
 *     )
 *       <$> pat
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2716)
 */
export function chromaticiseBy(
  nPattern: Pattern<number>,
  pattern: Pattern<number>
): Pattern<number> {
  const _chromaticiseBy = (n: number, pat: Pattern<number>): Pattern<number> => {
    // Map over pattern to create pattern of patterns
    const mapped = (arc: Span): Event<Pattern<number>>[] => {
      const events = pat(arc);
      return events.map(e => {
        const val = e.value;
        const range: number[] = [];
        
        if (n >= 0) {
          // Ascending: [val .. (val + n)]
          for (let i = 0; i <= n; i++) {
            range.push(val + i);
          }
        } else {
          // Descending: reverse [(val + n) .. val]
          for (let i = Math.floor(n); i <= 0; i++) {
            range.push(val + i);
          }
          range.reverse();
        }
        
        return {
          ...e,
          value: fastcat(...range.map(v => pure(v))),
        };
      });
    };
    
    return squeezeJoin(mapped);
  };
  
  // innerJoin over nPattern
  return innerJoin((arc: Span): Event<Pattern<number>>[] => {
    const events = nPattern(arc);
    return events.map(e => ({
      ...e,
      value: _chromaticiseBy(e.value, pattern),
    }));
  });
}

/**
 * chromaticizeBy - alias for chromaticiseBy
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2732)
 */
export function chromaticizeBy(
  nPattern: Pattern<number>,
  pattern: Pattern<number>
): Pattern<number> {
  return chromaticiseBy(nPattern, pattern);
}

/**
 * soak - iteratively apply function and cat results
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * soak :: Int -> (Pattern a -> Pattern a) -> Pattern a -> Pattern a
 * soak depth f pat = cat $ take depth $ iterate f pat
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2677)
 */
export function soak<T>(
  depth: number,
  func: (p: Pattern<T>) => Pattern<T>,
  pattern: Pattern<T>
): Pattern<T> {
  // iterate f pat: [pat, f(pat), f(f(pat)), ...]
  const iterations: Pattern<T>[] = [pattern];
  let current = pattern;
  for (let i = 1; i < depth; i++) {
    current = func(current);
    iterations.push(current);
  }
  
  // take depth and cat
  return fastcat(...iterations.slice(0, depth));
}
