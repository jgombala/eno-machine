/**
 * Drift - Voicing Dictionaries
 * Copyright (C) 2025 Eno Machine Contributors
 *
 * This implementation is inspired by general jazz voicing practice and
 * is independent of any specific Strudel/Tidal implementation.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { Interval } from 'tonal';
import { parseNoteToken } from './notes';
import { chords } from './chords';

export interface VoicingTemplates {
  rootMidi: number;
  templates: number[][];
}

export interface RenderVoicingOptions {
  dictName: string;
  chordSymbol?: string;
  chordNotes?: number[];
  anchorMidi: number;
  mode?: string;
  offset?: number;
  n?: number | number[];
  octaves?: number;
}

function normalizeChordName(raw: string): string {
  const name = raw.trim().toLowerCase();
  if (name === '' || name === 'maj' || name === 'major') return 'major';
  if (name === 'm' || name === 'min' || name === 'minor' || name === '-') return 'm';
  if (name === 'm7' || name === 'min7' || name === 'minor7' || name === '-7') return 'm7';
  if (name === 'm9' || name === 'min9' || name === 'minor9' || name === '-9') return 'm9';
  if (name === 'm11' || name === 'min11' || name === 'minor11') return 'm11';
  if (name === 'm6' || name === 'min6' || name === 'minor6') return 'm6';
  if (name === 'm69' || name === 'min69' || name === 'minor69') return 'm69';
  if (name === 'mmaj7' || name === 'minmaj7' || name === '-^7') return 'mmaj7';
  if (name === 'mmaj9' || name === 'minmaj9' || name === '-^9') return 'mmaj9';
  if (name === 'maj7' || name === '^7' || name === 'ma7' || name === 'major7') return 'maj7';
  if (name === 'maj9' || name === '^9' || name === 'ma9' || name === 'major9') return 'maj9';
  if (name === 'maj13' || name === '^13' || name === 'ma13' || name === 'major13') return 'maj13';
  if (name === '7') return '7';
  if (name === '9') return '9';
  if (name === '11') return '11';
  if (name === '13') return '13';
  if (name === '6') return '6';
  if (name === '69') return '69';
  if (name === 'add9') return 'add9';
  if (name === '+') return '+';
  if (name === 'aug' || name === 'augmented') return '+';
  if (name === 'dim' || name === 'o') return 'o';
  if (name === 'hdim' || name === 'halfdim' || name === 'ø' || name === 'h') return 'h';
  if (name === 'sus' || name === 'sus4') return 'sus';
  if (name === '7sus') return '7sus';
  return name;
}

function parseChordSymbol(token: string, defaultOctave = 5): { rootMidi: number; chordName: string } | null {
  const trimmed = token.trim();
  if (trimmed.length === 0) return null;

  const tidalParts = trimmed.includes("'") ? trimmed.split("'") : null;
  let rootPart = '';
  let chordName = '';
  let octaveShift = 0;

  if (tidalParts) {
    rootPart = tidalParts[0].trim();
    const remainder = tidalParts.slice(1).map((part) => part.trim());
    while (remainder.length > 0 && remainder[0] === '') {
      octaveShift += 1;
      remainder.shift();
    }
    chordName = (remainder[0] ?? '').trim();
    if (chordName.length === 0) chordName = 'major';
  } else {
    const match = trimmed.match(/^([A-Ga-g])([#b]?)(-?\d+)?(.*)$/);
    if (!match) return null;
    const [, letterRaw, accidental, octaveRaw, suffixRaw] = match;
    rootPart = `${letterRaw}${accidental}${octaveRaw ?? ''}`;
    chordName = suffixRaw.trim().length === 0 ? 'major' : suffixRaw.trim();
  }

  const rootMatch = rootPart.match(/^([A-Ga-g])([#b]?)(-?\d+)?$/);
  if (!rootMatch) return null;
  const [, letterRaw, accidental, octaveRaw] = rootMatch;
  const rootName = `${letterRaw.toUpperCase()}${accidental}`;
  const octave = (octaveRaw ? Number(octaveRaw) : defaultOctave) + octaveShift;
  if (!Number.isFinite(octave)) return null;

  const rootMidi = parseNoteToken(`${rootName}${octave}`, defaultOctave);
  if (rootMidi === null) return null;

  return { rootMidi, chordName: normalizeChordName(chordName) };
}

const IREAL_SIMPLE_RAW: Record<string, string[]> = {
  2: ['1P 5P 8P 9M', '1P 5P 8P 9M 12P', '5P 8P 9M 12P'],
  5: ['1P 5P 8P 12P', '5P 8P 12P 15P'],
  6: ['1P 5P 6M 8P 10M', '1P 5P 8P 10M 13M', '3M 5P 8P 10M 13M', '5P 8P 10M 12P 13M'],
  7: [
    '1P 5P 7m 8P 10M',
    '1P 7m 8P 10M 12P',
    '3M 7m 8P 10M 12P',
    '3M 7m 8P 10M 14m',
    '3M 7m 10M 12P 15P',
    '7m 10M 12P 14m 15P',
    '7m 10M 12P 15P 17M',
  ],
  9: [
    '1P 5P 7m 9M 10M',
    '1P 7m 9M 10M 12P',
    '3M 7m 8P 9M 12P',
    '7m 9M 10M 14m 15P',
    '3M 7m 8P 12P 16M',
    '7m 10M 12P 15P 16M',
  ],
  11: ['1P 5P 7m 9M 11P', '5P 7m 8P 9M 11P', '7m 8P 9M 11P 12P', '7m 8P 11P 12P 16M'],
  13: ['1P 6M 7m 9M 10M', '1P 7m 9M 10M 13M', '3M 7m 8P 9M 13M', '7m 8P 9M 10M 13M', '7m 9M 10M 13M 15P'],
  69: ['1P 5P 6M 9M 10M', '1P 5P 9M 10M 13M', '3M 5P 8P 9M 13M', '5P 8P 9M 10M 13M'],
  add9: ['1P 5P 8P 9M 10M', '1P 5P 9M 10M 12P', '3M 8P 9M 10M 12P', '3M 8P 9M 12P 15P', '5P 8P 9M 12P 17M'],
  '+': [
    '1P 3M 6m 8P 10M',
    '1P 6m 8P 10M 13m',
    '3M 6m 8P 10M 13m',
    '3M 8P 10M 13m 15P',
    '6m 8P 10M 13m 15P',
    '6m 10M 13m 15P 17M',
  ],
  o: ['1P 5d 8P 10m 12d', '3m 8P 10m 12d 15P', '5d 8P 10m 12d 15P'],
  h: [
    '3m 5d 7m 8P 10m',
    '1P 5d 7m 10m 12d',
    '3m 7m 8P 10m 12d',
    '3m 7m 8P 12d 14m',
    '5d 7m 8P 10m 14m',
    '5d 8P 10m 12d 14m',
    '7m 10m 12d 14m 15P',
    '5d 8P 10m 14m 17m',
  ],
  sus: ['1P 4P 5P 8P', '1P 4P 5P 8P 11P', '5P 8P 11P 12P', '5P 8P 11P 12P 15P'],
  '^': ['1P 5P 8P 10M', '1P 5P 8P 10M 12P', '3M 5P 8P 10M 12P', '3M 8P 10M 12P 15P', '5P 8P 10M 12P 15P'],
  '-': ['1P 3m 5P 8P 10m', '1P 5P 8P 10m 12P', '3m 5P 8P 10m 12P', '5P 8P 10m 12P 15P'],
  '^7': ['1P 5P 7M 10M 12P', '1P 10M 12P 14M', '3M 8P 10M 12P 14M', '5P 8P 10M 12P 14M', '5P 8P 10M 14M 17M'],
  '-7': [
    '1P 3m 5P 7m 10m',
    '1P 5P 7m 10m 12P',
    '3m 7m 8P 10m 12P',
    '3m 7m 8P 10m 14m',
    '5P 7m 8P 10m 14m',
    '7m 10m 12P 14m 15P',
    '5P 8P 10m 14m 17m',
    '7m 10m 12P 15P 17m',
  ],
  '7sus': ['1P 5P 7m 8P 11P', '5P 8P 11P 12P 14m', '7m 8P 11P 12P 14m', '7m 11P 12P 14m 18P'],
  h7: [
    '3m 5d 7m 8P 10m',
    '1P 5d 7m 10m 12d',
    '1P 7m 10m 12d',
    '3m 7m 8P 10m 12d',
    '3m 7m 8P 12d 14m',
    '5d 7m 8P 10m 14m',
    '5d 8P 10m 12d 14m',
    '7m 10m 12d 14m 15P',
    '5d 8P 10m 14m 17m',
  ],
  o7: [
    '1P 6M 8P 10m 12d',
    '1P 6M 10m 12d 13M',
    '3m 8P 10m 12d 13M',
    '3m 8P 12d 13M 15P',
    '5d 10m 12d 13M 15P',
    '5d 10m 13M 15P 17m',
    '6M 12d 13M 15P 17m',
    '6M 12d 15P 17m 19d',
  ],
  '^9': [
    '1P 5P 7M 9M 10M',
    '1P 7M 9M 10M 12P',
    '3M 7M 8P 9M 12P',
    '3M 7M 8P 12P 16M',
    '5P 8P 10M 14M 16M',
    '7M 8P 10M 12P 16M',
  ],
  '^13': ['1P 6M 7M 9M 10M', '1P 7M 9M 10M 13M', '3M 7M 8P 9M 13M', '3M 7M 8P 13M 16M', '7M 8P 10M 13M 16M'],
  '^7#11': ['1P 5P 7M 10M 12d', '3M 7M 8P 10M 12d', '1P 7M 10M 12d 14M', '3M 7M 8P 12d 14M', '5P 8P 10M 12d 14M'],
  '^9#11': ['1P 3M 5d 7M 9M', '1P 7M 9M 10M 12d', '3M 7M 8P 9M 12d', '3M 8P 9M 12d 14M'],
  '^7#5': ['1P 6m 7M 10M 13m', '3M 7M 8P 10M 13m', '6m 7M 8P 10M 13m'],
  '-6': [
    '1P 3m 5P 6M 8P',
    '1P 5P 6M 8P 10m',
    '3m 5P 6M 8P 10m',
    '1P 5P 8P 10m 13M',
    '3m 5P 8P 10m 13M',
    '5P 8P 10m 12P 13M',
    '5P 8P 10m 13M 15P',
  ],
  '-69': [
    '1P 3m 5P 6M 9M',
    '3m 5P 6M 8P 9M',
    '3m 6M 9M 10m 12P',
    '1P 5P 9M 10m 13M',
    '3m 5P 8P 9M 13M',
    '5P 8P 9M 10m 13M',
    '5P 8P 10m 13M 16M',
  ],
  '-^7': ['1P 3m 5P 7M 10m', '1P 5P 7M 10m 12P', '3m 7M 8P 10m 12P', '5P 7M 8P 10m 14M', '5P 8P 10m 14M 17m'],
  '-^9': ['1P 3m 5P 7M 9M', '1P 7M 9M 10m 12P', '3m 7M 8P 9M 12P', '5P 8P 9M 10m 14M'],
  '-9': [
    '1P 3m 5P 7m 9M',
    '3m 5P 7m 8P 9M',
    '3m 7m 8P 9M 12P',
    '5P 8P 9M 10m 14m',
    '3m 7m 9M 12P 15P',
    '7m 10m 12P 15P 16M',
  ],
  '-add9': ['1P 2M 3m 5P 8P', '1P 3m 5P 9M', '3m 5P 8P 9M 12P', '5P 8P 9M 10m 12P'],
  '-11': [
    '1P 3m 7m 9M 11P',
    '3m 7m 8P 9M 11P',
    '1P 4P 7m 10m 12P',
    '5P 8P 11P 14m',
    '3m 7m 9M 11P 15P',
    '5P 8P 11P 14m 16M',
    '7m 10m 12P 15P 18P',
  ],
  '-7b5': [
    '3m 5d 7m 8P 10m',
    '1P 7m 10m 12d',
    '1P 5d 7m 10m 12d',
    '3m 7m 8P 10m 12d',
    '3m 7m 8P 12d 14m',
    '5d 7m 8P 10m 14m',
    '5d 8P 10m 12d 14m',
    '7m 10m 12d 14m 15P',
    '5d 8P 10m 14m 17m',
  ],
  h9: ['1P 7m 9M 10m 12d', '3m 7m 8P 9M 12d', '5d 8P 9M 10m 14m', '7m 10m 12d 15P 16M'],
  '-b6': ['1P 5P 6m 8P 10m', '1P 5P 8P 10m 13m', '3m 5P 8P 10m 13m', '5P 8P 10m 13m', '5P 8P 10m 13m 15P'],
  '-#5': ['1P 6m 8P 10m 13m', '3m 6m 8P 10m 13m', '6m 8P 10m 13m 15P'],
  '7b9': ['1P 3M 7m 9m 10M', '3M 7m 8P 9m 10M', '3M 7m 8P 9m 14m', '7m 9m 10M 14m 15P'],
  '7#9': ['1P 3M 7m 10m', '3M 7m 8P 10m 14m', '7m 10M 10M 14m 15P'],
  '7#11': ['1P 3M 7m 10M 12d', '3M 7m 8P 10M 12d', '7m 10M 12d 14m 15P'],
  '7b5': ['1P 3M 7m 10M 12d', '3M 7m 8P 10M 12d', '7m 10M 12d 14m 15P'],
  '7#5': ['1P 3M 7m 10M 13m', '3M 7m 8P 10M 13m', '3M 7m 8P 13m 14m', '7m 10M 13m 14m 15P'],
  '9#11': ['1P 7m 9M 10M 12d', '3M 7m 8P 9M 12d', '7m 10M 12d 15P 16M'],
  '9b5': ['1P 7m 9M 10M 12d', '3M 7m 8P 9M 12d', '7m 10M 12d 15P 16M'],
  '9#5': ['1P 7m 9M 10M 13m', '3M 7m 9M 10M 13m', '3M 7m 9M 13m 14m', '7m 10M 13m 14m 16M', '7m 10M 13m 16M 17M'],
  '7b13': ['1P 3M 7m 10M 13m', '3M 7m 8P 10M 13m', '3M 7m 8P 13m 14m', '7m 10M 13m 14m 15P'],
  '7#9#5': ['1P 3M 7m 10m 13m', '3M 7m 10m 13m 15P', '7m 10M 13m 15P 17m'],
  '7#9b5': ['1P 3M 7m 10m 12d', '3M 7m 10m 12d 15P', '7m 10M 12d 15P 17m'],
  '7#9#11': ['1P 3M 7m 10m 12d', '3M 7m 10m 12d 15P', '7m 10M 12d 15P 17m'],
  '7b9#11': ['1P 7m 9m 10M 12d', '3M 7m 8P 9m 12d', '7m 8P 10M 12d 16m'],
  '7b9b5': ['1P 7m 9m 10M 12d', '3M 7m 8P 9m 12d', '7m 8P 10M 12d 16m'],
  '7b9#5': ['1P 7m 9m 10M 13m', '3M 7m 8P 9m 13m', '7m 9m 10M 13m 15P'],
  '7b9#9': ['1P 3M 7m 9m 10m', '3M 7m 8P 9m 10m', '7m 8P 10M 16m 17m'],
  '7b9b13': ['1P 7m 9m 10M 13m', '3M 7m 8P 9m 13m', '7m 9m 10M 13m 15P'],
  '7alt': [
    '3M 7m 8P 9m 12d',
    '1P 7m 10m 10M 13m',
    '3M 7m 8P 10m 13m',
    '3M 7m 9m 12d 15P',
    '3M 7m 10m 13m 15P',
    '7m 10M 12d 15P 17m',
    '7m 10M 13m 15P 17m',
  ],
  '13#11': ['1P 6M 7m 10M 12d', '3M 7m 9M 12d 13M', '7m 10M 12d 13M 16M'],
  '13b9': ['1P 3M 6M 7m 9m', '1P 6M 7m 9m 10M', '3M 7m 9m 10M 13M', '3M 7m 10M 13M 16m', '7m 10M 13M 16m 17M'],
  '13#9': ['1P 3M 6M 7m 10m', '3M 7m 8P 10m 13M', '7m 10M 13M 14m 17m'],
  '7b9sus': ['1P 5P 7m 9m 11P', '5P 7m 8P 9m 11P', '7m 8P 11P 14m 16m'],
  '7susadd3': ['1P 4P 5P 7m 10M', '5P 8P 10M 11P 14m', '7m 11P 12P 15P 17M'],
  '9sus': ['1P 5P 7m 9M 11P', '5P 7m 8P 9M 11P', '7m 8P 9M 11P 12P', '7m 8P 11P 12P 16M'],
  '13sus': ['1P 4P 6M 7m 9M', '1P 7m 9M 11P 13M', '5P 7m 9M 11P 13M', '7m 9M 11P 13M 15P'],
  '7b13sus': ['1P 5P 7m 11P 13m', '5P 7m 8P 11P 13m', '7m 11P 13m 14m 15P'],
};

const IREAL_COMPLEX_RAW: Record<string, string[]> = {
  2: ['1P 5P 6M 8P 9M', '1P 5P 8P 9M 12P', '5P 8P 9M 12P 13M', '5P 8P 9M 12P 15P'],
  5: ['1P 5P 8P 12P', '1P 5P 8P 9M 12P', '5P 8P 12P 15P', '5P 8P 12P 15P 16M'],
  6: ['1P 5P 6M 9M 10M', '1P 5P 9M 10M 13M', '3M 5P 9M 10M 13M', '5P 8P 9M 10M 13M', '3M 6M 9M 12P 15P'],
  7: [
    '1P 5P 7m 8P 10M',
    '1P 7m 8P 10M 12P',
    '3M 7m 8P 10M 12P',
    '3M 7m 8P 10M 14m',
    '3M 7m 10M 12P 15P',
    '7m 10M 12P 14m 15P',
    '7m 10M 12P 15P 17M',
    '7m 10M 14m 17M 19P',
  ],
  9: [
    '1P 6M 7m 9M 10M',
    '3M 7m 9M 10M 12P',
    '1P 7m 9M 10M 13M',
    '3M 7m 9M 10M 13M',
    '3M 7m 9M 12P 15P',
    '7m 10M 12P 13M 16M',
    '7m 10M 13M 16M 17M',
    '7m 10M 13M 16M 19P',
  ],
  11: [
    '1P 4P 6M 7m 9M',
    '1P 5P 7m 9M 11P',
    '4P 6M 7m 9M 11P',
    '5P 8P 9M 11P 14m',
    '7m 9M 11P 13M 15P',
    '7m 11P 12P 14m 18P',
  ],
  13: [
    '3M 7m 9M 10M 13M',
    '3M 7m 9M 13M 15P',
    '3M 7m 10M 13M 16M',
    '7m 10M 12P 13M 16M',
    '7m 10M 13M 16M 17M',
    '7m 10M 13M 16M 19P',
  ],
  69: ['1P 5P 6M 9M 10M', '1P 5P 9M 10M 13M', '3M 5P 9M 10M 13M', '5P 8P 9M 10M 13M', '3M 6M 9M 12P 15P'],
  add9: [
    '1P 5P 8P 9M 10M',
    '1P 5P 9M 10M 12P',
    '3M 8P 9M 10M 12P',
    '3M 8P 9M 12P 15P',
    '5P 8P 9M 10M 15P',
    '5P 8P 9M 12P 17M',
  ],
  '+': [
    '1P 6m 8P 9M 10M',
    '1P 6m 8P 10M 13m',
    '3M 8P 9M 10M 13m',
    '3M 8P 10M 13m 15P',
    '6m 10M 13m 15P 16M',
    '6m 10M 13m 15P 17M',
  ],
  o: [
    '1P 6M 8P 10m 12d',
    '1P 6M 10m 12d 13M',
    '3m 8P 10m 12d 13M',
    '3m 8P 12d 13M 15P',
    '5d 10m 12d 13M 15P',
    '5d 10m 13M 15P 17m',
    '6M 12d 13M 15P 17m',
    '6M 12d 15P 17m 19d',
  ],
  h: [
    '1P 5d 7m 10m 11P',
    '3m 5d 7m 8P 11P',
    '5d 7m 8P 10m 11P',
    '1P 7m 10m 12d',
    '3m 7m 8P 12d 14m',
    '5d 8P 10m 11P 14m',
    '7m 10m 11P 12d 14m',
    '7m 10m 12d 14m 15P',
    '5d 8P 10m 14m 17m',
  ],
  sus: [
    '1P 4P 5P 8P 9M',
    '1P 4P 5P 8P 11P',
    '1P 5P 8P 9M 11P',
    '5P 8P 9M 11P 12P',
    '5P 8P 11P 12P 13M',
    '5P 8P 11P 13M 15P',
  ],
  '^': [
    '1P 3M 5P 6M 9M',
    '1P 5P 8P 10M 12P',
    '3M 5P 9M 10M 12P',
    '1P 5P 8P 10M 13M',
    '3M 8P 10M 13M 15P',
    '5P 9M 10M 12P 15P',
  ],
  '-': [
    '1P 3m 5P 8P 10m',
    '1P 3m 5P 9M 11P',
    '3m 5P 8P 9M 11P',
    '5P 8P 9M 10m 11P',
    '1P 5P 9M 10m 12P',
    '3m 5P 8P 10m 12P',
    '5P 8P 10m 12P 15P',
  ],
  '^7': [
    '1P 6M 7M 9M 10M',
    '3M 7M 9M 10M 12P',
    '1P 7M 9M 10M 13M',
    '3M 7M 9M 10M 13M',
    '3M 7M 9M 12P 13M',
    '3M 7M 9M 13M 14M',
    '3M 7M 10M 13M 16M',
    '7M 10M 13M 14M 16M',
    '7M 10M 13M 16M 17M',
    '7M 10M 13M 16M 19P',
  ],
  '-7': [
    '1P 3m 5P 7m 9M',
    '1P 3m 5P 7m 10m',
    '1P 5P 7m 10m 11P',
    '3m 7m 8P 10m 11P',
    '1P 5P 7m 10m 12P',
    '3m 7m 9M 10m 12P',
    '3m 7m 8P 10m 14m',
    '5P 7m 9M 10m 14m',
    '7m 10m 11P 14m 15P',
    '7m 10m 12P 15P 16M',
    '5P 8P 11P 14m 17m',
    '7m 10m 12P 15P 17m',
  ],
  '7sus': [
    '1P 4P 6M 7m 9M',
    '1P 5P 7m 9M 11P',
    '4P 6M 7m 9M 11P',
    '5P 8P 9M 11P 14m',
    '7m 9M 11P 13M 15P',
    '7m 11P 12P 14m 18P',
  ],
  h7: [
    '1P 5d 7m 10m 11P',
    '3m 5d 7m 8P 11P',
    '5d 7m 8P 10m 11P',
    '1P 7m 10m 12d',
    '3m 7m 8P 10m 12d',
    '3m 7m 8P 12d 14m',
    '5d 8P 10m 11P 14m',
    '7m 10m 11P 12d 14m',
    '7m 10m 12d 14m 15P',
    '5d 8P 10m 14m 17m',
  ],
  o7: [
    '1P 6M 8P 10m 12d',
    '1P 6M 10m 12d 13M',
    '3m 8P 10m 12d 13M',
    '3m 8P 12d 13M 15P',
    '5d 10m 12d 13M 15P',
    '5d 10m 13M 15P 17m',
    '6M 12d 13M 15P 17m',
    '6M 12d 15P 17m 19d',
  ],
  '^9': [
    '1P 6M 7M 9M 10M',
    '1P 7M 9M 10M 13M',
    '3M 7M 9M 10M 13M',
    '3M 7M 9M 12P 13M',
    '3M 7M 8P 9M 13M',
    '3M 7M 9M 13M 14M',
    '3M 7M 10M 13M 16M',
    '7M 10M 13M 14M 16M',
    '7M 10M 13M 16M 17M',
    '7M 10M 13M 16M 19P',
  ],
  '^13': [
    '1P 6M 7M 9M 10M',
    '1P 7M 9M 10M 13M',
    '3M 7M 9M 12P 13M',
    '3M 7M 9M 10M 13M',
    '3M 7M 8P 9M 13M',
    '3M 7M 9M 13M 14M',
    '3M 7M 10M 13M 16M',
    '7M 10M 13M 14M 16M',
    '7M 10M 13M 16M 17M',
    '7M 10M 13M 16M 19P',
  ],
  '^7#11': [
    '1P 3M 5d 7M 9M',
    '1P 7M 9M 10M 12d',
    '3M 7M 9M 10M 12d',
    '3M 7M 9M 12d 13M',
    '3M 7M 10M 12d 14M',
    '7M 10M 12d 13M 14M',
    '7M 10M 12d 13M 16M',
    '7M 10M 12d 14M 17M',
  ],
  '^9#11': [
    '1P 3M 5d 7M 9M',
    '1P 7M 9M 10M 12d',
    '3M 7M 9M 10M 12d',
    '3M 7M 9M 12d 13M',
    '3M 7M 9M 12d 14M',
    '7M 10M 12d 14M 16M',
    '7M 10M 12d 13M 16M',
  ],
  '^7#5': ['1P 6m 7M 10M 13m', '3M 7M 9M 10M 13m', '3M 7M 10M 13m 14M', '7M 10M 13m 14M 16M', '7M 10M 13m 14M 17M'],
  '-6': [
    '1P 3m 5P 6M 9M',
    '3m 5P 6M 8P 9M',
    '1P 5P 6M 10m 11P',
    '3m 5P 6M 8P 11P',
    '1P 5P 9M 10m 13M',
    '3m 5P 8P 9M 13M',
    '5P 8P 10m 11P 13M',
    '5P 8P 10m 13M 16M',
  ],
  '-69': [
    '1P 3m 5P 6M 9M',
    '3m 5P 6M 8P 9M',
    '3m 6M 9M 10m 12P',
    '1P 5P 9M 10m 13M',
    '3m 5P 8P 9M 13M',
    '5P 8P 9M 10m 13M',
    '5P 8P 10m 13M 16M',
  ],
  '-^7': [
    '1P 3m 5P 7M 9M',
    '1P 5P 7M 10m 11P',
    '3m 7M 9M 10m 11P',
    '3m 7M 9M 10m 12P',
    '3m 7M 9M 12P 14M',
    '7M 10m 11P 12P 14M',
    '7M 10m 12P 14M 16M',
  ],
  '-^9': [
    '1P 3m 5P 7M 9M',
    '1P 5P 7M 10m 11P',
    '3m 7M 9M 10m 11P',
    '3m 7M 9M 10m 12P',
    '3m 7M 9M 12P 14M',
    '7M 10m 11P 12P 14M',
    '7M 10m 12P 14M 16M',
  ],
  '-9': [
    '1P 3m 5P 7m 9M',
    '1P 3m 7m 9M 11P',
    '3m 7m 9M 10m 11P',
    '3m 7m 9M 10m 12P',
    '3m 7m 9M 10m 14m',
    '3m 7m 9M 12P 15P',
    '7m 10m 11P 14m 16M',
    '7m 10m 12P 16M 18P',
  ],
  '-add9': ['1P 2M 3m 5P 8P', '1P 3m 5P 9M', '3m 5P 8P 9M 12P', '5P 8P 9M 10m 12P'],
  '-11': [
    '3m 5P 7m 9M 11P',
    '7m 9M 10m 11P',
    '1P 4P 7m 10m 12P',
    '3m 7m 9M 11P 12P',
    '7m 9M 10m 11P 12P',
    '3m 7m 9M 11P 14m',
    '4P 10m 12P 14m',
    '5P 8P 11P 14m',
    '5P 8P 11P 14m 16M',
    '7m 10m 12P 16M 18P',
    '7m 10m 11P 16M 21m',
  ],
  '-7b5': [
    '1P 5d 7m 10m 11P',
    '3m 5d 7m 8P 11P',
    '5d 7m 8P 10m 11P',
    '1P 7m 10m 12d',
    '3m 7m 8P 10m 12d',
    '3m 7m 8P 12d 14m',
    '5d 8P 10m 11P 14m',
    '7m 10m 11P 12d 14m',
    '7m 10m 12d 14m 15P',
    '5d 8P 10m 14m 17m',
  ],
  h9: [
    '3m 5d 7m 9M 11P',
    '1P 7m 9M 10m 12d',
    '3m 7m 9M 12d 14m',
    '5d 8P 9M 10m 14m',
    '7m 10m 11P 12d 14m',
    '7m 10m 12d 14m 16M',
  ],
  '-b6': ['1P 3m 5P 6m 8P', '3m 5P 8P 11P 13m', '5P 8P 10m 11P 13m'],
  '-#5': ['1P 6m 8P 10m 13m', '3m 6m 8P 11P 13m', '6m 8P 10m 13m 15P'],
  '7b9': ['1P 3M 7m 9m 10M', '3M 7m 8P 9m 10M', '3M 7m 8P 9m 14m', '7m 9m 10M 14m 15P'],
  '7#9': ['1P 3M 7m 10m', '3M 7m 10m 10M 12P', '3M 7m 10m 12P 14m', '7m 10M 12P 14m 17m'],
  '7#11': ['1P 3M 7m 9M 12d', '3M 7m 9M 12d 13M', '7m 10M 12d 13M 16M'],
  '7b5': ['1P 3M 7m 9M 12d', '3M 7m 9M 12d 13M', '7m 10M 12d 13M 16M'],
  '7#5': ['1P 3M 7m 10M 13m', '3M 7m 8P 10M 13m', '3M 7m 8P 13m 14m', '7m 10M 13m 14m 15P', '7m 10M 13m 14m 17M'],
  '9#11': ['1P 7m 9M 10M 12d', '3M 7m 8P 9M 12d', '7m 10M 12d 15P 16M'],
  '9b5': ['1P 7m 9M 10M 12d', '3M 7m 8P 9M 12d', '7m 10M 12d 15P 16M'],
  '9#5': ['1P 7m 9M 10M 13m', '3M 7m 9M 10M 13m', '3M 7m 9M 13m 14m', '7m 10M 13m 14m 16M', '7m 10M 13m 16M 17M'],
  '7b13': ['1P 3M 7m 10M 13m', '3M 7m 8P 10M 13m', '3M 7m 8P 13m 14m', '7m 10M 13m 14m 15P', '7m 10M 13m 14m 17M'],
  '7#9#5': ['3M 7m 10m 10M 13m', '3M 7m 10m 13m 14m', '7m 10M 13m 14m 17m'],
  '7#9b5': ['3M 7m 10m 10M 12d', '3M 7m 10m 12d 14m', '7m 10M 12d 14m 17m'],
  '7#9#11': ['3M 7m 10m 10M 12d', '3M 7m 10m 12d 14m', '7m 10M 12d 14m 17m'],
  '7b9#11': ['3M 7m 9m 10M 12d', '3M 7m 9m 12d 14m', '7m 8P 10M 12d 16m', '7m 10M 12d 14m 16m'],
  '7b9b5': ['3M 7m 9m 10M 12d', '3M 7m 9m 12d 14m', '7m 8P 10M 12d 16m', '7m 10M 12d 14m 16m'],
  '7b9#5': ['1P 7m 9m 10M 13m', '3M 7m 9m 10M 13m', '3M 7m 10M 13m 16m', '7m 10M 13m 14m 16m', '7m 10M 13m 16m 17M'],
  '7b9#9': ['1P 3M 7m 9m 10m', '3M 7m 10m 13m 16m', '7m 10M 13m 16m 17m'],
  '7b9b13': ['1P 7m 9m 10M 13m', '3M 7m 9m 10M 13m', '3M 7m 10M 13m 16m', '7m 10M 13m 14m 16m', '7m 10M 13m 16m 17M'],
  '7alt': [
    '3M 7m 8P 10m 13m',
    '3M 7m 9m 12d 13m',
    '3M 7m 9m 10m 13m',
    '3M 7m 10m 13m 14m',
    '3M 7m 9m 12d 14m',
    '3M 7m 10m 13m 15P',
    '3M 7m 10m 13m 16m',
    '7m 10M 12d 14m 16m',
    '7m 10M 12d 13m 16m',
    '7m 10M 13m 15P 17m',
    '7m 10M 13m 16m 17m',
    '7m 10M 13m 16m 19d',
  ],
  '13#11': ['3M 7m 9M 12d 13M', '7m 10M 12d 13M 16M'],
  '13b9': ['3M 7m 9m 10M 13M', '3M 7m 10M 13M 16m', '7m 10M 13M 16m 17M'],
  '13#9': ['3M 7m 10m 10M 13M', '7m 10M 13M 14m 17m'],
  '7b9sus': ['1P 5P 7m 9m 11P', '5P 7m 8P 9m 11P', '7m 8P 11P 14m 16m'],
  '7susadd3': ['1P 4P 5P 7m 10M', '5P 8P 10M 11P 14m', '7m 11P 12P 15P 17M'],
  '9sus': [
    '1P 4P 6M 7m 9M',
    '1P 5P 7m 9M 11P',
    '4P 6M 7m 9M 11P',
    '5P 8P 9M 11P 14m',
    '7m 9M 11P 13M 15P',
    '7m 11P 12P 14m 18P',
  ],
  '13sus': [
    '1P 4P 6M 7m 9M',
    '1P 7m 9M 11P 13M',
    '4P 7m 9M 11P 13M',
    '7m 9M 11P 13M 15P',
    '7m 11P 13M 14m 16M',
    '7m 11P 13M 16M 18P',
  ],
  '7b13sus': ['1P 5P 7m 11P 13m', '5P 7m 8P 11P 13m', '7m 11P 13m 14m 15P'],
};

const IREAL_SIMPLE = buildIntervalDict(IREAL_SIMPLE_RAW);
const IREAL_COMPLEX = buildIntervalDict(IREAL_COMPLEX_RAW);

function intervalToSemitones(interval: string): number {
  const semitones = Interval.semitones(interval);
  if (semitones === null || Number.isNaN(semitones)) {
    throw new Error(`Unsupported interval "${interval}"`);
  }
  return semitones;
}

function buildIntervalDict(raw: Record<string, string[]>): Record<string, number[][]> {
  const dict: Record<string, number[][]> = {};
  Object.entries(raw).forEach(([name, templates]) => {
    dict[name] = templates.map((template) =>
      template
        .split(/\s+/)
        .filter(Boolean)
        .map(intervalToSemitones)
    );
  });
  return dict;
}

function mod(value: number, modulus: number): number {
  return ((value % modulus) + modulus) % modulus;
}

function inferChordNameFromNotes(notes: number[]): string | null {
  if (notes.length === 0) return null;
  const candidates = [...new Set(notes.map((n) => Math.round(n)))];

  for (const root of candidates) {
    const intervals = notes
      .map((n) => ((n - root) % 12 + 12) % 12)
      .sort((a, b) => a - b);
    for (const [name, candidate] of chords.entries()) {
      const normalized = candidate.map((i) => ((i % 12) + 12) % 12).sort((a, b) => a - b);
      if (normalized.length !== intervals.length) continue;
      let match = true;
      for (let i = 0; i < normalized.length; i += 1) {
        if (normalized[i] !== intervals[i]) {
          match = false;
          break;
        }
      }
      if (match) return normalizeChordName(name);
    }
  }
  return null;
}

function resolveIrealDictionary(dictName: string): Record<string, number[][]> | null {
  const dictKey = dictName.toLowerCase();
  if (dictKey === 'ireal:complex' || dictKey === 'ireal-complex') {
    return IREAL_COMPLEX;
  }
  if (dictKey === 'ireal') {
    return IREAL_SIMPLE;
  }
  return null;
}

export function getVoicingTemplates(
  dictName: string,
  chordSymbol?: string,
  chordNotes?: number[]
): VoicingTemplates | null {
  const dictionary = resolveIrealDictionary(dictName);
  if (!dictionary) return null;

  if (chordSymbol) {
    const parsed = parseChordSymbol(chordSymbol);
    if (!parsed) return null;
    const resolvedName = resolveIrealChordName(parsed.chordName, dictionary);
    const templates = dictionary[resolvedName];
    if (!templates || templates.length === 0) return null;
    return { rootMidi: parsed.rootMidi, templates };
  }

  if (chordNotes && chordNotes.length > 0) {
    const chordName = inferChordNameFromNotes(chordNotes);
    if (!chordName) return null;
    const resolvedName = resolveIrealChordName(chordName, dictionary);
    const templates = dictionary[resolvedName];
    if (!templates || templates.length === 0) return null;
    return { rootMidi: chordNotes[0], templates };
  }

  return null;
}

export function renderVoicing(options: RenderVoicingOptions): number[] | null {
  const dictionary = resolveIrealDictionary(options.dictName);
  if (!dictionary) return null;

  let chordName: string | null = null;
  let rootMidi: number | null = null;

  if (options.chordSymbol) {
    const parsed = parseChordSymbol(options.chordSymbol);
    if (!parsed) return null;
    chordName = parsed.chordName;
    rootMidi = parsed.rootMidi;
  } else if (options.chordNotes && options.chordNotes.length > 0) {
    chordName = inferChordNameFromNotes(options.chordNotes);
    rootMidi = Math.min(...options.chordNotes.map((n) => Number(n)));
  }

  if (!chordName || rootMidi === null) return null;

  const resolvedName = resolveIrealChordName(chordName, dictionary);
  const templates = dictionary[resolvedName];
  if (!templates || templates.length === 0) return null;

  const anchorMidi = options.anchorMidi;
  const mode = options.mode ?? 'below';
  const offset = typeof options.offset === 'number' ? options.offset : 0;
  const octaves = typeof options.octaves === 'number' ? options.octaves : 1;
  const transposeDelta =
    options.chordNotes && options.chordNotes.length > 0
      ? Math.min(...options.chordNotes.map((n) => Number(n))) - rootMidi
      : 0;

  const rootChroma = mod(rootMidi + transposeDelta, 12);
  const anchorChroma = mod(anchorMidi, 12);

  const modeTarget: Record<string, (v: number[]) => number> = {
    below: (v) => v.slice(-1)[0],
    duck: (v) => v.slice(-1)[0],
    above: (v) => v[0],
    root: (v) => v[0],
  };

  let minDistance: number | undefined;
  let bestIndex = 0;
  const chromaDiffs = templates.map((voicing, index) => {
    const targetStep = modeTarget[mode]?.(voicing) ?? voicing.slice(-1)[0];
    const diff = mod(anchorChroma - targetStep - rootChroma, 12);
    if (minDistance === undefined || diff < minDistance) {
      minDistance = diff;
      bestIndex = index;
    }
    return diff;
  });

  if (mode === 'root') {
    bestIndex = 0;
  }

  const octDiff = Math.ceil(offset / templates.length) * 12;
  const indexWithOffset = mod(bestIndex + offset, templates.length);
  const voicing = templates[indexWithOffset];
  const targetStep = modeTarget[mode]?.(voicing) ?? voicing.slice(-1)[0];
  const anchorAdjusted = anchorMidi - chromaDiffs[indexWithOffset] + octDiff;
  const voicingMidi = voicing.map((step) => anchorAdjusted - targetStep + step);

  let notes = [...voicingMidi];
  if (mode === 'duck') {
    notes = notes.filter((note) => note !== anchorMidi);
  }

  if (options.n !== undefined) {
    const scaleStep = (scale: number[], step: number): number => {
      const len = scale.length;
      if (len === 0) return 0;
      const octaveOffset = Math.floor(step / len) * 12 * octaves;
      const index = mod(step, len);
      return scale[index] + octaveOffset;
    };
    if (Array.isArray(options.n)) {
      return options.n.map((entry) => scaleStep(notes, Number(entry)));
    }
    return [scaleStep(notes, Number(options.n))];
  }

  return notes;
}

function resolveIrealChordName(
  chordName: string,
  dictionary: Record<string, number[][]>
): string {
  if (dictionary[chordName]) {
    return chordName;
  }
  const mapping: Record<string, string> = {
    major: '^',
    maj7: '^7',
    maj9: '^9',
    maj13: '^13',
    m: '-',
    m7: '-7',
    m9: '-9',
    m11: '-11',
    m6: '-6',
    m69: '-69',
    mmaj7: '-^7',
    mmaj9: '-^9',
  };
  const mapped = mapping[chordName] ?? chordName;
  return dictionary[mapped] ? mapped : chordName;
}
