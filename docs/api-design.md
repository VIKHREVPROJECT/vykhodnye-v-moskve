# API данных — дизайн (H2)

Дата: 08.12.2026. Статус: **проект**, до миграции на SQLite. Сейчас фронт
читает `public/places.json` (632 места). Порог перехода — [ADR-9](decisions.md).

## 1. Принципы

- Версия в пути: `/api/v1/...` (текущий API отзывов — без версии, переедет).
- JSON, UTF-8, `Cache-Control` + `ETag` на чтение.
- Ошибки: `{ "error": "текст", "code": "PLACE_NOT_FOUND" }` + HTTP-статус.
- Публичные GET — без токена; админ — заголовок `x-admin-token`.
- CORS не нужен: API за тем же доменом (nginx проксирует `/api/`).
- Лимиты: GET 100/мин на IP; POST отзыва 20/час; игры 10/день.

## 2. Эндпоинты

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/api/v1/meta` | категории, округа, счётчики |
| GET | `/api/v1/places` | список: `category`, `district`, `q`, `page`, `limit`, `sort` |
| GET | `/api/v1/places/:id` | карточка места |
| POST | `/api/v1/feedback` | отзыв (сейчас `POST /api/feedback`) |
| GET | `/api/v1/feedback/stats` | сводка отзывов (админ) |
| POST | `/api/v1/suggestions` | UGC «предложить место» |
| GET | `/api/v1/suggestions?status=pending` | очередь модерации (админ) |
| POST | `/api/v1/suggestions/:id/approve\|reject` | модерация (админ) |
| GET | `/api/v1/game/questions?mode=word` | вопросы квиза |
| POST | `/api/v1/game/score` | результат игры |
| GET | `/api/v1/game/leaderboard?period=week\|all&limit=50` | рейтинг |

## 3. Схемы

### Place

```json
{
  "id": "museum-tretyakovka",
  "name": "Третьяковская галерея",
  "category": "museum",
  "address": "Лаврушинский пер., 10",
  "lat": 55.7413613,
  "lon": 37.6202196,
  "description": "…",
  "price": 500,
  "durationMin": 120,
  "minAge": 0,
  "kidsFriendly": true,
  "indoor": true,
  "openingHours": "Вт-Вс 10:00–18:00",
  "website": "https://www.tretyakovgallery.ru",
  "photo": "/places/museum-tretyakovka.jpg",
  "photos": ["…"],
  "source": "mosdata"
}
```

### Пагинация

```json
{ "items": [], "total": 632, "page": 1, "limit": 24, "pages": 27 }
```

### Отзыв (POST)

```json
{ "age": 30, "usefulness": 8, "where": "computer", "useSimilar": true,
  "wouldUseApp": true, "bugs": "", "improvements": "еда рядом",
  "participate": true, "participateIn": ["features"], "contact": "" }
```

Ответ: `201 { "ok": true }`.

### Ошибки

`400 VALIDATION_ERROR`, `401 UNAUTHORIZED`, `404 NOT_FOUND`,
`413 PAYLOAD_TOO_LARGE`, `429 RATE_LIMITED`, `503 NOT_CONFIGURED`.

## 4. Кэширование

- `GET /places`: `ETag` по хэшу данных, `Cache-Control: public, max-age=300,
  stale-while-revalidate=86400`.
- `GET /meta`: `max-age=3600`.
- POST: `Cache-Control: no-store`.

## 5. Миграция с JSON

1. Схема SQLite: `places`, `feedback`, `suggestions`, `game_scores`.
2. Скрипт `scripts/migrate-sqlite.mjs`: импорт `data/places.json` + `data/feedback.json`.
3. API v1 читает SQLite; JSON остаётся бэкапом.
4. Фронт: `usePlaces` переключается на `/api/v1/places`, fallback — `/places.json`.
5. Две недели двойной записи отзывов, затем JSON только для выгрузок.

## 6. Чего не делаем

- GraphQL, WebSocket, real-time.
- Регистрацию и пароли: игрок — анонимный UUID из `localStorage`.
- Микросервисы: один Node-процесс + SQLite на VPS.
