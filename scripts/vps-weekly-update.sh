#!/usr/bin/env bash
# Недельное обновление прода на VPS: git pull + пересборка + проверка.
# Ставится в cron (см. docs/deploy-vps.md), запускается и вручную.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/vykhodnye-v-moskve}"
LOG_DIR="$APP_DIR/data/logs"
LOG="$LOG_DIR/weekly-update.log"

mkdir -p "$LOG_DIR"
cd "$APP_DIR"

{
  echo "=== $(date -Is) weekly update ==="
  git pull --ff-only
  echo "HEAD: $(git rev-parse --short HEAD) $(git log -1 --format=%s)"
  docker compose up -d --build
  echo "--- health"
  curl -fsS -o /dev/null -w "https %{http_code}\n" https://weekendmos.ru/
  curl -s -o /dev/null -w "api-stats %{http_code}\n" https://weekendmos.ru/api/feedback/stats
  echo "=== done $(date -Is) ==="
} >> "$LOG" 2>&1

# Не даём логу расти бесконечно: оставляем последние ~2000 строк.
if [ "$(wc -c < "$LOG")" -gt 2097152 ]; then
  tail -n 2000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
fi
