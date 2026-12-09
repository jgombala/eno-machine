#!/usr/bin/env bash
set -euo pipefail

SUPERDIRT_PID=""
DRIFT_PID=""

cleanup() {
  if [[ -n "${DRIFT_PID}" ]] && kill -0 "${DRIFT_PID}" 2>/dev/null; then
    kill "${DRIFT_PID}" 2>/dev/null || true
  fi
  if [[ -n "${SUPERDIRT_PID}" ]] && kill -0 "${SUPERDIRT_PID}" 2>/dev/null; then
    kill "${SUPERDIRT_PID}" 2>/dev/null || true
  fi
}

trap cleanup EXIT SIGINT SIGTERM

echo "[runtime] starting headless SuperDirt"
bash scripts/start-superdirt.sh &
SUPERDIRT_PID=$!

echo "[runtime] starting Drift API"
node dist/index.js &
DRIFT_PID=$!

set +e
wait -n "${SUPERDIRT_PID}" "${DRIFT_PID}"
STATUS=$?
set -e

cleanup
wait || true
exit "${STATUS}"
