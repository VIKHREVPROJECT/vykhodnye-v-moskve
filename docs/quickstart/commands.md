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
node scripts/data/sync-data.mjs        # data/places.json → public/places.json
node scripts/data/validate-data.mjs    # проверка базы
node scripts/data/parse.mjs --all --limit 100
node scripts/data/enrich-hours.mjs --category museum
node scripts/data/enrich-mosdata.mjs            # dry-run: часы/сайты из офлайн-выгрузок
node scripts/data/enrich-mosdata.mjs --apply
node scripts/data/import-wikidata.mjs           # dry-run: музеи/парки из Wikidata
node scripts/data/import-wikidata.mjs --apply
node scripts/data/enrich-photos.mjs
node scripts/data/import-seeds.mjs
node scripts/dev/test-plan.mjs
node scripts/seo/prerender.mjs        # только prerender (после vite build)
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
node scripts/data/sync-data.mjs
git add data/places.json && git commit -m "data: обновление" && git push
# затем на сервере: git pull --ff-only && docker compose up -d --build
```

## Проверки

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://weekendmos.ru/
curl -s -o /dev/null -w "%{http_code}\n" https://weekendmos.ru/api/feedback/stats   # 401
curl -s -o /dev/null -w "%{http_code}\n" https://weekendmos.ru/sitemap.xml          # 200
```
