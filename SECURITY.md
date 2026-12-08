# Безопасность

## Как сообщить об уязвимости

Не создавайте публичный Issue. Используйте приватный отчёт:
**GitHub → Security → Report a vulnerability** (Security Advisories) в
репозитории [vykhodnye-v-moskve](https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve).

Мы постараемся ответить в течение 7 дней и не публиковать детали до исправления.

## Что считается уязвимостью

- доступ к персональным данным отзывов (возраст, контакты) без пароля;
- XSS/инъекции на страницах сайта;
- утечка ключей (Яндекс.Карты, Метрика, `ADMIN_TOKEN`);
- обход авторизации `/report` и `/api/feedback/stats`;
- подделка данных на сайте.

## Как устроена защита (кратко)

- Секреты — только в `.env` на сервере (в Git не попадают).
- `/api/feedback/stats` — fail-closed: без `ADMIN_TOKEN` отдаёт 503, с неверным
  токеном — 401; сравнение токена — `timingSafeEqual`.
- POST `/api/feedback`: лимит тела 16 КБ, белый список полей, анти-спам 20
  отзывов/час с IP.
- Ответы API — `Cache-Control: no-store`, без CORS-звёздочки.
- nginx: HSTS, `X-Content-Type-Options`, `X-Frame-Options: DENY`,
  `Referrer-Policy`.
- Зависимости: `pnpm audit` — без известных уязвимостей; Dependabot обновляет
  пакеты и actions.
