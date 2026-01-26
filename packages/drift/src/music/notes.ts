/**
 * Drift - Note Parsing Utilities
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

const NOTE_OFFSETS: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

export function parseNoteToken(token: string, defaultOctave = 3): number | null {
  const match = token.match(/^([A-Ga-g])([#b]?)(-?\d+)?$/);
  if (!match) {
    return null;
  }

  const [, letterRaw, accidental, octaveRaw] = match;
  const letter = letterRaw.toUpperCase();
  const base = NOTE_OFFSETS[letter];
  if (base === undefined) {
    return null;
  }

  const octave = octaveRaw ? Number(octaveRaw) : defaultOctave;
  if (!Number.isFinite(octave)) {
    return null;
  }

  let offset = base;
  if (accidental === '#') {
    offset += 1;
  } else if (accidental === 'b') {
    offset -= 1;
  }

  return 12 * (octave + 1) + offset;
}
