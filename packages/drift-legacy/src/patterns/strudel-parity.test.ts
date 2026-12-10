/**
 * Drift Pattern Engine - Strudel parity checks for core timing semantics
 *
 * This file is part of Drift, a pattern engine for algorithmic music.
 * Copyright (C) 2026 Drift Contributors
 *
 * This program is derived from TidalCycles (https://tidalcycles.org)
 * TidalCycles is Copyright (C) 2026 Alex McLean and contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { describe, expect, it } from 'vitest';
import type { Event, Pattern, Span } from '../types';
import { sequence, pure, fast, slow } from './primitives';
import { struct, mask } from './filters';
import { ply, segment } from './transformations';
import { chunk } from './chunking';
import { add } from './arithmetic';
import { rarely } from './probabilistic';
import { MiniNotationParser } from '../parser';

function norm(n: number): number {
  return Number(n.toFixed(6));
}

function starts<T>(events: Event<T>[]): number[] {
  return events
    .slice()
    .sort((a, b) => a.part.begin - b.part.begin)
    .map((e) => norm(e.whole.begin));
}

function values(events: Event<number | number[]>[]): number[] {
  return events
    .slice()
    .sort((a, b) => a.part.begin - b.part.begin)
    .map((e) => (Array.isArray(e.value) ? e.value[0] : e.value));
}

describe('Strudel parity checklist', () => {
  it('struct mirrors Strudel fragmentation behavior', () => {
    const patterned = struct(
      sequence([true, true, true]),
      sequence(['a', 'b'])
    );

    const events = patterned({ begin: 0, end: 1 });

    expect(
      events.map((e) => ({
        value: e.value,
        whole: [norm(e.whole.begin), norm(e.whole.end)],
        part: [norm(e.part.begin), norm(e.part.end)],
      }))
    ).toEqual([
      { value: 'a', whole: [0, 0.333333], part: [0, 0.333333] },
      { value: 'a', whole: [0.333333, 0.666667], part: [0.333333, 0.5] },
      { value: 'b', whole: [0.333333, 0.666667], part: [0.5, 0.666667] },
      { value: 'b', whole: [0.666667, 1], part: [0.666667, 1] },
    ]);
  });

  it('mask mirrors Strudel fragmentation behavior', () => {
    const patterned = mask(
      sequence([true, true, true]),
      sequence(['a', 'b'])
    );

    const events = patterned({ begin: 0, end: 1 });

    expect(
      events.map((e) => ({
        value: e.value,
        whole: [norm(e.whole.begin), norm(e.whole.end)],
        part: [norm(e.part.begin), norm(e.part.end)],
      }))
    ).toEqual([
      { value: 'a', whole: [0, 0.333333], part: [0, 0.333333] },
      { value: 'a', whole: [0.333333, 0.5], part: [0.333333, 0.5] },
      { value: 'b', whole: [0.5, 0.666667], part: [0.5, 0.666667] },
      { value: 'b', whole: [0.666667, 1], part: [0.666667, 1] },
    ]);
  });

  it('ply follows Strudel equivalence: pure(value).fast(n) per event', () => {
    const pattern = sequence(['a', 'b']);
    const p = ply(3, pattern);
    const arc: Span = { begin: 0, end: 1 };

    const got = p(arc)
      .slice()
      .sort((a, b) => a.part.begin - b.part.begin)
      .map((e) => ({
        v: e.value,
        p: [norm(e.part.begin), norm(e.part.end)],
      }));
    expect(got).toEqual([
      { v: 'a', p: [0, 0.166667] },
      { v: 'a', p: [0.166667, 0.333333] },
      { v: 'a', p: [0.333333, 0.5] },
      { v: 'b', p: [0.5, 0.666667] },
      { v: 'b', p: [0.666667, 0.833333] },
      { v: 'b', p: [0.833333, 1] },
    ]);
  });

  it('chunk matches Strudel value sequence for canonical example', () => {
    const src = slow(2, sequence([0, 1, 2, 3]));
    const transformed: Pattern<number | number[]> = chunk(
      pure(2),
      (p) => add(pure(10), p as Pattern<number | number[]>),
      src
    );
    const out = fast(4, transformed);
    const got = values(out({ begin: 0, end: 1 }));

    expect(got).toEqual([10, 1, 0, 11, 12, 3, 2, 13]);
  });

  it('lead chain emits Strudel cycle starts for the reference notation', () => {
    const parser = new MiniNotationParser();
    const base = parser.parse('[0 <4 3 <2 5>>*2](<3 5>,8)');
    const pre = rarely((p) => ply(2, p), segment(4, base));
    const chain = chunk(
      pure(4),
      (p) => fast(2, p),
      pre
    );
    const got = starts(chain({ begin: 0, end: 8 }));
    expect(got).toEqual([
      0, 0.75, 1, 1.375, 1.75, 2, 2.5, 2.625, 2.75, 3,
      3.875, 4, 4.25, 4.75, 5, 5.375, 5.75, 6, 6.25, 6.5,
      6.625, 6.75, 7, 7.25, 7.875,
    ]);
  });
});
