/**
 * Drift Pattern Engine - Tabby Weaving Function
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/UI.hs: tabby
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern } from '../types';
import { stack, mask, every, rev, slow, fast, fastcat, silence, pure } from './primitives';
import { zoomArc } from './zoom';

/**
 * tabby - weave two patterns with tabby (over/under) weave
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * tabby :: Int -> Pattern a -> Pattern a -> Pattern a
 * tabby nInt p p' =
 *   stack
 *     [ maskedWarp,
 *       maskedWeft
 *     ]
 *   where
 *     n = fromIntegral nInt
 *     weft = concatMap (const [[0 .. n - 1], reverse [0 .. n - 1]]) [0 .. (n `div` 2) - 1]
 *     warp = transpose weft
 *     thread xs p'' = _slow (n % 1) $ fastcat $ map (\i -> zoomArc (Arc (i % n) ((i + 1) % n)) p'') (concat xs)
 *     weftP = thread weft p'
 *     warpP = thread warp p
 *     maskedWeft = mask (every 2 rev $ _fast (n % 2) $ fastCat [silence, pure True]) weftP
 *     maskedWarp = mask (every 2 rev $ _fast (n % 2) $ fastCat [pure True, silence]) warpP
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/UI.hs (line 2960)
 */
export function tabby<T>(nInt: number, p: Pattern<T>, pPrime: Pattern<T>): Pattern<T> {
  const n = nInt;
  
  // weft = concatMap (const [[0 .. n - 1], reverse [0 .. n - 1]]) [0 .. (n `div` 2) - 1]
  const weft: number[][] = [];
  for (let i = 0; i < Math.floor(n / 2); i++) {
    const ascending: number[] = [];
    for (let j = 0; j < n; j++) {
      ascending.push(j);
    }
    weft.push(ascending);
    weft.push([...ascending].reverse());
  }
  
  // warp = transpose weft
  const warp: number[][] = [];
  if (weft.length > 0 && weft[0].length > 0) {
    for (let col = 0; col < weft[0].length; col++) {
      const column: number[] = [];
      for (let row = 0; row < weft.length; row++) {
        if (weft[row][col] !== undefined) {
          column.push(weft[row][col]);
        }
      }
      warp.push(column);
    }
  }
  
  // thread xs p'' = _slow (n % 1) $ fastcat $ map (\i -> zoomArc (Arc (i % n) ((i + 1) % n)) p'') (concat xs)
  const thread = (xs: number[][], pattern: Pattern<T>): Pattern<T> => {
    const flattened = xs.flat();
    const zoomed = flattened.map(i => 
      zoomArc({ begin: i / n, end: (i + 1) / n }, pattern)
    );
    return slow(n, fastcat(...zoomed));
  };
  
  const weftP = thread(weft, pPrime);
  const warpP = thread(warp, p);
  
  // maskedWeft = mask (every 2 rev $ _fast (n % 2) $ fastCat [silence, pure True]) weftP
  // Using fastcat instead of fastCat since we don't have setSteps
  const weftMaskBase = fast(n / 2, fastcat<boolean>(silence(), pure(true)));
  const weftMask = every(2, rev, weftMaskBase);
  const maskedWeft = mask(weftMask, weftP);
  
  // maskedWarp = mask (every 2 rev $ _fast (n % 2) $ fastCat [pure True, silence]) warpP
  const warpMaskBase = fast(n / 2, fastcat<boolean>(pure(true), silence()));
  const warpMask = every(2, rev, warpMaskBase);
  const maskedWarp = mask(warpMask, warpP);
  
  return stack(maskedWarp, maskedWeft);
}
