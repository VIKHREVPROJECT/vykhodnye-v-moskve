# Выходные в Москве — AI-гид

Сервис отвечает на вопрос «куда сходить в Москве?»: вы описываете компанию,
бюджет и интересы — гид подбирает места, объясняет выбор и собирает маршрут
дня с картой.

**Прод:** https://weekendmos.ru · **Портфолио:** [docs/portfolio.md](docs/portfolio.md)

![Главная](docs/portfolio/home-desktop.png)

## Кейс

- **861 место** (музеи, галереи, театры, кино, парки, активный отдых),
  621 с часами, 471 с реальным фото.
- **AI-гид** `/plan`: компания, возраст, бюджет, интересы, транспорт, число мест,
  «уже посетил» → маршрут «утро → день → вечер» с объяснениями и картой.
- **Карточки мест** `/place/<id>/`: адрес, часы, цена, сайт, карта, JSON-LD,
  атрибуция источников.
- **865 статических страниц** (prerender), sitemap 864 URL.
- Данные: OpenStreetMap (ODbL), data.mos.ru, Wikimedia Commons (CC),
  «Узнай Москву» (CC BY 3.0).

## Стек

React 19 + Vite + TypeScript; Node.js (API-заглушка `/api/health`); nginx + Caddy;
Docker Compose; GitHub Actions (check:docs, validate:game, test:plan, test:db,
test:storage, build); SQLite-заготовка под профиль/LLM.

## Запуск

```bash
pnpm install
pnpm run dev      # http://localhost:5173
pnpm run build    # tsc + vite build + prerender
pnpm run api      # API-заглушка, http://localhost:3001
```

Данные:

```bash
node scripts/data/validate-data.mjs
node scripts/data/audit-places.mjs
node scripts/data/parse-um.mjs --limit=20
node scripts/seo/prerender.mjs
```

## Документация

- [Портфолио / кейс](docs/portfolio.md)
- [Состояние проекта](docs/status.md)
- [Архитектура](docs/architecture.md)
- [Ограничения](docs/limitations.md)
- [AI-гид: рамки](docs/ai-guide-plan.md)
- [Обогащение базы](docs/data-enrichment-report.md)
- [Аудит безопасности](docs/security-audit.md)
- [Changelog](CHANGELOG.md)

## Лицензия

Код — MIT (см. [LICENSE](LICENSE)). Данные и фото — лицензии источников
(ODbL, CC BY 3.0 и др.), указаны в карточках и `docs/limitations.md`.
