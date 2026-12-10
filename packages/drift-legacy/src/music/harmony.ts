/**
 * Drift - Harmony Helpers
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

import { chords, getChord } from './chords';
import { scales, getScale } from './scales';
import { parseNoteToken } from './notes';

export function resolveChordToken(token: string, defaultOctave = 5): number[] | null {
  const trimmed = token.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const tidalParts = trimmed.includes("'") ? trimmed.split("'") : null;
  let rootPart: string;
  let chordName: string;
  let modifiers: string[] = [];
  let octaveShift = 0;

  if (tidalParts) {
    rootPart = tidalParts[0].trim();
    const remainder = tidalParts.slice(1).map((part) => part.trim());
    while (remainder.length > 0 && remainder[0] === '') {
      octaveShift += 1;
      remainder.shift();
    }
    const namePart = (remainder[0] ?? '').trim();
    chordName = namePart.length === 0 ? 'major' : namePart;
    modifiers = remainder.slice(1).map((part) => part.trim()).filter(Boolean);
  } else {
    rootPart = trimmed;
    const match = rootPart.match(/^([A-Ga-g])([#b]?)(-?\d+)?(.*)$/);
    if (!match) {
      return null;
    }

    const [, letterRaw, accidental, octaveRaw, suffixRaw] = match;
    rootPart = `${letterRaw}${accidental}${octaveRaw ?? ''}`;
    chordName = suffixRaw.trim().length === 0 ? 'major' : suffixRaw.trim();
  }

  const rootMatch = rootPart.match(/^([A-Ga-g])([#b]?)(-?\d+)?$/);
  if (!rootMatch) {
    return null;
  }

  const [, letterRaw, accidental, octaveRaw] = rootMatch;
  const rootName = `${letterRaw.toUpperCase()}${accidental}`;
  const intervals = getChord(chordName);
  if (!intervals) {
    return null;
  }

  const octave = (octaveRaw ? Number(octaveRaw) : defaultOctave) + octaveShift;
  if (!Number.isFinite(octave)) {
    return null;
  }

  const rootMidi = parseNoteToken(`${rootName}${octave}`, defaultOctave);
  if (rootMidi === null) {
    return null;
  }

  let notes = intervals.map((interval) => rootMidi + interval);

  if (modifiers.length > 0) {
    let targetCount: number | null = null;
    let inversion = 0;
    let openVoicing = false;

    modifiers.forEach((mod) => {
      if (/^\d+$/.test(mod)) {
        targetCount = Number(mod);
      } else if (/^i+$/.test(mod)) {
        inversion = Math.max(inversion, mod.length);
      } else if (mod === 'o') {
        openVoicing = true;
      }
    });

    if (targetCount && targetCount > notes.length) {
      const expanded: number[] = [];
      for (let i = 0; i < targetCount; i += 1) {
        const interval = intervals[i % intervals.length] + 12 * Math.floor(i / intervals.length);
        expanded.push(rootMidi + interval);
      }
      notes = expanded;
    }

    if (inversion > 0) {
      notes = [...notes].sort((a, b) => a - b);
      for (let i = 0; i < inversion; i += 1) {
        const shifted = notes.shift();
        if (shifted !== undefined) {
          notes.push(shifted + 12);
        }
      }
    }

    if (openVoicing && notes.length >= 2) {
      notes = [...notes].sort((a, b) => a - b);
      notes[1] = notes[1] - 12;
      notes = notes.sort((a, b) => a - b);
    }
  }

  return notes;
}

export function resolveScale(name: string): number[] | null {
  return getScale(name) ?? null;
}

export function getChordNames(): string[] {
  return Array.from(chords.keys());
}

export function getScaleNames(): string[] {
  return Array.from(scales.keys());
}
