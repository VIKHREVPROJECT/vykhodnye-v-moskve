#!/usr/bin/env node
// Слияние одобренных UGC-заявок в базу мест.
//
// Заявки берутся из SQLite (data/app.db), при отсутствии — из
// data/suggestions-export.json (старый формат).
//   node scripts/data/merge-suggestions.mjs            # dry-run
//   node scripts/data/merge-suggestions.mjs --apply    # записать
//   node scripts/data/merge-suggestions.mjs --db=/path/app.db
//
// Адрес геокодируется через Nominatim (OpenStreetMap), 1 запрос/сек.
// Дубли отсекаются по названию и координатам; уже добавленные — по suggestionId.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { openDatabase } from '../../server/db.mjs'

const APPLY = process.argv.includes('--apply')
const PLACES_FILE = process.env.PLACES_FILE || 'data/places.json'
const DB_PATH =
  (process.argv.find((arg) => arg.startsWith('--db='))?.slice('--db='.length) ??
    process.env.DB_PATH) ||
  join(process.env.DATA_DIR || 'data', 'app.db')
const SUGGESTIONS_FILE = process.env.SUGGESTIONS_FILE || 'data/suggestions-export.json'
const BBOX = { latMin: 55.1, latMax: 56.1, lonMin: 36.8, lonMax: 38.0 }
const UA = 'vykhodnye-v-moskve/1.0 (data merge; github.com/VIKHREVPROJECT)'

const DEFAULTS = {
  museum: { price: 400, durationMin: 90, indoor: true, label: 'Музей' },
  gallery: { price: 300, durationMin: 60, indoor: true, label: 'Галерея' },
  theatre: { price: 1500, durationMin: 150, indoor: true, label: 'Театр' },
  cinema: { price: 400, durationMin: 120, indoor: true, label: 'Кинотеатр' },
  park: { price: 0, durationMin: 120, indoor: false, label: 'Парк' },
  active: { price: 0, durationMin: 90, indoor: false, label: 'Активное место' },
}

function norm(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»".,()/\\]/g, ' ')
    .replace(/\bимени\b|\bим\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokens(value) {
  return new Set(norm(value).split(' ').filter((word) => word.length >= 4))
}

function haversineKm(a, b, c, d) {
  const R = 6371
  const r = (x) => (x * Math.PI) / 180
  const dLat = r(c - a)
  const dLon = r(d - b)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

function slug(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-zа-я0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

let lastGeocodeAt = 0
async function geocode(address) {
  const wait = 1100 - (Date.now() - lastGeocodeAt)
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
  lastGeocodeAt = Date.now()

  const query = `${address}, Москва, Россия`
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`
  const response = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'ru', Accept: 'application/json' },
  })
  if (!response.ok) throw new Error(`Nominatim HTTP ${response.status}`)
  const results = await response.json()
  const hit = results[0]
  if (!hit) return null
  const lat = Number(hit.lat)
  const lon = Number(hit.lon)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  if (lat < BBOX.latMin || lat > BBOX.latMax || lon < BBOX.lonMin || lon > BBOX.lonMax) {
    return null
  }
  return { lat, lon, displayName: hit.display_name }
}

const places = JSON.parse(await readFile(PLACES_FILE, 'utf8'))
let suggestions
let db = null
if (existsSync(DB_PATH)) {
  db = openDatabase(DB_PATH)
  suggestions = db
    .prepare("SELECT * FROM suggestions WHERE status = 'approved'")
    .all()
    .map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      address: row.address,
      lat: row.lat,
      lon: row.lon,
      website: row.website,
      description: row.description,
      openingHours: row.opening_hours,
      photo: row.photo,
      consent: Boolean(row.consent),
      contact: row.contact,
      createdAt: row.created_at,
    }))
  console.log(`Заявки: SQLite ${DB_PATH} (${suggestions.length} approved)`)
} else {
  try {
    suggestions = JSON.parse(await readFile(SUGGESTIONS_FILE, 'utf8')).filter(
      (item) => item.status === 'approved',
    )
    console.log(`Заявки: JSON ${SUGGESTIONS_FILE} (${suggestions.length} approved)`)
  } catch {
    console.error(`Не найден ни ${DB_PATH}, ни ${SUGGESTIONS_FILE}`)
    process.exit(1)
  }
}

const approved = suggestions
const created = []
const skipped = []

for (const suggestion of approved) {
  const name = String(suggestion.name ?? '').trim()
  const category = String(suggestion.category ?? '')
  const address = String(suggestion.address ?? '').trim()

  if (!name || !DEFAULTS[category] || !address) {
    skipped.push({ name, reason: 'неполные данные' })
    continue
  }
  if (places.some((place) => place.suggestionId === suggestion.id)) {
    skipped.push({ name, reason: 'уже добавлено' })
    continue
  }

  let coords = null
  const providedLat = Number(suggestion.lat)
  const providedLon = Number(suggestion.lon)
  if (
    Number.isFinite(providedLat) &&
    Number.isFinite(providedLon) &&
    providedLat >= BBOX.latMin &&
    providedLat <= BBOX.latMax &&
    providedLon >= BBOX.lonMin &&
    providedLon <= BBOX.lonMax
  ) {
    coords = { lat: providedLat, lon: providedLon }
  } else {
    try {
      coords = await geocode(address)
    } catch (error) {
      skipped.push({ name, reason: `геокодер: ${error.message}` })
      continue
    }
  }
  if (!coords) {
    skipped.push({ name, reason: 'адрес не найден' })
    continue
  }

  const duplicate = places.find((place) => {
    if (!Number.isFinite(place.lat)) return false
    const distance = haversineKm(coords.lat, coords.lon, place.lat, place.lon)
    const a = tokens(place.name)
    const b = tokens(name)
    const similarity = a.size && b.size ? [...a].filter((word) => b.has(word)).length / Math.min(a.size, b.size) : 0
    return distance < 0.15 || similarity >= 0.7
  })
  if (duplicate) {
    skipped.push({ name, reason: `дубль: ${duplicate.name}` })
    continue
  }

  let id = `ugc-${slug(name)}`
  let unique = id
  let n = 2
  while (places.some((place) => place.id === unique)) unique = `${id}-${n++}`

  const defaults = DEFAULTS[category]
  const description = String(suggestion.description ?? suggestion.comment ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
  const photo =
    suggestion.photo && suggestion.consent && /^https?:\/\//i.test(suggestion.photo)
      ? suggestion.photo
      : `/cat-${category}.jpg`
  const place = {
    id: unique,
    category,
    name,
    address,
    lat: Number(coords.lat.toFixed(6)),
    lon: Number(coords.lon.toFixed(6)),
    photo,
    description: description.length >= 10 ? description : `${name} — ${defaults.label} в Москве.`,
    price: defaults.price,
    durationMin: defaults.durationMin,
    minAge: 0,
    kidsFriendly: true,
    indoor: defaults.indoor,
    ...(suggestion.openingHours ? { openingHours: String(suggestion.openingHours).slice(0, 120) } : {}),
    ...(suggestion.website ? { website: suggestion.website } : {}),
    source: 'ugc',
    suggestionId: suggestion.id,
    estimatedFields: ['price', 'durationMin', 'minAge', 'kidsFriendly', 'indoor'],
  }
  places.push(place)
  created.push(place)
}

for (const item of created) {
  console.log(`+ ${item.name} | ${item.category} | ${item.lat},${item.lon} | ${item.id}`)
}
for (const item of skipped) {
  console.log(`- пропуск: ${item.name || '—'} (${item.reason})`)
}
console.log(`\nОдобрено заявок: ${approved.length}; добавлено: ${created.length}; пропущено: ${skipped.length}`)

if (!APPLY) {
  console.log('(dry-run: добавьте --apply)')
} else if (created.length > 0) {
  const tmp = `${PLACES_FILE}.tmp`
  await writeFile(tmp, `${JSON.stringify(places, null, 2)}\n`)
  await rename(tmp, PLACES_FILE)
  if (db) {
    const upsert = db.prepare(`
      INSERT INTO places (id, name, category, address, lat, lon, description, price,
        duration_min, min_age, kids_friendly, indoor, opening_hours, website, photo,
        photos, source, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name, category = excluded.category, address = excluded.address,
        lat = excluded.lat, lon = excluded.lon, description = excluded.description,
        price = excluded.price, duration_min = excluded.duration_min,
        min_age = excluded.min_age, kids_friendly = excluded.kids_friendly,
        indoor = excluded.indoor, opening_hours = excluded.opening_hours,
        website = excluded.website, photo = excluded.photo, photos = excluded.photos,
        source = excluded.source, updated_at = datetime('now')
    `)
    const mark = db.prepare('UPDATE suggestions SET merged_place_id = ? WHERE id = ?')
    for (const item of created) {
      upsert.run(
        item.id,
        item.name,
        item.category,
        item.address,
        item.lat,
        item.lon,
        item.description,
        item.price,
        item.durationMin,
        item.minAge,
        item.kidsFriendly ? 1 : 0,
        item.indoor ? 1 : 0,
        item.openingHours ?? null,
        item.website ?? null,
        item.photo ?? null,
        item.photos ? JSON.stringify(item.photos) : null,
        item.source ?? null,
      )
      mark.run(item.id, item.suggestionId)
    }
  }
  console.log(`✅ ${PLACES_FILE}: ${places.length} мест`)
} else {
  console.log('Нечего записывать')
}
