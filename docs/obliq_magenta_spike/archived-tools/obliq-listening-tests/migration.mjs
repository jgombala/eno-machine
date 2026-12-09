import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const origin = "http://127.0.0.1:4175";
const directory = await mkdtemp(resolve(".cache/obliq-listening-tests/chrome-"));
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", "--no-first-run",
  "--no-default-browser-check", "--disable-background-networking", "--mute-audio",
  "--autoplay-policy=no-user-gesture-required", "--user-data-dir=" + directory, "about:blank"], { stdio: "ignore" });
let connection;
async function until(check) {
  for (let i = 0; i < 100; i++) {
    const result = await check();
    if (result) return result;
    await wait(100);
  }
  throw new Error("Timed out");
}
try {
  const portFile = await until(() => readFile(directory + "/DevToolsActivePort", "utf8").catch(() => ""));
  const port = Number(portFile.split("\n")[0]);
  const [tab] = await fetch(`http://127.0.0.1:${port}/json/list`).then(res => res.json());
  connection = new WebSocket(tab.webSocketDebuggerUrl);
  await once(connection, "open");
  let nextId = 0;
  const pending = new Map();
  connection.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  };
  const cdp = (method, params = {}) => new Promise((done) => {
    pending.set(++nextId, done);
    connection.send(JSON.stringify({ id: nextId, method, params }));
  });
  const evaluate = async expression => {
    const { result, error } = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (error || result.exceptionDetails) throw new Error(JSON.stringify(error ?? result.exceptionDetails));
    return result.result.value;
  };
  async function navigate(path, a, b) {
    await cdp("Page.navigate", { url: origin + path });
    await until(() => evaluate(`location.href === ${JSON.stringify(origin + path)} && document.querySelector("#source-a")?.value === "${a}" && document.querySelector("#source-b")?.value === "${b}"`));
  }
  const rating = identifier => `document.querySelector('[data-deck="1"] [data-rating="${identifier}"]')`;
  const bOption = identifier => `document.querySelector('#source-b option[value="${identifier}"]')`;
  const changeB = identifier => evaluate(`(() => { const picker = document.querySelector('#source-b'); picker.value = '${identifier}'; picker.dispatchEvent(new Event('change')); })()`);

  const link = "/listening-lab/?compare=telemetry-break-grit&view=mel&t=7.8";
  await navigate("/listening-lab/", "metro", "open303");
  await evaluate(`localStorage.setItem("obliq-listening-lab-ratings-v1", JSON.stringify({open303: "liked"}))`);
  await navigate("/listening-lab/?verify=migrated", "metro", "open303");
  assert.equal(await evaluate(`${rating("liked")}.getAttribute("aria-pressed")`), "true");
  assert.equal(await evaluate(`Boolean(${bOption("telemetryBreakGrit")})`), false);

  await navigate(link, "telemetryResetRef", "telemetryBreakGrit");
  await until(() => evaluate(`[...document.querySelectorAll("audio")].every(audio => audio.readyState >= 1 && Math.abs(audio.currentTime - 7.8) < .02)`));
  await until(() => evaluate(`[...document.querySelectorAll(".deck figcaption")].every(caption => caption.textContent.includes("Log-mel"))`));
  assert.deepEqual(await evaluate(`[...document.querySelectorAll(".deck-download")].map(a => a.download)`),
    ["telemetry-reset-reference.wav", "telemetry-break-grit-industrial.wav"]);
  assert.equal(await evaluate(`document.querySelector('#show-rejected').checked`), false);
  assert.equal(await evaluate(`${rating("rejected")}.getAttribute("aria-pressed")`), "true");
  assert.equal(await evaluate(`document.querySelector('[data-deck="0"] .rating').hidden`), true);
  await evaluate(`${rating("liked")}.click()`);
  assert.equal(await evaluate(`${rating("liked")}.getAttribute('aria-pressed')`), "true");
  await evaluate(`${rating("rejected")}.click()`);
  assert.equal(await evaluate(`${rating("rejected")}.getAttribute('aria-pressed')`), "true");
  assert.equal(await evaluate(`${rating("liked")}.getAttribute('aria-pressed')`), "false");
  assert.equal(await evaluate(`Boolean(${bOption("telemetryBreakGrit")}?.text.includes("(rejected)"))`), true);
  assert.equal(await evaluate(`Boolean(document.querySelector('#source-a option[value="telemetryBreakGrit"]'))`), false);
  await changeB("open303");
  assert.equal(await evaluate(`Boolean(${bOption("telemetryBreakGrit")})`), false);
  await evaluate(`document.querySelector('#show-rejected').click()`);
  assert.equal(await evaluate(`Boolean(${bOption("telemetryBreakGrit")})`), true);

  await navigate(link + "&verify=reload", "telemetryResetRef", "telemetryBreakGrit");
  assert.equal(await evaluate(`document.querySelector('#show-rejected').checked`), false);
  assert.equal(await evaluate(`${rating("rejected")}.getAttribute('aria-pressed')`), "true");
  await evaluate(`${rating("rejected")}.click()`);
  assert.equal(await evaluate(`${rating("rejected")}.getAttribute('aria-pressed')`), "false");

  await navigate("/listening-lab/?compare=telemetry-break-grit&verify=undo", "telemetryResetRef", "telemetryBreakGrit");
  assert.equal(await evaluate(`${rating("rejected")}.getAttribute("aria-pressed")`), "false");
  await navigate("/listening-lab/?compare=telemetry-reset&v=6", "telemetryResetRef", "telemetryReset");
  await until(() => evaluate(`[...document.querySelectorAll("audio")].every(audio => audio.readyState >= 1)`));
  await navigate("/listening-lab/?compare=drive", "toneA", "toneB");
  await evaluate(`${rating("rejected")}.click()`);
  assert.equal(await evaluate(`document.querySelector('[data-pair="drive"]').hidden`), true);
  await evaluate(`document.querySelector('#show-rejected').click()`);
  assert.equal(await evaluate(`document.querySelector('[data-pair="drive"]').hidden`), false);
  console.log("Verified direct audio links, 7.8s seek, log-mel plots, legacy links, reject and undo, persistence, and filter defaults in Chromium.");
} finally {
  connection?.close();
  if (browser.pid && browser.exitCode === null) {
    const closed = once(browser, "exit");
    browser.kill();
    await Promise.race([closed, wait(1000)]);
  }
  await rm(directory, { recursive: true, force: true, maxRetries: 2 });
}
