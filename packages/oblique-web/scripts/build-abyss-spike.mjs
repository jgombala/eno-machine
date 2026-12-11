// Builds src/spikes/abyss/index.html: Abyssal Garden's scene (vendored, MIT) with its camera driving Drift's world bed.
// One self-contained file, like upstream: open it in desktop Chrome or Edge (WebGPU), press Dive in, swim.
// N (or the HUD button) switches the bed to the next world recipe over the same camera.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const web = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (...p) => readFileSync(path.join(web, ...p), "utf8");
const vendor = (f) => read("vendor", "abyssal-garden", f);

// upstream order (source/build.mjs), with audio.js swapped for the bridge
const scene = ["quality.js", "math.js", "shaders.js", "world.js", "main.js"].map((f) => vendor(path.join("src", f)))
  .concat(read("src", "spikes", "abyss", "bridge.js")).join("\n");
const wrap = (body) => `(async()=>{${body}\n})().catch(e=>{console.error(e);document.body.className='l e';document.getElementById('s').textContent=(e.cause?'':'Failed to start: ')+e.message});`;

// the worklet runs as one classic module from a Blob: inline the bed's ES modules, dropping import/export keywords
const strip = (s) => s.replace(/^import [^;]+;\n/gm, "").replace(/^export /gm, "");
const worklet = ["world-bed.js", "recipes.js", "world-bed-worklet.js"].map((f) => strip(read("src", "room", "world-bed", f))).join("\n");
const { RECIPES } = await import(path.join(web, "src", "room", "world-bed", "recipes.js"));
const names = Object.entries(RECIPES).map(([id, r]) => [id, r.name]);
const bedCode = ["world-bed.js", "recipes.js"].map((f) => strip(read("src", "room", "world-bed", f))).join("\n");
const host = bedCode + `\nconst WORKLET_SOURCE = ${JSON.stringify(worklet)};\nconst RECIPE_NAMES = ${JSON.stringify(names)};\n` + read("src", "spikes", "abyss", "host.js");

// HUD styled per DESIGN.md: a quiet vessel panel in a corner, Plex Mono readouts, lime only for live energy
const hud = `
<div id=obliq-bed>
  <span class=t>World bed</span><b data-name>${names[0][1]}</b>
  <label>Depth<i data-depth></i></label><label>Speed<i data-speed></i></label>
  <button type=button title="Next world recipe (N)">Next world · N</button>
</div>
<style>
#obliq-bed{position:fixed;right:16px;bottom:16px;z-index:9;display:grid;gap:8px;min-width:200px;padding:12px 16px;border-radius:12px;
  background:rgba(11,13,14,.62);border:1px solid rgba(201,208,207,.14);backdrop-filter:blur(8px);color:#ECE8DE;
  font:12px/1.3 "IBM Plex Mono",ui-monospace,monospace}
#obliq-bed .t{color:#C9D0CF;text-transform:uppercase;letter-spacing:.08em;font-size:12px}
#obliq-bed b{font:500 16px Geist,system-ui,sans-serif}
#obliq-bed label{display:grid;grid-template-columns:48px 1fr;align-items:center;gap:8px;color:#C9D0CF}
#obliq-bed i{--v:0;height:4px;border-radius:9999px;background:linear-gradient(90deg,#84C7FF calc(var(--v)*100%),#23292F 0)}
#obliq-bed label+label i{background:linear-gradient(90deg,#C7FF45 calc(var(--v)*100%),#23292F 0)}
#obliq-bed button{all:unset;cursor:pointer;justify-self:start;padding:4px 12px;border-radius:9999px;border:1px solid #23292F;color:#ECE8DE}
#obliq-bed button:hover{border-color:#C7FF45}
</style>
<!-- Scene: Abyssal Garden, MIT (c) 2026 Maksymilian Dendura, https://github.com/Noniv/abyssal-garden -->
<script type=module>${host}</script>
`;

const html = vendor("template.html")
  .replace("/*SCRIPT*/", () => wrap(scene))
  .replace("</body>", () => hud + "</body>")
  .replace(/<title>[^<]*<\/title>/, `<title>Obliq · Abyss world bed spike</title>
<meta name="claude:search" content="A procedural underwater world you swim through in the browser with WebGPU, with an ambient soundscape that follows your depth and speed. Press N to hear the same swim scored as a desert, a neon city or a broken-gravity planet. A sound design spike for generative music rooms.">`);
const out = path.join(web, "src", "spikes", "abyss", "index.html");
writeFileSync(out, html);
console.log(`${path.relative(web, out)}: ${(html.length / 1024).toFixed(1)} kB`);
