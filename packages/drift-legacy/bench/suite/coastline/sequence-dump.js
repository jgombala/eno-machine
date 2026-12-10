const fs = require("node:fs");
const path = require("node:path");

const OUTPUT_DIR = path.join(__dirname, "output");
const TARGETS = new Set(["gm_epiano1", "gm_acoustic_bass"]);

function findLatestTrace(prefix) {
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

function parseTrace(filePath) {
  const lines = fs.readFileSync(filePath, "utf8").split("\n").filter(Boolean);
  const events = [];
  for (const line of lines) {
    let payload = null;
    try {
      payload = JSON.parse(line);
    } catch {
      continue;
    }
    if (!payload || payload.msg !== "Triggered event" || !payload.params) {
      continue;
    }
    const params = payload.params;
    const s = params.s || payload.sample;
    if (!s || !TARGETS.has(s) || typeof params.cycle !== "number") {
      continue;
    }
    events.push({
      s,
      cycle: params.cycle,
      delta: params.delta,
      n: params.n ?? params.note,
    });
  }
  return events;
}

function dumpEvents(events, label) {
  const byCycle = new Map();
  for (const event of events) {
    const cycle = Math.floor(event.cycle);
    const list = byCycle.get(cycle) || [];
    list.push(event);
    byCycle.set(cycle, list);
  }

  const cycles = [...byCycle.keys()].sort((a, b) => a - b);
  console.log(`${label}:`);
  for (const cycle of cycles) {
    const items = byCycle.get(cycle).sort((a, b) => a.cycle - b.cycle);
    console.log(`cycle ${cycle}:`);
    for (const item of items) {
      const cycleStr = item.cycle.toFixed(3);
      const deltaStr = typeof item.delta === "number" ? item.delta.toFixed(3) : "-";
      const noteStr = Array.isArray(item.n) ? item.n.join(",") : item.n;
      console.log(`  ${item.s} @ ${cycleStr} delta=${deltaStr} n=${noteStr}`);
    }
  }
}

const cycle0Trace = findLatestTrace("trace-cycle0-");
const events = parseTrace(cycle0Trace);
dumpEvents(events, "Cycle0-3 chord/bass events");
