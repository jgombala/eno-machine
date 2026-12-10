/**
 * Drift Pattern Engine - Value Types
 * 
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2025 Drift Contributors
 * 
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2025 Alex McLean and contributors
 * 
 * Key references from TidalCycles source:
 * - reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs: Value, ValueMap, ControlPattern
 * 
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Pattern } from '../types';

/**
 * Value - polymorphic value type
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * data Value
 *   = VS {svalue :: String}
 *   | VF {fvalue :: Double}
 *   | VN {nvalue :: Note}
 *   | VR {rvalue :: Rational}
 *   | VI {ivalue :: Int}
 *   | VB {bvalue :: Bool}
 *   | VX {xvalue :: [Word8]}
 *   | VPattern {pvalue :: Pattern Value}
 *   | VList {lvalue :: [Value]}
 *   | VState {statevalue :: ValueMap -> (ValueMap, Value)}
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 1089)
 */
export type Value =
  | { type: 'string'; value: string }
  | { type: 'float'; value: number }
  | { type: 'note'; value: number }
  | { type: 'rational'; value: number } // TypeScript doesn't have rationals, use number
  | { type: 'int'; value: number }
  | { type: 'bool'; value: boolean }
  | { type: 'blob'; value: Uint8Array }
  | { type: 'pattern'; value: Pattern<Value> }
  | { type: 'list'; value: Value[] }
  | { type: 'state'; value: (vm: ValueMap) => [ValueMap, Value] };

/**
 * ValueMap - map of parameter names to values
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * type ValueMap = Map.Map String Value
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 1097)
 */
export type ValueMap = Map<string, Value>;

/**
 * ControlPattern - pattern of ValueMaps
 * 
 * Inspired by TidalCycles:
 * ```haskell
 * type ControlPattern = Pattern ValueMap
 * ```
 * Reference: reference-tidal/tidal-core/src/Sound/Tidal/Pattern.hs (line 88)
 */
export type ControlPattern = Pattern<ValueMap>;

/**
 * Helper functions to create Values
 */
export const VS = (s: string): Value => ({ type: 'string', value: s });
export const VF = (f: number): Value => ({ type: 'float', value: f });
export const VN = (n: number): Value => ({ type: 'note', value: n });
export const VR = (r: number): Value => ({ type: 'rational', value: r });
export const VI = (i: number): Value => ({ type: 'int', value: Math.floor(i) });
export const VB = (b: boolean): Value => ({ type: 'bool', value: b });
export const VX = (x: Uint8Array): Value => ({ type: 'blob', value: x });
export const VPattern = (p: Pattern<Value>): Value => ({ type: 'pattern', value: p });
export const VList = (l: Value[]): Value => ({ type: 'list', value: l });
export const VState = (f: (vm: ValueMap) => [ValueMap, Value]): Value => ({ type: 'state', value: f });
