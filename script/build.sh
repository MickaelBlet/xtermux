#!/usr/bin/env bash
# Build and package the Xtermux extension into a .vsix.
set -euo pipefail

cd "$(dirname "$0")/.."

if [[ ! -d node_modules ]]; then
  npm ci || npm install
fi

rm -rf out
npm run compile
# README images stay relative (no repository URL): only docs/images/hero.png is packaged.
npx vsce package --allow-missing-repository --skip-license --no-rewrite-relative-links "$@"
