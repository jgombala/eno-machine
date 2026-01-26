/**
 * Drift Pattern Engine - Signal Generators (LFOs, Random, etc.)
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2024 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2024 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - tidal-core/src/Sound/Tidal/Core.hs: sine, saw, square, tri
 * - tidal-core/src/Sound/Tidal/UI.hs: rand, irand, perlin
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern, Event, Span, Time } from '../types';

/**
 * Xorwise - xorshift random number generator
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * xorwise :: Int -> Int
 * xorwise x =
 *   let a = xor (shiftL x 13) x
 *       b = xor (shiftR a 17) a
 *    in xor (shiftL b 5) b
 * ```
 * 
 * See George Marsaglia (2003). "Xorshift RNGs", Journal of Statistical Software
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 85)
 */
export function xorwise(x: number): number {
  // Use >>> 0 to convert to unsigned 32-bit integer
  let val = x >>> 0;
  val ^= val << 13;
  val ^= val >>> 17;
  val ^= val << 5;
  return val >>> 0; // Ensure unsigned result
}

/**
 * TimeToIntSeed - convert time to integer seed
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * timeToIntSeed :: (RealFrac a) => a -> Int
 * timeToIntSeed = xorwise . truncate . (* 536870912) . snd . (properFraction :: ((RealFrac a) => a -> (Int, a))) . (/ 300)
 * ```
 * 
 * Stretch 300 cycles over the range of [0, 2^29 == 536870912) then apply xorshift
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 92)
 */
export function timeToIntSeed(t: number): number {
  const scaled = t / 300;
  const fractional = scaled - Math.floor(scaled);
  const stretched = Math.trunc(fractional * 536870912);
  return xorwise(stretched);
}

/**
 * IntSeedToRand - convert integer seed to random float [0, 1)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * intSeedToRand :: (Fractional a) => Int -> a
 * intSeedToRand = (/ 536870912) . realToFrac . (`mod` 536870912)
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 95)
 */
export function intSeedToRand(seed: number): number {
  // Ensure positive modulo result
  const mod = ((seed >>> 0) % 536870912);
  return mod / 536870912;
}

/**
 * TimeToRand - convert time to random float [0, 1)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * timeToRand :: (RealFrac a, Fractional b) => a -> b
 * timeToRand 0 = 0.5
 * timeToRand t = intSeedToRand $ timeToIntSeed t
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 98)
 */
export function timeToRand(t: Time): number {
  if (t === 0) return 0.5;
  return intSeedToRand(timeToIntSeed(t));
}

/**
 * TimeToRands - generate list of random numbers from time
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * timeToRands :: (RealFrac a, Fractional b) => a -> Int -> [b]
 * timeToRands 0 n = timeToRands' (timeToIntSeed (9999999 :: Double)) n
 * timeToRands t n = timeToRands' (timeToIntSeed t) n
 * 
 * timeToRands' :: (Fractional a) => Int -> Int -> [a]
 * timeToRands' seed n
 *   | n <= 0 = []
 *   | otherwise = intSeedToRand seed : timeToRands' (xorwise seed) (n - 1)
 * ```
 * 
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 103)
 */
export function timeToRands(t: Time, n: number): number[] {
  const seed = t === 0 ? timeToIntSeed(9999999) : timeToIntSeed(t);
  return timeToRandsPrime(seed, n);
}

/**
 * Helper for timeToRands - generates n random numbers from seed
 */
function timeToRandsPrime(seed: number, n: number): number[] {
  if (n <= 0) return [];
  return [intSeedToRand(seed), ...timeToRandsPrime(xorwise(seed), n - 1)];
}

/**
 * Random pattern - generates random values [0, 1)
 * 
 * Inspired by TidalCycles' rand
 * 
 * @returns Pattern of random values
 */
export function rand(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    // Generate one random value per query
    const value = timeToRand(arc.begin);
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Random integers in range [min, max)
 * 
 * @param min - Minimum value (inclusive)
 * @param max - Maximum value (exclusive)
 * @returns Pattern of random integers
 */
export function irand(min: number, max: number): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const r = timeToRand(arc.begin);
    const value = Math.floor(min + r * (max - min));
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Sine wave LFO [0, 1]
 * 
 * Inspired by TidalCycles' sine
 * 
 * @returns Pattern of sine wave values
 */
export function sine(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const t = arc.begin % 1; // Position in cycle
    const value = (Math.sin(Math.PI * 2 * t) + 1) / 2;
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Bipolar sine wave [-1, 1]
 */
export function sine2(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const t = arc.begin % 1;
    const value = Math.sin(Math.PI * 2 * t);
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Cosine wave LFO [0, 1]
 */
export function cosine(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const t = arc.begin % 1;
    const value = (Math.cos(Math.PI * 2 * t) + 1) / 2;
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Sawtooth wave [0, 1]
 */
export function saw(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const t = arc.begin % 1;
    
    return [{
      whole: arc,
      part: arc,
      value: t,
    }];
  };
}

/**
 * Bipolar sawtooth [-1, 1]
 */
export function saw2(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const t = arc.begin % 1;
    const value = t * 2 - 1;
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Inverse sawtooth [1, 0]
 */
export function isaw(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const t = arc.begin % 1;
    const value = 1 - t;
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Triangle wave [0, 1]
 */
export function tri(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const t = arc.begin % 1;
    const value = t < 0.5 ? t * 2 : (1 - t) * 2;
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Bipolar triangle [-1, 1]
 */
export function tri2(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const t = arc.begin % 1;
    const value = t < 0.5 ? t * 4 - 1 : 3 - t * 4;
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Square wave [0, 1]
 */
export function square(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const t = arc.begin % 1;
    const value = t < 0.5 ? 0 : 1;
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Bipolar square [-1, 1]
 */
export function square2(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const t = arc.begin % 1;
    const value = t < 0.5 ? -1 : 1;
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Simple Perlin-like noise
 * 
 * This is a simplified version - TidalCycles uses proper Perlin noise
 */
export function perlin(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    // Simple smooth noise using sine waves at different frequencies
    const t = arc.begin;
    const n1 = Math.sin(t * 1.3) * 0.5;
    const n2 = Math.sin(t * 2.7) * 0.25;
    const n3 = Math.sin(t * 5.1) * 0.125;
    const value = (n1 + n2 + n3 + 1) / 2;
    
    return [{
      whole: arc,
      part: arc,
      value: Math.max(0, Math.min(1, value)),
    }];
  };
}

/**
 * Range - map a pattern to a different range
 * 
 * @param min - Minimum output value
 * @param max - Maximum output value
 * @param pattern - Pattern to map
 * @returns Pattern mapped to [min, max]
 */
export function range<T extends number>(
  min: number,
  max: number,
  pattern: Pattern<T>
): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const events = pattern(arc);
    return events.map((e) => ({
      ...e,
      value: min + (e.value as number) * (max - min),
    }));
  };
}

/**
 * Choose - randomly select from a list
 * 
 * @param values - Array of values to choose from
 * @returns Pattern that randomly selects values
 */
export function choose<T>(values: T[]): Pattern<T> {
  return (arc: Span): Event<T>[] => {
    if (values.length === 0) return [];
    
    const r = timeToRand(arc.begin);
    const index = Math.floor(r * values.length);
    const value = values[index];
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Weighted choose - randomly select with probabilities
 * 
 * @param choices - Array of [value, weight] pairs
 * @returns Pattern that randomly selects weighted values
 */
export function wchoose<T>(choices: Array<[T, number]>): Pattern<T> {
  const totalWeight = choices.reduce((sum, [, weight]) => sum + weight, 0);
  
  return (arc: Span): Event<T>[] => {
    const r = timeToRand(arc.begin);
    let cumulative = 0;
    
    for (const [value, weight] of choices) {
      cumulative += weight / totalWeight;
      if (r < cumulative) {
        return [{
          whole: arc,
          part: arc,
          value,
        }];
      }
    }
    
    // Fallback to last choice
    return [{
      whole: arc,
      part: arc,
      value: choices[choices.length - 1][0],
    }];
  };
}

/**
 * WchooseBy - weighted choice with custom random pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * wchooseBy :: Pattern Double -> [(a, Pattern Double)] -> Pattern a
 * wchooseBy pat pairs = match <$> pat <* cweightpat <* totalpat
 *   where
 *     match r cweights total = values !! head (findIndices (> (r * total)) cweights)
 *     cweightpat = sequence $ scanl1 (+) (map snd pairs)
 *     values = map fst pairs
 *     totalpat = sum $ map snd pairs
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 303)
 */
export function wchooseBy<T>(
  randPattern: Pattern<number>,
  choices: Array<[T, Pattern<number>]>
): Pattern<T> {
  if (choices.length === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<T>[] => {
    const randEvents = randPattern(arc);
    if (randEvents.length === 0) return [];
    
    const result: Event<T>[] = [];
    
    for (const randEvent of randEvents) {
      // Get weights for this time
      const weights: number[] = [];
      for (const [, weightPattern] of choices) {
        const weightEvents = weightPattern(randEvent.part);
        const weight = weightEvents.length > 0 ? weightEvents[0].value : 0;
        weights.push(weight);
      }
      
      // Calculate cumulative weights
      const cumulativeWeights: number[] = [];
      let sum = 0;
      for (const w of weights) {
        sum += w;
        cumulativeWeights.push(sum);
      }
      
      const total = sum;
      if (total === 0) continue;
      
      // Find which value to choose
      const r = randEvent.value;
      const threshold = r * total;
      
      let chosenIndex = choices.length - 1;
      for (let i = 0; i < cumulativeWeights.length; i++) {
        if (cumulativeWeights[i] > threshold) {
          chosenIndex = i;
          break;
        }
      }
      
      result.push({
        whole: randEvent.whole,
        part: randEvent.part,
        value: choices[chosenIndex][0],
      });
    }
    
    return result;
  };
}

/**
 * Linear envelope from 0 to 1
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * envL :: Pattern Double
 * envL = sig $ \t -> max 0 $ min (fromRational t) 1
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs
 */
export function envL(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const t = arc.begin;
    const value = Math.max(0, Math.min(t, 1));
    
    return [{
      whole: arc,
      part: arc,
      value,
    }];
  };
}

/**
 * Reversed linear envelope (1 to 0)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * envLR :: Pattern Double
 * envLR = (1 -) <$> envL
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs
 */
export function envLR(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const events = envL()(arc);
    return events.map(e => ({
      ...e,
      value: 1 - e.value,
    }));
  };
}

/**
 * ChooseBy - choose from list using a pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * chooseBy :: Pattern Double -> [a] -> Pattern a
 * chooseBy _ [] = silence
 * chooseBy f xs = (xs !!!) . floor <$> range 0 (fromIntegral $ length xs) f
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 283)
 */
export function chooseBy<T>(pattern: Pattern<number>, choices: T[]): Pattern<T> {
  if (choices.length === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<T>[] => {
    const events = range(0, choices.length, pattern)(arc);
    return events.map(e => ({
      ...e,
      value: choices[Math.floor(e.value) % choices.length],
    }));
  };
}

/**
 * CycleChoose - choose from list, one choice per cycle
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * cycleChoose :: [a] -> Pattern a
 * cycleChoose xs = segment 1 $ chooseBy (sig fromIntegral) xs
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs
 */
export function cycleChoose<T>(choices: T[]): Pattern<T> {
  if (choices.length === 0) {
    return () => [];
  }
  
  return (arc: Span): Event<T>[] => {
    const events: Event<T>[] = [];
    const startCycle = Math.floor(arc.begin);
    const endCycle = Math.ceil(arc.end);
    
    for (let cycle = startCycle; cycle < endCycle; cycle++) {
      const cycleArc: Span = {
        begin: Math.max(cycle, arc.begin),
        end: Math.min(cycle + 1, arc.end),
      };
      
      if (cycleArc.begin < cycleArc.end) {
        // Use cycle number to deterministically choose
        const index = Math.floor(timeToRand(cycle) * choices.length);
        events.push({
          whole: { begin: cycle, end: cycle + 1 },
          part: cycleArc,
          value: choices[index % choices.length],
        });
      }
    }
    
    return events;
  };
}

/**
 * Normal - normal (bell curve) distribution random pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * normal :: (Floating a, Ord a) => Pattern a
 * normal = do
 *   u1 <- max 0.001 <$> rand
 *   u2 <- rotL 1000 rand
 *   let r1 = sqrt $ -(2 * log u1)
 *       r2 = cos (2 * pi * u2)
 *       clamp n = max (-3) (min 3 n)
 *   pure $ clamp (r1 * r2 + 3) / 6
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 248)
 */
export function normal(): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const events: Event<number>[] = [];
    const startCycle = Math.floor(arc.begin);
    const endCycle = Math.ceil(arc.end);
    
    for (let cycle = startCycle; cycle < endCycle; cycle++) {
      const cycleArc: Span = {
        begin: Math.max(cycle, arc.begin),
        end: Math.min(cycle + 1, arc.end),
      };
      
      if (cycleArc.begin < cycleArc.end) {
        // Box-Muller transform for normal distribution
        const u1 = Math.max(0.001, timeToRand(cycle));
        const u2 = timeToRand(cycle + 1000);
        const r1 = Math.sqrt(-2 * Math.log(u1));
        const r2 = Math.cos(2 * Math.PI * u2);
        const clamp = (n: number) => Math.max(-3, Math.min(3, n));
        const value = clamp(r1 * r2 + 3) / 6;
        
        events.push({
          whole: { begin: cycle, end: cycle + 1 },
          part: cycleArc,
          value,
        });
      }
    }
    
    return events;
  };
}

/**
 * Brand - boolean random pattern (50/50 true/false)
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * brand :: Pattern Bool
 * brand = _brandBy 0.5
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 146)
 */
export function brand(): Pattern<boolean> {
  return brandBy(0.5);
}

/**
 * BrandBy - boolean random with custom probability
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * _brandBy :: Double -> Pattern Bool
 * _brandBy prob = fmap (< prob) rand
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 153)
 */
export function brandBy(probability: number): Pattern<boolean> {
  return (arc: Span): Event<boolean>[] => {
    const randEvents = rand()(arc);
    return randEvents.map(e => ({
      ...e,
      value: e.value < probability,
    }));
  };
}

/**
 * PerlinWith - Perlin noise with custom input pattern
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * perlinWith :: (Fractional a) => Pattern Double -> Pattern a
 * perlinWith p = fmap realToFrac $ interp <$> (p - pa) <*> (timeToRand <$> pa) <*> (timeToRand <$> pb)
 *   where
 *     pa = (fromIntegral :: Int -> Double) . floor <$> p
 *     pb = (fromIntegral :: Int -> Double) . (+ 1) . floor <$> p
 *     interp x a b = a + smootherStep x * (b - a)
 *     smootherStep x = 6.0 * x ** 5 - 15.0 * x ** 4 + 10.0 * x ** 3
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 178)
 */
export function perlinWith(inputPattern: Pattern<number>): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const inputEvents = inputPattern(arc);
    
    return inputEvents.map(e => {
      const x = e.value;
      const pa = Math.floor(x);
      const pb = pa + 1;
      const frac = x - pa;
      
      const a = timeToRand(pa);
      const b = timeToRand(pb);
      
      // Smootherstep interpolation
      const smootherStep = (t: number) => 6.0 * t ** 5 - 15.0 * t ** 4 + 10.0 * t ** 3;
      const value = a + smootherStep(frac) * (b - a);
      
      return {
        ...e,
        value,
      };
    });
  };
}

/**
 * Sig - create pattern from time function
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * sig :: (Time -> a) -> Pattern a
 * sig f = pattern q
 *   where q (State (Arc s e) _)
 *     | s > e = []
 *     | otherwise = [Event (Context []) Nothing (Arc s e) (f s)]
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Core.hs (line 38)
 */
export function sig(fn: (t: Time) => number): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    if (arc.begin > arc.end) return [];
    
    return [{
      whole: arc,
      part: arc,
      value: fn(arc.begin),
    }];
  };
}

/**
 * Perlin2With - 2D Perlin noise with custom input patterns
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * perlin2With :: Pattern Double -> Pattern Double -> Pattern Double
 * perlin2With x y = (/ 2) . (+ 1) $ interp2 <$> xfrac <*> yfrac <*> dota <*> dotb <*> dotc <*> dotd
 *   where
 *     fl = fmap ((fromIntegral :: Int -> Double) . floor)
 *     ce = fmap ((fromIntegral :: Int -> Double) . (+ 1) . floor)
 *     xfrac = x - fl x
 *     yfrac = y - fl y
 *     randAngle a b = 2 * pi * timeToRand (a + 0.0001 * b)
 *     pcos x' y' = cos $ randAngle <$> x' <*> y'
 *     psin x' y' = sin $ randAngle <$> x' <*> y'
 *     dota = pcos (fl x) (fl y) * xfrac + psin (fl x) (fl y) * yfrac
 *     dotb = pcos (ce x) (fl y) * (xfrac - 1) + psin (ce x) (fl y) * yfrac
 *     dotc = pcos (fl x) (ce y) * xfrac + psin (fl x) (ce y) * (yfrac - 1)
 *     dotd = pcos (ce x) (ce y) * (xfrac - 1) + psin (ce x) (ce y) * (yfrac - 1)
 *     interp2 x' y' a b c d =
 *       (1.0 - s x') * (1.0 - s y') * a
 *         + s x' * (1.0 - s y') * b
 *         + (1.0 - s x') * s y' * c
 *         + s x' * s y' * d
 *     s x' = 6.0 * x' ** 5 - 15.0 * x' ** 4 + 10.0 * x' ** 3
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 212)
 */
export function perlin2With(xPattern: Pattern<number>, yPattern: Pattern<number>): Pattern<number> {
  return (arc: Span): Event<number>[] => {
    const xEvents = xPattern(arc);
    const yEvents = yPattern(arc);
    
    if (xEvents.length === 0 || yEvents.length === 0) return [];
    
    const result: Event<number>[] = [];
    
    // Combine x and y events
    for (const xEvent of xEvents) {
      for (const yEvent of yEvents) {
        const x = xEvent.value;
        const y = yEvent.value;
        
        // Floor and ceiling
        const floorX = Math.floor(x);
        const floorY = Math.floor(y);
        const ceilX = floorX + 1;
        const ceilY = floorY + 1;
        
        // Fractional parts
        const xfrac = x - floorX;
        const yfrac = y - floorY;
        
        // Random angle function
        const randAngle = (a: number, b: number) => 2 * Math.PI * timeToRand(a + 0.0001 * b);
        
        // Gradient vectors at corners (using cos/sin of random angles)
        const angle00 = randAngle(floorX, floorY);
        const angle10 = randAngle(ceilX, floorY);
        const angle01 = randAngle(floorX, ceilY);
        const angle11 = randAngle(ceilX, ceilY);
        
        // Dot products at each corner
        const dota = Math.cos(angle00) * xfrac + Math.sin(angle00) * yfrac;
        const dotb = Math.cos(angle10) * (xfrac - 1) + Math.sin(angle10) * yfrac;
        const dotc = Math.cos(angle01) * xfrac + Math.sin(angle01) * (yfrac - 1);
        const dotd = Math.cos(angle11) * (xfrac - 1) + Math.sin(angle11) * (yfrac - 1);
        
        // Smoothstep function (6t^5 - 15t^4 + 10t^3)
        const smoothstep = (t: number) => 6.0 * t ** 5 - 15.0 * t ** 4 + 10.0 * t ** 3;
        const sx = smoothstep(xfrac);
        const sy = smoothstep(yfrac);
        
        // Bilinear interpolation
        const value = (1.0 - sx) * (1.0 - sy) * dota
                    + sx * (1.0 - sy) * dotb
                    + (1.0 - sx) * sy * dotc
                    + sx * sy * dotd;
        
        // Scale from [-1, 1] to [0, 1]
        const scaledValue = (value + 1) / 2;
        
        // Compute overlapping part
        const partBegin = Math.max(xEvent.part.begin, yEvent.part.begin);
        const partEnd = Math.min(xEvent.part.end, yEvent.part.end);
        
        if (partBegin < partEnd) {
          result.push({
            whole: {
              begin: Math.max(xEvent.whole.begin, yEvent.whole.begin),
              end: Math.min(xEvent.whole.end, yEvent.whole.end),
            },
            part: {
              begin: partBegin,
              end: partEnd,
            },
            value: scaledValue,
          });
        }
      }
    }
    
    return result;
  };
}

/**
 * Perlin2 - 2D Perlin noise with time as input
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * perlin2 :: Pattern Double -> Pattern Double
 * perlin2 = perlin2With (sig fromRational)
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 234)
 */
export function perlin2(yPattern: Pattern<number>): Pattern<number> {
  const timePattern = sig(t => t);
  return perlin2With(timePattern, yPattern);
}
