#!/usr/bin/env node
// Парсер музеев «Узнай Москву» (um.mos.ru) для обогащения базы.
//
// Материалы сайта — CC BY 3.0 (нужна ссылка на первоисточник), robots разрешает.
// Берём только музеи: name/address/coords/часы/цену/сайт/фото/краткое описание.
//
//   node scripts/data/parse-um.mjs --limit=20
//   node scripts/data/parse-um.mjs --limit=414 --out=data/um-museums.json
//
// В базу ничего не пишет: результат — JSON-превью для проверки и слияния.
import { readFile, writeFile } from 'node:fs/promises'

const API = 'https://um.mos.ru/api/v2'
const UA = 'vykhodnye-v-moskve/1.0 (data enrichment; github.com/VIKHREVPROJECT)'
const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const found = args.find((item) => item.startsWith(`--${name}=`))
  return found ? found.slice(name.length + 3) : fallback
}
const LIMIT = Math.max(1, Number(arg('limit', '20')) || 20)
const OUT = arg('out', '/tmp/um-museums.json')
const BBOX = { latMin: 55.1, latMax: 56.1, lonMin: 36.8, lonMax: 38.0 }

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function stripHtml(value) {
  return String(value ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&amp;/g, '&')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

function norm(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»".,()/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokens(value) {
  return new Set(norm(value).split(' ').filter((word) => word.length >= 4))
}

function distanceKm(a, b, c, d) {
  const R = 6371
  const rad = (x) => (x * Math.PI) / 180
  const dLat = rad(c - a)
  const dLon = rad(d - b)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

function parsePrice(text) {
  const lower = text.toLowerCase()
  if (/бесплатн/.test(lower)) return 0
  const numbers = [...text.matchAll(/(\d[\d\s]{2,})\s*(?:₽|руб)/gi)]
    .map((match) => Number(match[1].replace(/\s/g, '')))
    .filter((value) => Number.isFinite(value) && value > 0)
  if (numbers.length === 0) return 0
  return Math.min(...numbers)
}

function cleanHours(raw) {
  let text = stripHtml(raw)
  const cut = text.search(/Как добраться|Расположение|Адрес/i)
  if (cut > 0) text = text.slice(0, cut)
  return text.replace(/\n+/g, '; ').replace(/\s+/g, ' ').trim().slice(0, 220)
}

function parseDuration(text) {
  const match = text.match(/(\d{2,3})\s*минут/i)
  if (match) return Math.max(30, Number(match[1]))
  return 90
}

async function getJson(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json', 'Accept-Language': 'ru' },
  })
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response.json()
}

const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const preview = []
const seen = new Set()
let slubs = []

for (let page = 1; page <= 40 && slubs.length < LIMIT; page += 1) {
  const data = await getJson(`${API}/museums?page=${page}`)
  const items = data.result ?? []
  if (items.length === 0) break
  for (const item of items) {
    if (slubs.length >= LIMIT) break
    if (!seen.has(item.slug)) {
      seen.add(item.slug)
      slubs.push(item.slug)
    }
  }
  await sleep(1100)
}

let withHours = 0
let withPrice = 0
let withPhoto = 0
let matched = 0
let noCoords = 0

for (const slug of slubs) {
  try {
    const item = await getJson(`${API}/museums/${slug}`)
    const [lat, lon] = item.coordinates ?? []
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      noCoords += 1
      continue
    }
    const publishAt = item.publishAt ? Date.parse(item.publishAt) : null
    const unpublishAt = item.unpublishAt ? Date.parse(item.unpublishAt) : null
    if (unpublishAt && unpublishAt < Date.now()) {
      noCoords += 1
      continue
    }
    if (publishAt && unpublishAt && unpublishAt - publishAt < 7 * 24 * 60 * 60 * 1000) {
      noCoords += 1
      continue
    }
    if (
      lat < BBOX.latMin ||
      lat > BBOX.latMax ||
      lon < BBOX.lonMin ||
      lon > BBOX.lonMax ||
      !item.name ||
      !item.address
    ) {
      noCoords += 1
      continue
    }
    const images = (item.mediaFiles?.images ?? [])
      .filter((image) => image.active !== false && image.file)
      .map((image) => `https://um.mos.ru${image.file}`)
    const photo = images[0] ?? ''
    const hours = cleanHours(item.workingHours)
    const priceText = stripHtml(item.price)
    const price = parsePrice(priceText)
    const duration = parseDuration(priceText || hours)
    const description = stripHtml(
      item.textBlocks?.[0]?.textText || item.announce || '',
    ).slice(0, 400)

    const existing = places.find((place) => {
      const distance = distanceKm(lat, lon, place.lat, place.lon)
      const a = tokens(place.name)
      const b = tokens(item.name)
      const nameSimilar =
        a.size >= 2 && b.size >= 2
          ? [...a].filter((word) => b.has(word)).length / Math.min(a.size, b.size) >= 0.7
          : false
      const exactName = norm(place.name) === norm(item.name)
      // Музей в том же здании, что галерея/клуб, — другое место: по координатам
      // склеиваем только музеи. Одинаковые названия в разных концах города — нет.
      return (
        (nameSimilar && distance < 2) ||
        (exactName && distance < 5) ||
        (place.category === 'museum' && distance < 0.05)
      )
    })

    if (existing) matched += 1
    if (hours) withHours += 1
    if (priceText) withPrice += 1
    if (photo) withPhoto += 1

    preview.push({
      umSlug: slug,
      sourceUrl: `https://um.mos.ru/museums/${slug}/`,
      matchedPlaceId: existing?.id ?? null,
      place: {
        id: existing?.id ?? `um-${slug}`,
        category: 'museum',
        name: item.name,
        address: item.address ?? '',
        lat: Number(lat.toFixed(6)),
        lon: Number(lon.toFixed(6)),
        photo: photo || `/cat-museum.jpg`,
        description: description || `${item.name} — музей в Москве.`,
        price: Number.isFinite(price) ? price : 0,
        durationMin: duration,
        minAge: 0,
        kidsFriendly: true,
        indoor: true,
        ...(hours ? { openingHours: hours } : {}),
        ...(item.contactWww ? { website: item.contactWww.trim() } : {}),
        source: 'um.mos.ru',
        sourceUrl: `https://um.mos.ru/museums/${slug}/`,
        license: 'CC BY 3.0',
        photoCredit: item.mediaFiles?.images?.[0]?.authorName ?? 'Узнай Москву',
        estimatedFields: ['minAge', 'kidsFriendly', 'indoor'],
      },
    })
  } catch (error) {
    console.warn(`✗ ${slug}: ${error.message}`)
  }
  await sleep(1100)
}

await writeFile(OUT, `${JSON.stringify(preview, null, 2)}\n`)
console.log(
  `Музеев: ${slubs.length}; в превью: ${preview.length}; ` +
    `совпало с базой: ${matched}; новых: ${preview.length - matched}; ` +
    `с часами: ${withHours}, с ценой: ${withPrice}, с фото: ${withPhoto}, без координат: ${noCoords}`,
)
console.log(`Результат: ${OUT}`)
