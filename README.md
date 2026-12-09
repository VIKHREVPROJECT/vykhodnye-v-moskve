# Выходные в Москве

Сервис, который помогает спланировать выходные в Москве: места по категориям,
готовый план дня с маршрутом и картой. Живёт на **https://weekendmos.ru**.

## Статус

🟢 **Работает на проде.** 632 места, 647 статических страниц (prerender),
sitemap — 644 URL. Учебный проект VIKHREVPROJECT.

## Что внутри

- **632 места** — музеи, галереи, театры, кино, парки, активный отдых;
  у 384 есть часы работы, у 538 — сайты.
- **План дня** — опросник (формат, возраст, бюджет, время) → маршрут
  «утро → день → вечер» с картой Яндекс.Карт и альтернативами.
- **Каталог** [`/catalog`](https://weekendmos.ru/catalog) — все места по
  категориям со ссылками на карточки.
- **Карточки мест** `/place/<id>/` — адрес, часы, цена, сайт, карта; у каждой
  свой title, description, canonical и JSON-LD.
- **Игра «Исследователь города»** — режим «Собери слово» уже играется
  (`/game/word`) с рейтингом, квиз «Эпохи Москвы» (`/game/epochs`), остальные режимы в разработке; план —
  [docs/game-plan.md](docs/game-plan.md).
- **Prerender** — 647 HTML-страниц собираются в `pnpm run build`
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
- `server/` — API: `http`, `feedback`, `suggestions`.
- `scripts/{data,seo,ops,dev}` + `scripts/lib` — парсер, prerender, бэкапы,
  проверки.
- `docker/` — nginx + Caddy (HTTPS), `docker-compose.yml`.
- Подробно: [docs/architecture.md](docs/architecture.md).

## Как запустить

```bash
pnpm install
pnpm run dev      # http://localhost:5173
pnpm run build    # tsc + vite build + prerender
pnpm run api      # API отзывов, http://localhost:3001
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
- [План игры](docs/game-plan.md)
- [Аудит безопасности](docs/security-audit.md)
- [Changelog](CHANGELOG.md)

## Лицензия

MIT — см. [LICENSE](LICENSE).
