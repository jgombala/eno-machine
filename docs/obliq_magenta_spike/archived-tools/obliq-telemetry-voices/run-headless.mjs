import {spawn} from "node:child_process";
import {once} from "node:events";
import {createServer} from "node:http";
import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {extname, join, resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";

const stage = resolve(process.argv[2] ?? ".cache/obliq-stock-rack");
const dist = join(stage, "dist");
const capture = join(stage, "captures");
const binary = process.env.OBLIQ_CHROME_BINARY ??
  (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
const allowed = new Set([
  "draft.wav", "measured.wav", "dark.wav", "motion.wav", "balanced.wav", "rounded.wav", "asymmetric.wav", "fold.wav", "crunch.wav", "crunch-bypass.wav", "openrb.wav", "openrb-bypass.wav", "resonant-openrb.wav", "resonant-openrb-bypass.wav", "shared-openrb.wav", "shared-openrb-bypass.wav", "shared-echo.wav", "shared-echo-bypass.wav", "acid-drive.wav", "acid-drive-bypass.wav", "break-focus.wav", "break-focus-bypass.wav", "break-pause.wav", "break-pause-bypass.wav", "room-voices.wav", "room-voices-bypass.wav",
]);
await mkdir(capture, {recursive: true});
const profile = await mkdtemp(join(stage, "chrome-"));
const prefix = "/room/generated/opendaw";
const types = {".js": "text/javascript", ".html": "text/html", ".wasm": "application/wasm",
  ".wav": "audio/wav", ".json": "application/json", ".css": "text/css"};

const server = createServer(async (req, res) => {
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  const pathname = new URL(req.url, "http://127.0.0.1").pathname;
  try {
    if (req.method === "POST") {
      const name = pathname.slice("/capture/".length);
      if (!pathname.startsWith("/capture/") || !allowed.has(name)) {
        res.writeHead(404).end();
        return;
      }
      const chunks = [];
      let count = 0;
      for await (const chunk of req) {
        count += chunk.length;
        if (count > 8_000_000) throw new Error("Capture exceeds a 32-second mono WAV");
        chunks.push(chunk);
      }
      await writeFile(join(capture, name), Buffer.concat(chunks));
      res.writeHead(204).end();
      return;
    }
    const path = resolve(dist, "." + (pathname === "/" ? "/verify.html" : pathname.slice(prefix.length)));
    if ((pathname !== "/" && !pathname.startsWith(prefix + "/")) || !path.startsWith(dist + "/")) { res.writeHead(403).end(); return; }
    const contents = await readFile(path);
    res.writeHead(200, {"content-type": types[extname(path)] ?? "application/octet-stream"});
    res.end(contents);
  } catch (error) {
    if (!res.headersSent) res.writeHead(error.code === "ENOENT" ? 404 : 500);
    res.end();
  }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const child = spawn(binary, [
  "--headless=new", "--no-first-run", "--no-default-browser-check", "--mute-audio",
  "--autoplay-policy=no-user-gesture-required", "--disable-background-networking",
  "--disable-renderer-backgrounding", "--remote-debugging-port=0", "--user-data-dir=" + profile,
  "about:blank",
], {stdio: "ignore"});
let socket;
let startupError;
child.on("error", error => { startupError = error; });

async function until(check, limit) {
  const deadline = Date.now() + limit;
  while (Date.now() < deadline) {
    if (startupError) throw startupError;
    const result = await check();
    if (result) return result;
    await delay(100);
  }
  throw new Error("Timed out waiting for stock openDAW rack");
}

try {
  const portFile = await until(() => readFile(join(profile, "DevToolsActivePort"), "utf8").catch(() => ""), 5000);
  const debugPort = Number(portFile.split("\n")[0]);
  const pages = await fetch("http://127.0.0.1:" + debugPort + "/json/list").then(response => response.json());
  socket = new WebSocket(pages.find(page => page.type === "page").webSocketDebuggerUrl);
  await once(socket, "open");
  const pending = new Map();
  let id = 0;
  socket.addEventListener("message", ({data}) => {
    const message = JSON.parse(data);
    const handler = pending.get(message.id);
    if (handler) {
      pending.delete(message.id);
      if (message.error) handler.reject(new Error(message.error.message));
      else handler.resolve(message.result);
    } else if (message.method === "Runtime.exceptionThrown") {
      console.error(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    } else if (message.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(message.params.type)) {
      console.error(message.params.args.map(arg => arg.value ?? arg.description).join(" "));
    }
  });
  socket.addEventListener("close", () => {
    for (const handler of pending.values()) handler.reject(new Error("Chrome connection closed"));
  });
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, {resolve, reject});
    socket.send(JSON.stringify({id, method, params}));
  });
  await cdp("Runtime.enable");
  await cdp("Page.enable");
  const url = "http://127.0.0.1:" + server.address().port + "/";
  const navigation = await cdp("Page.navigate", {url});
  if (navigation.errorText) throw new Error(navigation.errorText);
  const result = await until(async () => {
    const evaluation = await cdp("Runtime.evaluate", {
      expression: "JSON.stringify({result: window.result, failure: window.failure})", returnByValue: true,
    });
    if (!evaluation.result?.value) return null;
    const state = JSON.parse(evaluation.result.value);
    if (state.failure) throw new Error(state.failure);
    return state.result;
  }, 55000);
  await writeFile(join(capture, "browser-metrics.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally {
  socket?.close();
  if (child.pid && child.exitCode === null) {
    const closed = once(child, "exit");
    child.kill();
    await Promise.race([closed, delay(1500)]);
  }
  server.close();
  await rm(profile, {recursive: true, force: true, maxRetries: 2});
}
