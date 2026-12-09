#!/usr/bin/env bash
set -euo pipefail
docs="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$docs/../../.." && pwd)"
shared="$root/_docs/obliq_magenta_spike/shared-rack"
stage="$root/.cache/obliq-telemetry-reset"
sdk="${OBLIQ_OPENDAW_SDK:-$root/.cache/relay-cubed}"
break_grit=0
case "${1:-}" in
  "") ;;
  --break-grit) break_grit=1; stage="$root/.cache/obliq-telemetry-break-grit" ;;
  *) printf 'Usage: %s [--break-grit]\n' "$0" >&2; exit 2 ;;
esac

mkdir -p "$stage"
[[ -L "$stage/node_modules" ]] || ln -s "$sdk/node_modules" "$stage/node_modules"
cp "$shared/"{verify.html,vite.config.mjs} "$stage/"
cp "$docs/score.ts" "$stage/rack.ts"
cp "$docs/render.ts" "$stage/verify.ts"
sed 's/"obliq-cubed-fischer-808.odb", "obliq-cubed-fischer-808.wav"/"reset.odb", "reset.wav", "reset-clean-guitar.wav", "reset-no-grit.wav"/' \
  "$shared/run-headless.mjs" > "$stage/run-headless.mjs"
cd "$stage"
VITE_OBLIQ_BREAK_GRIT="$break_grit" ./node_modules/.bin/vite build
