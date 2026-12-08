#!/usr/bin/env node
// Импорт учреждений культуры из data.mos.ru (датасет 3101) в data/places.json.
// Использование: node scripts/import-mosdata.mjs [--apply]
import { readFile, writeFile } from 'node:fs/promises'

const SOURCE = process.env.MOSDATA || '/tmp/mos/3101/data-3101-08-12-2026.json'
const APPLY = process.argv.includes('--apply')

// Охват: как у текущей базы (Центр + ближайшие)
const BBOX = { latMin: 55.648, latMax: 55.853, lonMin: 37.44, lonMax: 37.78 }

// Порядок важен: «кинотеатр» проверяем раньше «театр» (иначе кино уходит в театры).
const CATEGORY_MAP = [
  [/музей/i, 'museum'],
  [/выставочный зал/i, 'gallery'],
  [/кинотеатр/i, 'cinema'],
  [/театр/i, 'theatre'],
  [/парк культуры и отдыха/i, 'park'],
]
const DEFAULTS = {
  museum: { price: 500, durationMin: 90, indoor: true, label: 'Музей' },
  gallery: { price: 300, durationMin: 60, indoor: true, label: 'Галерея' },
  theatre: { price: 1500, durationMin: 150, indoor: true, label: 'Театр' },
  cinema: { price: 400, durationMin: 120, indoor: true, label: 'Кинотеатр' },
  park: { price: 0, durationMin: 120, indoor: false, label: 'Парк' },
}
const DAYS = {
  понедельник: 'Пн',
  вторник: 'Вт',
  среда: 'Ср',
  четверг: 'Чт',
  пятница: 'Пт',
  суббота: 'Сб',
  воскресенье: 'Вс',
}
const ORDER = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

function norm(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[«»".,()]/g, ' ')
    .replace(/\bимени\b|\bим\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokens(value) {
  return new Set(norm(value).split(' ').filter((word) => word.length >= 4))
}

// Содержится ли «короткое» название в «длинном» хотя бы на 80%
function containedName(short, long) {
  const a = tokens(short)
  const b = tokens(long)
  const [small, big] = a.size <= b.size ? [a, b] : [b, a]
  if (small.size < 2) return false
  let inter = 0
  for (const word of small) if (big.has(word)) inter += 1
  return inter / small.size >= 0.8
}

// Только схлопываем пробелы (названия вроде «Театр на Таганке» не трогаем)
function cleanName(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim()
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
  const toRad = (x) => (x * Math.PI) / 180
  const dLat = toRad(c - a)
  const dLon = toRad(d - b)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a)) * Math.cos(toRad(c)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

function mapCategory(category, name) {
  // Кинотеатр по названию — даже если в датасете категория «театр» (Москино)
  if (/кинотеатр/i.test(String(name ?? ''))) return 'cinema'
  for (const [re, mapped] of CATEGORY_MAP) if (re.test(category)) return mapped
  return null
}

function formatHours(hours) {
  if (!Array.isArray(hours) || hours.length === 0) return null
  const byDay = {}
  for (const item of hours) {
    const day = DAYS[String(item.DayOfWeek ?? '').toLowerCase()]
    if (day) byDay[day] = String(item.Hours ?? '').replace(/\s+/g, ' ')
  }
  const parts = []
  let i = 0
  while (i < ORDER.length) {
    const value = byDay[ORDER[i]] ?? 'выходной'
    let j = i
    while (j + 1 < ORDER.length && (byDay[ORDER[j + 1]] ?? 'выходной') === value) j += 1
    if (value !== 'выходной') {
      const range = i === j ? ORDER[i] : `${ORDER[i]}-${ORDER[j]}`
      parts.push(`${range} ${value.replace('-', '–')}`)
    }
    i = j + 1
  }
  return parts.length > 0 ? parts.join('; ') : null
}

function cleanWebsite(value) {
  let site = String(Array.isArray(value) ? (value[0]?.WebSite ?? value[0]?.Website ?? '') : (value ?? '')).trim()
  if (!site) return null
  site = site.split(',')[0].trim()
  if (!/^https?:\/\//i.test(site)) site = `https://${site.replace(/^\/+/, '')}`
  return site
}

const raw = JSON.parse(await readFile(SOURCE, 'utf8'))
const rows = Array.isArray(raw) ? raw : (raw.data ?? raw.rows ?? raw.items ?? [])
const places = JSON.parse(await readFile('data/places.json', 'utf8'))

const existingNames = new Set(places.map((p) => norm(p.name)))
const existingCoords = places.filter((p) => p.lat && p.lon)
const ids = new Set(places.map((p) => p.id))

let candidates = 0
let inScope = 0
let duplicates = 0
const created = []
const byCategory = {}

for (const row of rows) {
  const category = mapCategory(row.Category, row.CommonName)
  if (!category) continue
  candidates += 1

  const lat = Number.parseFloat(row.Lattitude_WGS84)
  const lon = Number.parseFloat(row.Longitude_WGS84)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue
  if (lat < BBOX.latMin || lat > BBOX.latMax || lon < BBOX.lonMin || lon > BBOX.lonMax) continue
  inScope += 1

  const name = String(row.CommonName ?? row.FullName ?? '').trim()
  if (!name) continue
  const key = norm(name)

  const dup =
    existingNames.has(key) ||
    places.some((p) => containedName(p.name, name) || containedName(name, p.name)) ||
    existingCoords.some(
      (p) => p.category === category && haversineKm(p.lat, p.lon, lat, lon) < 0.08,
    )
  if (dup) {
    duplicates += 1
    continue
  }

  const defaults = DEFAULTS[category]
  let id = `${category}-${slug(name)}`
  if (!id || id === `${category}-`) id = `${category}-mos-${row.global_id ?? row.ID}`
  let unique = id
  let n = 2
  while (ids.has(unique)) unique = `${id}-${n++}`
  ids.add(unique)

  const history = String(row.HistoricalInfo ?? '').replace(/\s+/g, ' ').trim()
  const description = history
    ? history.slice(0, 320) + (history.length > 320 ? '…' : '')
    : `${name} — ${defaults.label} в Москве.`

  const address = String(row.Location ?? '').replace(/\s+/g, ' ').trim() || null
  const website = cleanWebsite(row.WebSite)
  const openingHours = formatHours(row.WorkingHours)

  created.push({
    id: unique,
    category,
    name,
    ...(address ? { address } : {}),
    lat,
    lon,
    photo: `/cat-${category}.jpg`,
    description,
    price: defaults.price,
    durationMin: defaults.durationMin,
    minAge: 0,
    kidsFriendly: true,
    indoor: defaults.indoor,
    ...(openingHours ? { openingHours } : {}),
    ...(website ? { website } : {}),
    source: 'mosdata',
    estimatedFields: ['price', 'durationMin', 'minAge', 'kidsFriendly', 'indoor'],
  })
  byCategory[category] = (byCategory[category] ?? 0) + 1
  existingNames.add(key)
}

console.log(`Всего в датасете: ${rows.length}`)
console.log(`Кандидатов наших категорий: ${candidates}`)
console.log(`В охвате (bbox): ${inScope}`)
console.log(`Дублей: ${duplicates}`)
console.log(`Новых: ${created.length}`, byCategory)
console.log('\nПримеры:')
for (const p of created.slice(0, 10)) {
  console.log(`- [${p.category}] ${p.name} | ${p.address ?? '—'} | ${p.openingHours ?? 'часы?'}`)
}

if (APPLY) {
  places.push(...created)
  await writeFile('data/places.json', `${JSON.stringify(places, null, 2)}\n`)
  console.log(`\n✅ Добавлено в data/places.json: ${created.length}. Всего: ${places.length}`)
} else {
  console.log('\n(dry-run: добавьте --apply, чтобы записать)')
}
