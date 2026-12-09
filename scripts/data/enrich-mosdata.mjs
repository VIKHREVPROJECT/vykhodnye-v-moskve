#!/usr/bin/env node
// Дозаполнение data/places.json из офлайн-выгрузок data.mos.ru
// (папка «MOSDATA - выгрузки», zip-архивы JSON).
//
// Что заполняет:
//   - openingHours — если у места ещё нет часов;
//   - website — если у места ещё нет сайта.
//
// Ничего не удаляет и не перезаписывает существующие значения.
// Совпадение — по координатам (≤ 120 м) и похожести названия (≥ 60%).
//
// Использование:
//   node scripts/data/enrich-mosdata.mjs                       # dry-run
//   node scripts/data/enrich-mosdata.mjs --apply               # записать
//   MOSDATA_DIR=/path/to/zips node scripts/data/enrich-mosdata.mjs
import { readFile, writeFile, readdir, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { formatMosHours, cleanMosWebsite } from '../lib/hours.mjs'

const DIR = process.env.MOSDATA_DIR || 'MOSDATA - выгрузки'
const APPLY = process.argv.includes('--apply')
const MAX_UNZIPPED_MB = 150

// Ручная проверка: похожие названия, но разные объекты — не дозаполняем.
const REJECT = new Set([
  'active-chistye-skate', // каток ≠ «Сквер на Чистопрудном бульваре»
  'theatre-moskovskiy-otkrytyy-teatr-kukol', // ≠ «Московский областной театр кукол»
])

const R = 6371
const toRad = (x) => (x * Math.PI) / 180

function norm(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»".,()\/\\]/g, ' ')
    .replace(/\bимени\b|\bим\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokens(value) {
  return new Set(norm(value).split(' ').filter((word) => word.length >= 4))
}

function haversineKm(a, b, c, d) {
  const dLat = toRad(c - a)
  const dLon = toRad(d - b)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a)) * Math.cos(toRad(c)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

// 0…1: какая доля слов короткого названия есть в длинном.
function nameSimilarity(a, b) {
  const sa = tokens(a)
  const sb = tokens(b)
  if (sa.size < 2 || sb.size < 2) return 0
  const [small, big] = sa.size <= sb.size ? [sa, sb] : [sb, sa]
  let common = 0
  for (const word of small) if (big.has(word)) common += 1
  return common / small.size
}

function rowCoordinates(row) {
  const center = row.geodata_center
  const coords = center && typeof center === 'object' ? center.coordinates : null
  if (Array.isArray(coords) && coords.length >= 2) {
    const lon = Number(coords[0])
    const lat = Number(coords[1])
    if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon }
  }
  const lat = Number.parseFloat(row.Lattitude_WGS84)
  const lon = Number.parseFloat(row.Longitude_WGS84)
  if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon }
  return null
}

function unzippedSizeMb(file) {
  try {
    const out = execFileSync('unzip', ['-l', file], { encoding: 'utf8' })
    const line = out
      .split('\n')
      .map((l) => l.trim())
      .find((l) => /^[0-9]+\s+file/i.test(l))
    return line ? Number.parseInt(line, 10) / 1024 / 1024 : 0
  } catch {
    return 0
  }
}

function readZipJson(file) {
  const out = execFileSync('unzip', ['-p', file], {
    encoding: 'utf8',
    maxBuffer: MAX_UNZIPPED_MB * 1024 * 1024,
  })
  return JSON.parse(out)
}

async function collectRows() {
  const files = (await readdir(DIR)).filter((f) => f.toLowerCase().endsWith('.zip'))
  const rows = []
  let skipped = 0
  const perFile = []

  for (const file of files) {
    const path = join(DIR, file)
    const size = unzippedSizeMb(path)
    if (size > MAX_UNZIPPED_MB) {
      skipped += 1
      perFile.push({ file, size, rows: 0, withHours: 0, skipped: true })
      continue
    }
    let raw
    try {
      raw = readZipJson(path)
    } catch {
      skipped += 1
      perFile.push({ file, size, rows: 0, withHours: 0, skipped: true })
      continue
    }
    const list = Array.isArray(raw) ? raw : (raw.data ?? raw.rows ?? raw.items ?? [])
    if (!Array.isArray(list) || list.length === 0) continue
    let withHours = 0
    for (const row of list) {
      if (!row || typeof row !== 'object') continue
      const hours = formatMosHours(row.WorkingHours)
      if (!hours) continue
      const coords = rowCoordinates(row)
      if (!coords) continue
      const name = String(
        row.CommonName ?? row.Name ?? row.ObjectName ?? row.FullName ?? '',
      ).trim()
      if (!name) continue
      withHours += 1
      rows.push({
        name,
        hours,
        site: cleanMosWebsite(row.WebSite),
        ...coords,
        file,
      })
    }
    perFile.push({ file, size, rows: list.length, withHours })
  }

  return { rows, perFile, skipped }
}

const { rows, perFile, skipped } = await collectRows()
const places = JSON.parse(await readFile('data/places.json', 'utf8'))

console.log(`Выгрузок: ${perFile.length} (пропущено крупных/битых: ${skipped})`)
console.log(`Строк с часами и координатами: ${rows.length}`)

let hoursFilled = 0
let sitesFilled = 0
const samples = []

for (const place of places) {
  if (REJECT.has(place.id)) continue
  if (!Number.isFinite(place.lat) || !Number.isFinite(place.lon)) continue

  // Парки — крупные объекты: центр в выгрузке может быть в 100–300 м от нашей
  // точки. Зато названия у них уникальные, поэтому требуем более высокую
  // похожесть и не даём радиус другим категориям.
  const isPark = place.category === 'park'
  const maxDistanceKm = isPark ? 0.3 : 0.12
  const minSimilarity = isPark ? 0.75 : 0.6

  let best = null
  for (const row of rows) {
    const distanceKm = haversineKm(place.lat, place.lon, row.lat, row.lon)
    if (distanceKm > maxDistanceKm) continue
    const similarity = nameSimilarity(place.name, row.name)
    if (similarity < minSimilarity) continue
    const score = similarity * 100 - distanceKm * 100
    if (!best || score > best.score) best = { row, score, similarity, distanceKm }
  }
  if (!best) continue

  let touched = false
  if (!place.openingHours) {
    place.openingHours = best.row.hours
    hoursFilled += 1
    touched = true
  }
  if (!place.website && best.row.site) {
    place.website = best.row.site
    sitesFilled += 1
    touched = true
  }
  if (touched && samples.length < 8) {
    samples.push(
      `- ${place.name} → ${best.row.name} (${Math.round(best.distanceKm * 1000)} м, ` +
        `${best.similarity.toFixed(2)}): ${place.openingHours ?? '—'}`,
    )
  }
}

const total = places.length
const withHours = places.filter((p) => p.openingHours).length

console.log(`Дозаполнено часов: ${hoursFilled}`)
console.log(`Дозаполнено сайтов: ${sitesFilled}`)
samples.forEach((line) => console.log(line))
console.log(`Часы работы: ${withHours}/${total} (${Math.round((withHours / total) * 100)}%)`)

if (!APPLY) {
  console.log('(dry-run: добавьте --apply)')
} else {
  const tmp = 'data/places.json.tmp'
  await writeFile(tmp, `${JSON.stringify(places, null, 2)}\n`)
  await rename(tmp, 'data/places.json')
  console.log('✅ data/places.json обновлён')
}
