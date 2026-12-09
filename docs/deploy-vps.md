# Деплой на VPS через Docker

## Что уже готово

- `Dockerfile` — multi-stage: сборка (Node/pnpm) → раздача (nginx).
- `docker/nginx.conf` — SPA-fallback + gzip + кэш фото.
- `docker-compose.yml` — сервисы `web` (nginx) + `caddy` (HTTPS).
- `docker/Caddyfile` — автоматический TLS для домена.

## Требования

- VPS (Ubuntu 22+/24), открытые порты **80** и **443**.
- Домен, A-запись которого указывает на IP VPS.
- Установленный Docker + Compose plugin.

## Шаги

1. **Установить Docker** на сервере:
   ```bash
   curl -fsSL https://get.docker.com | sh
   ```

2. **Клонировать репозиторий**:
   ```bash
   git clone https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve.git
   cd vykhodnye-v-moskve
   ```

3. **Создать `.env`** в корне (не коммитится):
   ```env
   DOMAIN=your-domain.ru
   VITE_YANDEX_MAPS_API_KEY=ваш_ключ
   ```

4. **Поднять**:
   ```bash
   docker compose up -d --build
   ```

5. **DNS**: A-запись `your-domain.ru` → IP VPS. Caddy сам выпустит сертификат.

6. Открыть `https://your-domain.ru`.

## Недельное обновление базы

GitHub Actions обновляет репозиторий каждый понедельник в 03:00 UTC. На VPS
cron подтягивает изменения и пересобирает контейнеры:

```bash
# 1. скрипт лежит в репозитории
chmod +x /opt/vykhodnye-v-moskve/scripts/ops/vps-weekly-update.sh

# 2. cron: понедельник, 04:10 UTC (07:10 МСК) — после GitHub Actions
(crontab -l 2>/dev/null; echo '10 4 * * 1 flock -n /tmp/vykhodnye-weekly.lock /opt/vykhodnye-v-moskve/scripts/ops/vps-weekly-update.sh') | crontab -

# 3. проверить
crontab -l
tail -f /opt/vykhodnye-v-moskve/data/logs/weekly-update.log
```

Скрипт делает `git pull --ff-only`, `docker compose up -d --build`, проверяет
`https://weekendmos.ru/` и `/api/feedback/stats` (должен быть 401) и пишет лог
в `data/logs/weekly-update.log` (ротация — последние ~2000 строк).

## Полезные команды

```bash
docker compose logs -f      # логи
docker compose ps           # статус
docker compose down         # остановить
docker compose up -d --build # пересобрать и обновить
```

## Проверка

- `https://your-domain.ru` открывается.
- `/plan` и `/places` работают (SPA-fallback).
- Фото `/places/museum-tretyakovka.jpg` отдаются.

## Если SSH отвечает `Connection refused`

Это fail2ban: после нескольких неверных паролей порт 22 временно закрывается
для IP. Подождите 10–60 минут и повторите (банится только ваш IP, сайт и
HTTPS работают). Если есть консоль reg.ru — разбаньте вручную:

```bash
fail2ban-client set sshd unbanip <ваш-IP>
```

## Требования к месту

Docker-сборка (node + pnpm + vite + prerender) требует ~1–2 ГБ свободно.
Проверяйте `df -h /` — на VPS с 19 ГБ свободно должно быть не меньше 3 ГБ.
