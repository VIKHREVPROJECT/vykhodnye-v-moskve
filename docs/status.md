# Состояние проекта (снимок)

Точка входа для нового чата / агента. Дата: **08.12.2026**.

## Прод

- Сайт: **https://weekendmos.ru** (HTTPS, домен до 07.12.2027)
- VPS: `194.226.124.172`, Ubuntu 26.04, Docker (web / api / caddy)
- Проект на сервере: `/opt/vykhodnye-v-moskve`

## Данные

- **476 мест**, 6 категорий: музей 142, галерея 65, театр 99, кино 52, парк 61, актив 57.
- **157 добавлено из data.mos.ru** (датасет 3101): адреса, координаты, часы, истории.
- Часы работы — у **182/476**; реальных фото — 155; галереи — 43.
- Недельное обновление — GitHub Actions (cron на VPS пока не настроен).

## Что сделано (последние)

- Хедер: скрывается при прокрутке + мобильное меню.
- План: кино/театры вечером, музеи/парки днём; подписи по времени.
- Фото: исправлены чужие заглушки, дозаполнено 7 реальных.
- Описания: убраны 163 «пустышки».
- Метрика (114929014), sitemap, robots, JSON-LD, Вебмастер подтверждён.
- ⚠️ **R-01**: Вебмастер 2+ дня в read-only (sitemap/переобход недоступны) — см. [risks.md](risks.md).
- ⚠️ **R-02**: API/экспорт data.mos.ru не работают (500/недоступен) — расширение через открытые данные заблокировано.
- Безопасность: пароли сменены, история Git вычищена, отчёт под паролем.
- Мобильные баги из отзыва: поле «возраст» + вёрстка слотов исправлены.

## Что дальше (на неделю)

1. Вебмастер: добавить sitemap, «Просмотр как робот», переобход.
2. **Расширение базы 319 → 600+**: data.mos.ru → Wikidata → OSM → дедуп.
3. Prerender (SEO) и JSON-LD для мест.
4. Google Search Console.
5. Cron на VPS (недельное обновление).

## Где смотреть

- Доска проекта: [project-board.md](project-board.md)
- Ограничения: [limitations.md](limitations.md)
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
