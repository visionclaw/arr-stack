#!/usr/bin/env bash
# Builds the frontend (if dist missing or BUILD=1) and runs the Arr Stack PWA server on 127.0.0.1:5275.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -d dist ] || [ "${BUILD:-0}" = "1" ]; then
  npm run build || echo "==> Build failed; serving previous dist/ if available." >&2
fi
exec node server/index.mjs --host "${HOST:-127.0.0.1}" --port "${PORT:-5275}"
