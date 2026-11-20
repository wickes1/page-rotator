#!/usr/bin/env bash
# Build the Chrome Web Store upload zip from the runtime files only.
# Dev docs, store art, ISA, and local notes are intentionally excluded.
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION=$(grep -m1 '"version"' manifest.json | sed -E 's/.*"version"[^"]*"([^"]+)".*/\1/')
OUT="dist/page-rotator-v${VERSION}.zip"

FILES=(
  manifest.json
  background.js
  body-shim.js
  content.js
  content.css
  popup.html
  popup.js
  popup.css
  icons/icon16.png
  icons/icon32.png
  icons/icon48.png
  icons/icon128.png
)

# zip only warns about a name it cannot find and still exits 0, so check first.
for f in "${FILES[@]}"; do
  if [[ ! -f "$f" ]]; then
    echo "error: $f is missing" >&2
    exit 1
  fi
done

mkdir -p dist
rm -f "$OUT"

zip -X "$OUT" "${FILES[@]}" > /dev/null

# The list above is maintained by hand. A file that manifest.json or popup.html
# points at but that never made it into the list would pass the store's upload
# and then fail at runtime, so check every reference against the zip.
REFS=$(
  {
    grep -oE '"[^"]+\.(js|css|html|png|svg|json)"' manifest.json | tr -d '"' || true
    grep -oE '(src|href)="[^"]+"' popup.html | sed -E 's/^[a-z]+="([^"]+)"$/\1/' || true
  } | sort -u
)
LISTING=$(unzip -Z1 "$OUT")
MISSING=0
for ref in $REFS; do
  if ! grep -qxF "$ref" <<< "$LISTING"; then
    echo "error: $ref is referenced by manifest.json or popup.html but is not in the zip" >&2
    MISSING=1
  fi
done
if [[ $MISSING -ne 0 ]]; then
  rm -f "$OUT"
  exit 1
fi

echo "Built $OUT"
unzip -l "$OUT"
