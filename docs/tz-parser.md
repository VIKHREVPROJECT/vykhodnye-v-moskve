# ТЗ: Парсер данных для курируемой базы мест

## 1. Общие сведения

| Параметр | Значение |
|----------|----------|
| Проект | «Выходные в Москве» (учебный) |
| Документ | Техническое задание на парсер данных |
| Версия | 0.2 |
| Связанные документы | [concept-personal-route.md](concept-personal-route.md), [integration-functions.md](integration-functions.md), [data-scaling-plan.md](data-scaling-plan.md), [report-template.md](report-template.md) |

## 2. Цель

Наполнить курируемую базу проверенными местами Москвы, чтобы сервис мог
строить персональный план дня с фото, описанием, ценой, длительностью
и возрастными ограничениями.

## 3. Объём работ

- **Демо-пилот:** 10 музеев в **ЦАО** (Центральный округ).
- **Охват на старте:** только **ЦАО** — для всех категорий.
- **Цель масштабирования:** 6 категорий, до **10 000 мест**
  (архитектура — см. [data-scaling-plan.md](data-scaling-plan.md)).
- **Первый запуск:** только бесплатные, открытые источники и API.

## 3.1. Масштабирование (10 → 10 000)

Демо — 10 мест. Чтобы потом вырасти до 10 000 без переписывания, закладываем:

- источник = отдельный **адаптер** (OSM, mos.ru, mkrf, Wikidata, сайт);
- **единая схема** места для всех категорий;
- **дедупликация** по `wikidata` → `id` → `name + coords`;
- **инкрементальные** обновления и отчёты по каждому прогону;
- хранение: **JSON → SQLite → Postgres** по мере роста.

## 4. Термины

- **seed** — заранее подготовленный список мест (id, название, ссылки).
- **place** — одна запись о месте по схеме (см. §7).
- **enrich** — дополнение записи данными из другого источника.
- **normalize** — приведение полей к единому формату.
- **validate** — проверка записи по JSON Schema и правилам полей.

## 5. Источники данных и приоритет

| Источник | Какие данные | Приоритет |
|----------|--------------|-----------|
| OpenStreetMap (Overpass) | название, адрес, координаты, `fee`, `opening_hours`, `wikidata` | 1 (база) |
| Открытые данные Москвы (data.mos.ru) | адреса, часы, контакты | 1 (официальные) |
| Минкультуры (opendata.mkrf.ru) | учреждения культуры | 1 (официальные) |
| Официальный сайт (JSON-LD) | цена, часы, возраст | 2 (уточнение) |
| Wikidata (SPARQL) | сайт, фото, координаты, год открытия | 3 (структурно) |
| Википедия | фото, краткое описание | 4 (fallback) |

**Правило приоритета:** сначала официальные данные и JSON-LD, затем Wikidata,
затем Википедия. Если поле не найдено — подставляем оценку и помечаем её
в `estimatedFields`.

## 6. Входные данные

### 6.1. Seed-файл `data/seeds/<category>.json`

```json
{
  "category": "museum",
  "city": "Москва",
  "places": [
    {
      "id": "museum-tretyakovka",
      "name": "Третьяковская галерея",
      "website": "https://www.tretyakovgallery.ru",
      "wikipedia": "Третьяковская галерея",
      "address": "Лаврушинский пер., 10"
    }
  ]
}
```

### 6.2. Конфигурация `config/parser.json`

```json
{
  "userAgent": "vykhodnye-v-moskve-parser/0.2 (+https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve)",
  "rateLimitMs": 1000,
  "retries": 3,
  "cacheDir": "data/cache",
  "output": "data/places.json",
  "sources": ["overpass", "wikipedia", "wikidata", "site"]
}
```

## 7. Выходные данные

### 7.1. `data/places.json`

```json
[
  {
    "id": "museum-tretyakovka",
    "category": "museum",
    "name": "Третьяковская галерея",
    "address": "Лаврушинский пер., 10",
    "lat": 55.7414,
    "lon": 37.6207,
    "photo": "/places/tretyakovka.jpg",
    "description": "Крупнейшее собрание русского искусства.",
    "price": 800,
    "durationMin": 120,
    "minAge": 0,
    "kidsFriendly": true,
    "indoor": true,
    "openingHours": "10:00–18:00",
    "website": "https://www.tretyakovgallery.ru",
    "source": "tretyakovgallery.ru",
    "estimatedFields": ["durationMin", "minAge"]
  }
]
```

### 7.2. `data/places.schema.json`

JSON Schema (draft-07) для валидации. Валидатор —
`npm run validate:data` (скрипт `scripts/validate.mjs`).

## 8. Функциональные требования (пайплайн)

1. **Загрузка seed** — прочитать `data/seeds/<category>.json`.
2. **Резолвинг** — найти координаты и адрес:
   - по `wikidata`/`wikipedia` через OSM (Overpass);
   - иначе — Nominatim по `name + city`;
   - иначе — координаты из seed.
3. **Обогащение (Википедия)** — фото и краткое описание по статье.
4. **Уточнение с сайта** — если включён источник `site`, разобрать
   JSON-LD (`schema.org`) на официальной странице.
5. **Нормализация** — привести поля к схеме, заполнить оценки и отметить их.
6. **Валидация** — проверить по JSON Schema и правилам (§9).
7. **Дедупликация** — по `id`; при конфликте — приоритет проверенным данным.
8. **Сохранение** — атомарно записать `data/places.json`.

## 9. Требования к полям

| Поле | Тип | Обяз. | Правила / fallback |
|------|-----|-------|--------------------|
| `id` | string | да | slug `[a-z0-9-]+`, уникален |
| `category` | string | да | museum / gallery / theatre / cinema / park / active |
| `name` | string | да | непустое |
| `address` | string | да | непустое |
| `lat` | number | да | 55.1–56.1 |
| `lon` | number | да | 36.8–38.0 |
| `photo` | string | да | URL или локальный путь; иначе заглушка |
| `description` | string | да | 1–3 предложения |
| `price` | number | да | ₽, 0 = бесплатно; иначе оценка |
| `durationMin` | number | да | > 0; иначе оценка |
| `minAge` | number | да | 0 / 6 / 12 / 18; иначе 0 |
| `kidsFriendly` | boolean | да | иначе по категории |
| `indoor` | boolean | да | иначе по категории |
| `openingHours` | string | нет | например `10:00–18:00` |
| `website` | string | нет | `https://…` |
| `source` | string | да | домен/источник |
| `estimatedFields` | string[] | да | поля, заполненные оценкой |

## 10. Нефункциональные требования

- **Rate limit:** не более 1 запроса в секунду на хост; конкурентность 1–2.
- **User-Agent:** обязательный, с ссылкой на репозиторий.
- **Retries:** до 3 попыток с задержкой; на 404 не повторять.
- **Кэш:** `data/cache/` (ключ — хэш URL), TTL 7 дней; флаг `--no-cache`.
- **Логи:** `data/logs/parser-<timestamp>.log` + итог в консоль.
- **Идемпотентность:** повторный запуск не дублирует записи.
- **Производительность:** демо (10 мест) — не дольше ~5 минут.
- **Без персональных данных**, без обхода авторизации.
- **Атомарная запись:** временный файл → проверка → переименование.

## 11. Архитектура (модули)

```
scripts/data/parse.mjs          # CLI-вход
scripts/lib/config.mjs     # загрузка конфигурации
scripts/lib/http.mjs       # fetch + rate limit + retry + кэш
scripts/lib/sources/overpass.mjs
scripts/lib/sources/wikipedia.mjs
scripts/lib/sources/wikidata.mjs
scripts/lib/sources/nominatim.mjs
scripts/lib/sources/site.mjs
scripts/lib/normalize.mjs
scripts/lib/validate.mjs
scripts/lib/store.mjs
data/seeds/<category>.json
config/parser.json
data/places.schema.json
```

## 12. Интерфейс командной строки

```bash
node scripts/data/parse.mjs --category museum --limit 10 \
  --out data/places.json [--resume] [--dry-run] [--no-cache] [--verbose]
```

| Флаг | Значение |
|------|----------|
| `--category` | museum / gallery / theatre / cinema / park / active |
| `--limit` | максимум записей (по умолчанию 10) |
| `--out` | путь к выходному JSON |
| `--resume` | продолжить с места остановки |
| `--dry-run` | ничего не писать, только отчёт |
| `--no-cache` | игнорировать кэш |
| `--verbose` | подробный лог |

## 13. Обработка ошибок

| Ситуация | Действие |
|----------|----------|
| Нет интернета / таймаут | 3 повтора, затем пропуск + лог |
| 404 на странице | пропуск шага, fallback на оценку |
| Не найдены координаты | запись `failed`, в базу не попадает |
| Ошибка валидации | запись в `data/rejected.json`, лог |
| Дубликат `id` | оставить вариант с большим числом полей |

## 14. Безопасность, этика, право

- Соблюдать `robots.txt` и условия источников.
- Не собирать персональные данные, не обходить авторизацию.
- Тексты Википедии — CC BY-SA: указывать источник и лицензию.
- Не перегружать сайты: rate limit и кэш обязательны.

## 15. Тестирование и приёмка

- [ ] В `data/places.json` — **10 музеев (демо)**.
- [ ] Все обязательные поля заполнены и валидны.
- [ ] Координаты в границах Москвы.
- [ ] Нет дублей; повторный запуск не дублирует.
- [ ] JSON Schema-валидация проходит.
- [ ] Соблюдён rate limit; в логе — итог (parsed / skipped / errors).
- [ ] `npm run validate:data` — зелёный.

## 16. Этапы выполнения

1. Схема `data/places.schema.json` + пример seed.
2. `scripts/data/parse.mjs` + `http.mjs` (fetch, retry, rate limit, кэш).
3. Источники `overpass.mjs`, `wikipedia.mjs`, `wikidata.mjs`.
4. Демо: 10 музеев → `data/places.json`.
5. Подключение данных к приложению.
6. Масштабирование по [data-scaling-plan.md](data-scaling-plan.md).

## 17. Открытые вопросы

- Seed-список 10 музеев — готовим вручную (с ссылками)?
- Нужен ли разбор официальных сайтов на демо или достаточно OSM + Википедии?
- Где храним фото: внешние URL или скачиваем в `public/places/`?
- JSON сразу или закладываем SQLite с первого дня?
