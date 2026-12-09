#!/usr/bin/env bash
set -euo pipefail
docs="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$docs/../../../.." && pwd)"
shared="$root/_docs/obliq_magenta_spike/shared-rack"
stage="$root/.cache/obliq-clip-one"
sdk="${OBLIQ_OPENDAW_SDK:-$root/.cache/relay-cubed}"
mkdir -p "$stage/public/fischer"
[[ -L "$stage/node_modules" ]] || ln -s "$sdk/node_modules" "$stage/node_modules"
cp "$shared/"{rack.ts,vite.config.mjs,verify.html} "$stage/"
cp "$docs/clip-one.ts" "$stage/verify.ts"
cp "$root/.cache/obliq-mir/relay-open303-dry.wav" "$stage/public/input.wav"
python3 "$shared/prepare-samples.py" "$stage/public/fischer"
sed 's/"obliq-cubed-fischer-808.odb", "obliq-cubed-fischer-808.wav"/"clip-one-raw.wav", "clip-one-kick.wav", "turnaround-20000.wav", "turnaround-1100.wav", "turnaround-1700.wav", "turnaround-2500.wav", "turnaround-3300.wav", "turnaround-4100.wav", "turnaround-5000.wav"/' "$shared/run-headless.mjs" > "$stage/run-headless.mjs"
cd "$stage"
./node_modules/.bin/vite build
