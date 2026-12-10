# Выходные в Москве

AI-гид по Москве: описываете компанию, бюджет и интересы — подбираем места,
объясняем выбор и собираем маршрут дня. Живёт на **https://weekendmos.ru**.

## Статус

🟢 **Работает на проде.** 863 места, 867 статических страниц (prerender),
sitemap — 866 URL. Учебный проект VIKHREVPROJECT.

## Что внутри

- **863 места** — музеи, галереи, театры, кино, парки, активный отдых;
  у 384 есть часы работы, у 538 — сайты.
- **AI-гид** — умная форма (компания, возраст, бюджет, район, интересы,
  транспорт) → места с объяснением и маршрут «утро → день → вечер» с картой.
- **Карточки мест** `/place/<id>/` — адрес, часы, цена, сайт, карта; у каждой
  свой title, description, canonical и JSON-LD.
- **Prerender** — 636 HTML-страниц собираются в `pnpm run build`
  (`react-dom/server`, гидратация на клиенте).
- **Недельное обновление** — GitHub Actions.

## Адрес

- Прод: **https://weekendmos.ru**
- Репозиторий: https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve

## Структура

- `docs/` — документы проекта (статус, доска, решения, игра, волонтёры).
- `data/places.json` — база мест (632).
- `src/app/` — вход, роутер, layout; `src/pages/` — страницы; `src/features/` —
  данные, план, карта, шаринг; `src/shared/` — типы и справочники.
- `server/` — API-заглушка (`/api/health`), место под LLM-эндпоинт.
- `scripts/{data,seo,ops,dev}` + `scripts/lib` — парсер, prerender, бэкапы,
  проверки.
- `docker/` — nginx + Caddy (HTTPS), `docker-compose.yml`.
- Подробно: [docs/architecture.md](docs/architecture.md).

## Как запустить

```bash
pnpm install
pnpm run dev      # http://localhost:5173
pnpm run build    # tsc + vite build + prerender
pnpm run api      # API-заглушка, http://localhost:3001
```

Данные:

```bash
node scripts/data/parse.mjs --all --limit 10   # собрать места из OSM
node scripts/data/validate-data.mjs            # проверить базу
node scripts/seo/prerender.mjs                # только prerender (после vite build)
```

## Документация

- [Состояние проекта](docs/status.md) — что готово и что дальше
- [Доска проекта](docs/project-board.md)
- [Ограничения](docs/limitations.md)
- [AI-гид](docs/ai-guide-plan.md)
- [Аудит безопасности](docs/security-audit.md)
- [Changelog](CHANGELOG.md)

## Лицензия

MIT — см. [LICENSE](LICENSE).
