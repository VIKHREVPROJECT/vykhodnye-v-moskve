# Передача проекта (handover)

Документ для того, кто принимает проект: как поднять, обновлять и передать дальше.

## Требования

- Node.js 20+.
- pnpm (`npm install -g pnpm`).
- GitHub-аккаунт с доступом к репозиторию.
- (Опционально) ключ API Яндекс.Карт.

## Запуск

```bash
pnpm install
pnpm run dev      # http://localhost:5173
pnpm run build    # production-сборка в dist/
```

## Структура

| Путь | Что |
|------|-----|
| `src/` | React-приложение (страницы, компоненты, движок `src/features/plan/plan.js`) |
| `data/places.json` | курируемая база мест |
| `data/seeds/*.json` | seed-списки по категориям |
| `scripts/` | парсер и обогащение |
| `public/places/` | фото мест |
| `.github/workflows/` | CI и недельное обновление |

## Данные и парсер

```bash
node scripts/data/import-seeds.mjs          # слить data/import/*.json в seeds
node scripts/data/parse.mjs --all --limit 50 # обогатить (координаты, фото, описания)
node scripts/data/enrich-hours.mjs --category museum # часы работы
node scripts/data/enrich-photos.mjs          # галереи фото
pnpm run validate:data                  # проверка
```

## Ключи и секреты

- Ключ Яндекс.Карт: переменная `VITE_YANDEX_MAPS_API_KEY` (см. `.env.example`).
- В коде есть fallback-ключ; для продакшена задайте свой и **ограничьте домены** в кабинете Яндекса.
- Секреты не коммитим (`.env` в `.gitignore`).

## Обновление данных

- Автоматически: GitHub Actions (`.github/workflows/weekly-data.yml`), раз в неделю.
- Вручную: команды из раздела «Данные и парсер».

## Деплой

1. Сервер: `194.226.124.172`, проект `/opt/vykhodnye-v-moskve`.
2. На сервере: `cd /opt/vykhodnye-v-moskve && git pull --ff-only && docker compose up -d --build`.
3. Секреты — в `.env` на сервере (`DOMAIN`, ключ Яндекс.Карт, Метрика, `ADMIN_TOKEN`).
4. Проверка: https://weekendmos.ru (200), `/sitemap.xml` (639 URL), `/api/feedback/stats` (401).
5. Вебмастер: sitemap и переобход — когда сервис Яндекса оживёт (R-01).

## Доступы

- Добавить нового владельца/коллаборатора в GitHub → Settings → Collaborators.
- Передать права на ключи (Яндекс, GitHub) ответственному лицу.

## Что почитать

- [README](../README.md), [проектная доска](project-board.md), [ADR](decisions.md),
  [бэклог](бэклог-задач.md), [концепция](concept-personal-route.md).
