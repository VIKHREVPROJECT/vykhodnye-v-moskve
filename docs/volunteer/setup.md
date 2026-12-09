# Локальный запуск

## Что установить

- **Node.js 22+** — https://nodejs.org
- **pnpm** — `npm install -g pnpm`
- **Git** — https://git-scm.com

Проверка:

```bash
node -v   # v22+ 
pnpm -v   # 10+
git --version
```

## Шаги

1. Склонировать репозиторий:

```bash
git clone https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve.git
cd vykhodnye-v-moskve
```

2. Установить зависимости:

```bash
pnpm install
```

3. Запустить фронтенд:

```bash
pnpm dev
```

Откроется **http://localhost:5173**.

4. (Опционально) API фидбека — в отдельном терминале:

```bash
pnpm run api
```

Он нужен для страниц `/feedback` и `/report`. В dev Vite проксирует `/api`
на `localhost:3001`.

5. Проверить страницы:

- `/` — главная
- `/places` — список мест
- `/plan` — подбор и план дня
- `/feedback` — форма отзыва
- `/report` — отчёт (под паролем)

## Настройка `.env`

```bash
cp .env.example .env
```

Ключ Яндекс.Карт и Метрика — по желанию (карта работает с fallback-ключом).

## Полезные команды

```bash
pnpm run build          # production-сборка
pnpm run validate:data  # проверка data/places.json
node scripts/data/sync-data.mjs  # обновить public/places.json
```

## Если что-то не работает

| Проблема | Решение |
|----------|---------|
| `node: command not found` | Установить Node.js 22+ |
| Ошибка pnpm из-за Node | Обновить Node до 22+ |
| Порт 5173 занят | `pnpm dev -- --port 5174` |
| Карта не грузится | Добавьте `localhost` в ограничения ключа Яндекса или задайте свой ключ в `.env` |
| `/report` просит пароль | Это защита; локально можно задать `ADMIN_TOKEN` в `.env` |
