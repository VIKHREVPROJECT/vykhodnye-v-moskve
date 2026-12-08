#!/usr/bin/env node
// Импорт спортивных объектов (data.mos.ru, датасет 629) в data/places.json как active.
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

const DIR = process.env.SPORT_DIR || '/tmp/mos/629'
const APPLY = process.argv.includes('--apply')
const BBOX = { latMin: 55.648, latMax: 55.853, lonMin: 37.44, lonMax: 37.78 }

function norm(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[«»".,()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
function slug(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-zа-я0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}
function haversineKm(a, b, c, d) {
  const R = 6371
  const r = (x) => (x * Math.PI) / 180
  const dLat = r(c - a)
  const dLon = r(d - b)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
function cleanAddress(value) {
  let text = String(value ?? '').replace(/\s+/g, ' ').trim()
  text = text.replace(/^Российская Федерация,?\s*/i, '').replace(/^город Москва,?\s*/i, '')
  text = text.replace(/^внутригородская территория[^,]*,\s*/i, '')
  return text || null
}
function fmtHours(value) {
  if (!Array.isArray(value) || value.length === 0) return null
  return value
    .map((x) => `${x.DayOfWeek ?? ''} ${x.Hours ?? ''}`.trim())
    .filter(Boolean)
    .join('; ')
}

const files = (await readdir(DIR)).filter((f) => f.endsWith('.json'))
const raw = JSON.parse(await readFile(join(DIR, files[0]), 'utf8'))
const rows = Array.isArray(raw) ? raw : (raw.data ?? raw.rows ?? [])
const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const existingNames = new Set(places.map((p) => norm(p.name)))
const existingCoords = places.filter((p) => p.lat && p.lon)
const ids = new Set(places.map((p) => p.id))

let inBbox = 0
let dup = 0
const created = []

for (const row of rows) {
  const lat = row.geodata_center?.coordinates?.[1]
  const lon = row.geodata_center?.coordinates?.[0]
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue
  if (lat < BBOX.latMin || lat > BBOX.latMax || lon < BBOX.lonMin || lon > BBOX.lonMax) continue
  inBbox += 1

  const name = String(row.CommonName ?? row.ShortName ?? row.FullName ?? '').replace(/\s+/g, ' ').trim()
  if (!name) continue
  if (existingNames.has(norm(name))) { dup += 1; continue }
  if (existingCoords.some((p) => haversineKm(p.lat, p.lon, lat, lon) < 0.06)) { dup += 1; continue }

  let id = `active-${slug(name)}`
  let unique = id
  let n = 2
  while (ids.has(unique)) unique = `${id}-${n++}`
  ids.add(unique)

  const address = cleanAddress(row.ObjectAddress?.[0]?.Address)
  const hours = fmtHours(row.WorkingHours)
  const services = Array.isArray(row.Services) ? row.Services.slice(0, 3).join(', ') : ''

  created.push({
    id: unique,
    category: 'active',
    name,
    ...(address ? { address } : {}),
    lat,
    lon,
    photo: '/cat-active.jpg',
    description: `${name} — ${row.Category ?? 'спортивный объект'} в Москве.${services ? ` Услуги: ${services}.` : ''}`,
    price: 0,
    durationMin: 90,
    minAge: 0,
    kidsFriendly: true,
    indoor: !/стадион|плоскостное|велодром|горнолыж/i.test(row.Category ?? ''),
    ...(hours ? { openingHours: hours } : {}),
    source: 'mosdata-sport',
    estimatedFields: ['price', 'durationMin', 'minAge', 'kidsFriendly', 'indoor'],
  })
  existingNames.add(norm(name))
}

console.log(`Всего: ${rows.length} | в bbox: ${inBbox} | дублей: ${dup} | новых: ${created.length}`)
created.slice(0, 8).forEach((p) => console.log('-', p.name, '|', p.address ?? '—'))

if (APPLY) {
  places.push(...created)
  await writeFile('data/places.json', `${JSON.stringify(places, null, 2)}\n`)
  console.log(`✅ Добавлено: ${created.length}. Всего: ${places.length}`)
} else {
  console.log('(dry-run: добавьте --apply)')
}
