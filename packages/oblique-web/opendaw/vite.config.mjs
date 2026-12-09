import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const require = createRequire(import.meta.url);
const wasm = resolve(dirname(require.resolve("@opendaw/studio-core-wasm")), "wasm");
const here = dirname(fileURLToPath(import.meta.url));
const base = "/room/generated/glass-chamber/";

export default defineConfig({
  base,
  plugins: [{
    name: "openDAW engine assets",
    generateBundle() {
      for (const entry of readdirSync(wasm, {recursive: true, withFileTypes: true})) {
        if (!entry.isFile() || !entry.name.endsWith(".wasm")) continue;
        const path = resolve(entry.parentPath, entry.name);
        this.emitFile({type:"asset", fileName:"wasm/" + relative(wasm, path), source:readFileSync(path)});
      }
    },
  }],
  build: {
    outDir: resolve(here, "../src", "." + base),
    target: "esnext",
    rollupOptions: {
      input: resolve(here, "glass-chamber.ts"),
      preserveEntrySignatures: "strict",
      output: {entryFileNames: "rack.js"},
    },
  },
});
