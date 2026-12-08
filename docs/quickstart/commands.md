# Команды

## Локально

```bash
pnpm install
pnpm dev            # http://localhost:5173
pnpm run build      # tsc + vite build + prerender (статический HTML)
pnpm run api        # API фидбека (порт 3001)
```

## Данные и парсер

```bash
node scripts/sync-data.mjs        # data/places.json → public/places.json
node scripts/validate-data.mjs    # проверка базы
node scripts/parse.mjs --all --limit 100
node scripts/enrich-hours.mjs --category museum
node scripts/enrich-mosdata.mjs            # dry-run: часы/сайты из офлайн-выгрузок
node scripts/enrich-mosdata.mjs --apply
node scripts/import-wikidata.mjs           # dry-run: музеи/парки из Wikidata
node scripts/import-wikidata.mjs --apply
node scripts/enrich-photos.mjs
node scripts/import-seeds.mjs
node scripts/test-plan.mjs
node scripts/prerender.mjs        # только prerender (после vite build)
```

## Деплой (на сервере)

```bash
cd /opt/vykhodnye-v-moskve
git pull --ff-only
docker compose up -d --build
docker compose ps
docker compose logs -f
```

## Обновить данные на проде

```bash
node scripts/sync-data.mjs
git add data/places.json && git commit -m "data: обновление" && git push
# затем на сервере: git pull --ff-only && docker compose up -d --build
```

## Проверки

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://weekendmos.ru/
curl -s -o /dev/null -w "%{http_code}\n" https://weekendmos.ru/api/feedback/stats   # 401
curl -s -o /dev/null -w "%{http_code}\n" https://weekendmos.ru/sitemap.xml          # 200
```
