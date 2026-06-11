#!/usr/bin/env bash
# Build the Chrome Web Store upload zip from the runtime files only.
# Dev docs, store art, ISA, and local notes are intentionally excluded.
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=$(grep -m1 '"version"' manifest.json | sed -E 's/.*"version"[^"]*"([^"]+)".*/\1/')
OUT="dist/page-rotator-v${VERSION}.zip"

mkdir -p dist
rm -f "$OUT"

zip -r -X "$OUT" \
  manifest.json \
  background.js \
  content.js \
  content.css \
  popup.html \
  popup.js \
  popup.css \
  icons/icon16.png \
  icons/icon32.png \
  icons/icon48.png \
  icons/icon128.png \
  > /dev/null

echo "Built $OUT"
unzip -l "$OUT"
