#!/usr/bin/env node
/**
 * Build a SuperDirt-friendly GM sample pack from a SoundFont (SF2).
 *
 * Example:
 * node packages/drift/scripts/build-gm-pack.mjs \
 *   --sf2 /path/to/FluidR3_GM.sf2 \
 *   --out /path/to/gm-pack/banks \
 *   --instruments gm_acoustic_bass,gm_epiano1,gm_piano
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';

const DEFAULT_INSTRUMENTS = ['gm_acoustic_bass', 'gm_epiano1', 'gm_piano'];
const DEFAULT_SAMPLE_RATE = 44100;

// GM program numbers (0-based MIDI program numbers).
const GM_PROGRAMS = {
  gm_piano: 0,
  gm_bright_piano: 1,
  gm_epiano1: 4,
  gm_epiano2: 5,
  gm_acoustic_bass: 32,
  gm_fingered_bass: 33,
  gm_picked_bass: 34,
  gm_fretless_bass: 35,
  gm_synth_bass1: 38,
  gm_synth_bass2: 39,
  gm_pad1: 88,
  gm_pad2: 89,
  gm_pad3: 90,
  gm_pad4: 91,
  gm_pad5: 92,
  gm_pad6: 93,
  gm_pad7: 94,
  gm_pad8: 95,
};

const DEFAULT_NOTES = {
  gm_acoustic_bass: [31, 36, 43, 48, 55, 60],
  gm_fingered_bass: [31, 36, 43, 48, 55, 60],
  gm_picked_bass: [31, 36, 43, 48, 55, 60],
  gm_fretless_bass: [31, 36, 43, 48, 55, 60],
  gm_synth_bass1: [31, 36, 43, 48, 55, 60],
  gm_synth_bass2: [31, 36, 43, 48, 55, 60],
  gm_epiano1: [48, 52, 55, 60, 64, 67, 72],
  gm_epiano2: [48, 52, 55, 60, 64, 67, 72],
  gm_piano: [48, 52, 55, 60, 64, 67, 72],
  gm_bright_piano: [48, 52, 55, 60, 64, 67, 72],
  gm_pad1: [48, 55, 60, 67, 72],
  gm_pad2: [48, 55, 60, 67, 72],
  gm_pad3: [48, 55, 60, 67, 72],
  gm_pad4: [48, 55, 60, 67, 72],
  gm_pad5: [48, 55, 60, 67, 72],
  gm_pad6: [48, 55, 60, 67, 72],
  gm_pad7: [48, 55, 60, 67, 72],
  gm_pad8: [48, 55, 60, 67, 72],
};

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const value = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true;
      args[key] = value;
      if (value !== true) {
        i += 1;
      }
    }
  }
  return args;
}

function fail(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

function ensureFileExists(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    fail(`missing file: ${filePath}`);
  }
}

function writeMidi(program, note, outPath) {
  const division = 480;

  function writeVarLen(value) {
    let buffer = value & 0x7f;
    const bytes = [];
    while ((value >>= 7) > 0) {
      buffer <<= 8;
      buffer |= (value & 0x7f) | 0x80;
    }
    while (true) {
      bytes.push(buffer & 0xff);
      if (buffer & 0x80) {
        buffer >>= 8;
      } else {
        break;
      }
    }
    return bytes;
  }

  const events = [];
  events.push(...writeVarLen(0), 0xc0, program); // Program change
  events.push(...writeVarLen(0), 0x90, note, 0x64); // Note on
  events.push(...writeVarLen(960), 0x80, note, 0x40); // Note off
  events.push(...writeVarLen(0), 0xff, 0x2f, 0x00); // End of track

  const header = Buffer.from([
    0x4d, 0x54, 0x68, 0x64, // MThd
    0x00, 0x00, 0x00, 0x06, // header length
    0x00, 0x00, // format 0
    0x00, 0x01, // one track
    (division >> 8) & 0xff,
    division & 0xff,
  ]);

  const trackLength = events.length;
  const trackHeader = Buffer.from([
    0x4d, 0x54, 0x72, 0x6b, // MTrk
    (trackLength >> 24) & 0xff,
    (trackLength >> 16) & 0xff,
    (trackLength >> 8) & 0xff,
    trackLength & 0xff,
  ]);

  const trackData = Buffer.from(events);
  const midi = Buffer.concat([header, trackHeader, trackData]);
  fs.writeFileSync(outPath, midi);
}

function renderNote({ sf2, midiPath, wavPath, sampleRate }) {
  const result = spawnSync(
    'fluidsynth',
    ['-ni', '-F', wavPath, '-r', String(sampleRate), sf2, midiPath],
    { stdio: 'inherit' }
  );
  if (result.status !== 0) {
    fail('fluidsynth failed');
  }
}

function parseNoteList(value) {
  if (!value) {
    return null;
  }
  return value
    .split(',')
    .map((token) => Number(token.trim()))
    .filter((num) => Number.isFinite(num));
}

function main() {
  const args = parseArgs(process.argv);
  const sf2 = args.sf2;
  const outDir = args.out;
  const instruments = args.instruments
    ? String(args.instruments)
        .split(',')
        .map((token) => token.trim())
        .filter(Boolean)
    : DEFAULT_INSTRUMENTS;
  const sampleRate = args.rate ? Number(args.rate) : DEFAULT_SAMPLE_RATE;
  const notesOverride = parseNoteList(args.notes);

  if (!sf2) {
    fail('missing --sf2 path to a SoundFont (.sf2)');
  }
  if (!outDir) {
    fail('missing --out output directory');
  }
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    fail('invalid --rate sample rate');
  }

  ensureFileExists(sf2);
  fs.mkdirSync(outDir, { recursive: true });

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'drift-gm-'));

  instruments.forEach((instrument) => {
    const program = GM_PROGRAMS[instrument];
    if (program === undefined) {
      fail(`unknown instrument: ${instrument}`);
    }
    const notes = notesOverride ?? DEFAULT_NOTES[instrument] ?? DEFAULT_NOTES.gm_piano;
    if (!notes || notes.length === 0) {
      fail(`no notes defined for instrument: ${instrument}`);
    }

    const instrumentDir = path.join(outDir, instrument);
    fs.mkdirSync(instrumentDir, { recursive: true });

    notes.forEach((note) => {
      const midiPath = path.join(tempDir, `${instrument}-${note}.mid`);
      const wavPath = path.join(instrumentDir, `note_${note}.wav`);
      writeMidi(program, note, midiPath);
      renderNote({ sf2, midiPath, wavPath, sampleRate });
      fs.unlinkSync(midiPath);
    });
  });

  fs.rmSync(tempDir, { recursive: true, force: true });

  console.log(`GM pack generated at ${outDir}`);
}

main();
