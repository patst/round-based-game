#!/usr/bin/env sh
# Starts the game on http://localhost:8080 and opens the browser. Needs Node.js 20+.
cd "$(dirname "$0")" || exit 1
exec node serve.mjs game --port "${PORT:-8080}" --open
