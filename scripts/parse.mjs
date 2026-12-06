#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHttp } from './lib/http.mjs'
import { createNominatim } from './lib/sources/nominatim.mjs'
import { createWikipedia } from './lib/sources/wikipedia.mjs'
import { createOverpass } from './lib/sources/overpass.mjs'
import { normalizePlace } from './lib/normalize.mjs'
import { validatePlace } from './lib/validate.mjs'
import { savePhoto, writeJsonAtomic, writeTextAtomic } from './lib/store.mjs'

const args = process.argv.slice(2)

function getArg(name, fallback) {
  const index = args.indexOf(`--${name}`)
  if (index === -1) return fallback
  const value = args[index + 1]
  return value && !value.startsWith('--') ? value : true
}

const category = String(getArg('category', 'museum'))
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

const seed = JSON.parse(await readFile(`data/seeds/${category}.json`, 'utf8'))
const entries = seed.places.slice(0, limit)

const startedAt = Date.now()
const places = []
const errors = []

for (const entry of entries) {
  if (verbose) console.log(`→ ${entry.name}`)
  try {
    const geo = await nominatim.geocode(`${entry.address}, Москва`)
    if (!geo) throw new Error('не найдены координаты')

    const osm = await overpass
      .around({ lat: geo.lat, lon: geo.lon, category: seed.category })
      .catch(() => null)

    const wiki = await wikipedia.summary(entry.wikipedia)

    const place = normalizePlace({
      seed: entry,
      coords: geo,
      wiki,
      osm,
      category: seed.category,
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

if (!dryRun) {
  await writeJsonAtomic(output, places)
}

const report = renderReport({ category, total: entries.length, places, errors, startedAt })
console.log(`\n${report}`)

if (!dryRun) {
  const reportName = `${new Date().toISOString().slice(0, 10)}-${category}.md`
  await writeTextAtomic(join('docs/reports', reportName), `${report}\n`)
}

function renderReport({ category, total, places, errors, startedAt }) {
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
  const withHours = places.filter((place) => place.openingHours).length
  const lines = [
    '# Отчёт прогона парсера',
    '',
    `- **Дата:** ${new Date().toISOString()}`,
    `- **Категория:** ${category}`,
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
      '| id | Название | Цена | Часы |',
      '|----|----------|------|------|',
    )
    for (const place of places) {
      lines.push(`| ${place.id} | ${place.name} | ${place.price} ₽ | ${place.openingHours || '—'} |`)
    }
    lines.push('')
  }

  return lines.join('\n')
}
