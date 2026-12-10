const fs = require("node:fs");
const path = require("node:path");

const OUTPUT_DIR = path.join(__dirname, "output");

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
    if (!s || typeof params.cycle !== "number") {
      continue;
    }
    events.push({
      s,
      cycle: params.cycle,
      bank: params.bank,
      gain: params.gain,
      room: params.room,
    });
  }
  return events;
}

function summarize(events) {
  const firstSeen = new Map();
  const stats = new Map();
  for (const event of events) {
    if (!firstSeen.has(event.s) || event.cycle < firstSeen.get(event.s)) {
      firstSeen.set(event.s, event.cycle);
    }
    const entry = stats.get(event.s) || { count: 0, gain: [], room: [] };
    entry.count += 1;
    if (typeof event.gain === "number") entry.gain.push(event.gain);
    if (typeof event.room === "number") entry.room.push(event.room);
    stats.set(event.s, entry);
  }
  const rows = [...stats.entries()].map(([s, data]) => {
    const gainAvg =
      data.gain.length > 0 ? data.gain.reduce((a, b) => a + b, 0) / data.gain.length : null;
    const roomAvg =
      data.room.length > 0 ? data.room.reduce((a, b) => a + b, 0) / data.room.length : null;
    return {
      s,
      firstCycle: Number(firstSeen.get(s).toFixed(3)),
      count: data.count,
      gainAvg: gainAvg === null ? null : Number(gainAvg.toFixed(3)),
      roomAvg: roomAvg === null ? null : Number(roomAvg.toFixed(3)),
    };
  });
  rows.sort((a, b) => a.firstCycle - b.firstCycle || a.s.localeCompare(b.s));
  return rows;
}

const cycle0Trace = findLatestTrace("trace-cycle0-");
const cycle8Trace = findLatestTrace("trace-cycle8-");

const cycle0Rows = summarize(parseTrace(cycle0Trace));
const cycle8Rows = summarize(parseTrace(cycle8Trace));

console.log("Cycle0 entry order:");
for (const row of cycle0Rows) {
  console.log(`${row.s} @ ${row.firstCycle} (count ${row.count}) gain=${row.gainAvg ?? "-"} room=${row.roomAvg ?? "-"}`);
}
console.log("\nCycle8 entry order:");
for (const row of cycle8Rows) {
  console.log(`${row.s} @ ${row.firstCycle} (count ${row.count}) gain=${row.gainAvg ?? "-"} room=${row.roomAvg ?? "-"}`);
}
