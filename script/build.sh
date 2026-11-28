#!/usr/bin/env bash
# Build and package the Xtermux extension into a .vsix.
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -d node_modules ]]; then
  npm ci || npm install
fi

rm -rf out
# vscode:prepublish compiles; README links are rewritten to GitHub (main).
npm run deliver -- "$@"
