#!/usr/bin/env bash
# Настройка VPS (Ubuntu) для «Выходные в Москве».
# Запускать от root или через sudo.
set -euo pipefail

REPO_URL="https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve.git"
APP_DIR="/opt/vykhodnye-v-moskve"

echo "==> Обновление системы"
apt-get update -y

echo "==> Swap 2 ГБ (на 1 ГБ RAM сборка может падать)"
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo "swap включён"
else
  echo "swap уже есть"
fi

echo "==> Docker"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi

echo "==> Git"
apt-get install -y git

echo "==> Firewall (22/80/443)"
if command -v ufw >/dev/null 2>&1; then
  ufw allow 22/tcp || true
  ufw allow 80/tcp || true
  ufw allow 443/tcp || true
  ufw --force enable || true
fi

echo "==> Клонирование репозитория"
mkdir -p /opt
if [ ! -d "$APP_DIR" ]; then
  git clone "$REPO_URL" "$APP_DIR"
fi
cd "$APP_DIR"

if [ ! -f .env ]; then
  cat > .env <<'ENVEOF'
# Домен для HTTPS. Пусто = доступ по IP (http://IP).
DOMAIN=
VITE_YANDEX_MAPS_API_KEY=738b26c3-55c0-4a10-ada1-d2a8e0413b5f
ENVEOF
  echo "Создан $APP_DIR/.env — задайте свой DOMAIN!"
fi

echo "==> Сборка и запуск"
docker compose up -d --build

echo
echo "Готово. Дальше:"
echo "1) Отредактируйте $APP_DIR/.env (DOMAIN) и пересоберите:"
echo "   cd $APP_DIR && docker compose up -d --build"
echo "2) Направьте A-запись домена на IP этого сервера"
echo "3) Откройте https://ваш-домен"
echo "4) Проверка: cd $APP_DIR && docker compose ps"
