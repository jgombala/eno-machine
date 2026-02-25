const fs = require('fs');
const path = require('path');

const outputDir = path.join(__dirname, 'output');
const expectedPath = path.join(__dirname, 'expected-osc.json');

const loadJson = (filePath) => JSON.parse(fs.readFileSync(filePath, 'utf8'));

const pickLatest = (prefix) => {
  const entries = fs.readdirSync(outputDir).filter((name) => name.startsWith(prefix));
  if (entries.length === 0) return null;
  const sorted = entries
    .map((name) => ({ name, time: fs.statSync(path.join(outputDir, name)).mtimeMs }))
    .sort((a, b) => b.time - a.time);
  return path.join(outputDir, sorted[0].name);
};

const normalizeEvent = (event) => {
  const n = event.n ?? event.note ?? null;
  return {
    cycle: Number(event.cycle.toFixed(6)),
    delta: Number(event.delta.toFixed(6)),
    s: event.s ?? '',
    bank: event.bank ?? '',
    n,
    room: event.room ?? null,
    phaser: event.phaser ?? null,
  };
};

const toKey = (event) =>
  JSON.stringify([
    event.cycle,
    event.delta,
    event.s,
    event.bank,
    event.n,
    event.room,
    event.phaser,
  ]);

const countByKey = (events) => {
  const map = new Map();
  events.forEach((event) => {
    const key = toKey(event);
    map.set(key, (map.get(key) || 0) + 1);
  });
  return map;
};

const compare = (expected, actual) => {
  const expectedMap = countByKey(expected);
  const actualMap = countByKey(actual);
  const missing = [];
  const extra = [];

  for (const [key, count] of expectedMap.entries()) {
    const actualCount = actualMap.get(key) || 0;
    if (actualCount < count) {
      missing.push({ key, count: count - actualCount });
    }
  }

  for (const [key, count] of actualMap.entries()) {
    const expectedCount = expectedMap.get(key) || 0;
    if (expectedCount < count) {
      extra.push({ key, count: count - expectedCount });
    }
  }

  return { missing, extra };
};

const expectedRaw = loadJson(expectedPath);
const latestActualPath = pickLatest('osc-cycle8-');
if (!latestActualPath) {
  console.error('No osc-cycle8 output found in output directory.');
  process.exit(1);
}

const actualRaw = loadJson(latestActualPath);

const expectedEvents = expectedRaw
  .filter((event) => event.cycle >= 8 && event.cycle < 12)
  .map(normalizeEvent);
const actualEvents = (actualRaw.events || actualRaw)
  .map((e) => normalizeEvent(e.params))
  .filter((event) => event.cycle >= 8 && event.cycle < 12);

console.log(`Expected events (cycles 8-11): ${expectedEvents.length}`);
console.log(`Actual events (cycles 8-11):   ${actualEvents.length}`);

if (expectedEvents.length === 0) {
  console.warn('Expected file has no cycle 8-11 events. Run generate-expected.hs first.');
  process.exit(1);
}

const { missing, extra } = compare(expectedEvents, actualEvents);

console.log(`Missing events: ${missing.length}`);
missing.slice(0, 20).forEach((entry) => {
  console.log(`  - ${entry.count}x ${entry.key}`);
});

console.log(`Extra events: ${extra.length}`);
extra.slice(0, 20).forEach((entry) => {
  console.log(`  + ${entry.count}x ${entry.key}`);
});
