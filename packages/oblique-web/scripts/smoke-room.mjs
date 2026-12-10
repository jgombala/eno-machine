import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../src", import.meta.url));
const artifacts = fileURLToPath(new URL("../../../.cache/obliq-smoke", import.meta.url));
const openDawOutput = fileURLToPath(new URL("../../../.cache/obliq-stock-rack/dist", import.meta.url));
const openDawMount = "room/generated/opendaw/";
const chromePath = process.env.OBLIQ_CHROME_BINARY || (process.platform === "darwin"
  ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  : "google-chrome");
const types = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".wasm": "application/wasm", ".webp": "image/webp" };
const fallback = process.argv.includes("--fallback");
const captureRelay = process.argv.includes("--capture-relay");
const relay = captureRelay || process.argv.includes("--relay");
const glass = process.argv.includes("--glass");
const openDaw = process.argv.includes("--opendaw");
const native = process.argv.includes("--native");
if (captureRelay && (native || openDaw)) throw new Error("The Relay capture uses the live Open303 renderer");
await mkdir(artifacts, { recursive: true });
const profile = await mkdtemp(join(artifacts, "chrome-"));
const site = createServer(async (req, res) => {
  try {
    if (openDaw || glass) {
      res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
      res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
    }
    const path = new URL(req.url, "http://localhost").pathname.slice(1);
    if ((captureRelay || glass) && path === "capture-relay-worklet.js") {
      const recorder = await readFile(new URL("./capture-relay-worklet.js", import.meta.url));
      res.writeHead(200, { "content-type": "text/javascript" }).end(recorder);
      return;
    }
    if (native && path === "room/generated/open303.wasm") { res.writeHead(404).end(); return; }
    const sdkAsset = openDaw && path.startsWith(openDawMount);
    const assetRoot = sdkAsset ? openDawOutput : root;
    const local = resolve(assetRoot, sdkAsset ? path.slice(openDawMount.length) : path || "index.html");
    if (!local.startsWith(assetRoot + "/")) { res.writeHead(403).end(); return; }
    const content = await readFile(local);
    res.writeHead(200, { "content-type": types[extname(local)] ?? "application/octet-stream" }).end(content);
  } catch { res.writeHead(404).end(); }
});
site.listen(0, "127.0.0.1");
await once(site, "listening");

const browser = spawn(chromePath, [
  "--headless=new", "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check",
  "--disable-background-networking", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required",
  "--mute-audio", "--window-size=1280,920", `--user-data-dir=${profile}`,
  ...(fallback ? ["--disable-webgl"] : []), "about:blank",
], { stdio: "ignore" });
let connection;
let startupError;
browser.on("error", (error) => { startupError = error; });

async function until(check, limit = 5000) {
  const end = Date.now() + limit;
  let last;
  while (Date.now() < end) {
    try { const result = await check(); if (result) return result; }
    catch (error) { last = error; }
    await wait(100);
  }
  throw last ?? new Error("Condition did not become true");
}

try {
  const debugInfo = await until(async () => {
    if (startupError) throw new Error(`Chrome could not start at ${chromePath}: ${startupError.message}`);
    return readFile(join(profile, "DevToolsActivePort"), "utf8");
  });
  const debugPort = Number(debugInfo.split("\n")[0]);
  const pages = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((res) => res.json());
  connection = new WebSocket(pages.find((page) => page.type === "page").webSocketDebuggerUrl);
  await once(connection, "open");
  const pending = new Map();
  const errors = [];
  const requestedPaths = [];
  let index = 0;
  connection.addEventListener("message", ({ data }) => {
    const event = JSON.parse(data);
    if (event.method === "Runtime.exceptionThrown") errors.push(event.params.exceptionDetails.text);
    if (event.method === "Network.requestWillBeSent") requestedPaths.push(new URL(event.params.request.url).pathname);
    if (!pending.has(event.id)) return;
    const { resolve: done, reject } = pending.get(event.id);
    pending.delete(event.id);
    if (event.error) reject(new Error(event.error.message));
    else done(event.result);
  });
  connection.addEventListener("close", () => {
    for (const { reject } of pending.values()) reject(new Error("Chrome closed its debugging connection"));
    pending.clear();
  });
  const cdp = (method, params = {}) => new Promise((done, reject) => {
    pending.set(++index, { resolve: done, reject });
    connection.send(JSON.stringify({ id: index, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };

  await cdp("Runtime.enable");
  await cdp("Page.enable");
  await cdp("Network.enable");
  await cdp("Network.setBlockedURLs", { urls: ["https://fonts.googleapis.com/*", "https://fonts.gstatic.com/*"] });
  if (fallback) {
    await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  }
  const origin = `http://127.0.0.1:${site.address().port}/`;
  const destination = `${origin}#/rooms/${glass ? "red-desert-relay" : relay ? "red-desert-relay/intercom" : "moss-creek"}`;
  const navigation = await cdp("Page.navigate", { url: openDaw ? origin : destination });
  assert.equal(navigation.errorText, undefined, JSON.stringify(navigation));
  if (openDaw) {
    await until(() => evaluate(`location.href.startsWith("${origin}") && document.readyState === "complete"`));
    await evaluate(`(async () => {
      const { ROOM_CONFIGS } = await import("/room/room-config.js?stage=still");
      ROOM_CONFIGS["/rooms/red-desert-relay/intercom"].renderer = "opendaw";
      location.href = "${destination}";
    })()`);
  }
  await until(() => evaluate(`location.href === "${destination}" && document.readyState === "complete"`));
  await evaluate(`(() => {
    const original = AudioNode.prototype.connect;
    const postMessage = MessagePort.prototype.postMessage;
    window.probe = { cues: [], contexts: [], telemetry: [], parameters: [] };
    MessagePort.prototype.postMessage = function (data, ...args) {
      if (data?.type === "parameter") probe.parameters.push(data);
      return postMessage.call(this, data, ...args);
    };
    AudioNode.prototype.connect = function (destination, ...args) {
      if (this instanceof AudioWorkletNode) {
        if (destination === this.context.destination && !probe.contexts.includes(this.context)) {
          probe.contexts.push(this.context);
          probe.meter = this.context.createAnalyser();
          probe.output = this;
        }
        if (destination === this.context.destination) original.call(this, probe.meter);
        this.port.addEventListener("message", ({data}) => {
          if (data.type === "cue") probe.cues.push(data);
          if (data.type === "telemetry") probe.telemetry = [data, ...probe.telemetry.slice(0, 10)];
        });
      }
      return original.call(this, destination, ...args);
    };
    window.roomButton = (text) => Array.from(document.querySelectorAll("button")).find(b =>
      b.textContent.trim().toLowerCase() === text.toLowerCase());
    window.roomPeak = () => {
      if (!probe.meter) return 0;
      const data = new Float32Array(probe.meter.fftSize);
      probe.meter.getFloatTimeDomainData(data);
      return Math.max(...data.map(Math.abs));
    };
  })()`);
  if (captureRelay) {
    await evaluate(`(() => {
      const resume = AudioContext.prototype.resume;
      const connect = AudioNode.prototype.connect;
      const registered = new WeakMap();
      AudioContext.prototype.resume = async function () {
        await resume.call(this);
        if (!registered.has(this)) {
          registered.set(this, this.audioWorklet.addModule("/capture-relay-worklet.js"));
        }
        await registered.get(this);
      };
      AudioNode.prototype.connect = function (destination, ...args) {
        if (this instanceof AudioWorkletNode && destination === this.context.destination && !window.relayRecorder) {
          const recorder = new AudioWorkletNode(this.context, "capture-relay", {
            numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { seconds: 8 },
          });
          window.relayRecorder = recorder;
          recorder.port.onmessage = ({ data }) => { window.relayRecording = data; };
          connect.call(this, recorder);
          connect.call(recorder, destination);
        }
        return connect.call(this, destination, ...args);
      };
    })()`);
  }
  await until(() => evaluate('Boolean(roomButton("Enter room"))'));
  const station = relay || glass;
  const stationFrame = async (pointerFraction) => {
    const clip = await evaluate(`(async () => {
      const stage = document.querySelector(".moss-stage");
      const { left, top, right, bottom, width, height } = stage.getBoundingClientRect();
      stage.querySelector("img").dispatchEvent(new PointerEvent("pointermove", { bubbles: true,
        clientX: left + width * ${pointerFraction}, clientY: top + height * ${pointerFraction},
      }));
      for (const element of stage.querySelectorAll(".moss-time, .moss-verse, .moss-stage-content")) {
        element.style.visibility = "hidden";
      }
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const x = Math.ceil(left) + 1;
      const y = Math.ceil(top) + 1;
      return {x, y, width: Math.floor(right) - x - 1, height: Math.floor(bottom) - y - 1, scale: 1};
    })()`);
    try {
      return (await cdp("Page.captureScreenshot", {format: "png", clip, captureBeyondViewport: false})).data;
    } finally {
      await evaluate(`document.querySelectorAll(".moss-time, .moss-verse, .moss-stage-content")
        .forEach(element => element.style.removeProperty("visibility"))`);
    }
  };
  assert.equal(await evaluate("document.documentElement.scrollWidth <= window.innerWidth"), true);
  let initialStationFrame;
  const frameDifference = (beforeFrame, afterFrame) => evaluate(`(async () => {
      async function readFrame(data) {
        const image = new Image();
        image.src = "data:image/png;base64," + data;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, canvas.width, canvas.height).data;
      }
      const before = await readFrame(${JSON.stringify(beforeFrame)});
      const after = await readFrame(${JSON.stringify(afterFrame)});
      if (before.length !== after.length) return 255;
      return before.reduce((difference, channel, index) => Math.max(difference, Math.abs(channel - after[index])), 0);
    })()`);
  // The compositor can still be settling a few edge pixels on the first capture,
  // so take a frame only once two captures in a row agree.
  const settledStationFrame = async (pointerFraction) => {
    let frame = await stationFrame(pointerFraction);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const next = await stationFrame(pointerFraction);
      if (await frameDifference(frame, next) <= 1) return next;
      frame = next;
    }
    return frame;
  };
  async function checkStillStation() {
    const afterMorph = await settledStationFrame(.9);
    const largestChange = await frameDifference(initialStationFrame, afterMorph);
    // Chromium can round a few blended pixels by one channel value between captures.
    assert.ok(largestChange <= 1, `The station must stay still after playback and morphs (largest pixel change: ${largestChange})`);
  }
  if (station) {
    await until(() => evaluate('Boolean(document.querySelector(".moss-stage > img.moss-scene")?.naturalWidth)'));
    await evaluate('document.querySelector(".moss-stage > img.moss-scene").decode().then(() => document.fonts.ready).then(() => true)');
    assert.equal(await evaluate('document.querySelector(".moss-stage canvas") === null'), true);
    assert.equal(await evaluate('document.querySelector("[data-scan-motion]") === null'), true);
    assert.equal(await evaluate('document.querySelector("#moss-title").textContent'), "Red Desert Relay");
    await until(() => evaluate('document.querySelector("[data-motion]").textContent === "0%"'));
    initialStationFrame = await settledStationFrame(.1);
    assert.ok(initialStationFrame.length > 20000);
  } else {
    assert.equal(await evaluate('Boolean(document.querySelector(".moss-scene").getContext("webgl2"))'), !fallback);
  }
  if (glass) assert.equal(await evaluate('document.querySelector("[data-feedback]").checked'), false);
  await evaluate('roomButton("Enter room").click()');
  const peak = await until(() => evaluate("roomPeak() > .003 ? roomPeak() : 0"), 8500).catch(async (error) => {
    const status = await evaluate('document.querySelector("[data-playback-status]").textContent');
    throw new Error(`No audible room output. Room status: ${status}`, { cause: error });
  });
  assert.equal(await evaluate("probe.contexts.length"), 1);
  const initial = openDaw || glass ? null : await until(() => evaluate("probe.telemetry[0]"));
  if (initial) assert.equal(initial.sampleRate, 48000);
  assert.match(await evaluate('document.querySelector("[data-renderer]").textContent'), openDaw || glass ? /openDAW/ : relay && !native ? /Open303/ : /Native/);

  if (glass) {
    const find = (lane, step) => `document.querySelector('[data-pattern-lane="${lane}"][data-pattern-step="${step}"]')`;
    const pressed = (lane, step) => evaluate(`${find(lane, step)}.getAttribute("aria-pressed")`);
    await until(() => evaluate('document.querySelectorAll("[data-pattern-step]").length === 32'));
    assert.equal(await evaluate('document.querySelector("[data-pattern-follow]").checked'), true);
    await until(() => evaluate('document.querySelectorAll(".room-pattern-steps button.is-current").length === 2'));
    assert.match(await evaluate('document.querySelector("[data-pattern-playing]").textContent'), /Playing bar \d+ · Step \d+/);
    const strikeMute = 'document.querySelector(\'[data-track-mute="strike"]\')';
    await evaluate(`${strikeMute}.click()`);
    assert.equal(await evaluate(`${strikeMute}.getAttribute("aria-pressed")`), "true");
    await evaluate(`${strikeMute}.click()`);
    assert.equal(await evaluate(`${strikeMute}.getAttribute("aria-pressed")`), "false");
    assert.equal(await pressed("impact", 0), "true");
    assert.equal(await pressed("impact", 2), "false");
    await evaluate(`${find("impact", 0)}.click(); ${find("impact", 2)}.click()`);
    assert.equal(await pressed("impact", 0), "false");
    assert.equal(await pressed("impact", 2), "true");
    const chooseBar = (index) => evaluate(`(() => {
      const picker = document.querySelector("[data-pattern-bar]");
      picker.value = ${JSON.stringify(String(index))};
      picker.dispatchEvent(new Event("change", {bubbles:true}));
    })()`);
    await chooseBar(23);
    assert.equal(await evaluate('document.querySelector("[data-pattern-bar]").options.length'), 24);
    assert.equal(await evaluate('document.querySelector("[data-pattern-follow]").checked'), false);
    assert.equal(await evaluate('Boolean(document.querySelector("[data-pattern-playhead]:not([hidden]) .is-current"))'), true);
    await evaluate('document.querySelector("[data-pattern-follow]").click()');
    assert.equal(await evaluate('document.querySelector("[data-pattern-bar]").value'), "0");
    assert.equal(await evaluate('document.querySelector("[data-pattern-playhead]").hidden'), true);
    await chooseBar(0);
    assert.equal(await pressed("impact", 2), "true");
    await evaluate(`${find("impact", 0)}.click(); ${find("impact", 2)}.click()`);
    await evaluate(`(() => {
      for (const [id, value] of [["drone",80],["reverb",76],["overdrive",67]]) {
        const control = document.querySelector('[data-control="glass.' + id + '"]');
        control.value = value;
        control.dispatchEvent(new Event("input", {bubbles:true}));
      }
    })()`);
    assert.deepEqual(await evaluate('Array.from(document.querySelectorAll("[data-control]"), knob => knob.value)'), ["80","76","67"]);
    await evaluate('roomButton("Pause").click()');
    await until(() => evaluate('probe.contexts[0].state === "suspended"'));
    await evaluate('roomButton("Resume").click()');
    await until(() => evaluate('probe.contexts[0].state === "running"'));
    await chooseBar(23);
    await evaluate('roomButton("Dark reflections").click(); roomButton("Apply morph").click()');
    await until(() => evaluate('document.querySelector("[data-mood]").textContent === "Dark reflections"'), 7000);
    await checkStillStation();
    await evaluate('probe.contexts[0].audioWorklet.addModule("/capture-relay-worklet.js")');
    await until(() => evaluate(`Boolean(document.querySelector(".room-pattern-steps button.is-current"))`), 65000);
    await evaluate(`(() => {
      const context = probe.contexts[0];
      const tap = new AudioWorkletNode(context, "capture-relay", {
        numberOfInputs: 1, numberOfOutputs: 0, processorOptions: {seconds: 5}
      });
      probe.output.connect(tap);
      tap.port.onmessage = ({data}) => {
        const energy = [];
        const window = 2400;
        for (let start = 0; start + window < data.samples.length; start += window) {
          let power = 0;
          for (let i = start; i < start + window; i++) power += data.samples[i] ** 2;
          energy.push(Math.sqrt(power / window));
        }
        windowCapture = energy;
      };
      window.windowCapture = null;
    })()`);
    await chooseBar(0);
    await until(() => evaluate('Boolean(document.querySelector(".room-pattern-steps button.is-current"))'), 7000);
    const energy = await until(() => evaluate("windowCapture"), 7500);
    assert.ok(energy.every(Number.isFinite));
    assert.ok(Math.min(...energy) > 0.00001, "The real audio buffer should remain active across the loop boundary");
    assert.ok(requestedPaths.includes("/room/generated/glass-chamber/wasm/engine.wasm"));
    assert.ok(requestedPaths.includes("/room/generated/glass-chamber/wasm/plugins/device_dattorro_reverb.wasm"));
    assert.ok(requestedPaths.every(path => !/\.(wav|mp4|odb)$/.test(path)));
    await evaluate('location.hash = "/login"');
    await until(() => evaluate('probe.contexts[0].state === "closed"'));
    assert.equal(await evaluate("probe.contexts.length"), 1);
    assert.deepEqual(errors, []);
    console.log(`Chrome Glass Chamber smoke passed. Real openDAW audio crossed the 24-bar boundary, with a minimum captured RMS of ${Math.min(...energy).toFixed(6)}.`);
    process.exitCode = 0;
  } else {

  if (captureRelay) {
    const capture = await until(() => evaluate(`(() => {
      if (!window.relayRecording) return null;
      const { sampleRate, samples } = relayRecording;
      const bytes = new Uint8Array(samples.buffer);
      let binary = "";
      for (let offset = 0; offset < bytes.length; offset += 8192) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
      }
      return { sampleRate, samples: samples.length, data: btoa(binary) };
    })()`), 14000);
    assert.equal(capture.sampleRate, 48000);
    assert.equal(capture.samples, 48000 * 8 * 2);
    const requestPaths = [...new Set(requestedPaths)];
    assert.ok(requestPaths.includes("/room/generated/open303.wasm"));
    assert.ok(requestPaths.every(path => !path.startsWith("/listening-media/") && !/\.(wav|mp4)$/.test(path)));
    await writeFile(join(artifacts, "relay-live-capture.f32"), Buffer.from(capture.data, "base64"));
    await writeFile(join(artifacts, "relay-live-capture.json"), JSON.stringify({
      sampleRate: capture.sampleRate, channels: 2, frames: capture.samples / 2,
      renderer: "Open303 AudioWorklet", requestPaths,
    }, null, 2) + "\n");
    console.log("Captured 8 seconds from the live Relay output at default settings.");
  }

  const setParameter = (id, value) => evaluate(`(() => {
    const control = document.querySelector('[data-control="${id}"]');
    control.value = ${value};
    control.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  await setParameter("voice.resonance", 78);
  const actualValue = await evaluate('document.querySelector(\'[data-control="voice.resonance"]\').valueAsNumber');
  assert.equal(actualValue, 78);
  if (!openDaw) await until(() => evaluate(`probe.telemetry[0]?.resonance > ${relay ? .68 : .50}`));
  if (relay) {
    if (!openDaw) {
      await setParameter("voice.lowMids", 0);
      assert.equal(await evaluate('document.querySelector(\'[data-control="voice.lowMids"]\').valueAsNumber'), 0);
      await setParameter("voice.drive", 30);
      await until(() => evaluate('probe.parameters.some(parameter => parameter.id === 12 && parameter.value === 0.30)'));
      assert.equal(await evaluate("probe.contexts[0].state"), "running");
    }
    await setParameter("drums.kit", openDaw ? 1 : 0.5);
    await until(() => evaluate('document.querySelector("[data-parameter-status]").textContent.includes("queued")'));
    await until(() => evaluate('document.querySelector("[data-parameter-status]").textContent === "Drum kit changed."'), 6000);
    if (!openDaw) {
      await setParameter("drums.kit", 0);
      await until(() => evaluate('document.querySelector("[data-parameter-status]").textContent.includes("queued")'));
      await until(() => evaluate('document.querySelector("[data-parameter-status]").textContent === "Drum kit changed."'), 6000);
    }
  }

  await evaluate(`(() => {
    const field = document.querySelector("#room-prompt");
    field.value = "make the metal flicker more and leave less echo";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    roomButton("Preview morph")?.click();
  })()`);
  assert.match(await evaluate('document.querySelector("[data-preview-copy]").textContent'), /85%.*12%/);
  await evaluate('roomButton("Apply morph").click()');
  assert.equal(await evaluate('document.querySelector(\'[data-control="texture.motion"]\').value'), "85");
  assert.equal(await evaluate('document.querySelector(\'[data-control="texture.delay"]\').value'), "12");

  if (relay && !openDaw) {
    await evaluate(`(() => {
      const field = document.querySelector("#room-prompt");
      field.value = "more grit and less drive";
      field.dispatchEvent(new Event("input", { bubbles: true }));
      roomButton("Preview morph").click();
    })()`);
    assert.match(await evaluate('document.querySelector("[data-preview-copy]").textContent'), /86%.*26%/);
    await evaluate('roomButton("Apply morph").click()');
    await until(() => evaluate('probe.parameters.some(parameter => parameter.id === 13 && parameter.value === 0.86)'));
    await until(() => evaluate('probe.parameters.some(parameter => parameter.id === 12 && parameter.value === 0.26)'));
  }

  await evaluate(`(() => {
    const field = document.querySelector("#room-prompt");
    field.value = "${relay ? "dust surge" : "cold rain"}";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    roomButton("Preview morph")?.click();
  })()`);
  await until(() => evaluate('!roomButton("Apply morph")?.disabled && Boolean(roomButton("Apply morph"))'));
  await evaluate('roomButton("Apply morph").click()');
  const cue = openDaw ? null : await until(() => evaluate('probe.cues.find(cue => cue.state === "applied")'), 17000);
  if (cue) {
    assert.equal(cue.mood, 2);
    assert.ok(cue.frame > initial.frame);
    assert.equal(cue.frame % (relay ? 384000 : 480000), 0);
  }
  await until(() => evaluate(`document.querySelector("[data-mood]").textContent === "${relay ? "Dust surge" : "Cold rain"}"`), 17000);
  assert.match(await evaluate('document.querySelector("[data-cue-status]").textContent'), /now playing/i);
  if (relay) await checkStillStation();
  const still = await cdp("Page.captureScreenshot", { format: "png" });
  await writeFile(join(artifacts, openDaw ? "relay-opendaw.png" : relay ? "relay-room.png" : fallback ? "room-fallback.png" : "room.png"), Buffer.from(still.data, "base64"));

  await evaluate('roomButton("Pause").click()');
  await until(() => evaluate('probe.contexts[0].state === "suspended"'));
  await evaluate('roomButton("Resume").click()');
  await until(() => evaluate('probe.contexts[0].state === "running"'));
  assert.equal(await evaluate("probe.contexts.length"), 1);
  await evaluate('location.hash = "/login"');
  await until(() => evaluate('probe.contexts[0].state === "closed"'));
  if (relay && !openDaw) {
    assert.ok(requestedPaths.includes("/room/generated/drift.wasm"));
    assert.ok(requestedPaths.includes("/room/generated/open303.wasm"));
    assert.ok(requestedPaths.every(path => !path.startsWith("/listening-media/") && !/\.(wav|mp4)$/.test(path)),
      "Live Relay must render without fetching the reference or offline reconstruction audio");
  }
  assert.deepEqual(errors, []);
  const mode = openDaw ? "Relay openDAW" : relay ? (native ? "Relay native fallback" : "Relay Open303") : fallback ? "Canvas 2D and reduced-motion" : "WebGL2";
  console.log(`Chrome ${mode} smoke passed. Signal peak ${peak.toFixed(4)}, controls and texture prompt applied, and pause, resume and route cleanup reused one context.`);
  }
} finally {
  connection?.close();
  if (browser.pid && browser.exitCode === null && browser.signalCode === null) {
    const closed = once(browser, "exit");
    browser.kill();
    await Promise.race([closed, wait(2000)]);
  }
  site.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 2 });
}
