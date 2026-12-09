import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const source = join(root, "packages/oblique-engine/vendor/open303");
const output = join(root, "packages/oblique-web/src/room/generated");
const platform = { darwin: "macos", linux: "linux" }[process.platform];
const arch = { arm64: "arm64", x64: "x86_64" }[process.arch];
const sdk = process.env.WASI_SDK_PATH || join(root, ".cache/open303-wasm", `wasi-sdk-29.0-${arch}-${platform}`);
const compiler = join(sdk, "bin/clang++");
const dsp = join(source, "dsp");
const runtimeLicenses = join(source, "runtime-licenses");
const paths = readdirSync(dsp).filter((name) => name.endsWith(".cpp")).sort().map((name) => join(dsp, name));
const api = ["init", "parameters", "note", "trigger", "release", "sample"];
const unsupportedServices = ["fd_close", "fd_seek", "fd_write", "random_get"];

mkdirSync(output, { recursive: true });
const wasm = join(output, "open303.wasm");
const temporary = `${wasm}.${process.pid}.tmp`;
try {
  const result = spawnSync(compiler, [
    "-std=c++14", "-O3", "-flto", "-fno-exceptions", "-fno-rtti", "-fno-threadsafe-statics",
    "-include", "climits", "-nostartfiles", "-Wl,--no-entry", "-Wl,--strip-all",
    ...api.map((name) => `-Wl,--export=open303_${name}`),
    ...unsupportedServices.map((name) => `-Wl,--wrap=__wasi_${name}`),
    join(source, "wasm.cpp"), ...paths, "-o", temporary,
  ], { stdio: "inherit" });

  if (result.error?.code === "ENOENT") {
    throw new Error("Install WASI SDK 29.0 and set WASI_SDK_PATH to its directory to build Open303.");
  }
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Open303 compiler failed with ${result.signal ?? result.status}`);

  const module = new WebAssembly.Module(readFileSync(temporary));
  const imports = WebAssembly.Module.imports(module);
  if (imports.length > 0) throw new Error(`Open303 has unexpected imports: ${JSON.stringify(imports)}`);

  const licensePaths = [join(source, "NOTICE.txt"), join(source, "LICENSE.txt"),
    ...readdirSync(runtimeLicenses).sort().map((name) => join(runtimeLicenses, name)),
  ];
  const notice = licensePaths.map((path) => readFileSync(path, "utf8").trim()).join("\n\n");
  writeFileSync(join(output, "open303-LICENSE.txt"), `${notice}\n`);
  renameSync(temporary, wasm);
} finally {
  rmSync(temporary, { force: true });
}
