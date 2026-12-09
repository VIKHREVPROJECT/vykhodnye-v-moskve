# UGC и БД: приём мест от пользователей

Цель: люди **сами присылают места**, мы их модерируем и добавляем в общую базу.
Это же решает вопрос с БД: JSON не годится для приёма заявок и рейтинга.

## Статус реализации (08.12.2026)

Готово (без SQLite, JSON-хранилище в docker volume):

- форма `/add` — название, категория, адрес, сайт, часы, описание, ссылка
  на фото (с подтверждением прав), контакт; `/suggest` → 301 `/add`;
- API: `POST /api/suggestions` (валидация, 5 заявок/час, тело ≤16 КБ),
  `GET /api/suggestions?status=pending` (админ), `POST /api/suggestions/:id/approve|reject`;
- страница модерации `/admin/submissions` (под `ADMIN_TOKEN`, `noindex`);
- заявки — `data/suggestions.json` в volume `feedback_data`.

### Слияние одобренных заявок

Заявки уже в SQLite (`data/app.db`); старый JSON-экспорт поддерживается как fallback.

1. Проверить и слить (dry-run → apply):
   ```bash
   node scripts/data/merge-suggestions.mjs --db=data/app.db
   node scripts/data/merge-suggestions.mjs --db=data/app.db --apply
   ```
2. Скрипт добавляет места в `data/places.json` и синхронизирует `places` в SQLite,
   проставляет `merged_place_id` у заявки.
3. `node scripts/data/validate-data.mjs && pnpm run build` и деплой.

Скрипт берёт координаты из заявки, если они есть (иначе геокодирует адрес через
Nominatim, 1 запрос/сек), переносит часы/описание и фото (только при
подтверждённых правах), отсекает дубли по названию и координатам (≤150 м),
ставит `source: "ugc"` и `suggestionId` — повторный запуск не добавит место
дважды. Фото пока подключается ссылкой; перенос в `public/places` — задача
«Картинки: лицензии и хранение». Файл `data/suggestions-export.json`
содержит контакты и в Git не коммитится (`.gitignore`).

Осталось: фото для UGC (лицензии/согласие) и SQLite (ADR-9) — когда заявок
станет много.

## Зачем БД уже сейчас

| Потребность | Почему JSON не подходит |
|-------------|--------------------------|
| Заявки от пользователей (`pending`) | нужны уникальные id, статусы, время, модерация |
| Модерация | выборка «ожидающие», история решений |
| Рейтинг игры | топы, недельные срезы, защита от накрутки |
| Общая база | добавление одобренных мест без пересборки JSON |
| Конкурентная запись | заявки + парсер одновременно |

Вывод: **SQLite + API** — минимальный шаг (H2), не дожидаясь 1000 мест.

## Схема (SQLite)

```sql
CREATE TABLE places (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  address TEXT,
  district TEXT,
  lat REAL, lon REAL,
  description TEXT,
  photo TEXT,
  status TEXT DEFAULT 'published',   -- published | hidden
  source TEXT,                       -- osm | wiki | codex | mosdata | ugc
  created_at TEXT
);

CREATE TABLE submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT,
  address TEXT,
  description TEXT,
  photo_url TEXT,
  contact TEXT,
  status TEXT DEFAULT 'pending',     -- pending | approved | rejected
  created_at TEXT,
  reviewed_at TEXT,
  place_id TEXT                      -- если одобрено
);

CREATE TABLE scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname TEXT,
  mode TEXT,
  score INTEGER,
  created_at TEXT
);
```

## API (расширяем `server/index.mjs`)

| Метод | Путь | Доступ | Что |
|-------|------|--------|-----|
| POST | `/api/submissions` | публично | принять заявку на место |
| GET | `/api/admin/submissions` | admin token | список заявок (pending) |
| POST | `/api/admin/submissions/:id/approve` | admin | одобрить → в `places` |
| POST | `/api/admin/submissions/:id/reject` | admin | отклонить |
| GET | `/api/leaderboard` | публично | топ рейтинга |
| POST | `/api/score` | публично | добавить результат игры |
| GET | `/api/places` | публично | места из БД (H2) |

## Фронт

- **Форма «Предложить место»** (`/suggest`): название, категория, адрес,
  описание, фото (ссылка), контакт. Honeypot + лимит.
- **Страница модерации** (`/admin/submissions`, защищена паролем): список заявок,
  «Одобрить / Отклонить», комментарий.
- Одобренное место появляется в базе и в плане дня.

## Порядок внедрения

1. **Схема + миграция** JSON → SQLite (данные 632 места).
2. **API submissions** (POST + admin approve/reject).
3. **Форма `/suggest`**.
4. **Модерация** (страница под паролем).
5. **Рейтинг игры** на той же БД.
6. **`/api/places`** — фронт переходит на API (этап H2).

## Безопасность

- Модерация — под `ADMIN_TOKEN` (как `/report`).
- Заявки — лимит, honeypot, проверка полей.
- Фото — только ссылка/загрузка с проверкой типа и размера.
- Персональные данные (контакт) — политика конфиденциальности.

## Критерий готовности

- Пользователь может предложить место.
- Админ видит заявку и одобряет/отклоняет.
- Одобренное место появляется в базе.
- Рейтинг игры работает.
