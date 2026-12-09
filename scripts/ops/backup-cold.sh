#!/usr/bin/env bash
# Холодный бэкап проекта в локальную папку (не публикуется).
# Запуск: scripts/ops/backup-cold.sh [папка]
# По умолчанию: ~/Desktop/backups-vykhodnye/<дата>/
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TARGET="${1:-$HOME/Desktop/backups-vykhodnye/$(date +%F)}"
NAME="$(basename "$REPO_DIR" | tr -d ' ')"
mkdir -p "$TARGET"

echo "→ $TARGET"
tar czf "$TARGET/repo-$NAME.tar.gz" \
  --exclude='node_modules' \
  --exclude='dist' \
  --exclude='dist-ssr' \
  --exclude='.agents' \
  --exclude='MOSDATA - выгрузки' \
  -C "$(dirname "$REPO_DIR")" "$(basename "$REPO_DIR")"
cp "$REPO_DIR/data/places.json" "$TARGET/places.json"
(cd "$TARGET" && sha256sum ./*.tar.gz ./places.json > checksums.txt 2>/dev/null || shasum -a 256 ./*.tar.gz ./places.json > checksums.txt)
ls -lh "$TARGET"
