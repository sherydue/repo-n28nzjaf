#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="/home/ubuntu/repos/tg-arena"
OUTPUT="/home/ubuntu/tg-arena-deploy.tar.gz"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

rm -f "$OUTPUT"

mkdir -p "$TMP_DIR/package"
cp "$ROOT_DIR/README.md" "$TMP_DIR/package/"

mkdir -p "$TMP_DIR/package/server"
cp "$ROOT_DIR/server/package.json" "$TMP_DIR/package/server/"
cp "$ROOT_DIR/server/package-lock.json" "$TMP_DIR/package/server/"
cp -R "$ROOT_DIR/server/src" "$TMP_DIR/package/server/"

mkdir -p "$TMP_DIR/package/web"
cp -R "$ROOT_DIR/web/dist" "$TMP_DIR/package/web/"

chmod -R u+rwX,go+rX "$TMP_DIR/package"

tar -C "$TMP_DIR/package" -czf "$OUTPUT" \
  README.md \
  server/package.json \
  server/package-lock.json \
  server/src \
  web/dist

printf 'Created: %s\n' "$OUTPUT"
stat -c 'Size: %s bytes' "$OUTPUT"
printf 'Top-level entries:\n'
tar -tzf "$OUTPUT" | awk -F/ 'NF{print $1}' | sort -u
