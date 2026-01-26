/**
 * Drift - Pattern Runtime Engine
 * Copyright (C) 2025 Eno Machine Contributors
 *
 * This implementation is informed by TidalCycles (GPL-3.0)
 * Original TidalCycles: (c) Alex McLean and contributors
 * https://codeberg.org/uzu/tidal
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * Time is represented as a fractional cycle count
 * 0.0 = start of cycle 0, 1.0 = start of cycle 1, etc.
 */
export type Time = number;

/**
 * A time span with begin and end points
 */
export interface Span {
  begin: Time;
  end: Time;
}

/**
 * An event represents a value occurring within a time span
 * @template T - The type of value this event carries
 */
export interface Event<T> {
  /** The value of this event */
  value: T;
  /** The whole time span this event occupies */
  whole: Span;
  /** The part of the event that's active in the current query window */
  part: Span;
}

/**
 * A Pattern is a function that queries events within a time span
 * @template T - The type of values this pattern generates
 */
export type Pattern<T> = (arc: Span) => Event<T>[];

/**
 * Pattern transformation function
 */
export type PatternTransform = (pattern: Pattern<unknown>) => Pattern<unknown>;

/**
 * Context passed down during recursive pattern compilation
 */
export interface CompileContext {
  /** Speed multiplier (accumulated from slow/fast transformations) */
  speed: number;
  /** Sample bank override */
  bank?: string;
  /** Global parameters inherited from parent stacks */
  globalParams: Record<string, unknown>;
  /** Pattern transforms inherited from parent stacks */
  transforms: PatternTransform[];
}

// Re-export Value types
export { Value, ValueMap, ControlPattern, VS, VF, VN, VR, VI, VB, VX, VPattern, VList, VState } from './value';
