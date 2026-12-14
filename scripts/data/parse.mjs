#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHttp } from '../lib/http.mjs'
import { createNominatim } from '../lib/sources/nominatim.mjs'
import { createWikipedia } from '../lib/sources/wikipedia.mjs'
import { createOverpass } from '../lib/sources/overpass.mjs'
import { normalizePlace } from '../lib/normalize.mjs'
import { validatePlace } from '../lib/validate.mjs'
import { savePhoto, writeJsonAtomic, writeTextAtomic } from '../lib/store.mjs'

const CATEGORIES = ['museum', 'gallery', 'theatre', 'cinema', 'park', 'active']

const args = process.argv.slice(2)

function getArg(name, fallback) {
  const index = args.indexOf(`--${name}`)
  if (index === -1) return fallback
  const value = args[index + 1]
  return value && !value.startsWith('--') ? value : true
}

const all = args.includes('--all')
const noHours = args.includes('--no-hours')
const categoryArg = String(getArg('category', 'museum'))
const limit = Number(getArg('limit', 10))
const output = String(getArg('out', 'data/places.json'))
const dryRun = args.includes('--dry-run')
const noCache = args.includes('--no-cache')
const verbose = args.includes('--verbose')

const config = JSON.parse(await readFile('config/parser.json', 'utf8'))
const http = createHttp({ ...config, cache: !noCache })
const nominatim = createNominatim(http)
const wikipedia = createWikipedia(http)
const overpass = createOverpass(http)

const categoryList = all ? CATEGORIES : [categoryArg]

const startedAt = Date.now()
const places = []
const errors = []
let total = 0

for (const category of categoryList) {
  let seed
  try {
    seed = JSON.parse(await readFile(`data/seeds/${category}.json`, 'utf8'))
  } catch {
    continue
  }

  for (const entry of seed.places.slice(0, limit)) {
    total += 1
    if (verbose) console.log(`→ [${category}] ${entry.name}`)
    try {
      const geo = await nominatim.geocode(`${entry.address}, Москва`)
      if (!geo) throw new Error('не найдены координаты')

      const osm = noHours
        ? null
        : await overpass
            .around({ lat: geo.lat, lon: geo.lon, category })
            .catch(() => null)

      const wiki = await wikipedia.summary(entry.wikipedia)

      const place = normalizePlace({
        seed: entry,
        coords: geo,
        wiki,
        osm,
        category,
      })

      if (wiki?.thumbnail && !dryRun) {
        const dest = join(config.photoDir, `${entry.id}.jpg`)
        const saved = await savePhoto(http, wiki.thumbnail, dest)
        if (saved) place.photo = `/places/${entry.id}.jpg`
      }
      if (!place.photo) place.photo = '/cat-museum.jpg'

      const problems = validatePlace(place)
      if (problems.length > 0) {
        errors.push({ id: entry.id, problems })
        if (verbose) console.warn(`  ✗ ${problems.join('; ')}`)
        continue
      }

      places.push(place)
      if (verbose) {
        const hours = place.openingHours ? ` · ${place.openingHours}` : ''
        console.log(`  ✓ ${place.address} (${place.lat}; ${place.lon})${hours}`)
      }
    } catch (error) {
      errors.push({ id: entry.id, problems: [String(error)] })
      if (verbose) console.warn(`  ✗ ${error}`)
    }
  }
}

if (!dryRun) {
  const force = args.includes('--force')
  let existing = []
  try {
    existing = JSON.parse(await readFile(output, 'utf8'))
  } catch {
    existing = []
  }
  if (Array.isArray(existing) && existing.length > places.length && !force) {
    console.error(
      `Отказ: ${output} содержит ${existing.length} мест, а парсер собрал ${places.length}. ` +
        'Запустите с --force, если действительно хотите заменить базу.',
    )
    process.exit(1)
  }
  await writeJsonAtomic(output, places)
}

const report = renderReport({
  scope: all ? 'все категории' : categoryArg,
  total,
  places,
  errors,
  startedAt,
})
console.log(`\n${report}`)

if (!dryRun) {
  const reportName = `${new Date().toISOString().slice(0, 10)}-${all ? 'all' : categoryArg}.md`
  await writeTextAtomic(join('docs/reports', reportName), `${report}\n`)
}

function renderReport({ scope, total, places, errors, startedAt }) {
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  const withHours = places.filter((place) => place.openingHours).length
  const lines = [
    '# Отчёт прогона парсера',
    '',
    `- **Дата:** ${new Date().toISOString()}`,
    `- **Охват:** ${scope}`,
    `- **Длительность:** ${seconds} с`,
    '',
    '| Метрика | Значение |',
    '|---------|----------|',
    `| Обработано | ${total} |`,
    `| В базу | ${places.length} |`,
    `| С часами работы | ${withHours} |`,
    `| Ошибок | ${errors.length} |`,
    '',
  ]

  if (errors.length > 0) {
    lines.push('## Ошибки', '', '| id | Проблема |', '|----|----------|')
    for (const error of errors) {
      lines.push(`| ${error.id} | ${error.problems.join('; ')} |`)
    }
    lines.push('')
  }

  if (places.length > 0) {
    lines.push(
      '## Записи',
      '',
      '| id | Категория | Название | Цена | Часы |',
      '|----|-----------|----------|------|------|',
    )
    for (const place of places) {
      lines.push(
        `| ${place.id} | ${place.category} | ${place.name} | ${place.price} ₽ | ${
          place.openingHours || '—'
        } |`,
      )
    }
    lines.push('')
  }

  return lines.join('\n')
}
