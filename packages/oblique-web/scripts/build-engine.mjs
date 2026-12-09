import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const cache = join(repo, ".cache", "obliq-toolchain");
const localCargo = join(cache, "cargo", "bin", "cargo");
const output = join(repo, "packages", "oblique-web", "src", "room", "generated");
const target = "wasm32-unknown-unknown";
const targetDir = join(repo, ".cache", "obliq-engine");
const usingLocalToolchain = existsSync(localCargo);
const env = { ...process.env };

if (usingLocalToolchain) {
  env.CARGO_HOME = join(cache, "cargo");
  env.RUSTUP_HOME = join(cache, "rustup");
  env.PATH = join(env.CARGO_HOME, "bin") + ":" + env.PATH;
}

const result = spawnSync(usingLocalToolchain ? localCargo : "cargo", [
  "build", "--locked", "--release", "--target", target, "--target-dir", targetDir,
], { cwd: join(repo, "packages", "oblique-engine"), env, stdio: "inherit" });

if (result.error?.code === "ENOENT") {
  console.error("Cargo is required. Install Rust 1.93.0 and the wasm32-unknown-unknown target.");
  process.exit(1);
}
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

mkdirSync(output, { recursive: true });
copyFileSync(join(targetDir, target, "release", "oblique_engine.wasm"), join(output, "oblique-engine.wasm"));
