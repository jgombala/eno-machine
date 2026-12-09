import { readdirSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { defineConfig } from "vite";

const wasmFiles = resolve("node_modules/@opendaw/studio-core-wasm/dist/wasm");
export default defineConfig({
  base: "/room/generated/opendaw/",
  plugins: [{
    name: "openDAW-wasm",
    generateBundle() {
      for (const entry of readdirSync(wasmFiles, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith(".wasm")) continue;
        const filename = resolve(entry.parentPath, entry.name);
        this.emitFile({
          type: "asset",
          fileName: "wasm/" + relative(wasmFiles, filename),
          source: readFileSync(filename)
        });
      }
    }
  }],
  build: {
    target: "esnext",
    rollupOptions: {
      input: { rack: resolve("rack.ts"), verify: resolve("verify.html") },
      preserveEntrySignatures: "strict",
      output: { entryFileNames: (chunk) => chunk.name === "rack" ? "rack.js" : "assets/[name]-[hash].js" }
    }
  }
});
