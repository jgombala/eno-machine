// Runs Drift's world bed in the spike page: one AudioWorklet node, fed by the camera bridge.
// WORKLET_SOURCE, RECIPE_NAMES, WorldBed and RECIPES are inlined by scripts/build-abyss-spike.mjs.
// Where a page may not load worklet code (a sandboxed frame), the same bed runs on the main thread instead.
const workletURL = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: "text/javascript" }));
const hud = document.getElementById("obliq-bed");
const nameEl = hud.querySelector("[data-name]"), depthEl = hud.querySelector("[data-depth]"), speedEl = hud.querySelector("[data-speed]");
let context, node, index = 0, muted = false, starting, worklet = true;

function mainThreadBed(id) {
  const bed = new WorldBed({ recipe: RECIPES[id], sampleRate: context.sampleRate, seed: 0x4142, bpm: 96 });
  const proc = context.createScriptProcessor(2048, 0, 2);
  proc.onaudioprocess = ({ outputBuffer: b }) => {
    const l = b.getChannelData(0), r = b.getChannelData(1);
    l.fill(0); r.fill(0); bed.render(l, r);
  };
  proc.port = { postMessage: (m) => m.type === "world" ? bed.setSignals(m) : m.type === "level" && bed.setLevel(m.value) };
  return proc;
}
const signals = { depth: 0, speed: 0 };

async function play(i) {
  index = (i + RECIPE_NAMES.length) % RECIPE_NAMES.length;
  nameEl.textContent = RECIPE_NAMES[index][1];
  if (!context) return;
  const old = node;
  node = worklet ? new AudioWorkletNode(context, "obliq-world-bed", {
    numberOfInputs: 0, outputChannelCount: [2],
    processorOptions: { recipe: RECIPE_NAMES[index][0], seed: 0x4142, bpm: 96 },
  }) : mainThreadBed(RECIPE_NAMES[index][0]);
  const gain = new GainNode(context, { gain: 0 });
  node.connect(gain).connect(context.destination);
  node.port.postMessage({ type: "world", ...signals });
  node.port.postMessage({ type: "start", contextFrame: 0 });
  node.gain = gain;
  node.onprocessorerror = (e) => console.error("world bed stopped", e);
  globalThis.obliqBed = { context, node, worklet, recipe: RECIPE_NAMES[index][0] }; // for smoke tests
  gain.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.6);
  if (old) { old.gain.gain.setTargetAtTime(0, context.currentTime, 0.6); setTimeout(() => old.disconnect(), 4000); }
}

addEventListener("obliq-sound", () => {
  if (!context) {
    context = new AudioContext({ latencyHint: "playback" });
    // a page opened from disk has a null origin, where Chrome refuses blob: worklets; a data: URL still loads
    const dataURL = "data:text/javascript;base64," + btoa(unescape(encodeURIComponent(WORKLET_SOURCE)));
    starting = context.audioWorklet.addModule(workletURL).catch(() => context.audioWorklet.addModule(dataURL))
      .catch(() => { worklet = false; }).then(() => play(index));
  }
  if (context.state === "suspended" && !document.hidden) context.resume();
});
addEventListener("obliq-mute", ({ detail }) => { muted = detail; node?.gain.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, 0.08); });
addEventListener("obliq-world", ({ detail }) => {
  Object.assign(signals, detail);
  node?.port.postMessage({ type: "world", ...detail });
  depthEl.style.setProperty("--v", detail.depth); speedEl.style.setProperty("--v", detail.speed);
});
addEventListener("keydown", (e) => { if (e.code === "KeyN" && !e.repeat) starting ? starting.then(() => play(index + 1)) : (index = (index + 1) % RECIPE_NAMES.length, nameEl.textContent = RECIPE_NAMES[index][1]); });
hud.querySelector("button").addEventListener("click", (e) => { e.stopPropagation(); dispatchEvent(new KeyboardEvent("keydown", { code: "KeyN" })); });
document.addEventListener("visibilitychange", () => { if (context) document.hidden ? context.suspend() : context.resume(); });
