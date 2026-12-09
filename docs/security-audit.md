# Аудит безопасности — 08.12.2026

Проверка перед деплоем игры/новых страниц. Объём — репозиторий, API отзывов,
Docker/nginx, GitHub-настройки.

## Итог

Исправлено 5 находок, критичных утечек не найдено. Персональные данные отзывов
больше не отдаются при отсутствии `ADMIN_TOKEN`.

## Что проверяли и что нашли

| Проверка | Результат |
|---|---|
| Секреты в Git (рабочее дерево и история) | чисто: `.env`, ключи, `Доступы-*` не попадают в Git; в истории шаблонов `sk-…`, `BEGIN … PRIVATE KEY`, `AKIA…` нет |
| `.gitignore` | `.env`, `.ssh-key/`, `MOSDATA - выгрузки/`, `Доступы-*`, `Правила-*` — исключены |
| `/api/feedback/stats` без `ADMIN_TOKEN` | **было: отдавал данные** → теперь **503** (fail-closed) |
| Неверный токен | 401 и раньше; сравнение переведено на `timingSafeEqual` |
| CORS | `Access-Control-Allow-Origin: *` позволял читать данные с любого сайта → убран (API ходит через тот же домен) |
| POST `/api/feedback` | не было лимита тела/полей → 16 КБ, белый список полей, обрезка строк, запрет произвольных ключей |
| Спам отзывами | добавлен лимит 20/час на IP (in-memory) |
| `pnpm audit --prod` | известных уязвимостей нет |
| CI workflow | добавлен `permissions: contents: read` (принцип минимальных прав) |
| nginx | HSTS, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` — есть; CSP не ставим (нужны Яндекс.Карты/Метрика) |

## Проверки после правок

```bash
node scripts/data/sync-data.mjs && pnpm run build      # сборка + prerender
PORT=3999 DATA_DIR=/tmp/fb ADMIN_TOKEN=test node server/index.mjs
curl -i http://127.0.0.1:3999/api/feedback/stats             # 401
curl -i -H 'x-admin-token: test' .../api/feedback/stats      # 200
curl -i -X POST .../api/feedback -d '{oops'                  # 400
# 21-й POST подряд → 429; тело >16 КБ → 413
# без ADMIN_TOKEN → 503
```

## Рекомендации (в настройках GitHub, вне репозитория)

- Включить **Secret scanning** и **Dependabot alerts** (Settings → Code security).
- Включить 2FA у владельца и ограничить доступ к репозиторию.
- Ротировать `ADMIN_TOKEN` после пилота; ключ Яндекс.Карт ограничить доменами
  (уже в `.env.example`).
- Бэкап docker-volume `feedback_data` (сейчас бэкапов нет — см. limitations.md).
- Uptime-мониторинг (например, UptimeRobot) и Sentry для ошибок.
- CSP — отдельной задачей: нужен allowlist для Яндекс.Карт и Метрики.
