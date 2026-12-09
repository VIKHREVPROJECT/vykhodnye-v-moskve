# SQLite: схема, миграция и границы

Статус: **SQLite на проде с 09.12** (`feature/db` слит в `main`): рейтинг,
раунды, UGC и отзывы пишутся в БД. JSON остаётся для импорта и выгрузок.
Перед деплоем сделан бэкап volume; после — `VACUUM INTO` (app.db.backup-2026-12-09).

## Решение

- **SQLite, встроенный `node:sqlite`** (Node.js ≥ 24), без отдельного сервера.
- Файл БД: `data/app.db` (Docker volume `feedback_data`), в Git не коммитится.
- `PRAGMA journal_mode=WAL`, `busy_timeout=5000`, `foreign_keys=ON`.
- Postgres отложен: см. [ADR-10](decisions.md) и [limitations.md](limitations.md).

## Схема (v1)

| Таблица | Что хранит |
|---|---|
| `places` | каталог мест (импорт `places.json`), JSON-поля `photos` |
| `game_scores` | рейтинг игры: mode, player, score, correct/total, created_at |
| `game_rounds` | одноразовые токены раундов (вместо памяти процесса) |
| `suggestions` | UGC-заявки: поля формы, consent, статус, причина, `merged_place_id` |
| `feedback` | отзывы: возраст, полезность, контакты, `participate_in` JSON |
| `schema_meta` | версия схемы |

Индексы: `places(category)`, `game_scores(mode, created_at)`,
`suggestions(status, created_at)`, `feedback(created_at)`.

## Миграция и деплой

```bash
pnpm run db:migrate --dry-run   # во временной БД, ничего не пишет
pnpm run db:migrate             # data/app.db
pnpm run db:migrate --db=/tmp/app.db --data-dir=data
```

- При старте API (`initStorage`) пустая БД автоматически импортирует
  `places.json`, `suggestions.json`, `scores.json`, `feedback.json`.
- Скрипт идемпотентен: места/заявки — upsert, отзывы и результаты — проверка
  по натуральному ключу.
- **Перед деплоем** сделать бэкап volume и JSON:

```bash
docker compose exec -T api cat /app/data/feedback.json > backup-feedback.json
docker run --rm -v feedback_data:/data -v "$PWD:/backup" alpine   tar czf /backup/feedback-volume.tgz -C /data .
```

- Тесты: `pnpm run test:db` (схема/миграция/бэкап) и
  `pnpm run test:storage` (репозитории).

## Этапы

1. ✅ Схема + миграция + тесты (эта ветка).
2. ✅ Репозитории (`server/storage.mjs`), API читает/пишет SQLite; при первом
   старте пустая БД импортируется из JSON (`server/migrate.mjs`).
3. ✅ Рейтинг, UGC, отзывы и раунды игры — в БД; раунды переживают рестарт API.
4. ⏳ JSON — только импорт/выгрузка; после деплоя — бэкап и проверка восстановления.

## Ограничения SQLite

- Один писатель: конкурентная запись сериализуется; для нашего объёма
  (единицы записей в час) это нормально.
- Один инстанс API: горизонтальное масштабирование — уже повод для Postgres.
- Бэкап — копия файла/WAL или `VACUUM INTO`; проверять восстановление.
- Node.js ≥ 24: `node:sqlite` без флага (в `server/Dockerfile` и CI обновлено).
