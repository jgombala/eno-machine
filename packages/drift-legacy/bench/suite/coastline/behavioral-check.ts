import fs from "node:fs";
import path from "node:path";

type EventParams = {
  s?: string;
  n?: number;
  note?: number;
  bank?: string;
  cycle?: number;
  delta?: number;
  room?: number;
  phaser?: number;
  size?: number;
  gain?: number;
};

type EventLog = {
  msg?: string;
  sample?: string;
  note?: number;
  params?: EventParams;
};

type ParsedEvent = {
  s: string;
  cycle: number;
  delta: number;
  bank?: string;
  gain?: number;
};

const DRUM_SOUNDS = new Set(["bd", "rim", "sd", "hh", "rd"]);
const CHORD_SOUND = "gm_epiano1";
const BASS_SOUND = "gm_acoustic_bass";
const LEAD_SOUND = "default";

const OUTPUT_DIR = path.join(__dirname, "output");

function findLatestTrace(prefix: string): string {
  const files = fs.readdirSync(OUTPUT_DIR).filter((file) => file.startsWith(prefix));
  if (!files.length) {
    throw new Error(`No trace files found for prefix ${prefix}`);
  }
  const latest = files
    .map((file) => ({
      file,
      mtimeMs: fs.statSync(path.join(OUTPUT_DIR, file)).mtimeMs,
    }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs)[0];
  return path.join(OUTPUT_DIR, latest.file);
}

function parseTrace(filePath: string): ParsedEvent[] {
  const lines = fs.readFileSync(filePath, "utf8").split("\n").filter(Boolean);
  const events: ParsedEvent[] = [];
  for (const line of lines) {
    let payload: EventLog | null = null;
    try {
      payload = JSON.parse(line) as EventLog;
    } catch {
      continue;
    }
    if (payload.msg !== "Triggered event" || !payload.params) {
      continue;
    }
    const s = payload.params.s ?? payload.sample;
    const cycle = payload.params.cycle;
    const delta = payload.params.delta;
    if (!s || cycle === undefined || delta === undefined) {
      continue;
    }
    events.push({
      s,
      cycle,
      delta,
      bank: payload.params.bank,
      gain: payload.params.gain,
    });
  }
  return events;
}

function assert(condition: boolean, message: string, failures: string[]) {
  if (!condition) {
    failures.push(message);
  }
}

function checkCoastlineParity(): { ok: boolean; failures: string[] } {
  const failures: string[] = [];
  const cycle0Trace = findLatestTrace("trace-cycle0-");
  const cycle8Trace = findLatestTrace("trace-cycle8-");

  const cycle0Events = parseTrace(cycle0Trace);
  const cycle8Events = parseTrace(cycle8Trace);

  const cycle0Sounds = new Set(cycle0Events.map((event) => event.s));
  const cycle8Sounds = new Set(cycle8Events.map((event) => event.s));

  const cycle0Drums = cycle0Events.filter((event) => DRUM_SOUNDS.has(event.s));
  const cycle0Lead = cycle0Events.filter((event) => event.s === LEAD_SOUND);
  const earliestDrumCycle = cycle0Drums.reduce(
    (min, event) => Math.min(min, event.cycle),
    Number.POSITIVE_INFINITY,
  );

  assert(cycle0Events.length > 0, "Cycle0: no events found", failures);
  assert(
    cycle0Drums.length === 0 || earliestDrumCycle >= 1.5,
    "Cycle0: drums should not enter before cycle 1.5 (early mask)",
    failures,
  );
  assert(cycle0Lead.length === 0, "Cycle0: lead should be masked off", failures);
  assert(cycle0Sounds.has(CHORD_SOUND), "Cycle0: chords missing", failures);
  assert(cycle0Sounds.has(BASS_SOUND), "Cycle0: bass missing", failures);
  assert(
    cycle0Events
      .filter((event) => event.bank === "crate")
      .every((event) => event.cycle >= 1.5),
    "Cycle0: crate bank should not appear before cycle 1.5 (early mask)",
    failures,
  );

  const cycle8Drums = cycle8Events.filter((event) => DRUM_SOUNDS.has(event.s));
  const cycle8Lead = cycle8Events.filter((event) => event.s === LEAD_SOUND);
  const cycle8LeadOutOfRange = cycle8Lead.filter(
    (event) => event.cycle < 8 || event.cycle >= 12,
  );
  const cycle8LeadPerCycle = new Map<number, number>();
  const cycle8LeadGainOutOfRange = cycle8Events.filter(
    (event) =>
      event.s === LEAD_SOUND &&
      typeof event.gain === "number" &&
      (event.gain < 0.6 || event.gain > 0.9),
  );

  assert(cycle8Events.length > 0, "Cycle8: no events found", failures);
  assert(cycle8Drums.length > 0, "Cycle8: drums should be active", failures);
  assert(cycle8Lead.length > 0, "Cycle8: lead should be active", failures);
  assert(
    cycle8LeadOutOfRange.length === 0,
    "Cycle8: lead events should be within cycles 8-11",
    failures,
  );

  for (const event of cycle8Lead) {
    const cycle = Math.floor(event.cycle);
    cycle8LeadPerCycle.set(cycle, (cycle8LeadPerCycle.get(cycle) ?? 0) + 1);
  }

  const leadCounts = [...cycle8LeadPerCycle.values()];
  const leadCountSet = new Set(leadCounts);
  const leadMin = leadCounts.length ? Math.min(...leadCounts) : 0;
  const leadMax = leadCounts.length ? Math.max(...leadCounts) : 0;
  assert(
    leadCountSet.size > 1,
    "Cycle8: lead density should vary across cycles 8-11",
    failures,
  );
  assert(
    leadMin > 0 && leadMax > 0 && leadMin / leadMax <= 0.7,
    "Cycle8: lead density should show a noticeable low/high spread",
    failures,
  );
  assert(
    cycle8LeadGainOutOfRange.length === 0,
    "Cycle8: lead gain should stay within 0.6-0.9",
    failures,
  );
  assert(cycle8Sounds.has(CHORD_SOUND), "Cycle8: chords missing", failures);
  assert(cycle8Sounds.has(BASS_SOUND), "Cycle8: bass missing", failures);

  const crateNonDrums = cycle8Events.filter(
    (event) => event.bank === "crate" && !DRUM_SOUNDS.has(event.s),
  );
  assert(crateNonDrums.length === 0, "Cycle8: non-drum events should not use crate bank", failures);

  const chordShortDelta = cycle8Events.filter(
    (event) => event.s === CHORD_SOUND && event.delta < 1,
  );
  assert(
    chordShortDelta.length === 0,
    "Cycle8: chord deltas should span >= 1 cycle (chord progression /4)",
    failures,
  );

  const grid = 0.125;
  const jitterResiduals = cycle8Events.map((event) => {
    const frac = event.cycle - Math.floor(event.cycle);
    return ((frac % grid) + grid) % grid;
  });
  const jitterNear = (target: number) =>
    jitterResiduals.some((resid) => Math.abs(resid - target) <= 0.003);
  assert(
    jitterNear(0.01) || jitterNear(0.02),
    "Cycle8: late jitter should shift events by ~0.01 cycles",
    failures,
  );
  assert(
    jitterResiduals.some((resid) => resid <= 0.001),
    "Cycle8: some events should remain on-grid (0 jitter)",
    failures,
  );

  const cycle0ChordEvents = cycle0Events.filter((event) => event.s === CHORD_SOUND);
  const cycle0ChordStarts = new Set(
    cycle0ChordEvents.map((event) => Math.round(event.cycle * 1000) / 1000),
  );
  const chordStartAllowed = [0, 2];
  const chordStartInvalid = [...cycle0ChordStarts].filter(
    (cycle) => !chordStartAllowed.some((allowed) => Math.abs(allowed - cycle) < 1e-3),
  );
  assert(
    chordStartInvalid.length === 0,
    "Cycle0: chord starts should be at cycles 0 and 2",
    failures,
  );
  const cycle0ChordShort = cycle0ChordEvents.filter((event) => event.delta < 1.9);
  assert(
    cycle0ChordShort.length === 0,
    "Cycle0: chord deltas should span ~2 cycles",
    failures,
  );

  const bassEvents = cycle0Events.filter((event) => event.s === BASS_SOUND);
  const bassCycle0 = bassEvents.filter((event) => event.cycle >= 0 && event.cycle < 2);
  const bassCycle2 = bassEvents.filter((event) => event.cycle >= 2 && event.cycle < 4);
  assert(
    bassCycle0.length === 5,
    "Cycle0: bass should emit 5 events in cycles 0-2",
    failures,
  );
  assert(
    bassCycle2.length === 5,
    "Cycle0: bass should emit 5 events in cycles 2-4",
    failures,
  );

  return { ok: failures.length === 0, failures };
}

const result = checkCoastlineParity();
if (result.ok) {
  console.log("Coastline behavioral parity: PASS");
} else {
  console.error("Coastline behavioral parity: FAIL");
  for (const failure of result.failures) {
    console.error(`- ${failure}`);
  }
  process.exitCode = 1;
}
