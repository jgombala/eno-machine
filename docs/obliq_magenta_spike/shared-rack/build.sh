#!/usr/bin/env bash
set -euo pipefail

docs="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$docs/../../.." && pwd)"
sdk="${OBLIQ_OPENDAW_SDK:-$root/.cache/relay-cubed}"
stage="$root/.cache/obliq-stock-rack"

mkdir -p "$stage"
[[ -L "$stage/node_modules" ]] || ln -s "$sdk/node_modules" "$stage/node_modules"
cp "$docs/"{rack.ts,verify.ts,verify.html,vite.config.mjs} "$stage/"
python3 "$docs/prepare-samples.py" "$stage/public/fischer"
cp "$stage/public/fischer/manifest.json" "$docs/rack-manifest.json"
cd "$stage"
./node_modules/.bin/vite build
