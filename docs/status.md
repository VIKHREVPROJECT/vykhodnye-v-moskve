# Состояние проекта (снимок)

Точка входа для нового чата / агента. Дата: **10.12.2026**.

## Прод

- Сайт: **https://weekendmos.ru** (HTTPS, домен до 07.12.2027)
- VPS: `194.226.124.172`, Ubuntu 26.04, Docker (web / api / caddy)
- Проект на сервере: `/opt/vykhodnye-v-moskve`
- **Прод обновлён 10.12.2026** (`1a156ce`): AI-гид; 636 страниц с prerender,
  sitemap 635 URL, работают `/`, `/plan`, `/place/*`, `/privacy`; старые разделы
  (`/game*`, `/catalog`, `/add`, `/feedback`, `/places`) — 301 на `/`.

## Данные

- **632 места**, 6 категорий: музей 142, галерея 62, театр 99, кино 52, парк 61, **актив 216**.
- **316 добавлено из data.mos.ru**: 157 культура (3101) + 159 спорт (629).
- Часы работы — у **384/632 (61%)**; сайты — у 538/632; реальных фото — 163;
  галереи — 43.
- Недельное обновление — GitHub Actions + cron на VPS: понедельник 04:10 UTC,
  скрипт `scripts/ops/vps-weekly-update.sh`, лог `data/logs/weekly-update.log`.

## Что сделано (последние)

- Хедер: скрывается при прокрутке + мобильное меню.
- План: кино/театры вечером, музеи/парки днём; подписи по времени.
- Фото: исправлены чужие заглушки, дозаполнено 7 реальных.
- Описания: убраны 163 «пустышки».
- **Prerender (SSR)**: 644 статических страницы — `/`, `/catalog`, `/places`,
  `/plan`, `/game`, `/game/word`, `/game/epochs`, `/epochs`, `/game/rating`, `/suggest`, `/feedback`, `/privacy` и
  **632 карточки `/place/<id>/`**; у каждой свой title/description/canonical/
  JSON-LD; sitemap — 644 URL.
- Каталог `/catalog` со всеми местами и перелинковкой на карточки.
- Игра «Исследователь города»: **режим «Собери слово» (`/game/word`)** —
  12 вопросов, очки/серии/уровни, результат и карточка-шеринг; остальные
  режимы — по плану [game-plan.md](game-plan.md).
- Рейтинг игры: `GET /api/game/leaderboard`, отправка результата с одноразовым
  токеном раунда; `/game/rating` (неделя / всё время).
- **Эпохи Москвы**: раздел `/epochs` (7 периодов) и квиз `/game/epochs`
  (8 вопросов, 4 варианта, объяснение после ответа).
- UGC: форма `/suggest`, API заявок и модерация `/admin/submissions` под
  `ADMIN_TOKEN` (хранение — volume `feedback_data`).
- **Архитектура**: `src/{app,pages,features,shared,styles}`, сервер разбит на
  `http/feedback/suggestions`, скрипты — `data/seo/ops/dev`; переносимость и
  правила — [architecture.md](architecture.md).
- Метрика (114929014), sitemap, robots, JSON-LD, Вебмастер подтверждён.
- Деплой на VPS 08.12: `git pull` + `docker compose up -d --build`; проверены
  страницы, sitemap, API (401 без токена / 200 с токеном).
- Данные: дозаполнены часы (**+202**) и сайты (**+107**) из офлайн-выгрузок
  data.mos.ru (`scripts/data/enrich-mosdata.mjs`); починен импорт спорта (часы
  терялись из-за полей `DayWeek`/`WorkHours`); план понимает «24/7».
- ⚠️ **R-01**: Вебмастер **09.12 всё ещё read-only** (sitemap/переобход
  недоступны; обход — через `robots.txt`) — см. [risks.md](risks.md).
- ⚠️ **R-02**: API/экспорт data.mos.ru не работают (500/недоступен) — расширение через открытые данные заблокировано.
- Безопасность: пароли сменены, история Git вычищена, отчёт под паролем.
- Мобильные баги из отзыва: поле «возраст» + вёрстка слотов исправлены.

## Что дальше (на неделю)

1. Вебмастер: добавить sitemap, «Просмотр как робот», переобход (R-01).
2. **Дозаполнить данные**: часы (248 мест без часов), фото (469 заглушек).
   Расширение базы — Wikipedia/Wikidata (план Б по R-02, data.mos.ru ждёт).
3. Google Search Console (нужен аккаунт владельца).
4. Поисковая видимость: индексация, Вебмастер/GSC, внешние сигналы.
5. Бэкап отзывов и uptime-мониторинг.
6. План на 09.12: [plan-2026-12-09.md](plan-2026-12-09.md) (структура,
   AI-гид, безопасность, мобильная вёрстка, картинки, поисковая видимость).

## Kaiten — на 08.12.2026

- **Закрыто:** Prerender ключевых страниц, JSON-LD для мест, «Стратегическая
  позиция и масштабирование», «Игра: концепция», «Cron на VPS» (проверен).
- **В работе:** «Заполнить часы работы» (прогресс 384/632, +202).
- **Исключено по решению владельца:** задачи Вебмастера (R-01).
- Баги — пусто; на доске игры 4 карточки в бэклоге (MVP, контент, рейтинг,
  шеринг).

## Где смотреть

- Доска проекта: [project-board.md](project-board.md)
- Ограничения: [limitations.md](limitations.md)
- Структура задач: [tasks-structure.md](tasks-structure.md)
- Архитектура: [architecture.md](architecture.md)
- API данных: [api-design.md](api-design.md)
- Роли и доступы: [team-roles.md](team-roles.md)
- Дорожная карта: [roadmap.md](roadmap.md)
- Решения (ADR): [decisions.md](decisions.md)
- Бэклог: [бэклог-задач.md](бэклог-задач.md)
- Онбординг волонтёра: [volunteer/](volunteer/)
- Демо и презентация: [presentation/](presentation/)

## Ссылки

- Прод: https://weekendmos.ru
- GitHub: https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve
- Kaiten — дорожная карта: https://vikhrevproject.kaiten.ru/space/956706/boards/2006672
- Kaiten — задачи: https://vikhrevproject.kaiten.ru/space/956663/boards/2006600
- Kaiten — волонтёры: https://vikhrevproject.kaiten.ru/space/956663/boards/2006697

## Секреты (НЕ в репозитории)

- В `.env` на сервере: ключ Яндекс.Карт, Метрика, ADMIN_TOKEN.
- Документ доступов — на флешке у владельца, вне репозитория.

## Как продолжить в новом чате

👉 Быстрый старт: **[docs/quickstart/README.md](quickstart/README.md)**

1. Прочитать `quickstart/README.md` + этот файл + `docs/project-board.md` + `docs/limitations.md`.
2. `git log --oneline -10`, `git status` — что последнее.
3. Kaiten — актуальные задачи и сроки.
4. Прод проверить: `https://weekendmos.ru` (200), `/report` (401 без пароля).
