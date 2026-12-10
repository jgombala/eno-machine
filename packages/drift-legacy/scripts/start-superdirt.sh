#!/usr/bin/env bash
set -euo pipefail

if ! command -v sclang >/dev/null 2>&1; then
  echo "sclang not found. Install SuperCollider and retry."
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

if [ -f "${ROOT_DIR}/.env" ]; then
  set -a
  . "${ROOT_DIR}/.env"
  set +a
fi

OSC_PORT="${DIRT_OSC_PORT:-57120}"
CONTROL_PORT="${DIRT_CONTROL_PORT:-57130}"
SAMPLE_PATHS="${DIRT_SAMPLE_PATHS:-}"

sclang "${SCRIPT_DIR}/superdirt_headless.scd" -- "${OSC_PORT}" "${CONTROL_PORT}" "${SAMPLE_PATHS}"
