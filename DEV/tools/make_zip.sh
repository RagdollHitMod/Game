#!/bin/sh
# Make the multi-file zip (game + editor + assets + DEV folder).   sh DEV/tools/make_zip.sh [output.zip]
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; NAME="$(basename "$ROOT")"
OUT="${1:-$ROOT/../$NAME.zip}"
cd "$ROOT/.." && rm -f "$OUT" && zip -qr "$OUT" "$NAME" -x "*/node_modules/*" "*/.DS_Store" && echo "wrote $OUT"
