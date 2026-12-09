# Архитектура проекта

Дата: 09.12.2026. Цель — **функции отделены**, проект **переносится на другое
устройство без потерь** (нет привязки к абсолютным путям и ОС, кроме явных
серверных скриптов).

## 1. Дерево

```
src/
  app/          вход и каркас: main.tsx, App.tsx, routes.tsx, entry-server.tsx,
                layout/Header.tsx
  pages/        страницы по маршрутам: home, places, place, catalog, plan, game,
                feedback, suggest, admin, report, privacy, not-found
  features/     предметные модули:
                places/  — usePlaces, api (Overpass), PlaceGallery
                plan/    — движок плана дня (plan.js)
                map/     — карта маршрута (Яндекс)
                sharing/ — «поделиться»
                analytics/ — Метрика
                snow/    — зимняя анимация
  shared/       типы (types.ts), справочники категорий и округов (data.ts)
  styles/       глобальные стили (index.css)
server/         API (Node, без БД):
                http.mjs — ответы, тело, лимиты, авторизация
                feedback.mjs — отзывы и отчёт
                suggestions.mjs — UGC-заявки и модерация
                index.mjs — роутер
scripts/
  data/   парсер, импорт data.mos.ru/Wikidata, обогащение часов/фото, валидация
  seo/    prerender (SSR → статические страницы)
  ops/    backup-cold, setup-vps, vps-weekly-update
  dev/    check-docs, test-plan
  lib/    общие модули (http, normalize, store, sources, validate, hours)
docs/     статус, доска, решения, игра, презентация, волонтёры
data/     places.json, схема, кэш/импорт/seed
public/   фото мест, sitemap, robots, favicon, og
docker/   nginx, Caddyfile
config/   parser.json
```

## 2. Правила

- Внутри `src/` — только относительные импорты; абсолютных путей нет.
- Новая функция: страница в `pages/<feature>/`, логика в `features/<feature>/`,
  общие типы/справочники — в `shared/`.
- Скрипты запускаются из корня репозитория (`pnpm …`), пути считаются от cwd.
- Секреты — только через `.env`/`process.env`; в коде только дефолты.
- Серверные модули не имеют побочных эффектов при импорте, кроме чтения
  `DATA_DIR` (можно переопределить переменной).

## 3. Сборка и деплой

1. `pnpm build`:
   - `scripts/data/sync-data.mjs` → `public/places.json`;
   - `tsc` → проверка типов;
   - `vite build` → `dist/` (SPA);
   - `scripts/seo/prerender.mjs` → SSR-бандл + 643 статических HTML и sitemap.
2. Docker: `Dockerfile` (web) + `server/Dockerfile` (api), `docker-compose.yml`.
3. nginx: `try_files $uri $uri.html $uri/ =404` + `error_page 404 /404.html`.

## 4. Перенос на другое устройство

1. Скопировать папку проекта (или `git clone`).
2. `pnpm install`.
3. Создать `.env` из `.env.example` (ключ карт, Метрика, `ADMIN_TOKEN`).
4. `pnpm dev` или `pnpm build` — всё остальное внутри репозитория.

Ничего не зашито в `/Users/...`: единственные абсолютные пути — дефолты в
`scripts/ops/*` (`/opt/vykhodnye-v-moskve`), они переопределяются `APP_DIR`.

## 5. Как добавить фичу (чек-лист)

- [ ] страница в `src/pages/<feature>/` и маршрут в `src/app/routes.tsx`;
- [ ] логика в `src/features/<feature>/`, типы — в `src/shared/`;
- [ ] стили — в `src/styles/index.css` (или отдельный файл, импорт из страницы);
- [ ] если нужен SSR/SEO — добавить страницу в `scripts/seo/prerender.mjs`;
- [ ] скрипты данных/операций — в `scripts/data` или `scripts/ops`;
- [ ] `pnpm run build`, `pnpm run test:plan`, `pnpm run check:docs`;
- [ ] обновить `docs/status.md` и CHANGELOG.
