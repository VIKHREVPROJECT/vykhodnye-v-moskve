# SQLite: схема, миграция и границы

Статус: **фундамент в ветке `feature/db`** (09.12). API пока читает/пишет JSON;
SQLite готов к следующему шагу — репозиториям и переключению API.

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

## Миграция

```bash
pnpm run db:migrate --dry-run   # во временной БД, ничего не пишет
pnpm run db:migrate             # data/app.db
pnpm run db:migrate --db=/tmp/app.db --data-dir=data
```

- Скрипт `scripts/db/migrate.mjs` идемпотентен: места/заявки — upsert, отзывы и
  результаты — проверка по натуральному ключу.
- Перед миграцией на VPS сделать бэкап JSON:

```bash
docker compose exec -T api cat /app/data/feedback.json > backup-feedback.json
# далее — data/app.db + sqlite3 .backup / VACUUM INTO
```

- Тест: `pnpm run test:db` (схема, импорт, повторный запуск, бэкап).

## Этапы

1. ✅ Схема + миграция + тесты (эта ветка).
2. ⏳ Репозитории (`server/db.mjs` → `getScores/addScore/...`), API на SQLite,
   JSON остаётся fallback на 2 недели.
3. ⏳ Рейтинг/UGC/отзывы на SQLite; раунды игры в `game_rounds`.
4. ⏳ JSON — только выгрузка/бэкап.

## Ограничения SQLite

- Один писатель: конкурентная запись сериализуется; для нашего объёма
  (единицы записей в час) это нормально.
- Один инстанс API: горизонтальное масштабирование — уже повод для Postgres.
- Бэкап — копия файла/WAL или `VACUUM INTO`; проверять восстановление.
- Node.js ≥ 24: `node:sqlite` без флага (в `server/Dockerfile` и CI обновлено).
