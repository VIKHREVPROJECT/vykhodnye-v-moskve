# Выходные в Москве

Сервис, который помогает спланировать выходные в Москве: **1664 места** по
категориям, умный подбор плана дня с маршрутом и картой, каталог, карточки
мест, отзывы и заявки на новые места.

**Прод:** https://weekendmos.ru · **Портфолио:** [docs/portfolio.md](docs/portfolio.md)

![Главная](docs/portfolio/home-desktop.png)

## Что внутри

- **1664 места** — музеи (476), галереи, театры, кино, парки, активный отдых;
  621 с часами, 471 с реальным фото.
- **Подбор плана дня** `/plan`: компания, возраст, бюджет, интересы, район,
  транспорт, 2–4 места, «уже посетил», альтернативы, «Обновить маршруты».
- **Каталог** `/catalog` и **список мест** `/places` с фильтрами и ссылками на
  карточки.
- **Карточки мест** `/place/<id>/`: адрес, часы, цена, сайт, карта, JSON-LD,
  атрибуция источников.
- **Обратная связь** `/feedback` и **добавление места** `/add` (модерация).
- **1674 статических страницы** (prerender), sitemap 1671 URL.
- Раздел игры/эпох удалён; старые URL редиректят на `/`.

## Стек

React 19 + Vite + TypeScript; Node.js API (`/api/feedback`, `/api/suggestions`,
`/api/health`) на SQLite; nginx + Caddy; Docker Compose; GitHub Actions
(check:docs, validate:game, test:plan, test:db, test:storage, build).

## Данные

OpenStreetMap (ODbL), data.mos.ru, Wikimedia Commons (CC), «Узнай Москву»
(CC BY 3.0). Парсеры и отчёты — `scripts/data/`, `docs/data-enrichment-report.md`.

## Запуск

```bash
pnpm install
pnpm run dev      # http://localhost:5173
pnpm run build    # tsc + vite build + prerender
pnpm run api      # API, http://localhost:3001
```

## Документация

- [Портфолио / кейс](docs/portfolio.md)
- [Раздатка и QR](docs/presentation/launch-handout.md)
- [Состояние проекта](docs/status.md)
- [Архитектура](docs/architecture.md)
- [Ограничения](docs/limitations.md)
- [Обогащение базы](docs/data-enrichment-report.md)
- [Требования к парсерам](docs/parser-requirements.md)
- [Аудит безопасности](docs/security-audit.md)
- [Changelog](CHANGELOG.md)

## Лицензия

Код — MIT (см. [LICENSE](LICENSE)). Данные и фото — лицензии источников
(ODbL, CC BY 3.0 и др.), указаны в карточках и `docs/limitations.md`.
