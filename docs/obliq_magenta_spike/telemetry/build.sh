#!/usr/bin/env bash
set -euo pipefail
docs="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$docs/../../.." && pwd)"
shared="$root/_docs/obliq_magenta_spike/shared-rack"
stage="${OBLIQ_TELEMETRY_STAGE:-$root/.cache/obliq-telemetry}"
sdk="${OBLIQ_OPENDAW_SDK:-$root/.cache/relay-cubed}"
mkdir -p "$stage/public/fischer"
[[ -L "$stage/node_modules" ]] || ln -s "$sdk/node_modules" "$stage/node_modules"
cp "$shared/"{rack.ts,vite.config.mjs,verify.html} "$stage/"
cp "$docs/render.ts" "$stage/verify.ts"
python3 "$shared/prepare-samples.py" "$stage/public/fischer"
sed 's/"obliq-cubed-fischer-808.odb", "obliq-cubed-fischer-808.wav"/"draft.wav", "measured.wav", "dark.wav", "motion.wav", "balanced.wav", "rounded.wav", "asymmetric.wav", "fold.wav", "crunch.wav", "crunch-bypass.wav", "openrb.wav", "openrb-bypass.wav", "resonant-openrb.wav", "resonant-openrb-bypass.wav", "shared-openrb.wav", "shared-openrb-bypass.wav", "shared-echo.wav", "shared-echo-bypass.wav", "acid-drive.wav", "acid-drive-bypass.wav", "break-focus.wav", "break-focus-bypass.wav", "break-pause.wav", "break-pause-bypass.wav", "room-voices.wav", "room-voices-bypass.wav"/' "$shared/run-headless.mjs" > "$stage/run-headless.mjs"
cd "$stage"
./node_modules/.bin/vite build
