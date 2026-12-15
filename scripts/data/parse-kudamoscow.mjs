#!/usr/bin/env node
// Парсер событий kudamoscow.ru /event/fun/ — только длительные (≥7 дней)
// и ещё не закончившиеся. Контент сайта НЕ копируем (кроме фактов: название,
// адрес, даты, цена); описания свои, фото — заглушки.
//
//   node scripts/data/parse-kudamoscow.mjs --limit=60
//   node scripts/data/parse-kudamoscow.mjs --limit=200 --out=/tmp/kuda.json
import { readFile, writeFile } from 'node:fs/promises'

const LIMIT = Math.max(1, Number(process.argv.find((a) => a.startsWith('--limit='))?.split('=')[1] || '60'))
const OUT = process.argv.find((a) => a.startsWith('--out='))?.split('=')[1] || '/tmp/kudamoscow-events.json'
const UA = 'vykhodnye-v-moskve/1.0 (data enrichment; github.com/VIKHREVPROJECT)'
const BASE = 'https://kudamoscow.ru'
const CATEGORY_PATHS = new Set(['fun', 'free', 'show', 'fest', 'kids', 'sport', 'concert', 'performance', 'learn', 'all'])
const now = Date.now()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function norm(value) {
  return String(value ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[«»".,()/\\]/g, ' ').replace(/\s+/g, ' ').trim()
}

function tokens(value) {
  return new Set(norm(value).split(' ').filter((w) => w.length >= 4))
}

function distanceKm(a, b, c, d) {
  const R = 6371
  const rad = (x) => (x * Math.PI) / 180
  const h = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

function date(t) {
  const d = new Date(t)
  return Number.isFinite(d.getTime()) ? d : null
}

function formatDate(t) {
  const d = date(t)
  if (!d) return ''
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

async function fetchText(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html' } })
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return r.text()
}

async function geocode(address) {
  const r = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(`${address}, Москва`)}`,
    { headers: { 'user-agent': UA, accept: 'application/json' } },
  )
  if (!r.ok) return null
  const hit = (await r.json())[0]
  if (!hit) return null
  const lat = Number(hit.lat)
  const lon = Number(hit.lon)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  return { lat, lon }
}

const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const eventUrls = new Set()
for (let page = 1; page <= 40 && eventUrls.size < LIMIT; page += 1) {
  const url = page === 1 ? `${BASE}/event/fun/` : `${BASE}/event/fun/all/${page}/`
  let html
  try {
    html = await fetchText(url)
  } catch (error) {
    console.warn(`listing ${page}: ${error.message}`)
    break
  }
  const links = [...html.matchAll(/https:\/\/kudamoscow\.ru\/event\/([a-z0-9-]+)\//g)]
    .map((m) => m[0])
    .filter((link) => !CATEGORY_PATHS.has(new URL(link).pathname.split('/')[2] ?? ''))
  let added = 0
  for (const link of links) {
    if (eventUrls.size >= LIMIT) break
    if (!eventUrls.has(link)) {
      eventUrls.add(link)
      added += 1
    }
  }
  if (added === 0) break
  await sleep(700)
}

let short = 0
let expired = 0
let noDate = 0
let matched = 0
const events = []

for (const url of eventUrls) {
  try {
    const html = await fetchText(url)
    const scripts = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)]
    let event = null
    for (const [, raw] of scripts) {
      try {
        const parsed = JSON.parse(raw)
        const graph = Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed]
        event = graph.find((item) => item['@type'] === 'Event')
        if (event) break
      } catch {
        // ignore broken JSON-LD
      }
    }
    if (!event) {
      noDate += 1
      continue
    }
    const start = date(event.startDate)
    const end = date(event.endDate ?? event.startDate)
    if (!start || !end) {
      noDate += 1
      continue
    }
    const days = (end.getTime() - start.getTime()) / 86400000
    if (days < 7) {
      short += 1
      continue
    }
    if (end.getTime() < now) {
      expired += 1
      continue
    }
    const address =
      event.location?.address?.streetAddress ??
      event.location?.name ??
      ''
    if (!address) {
      noDate += 1
      continue
    }
    const locationName = event.location?.name ?? ''
    const match = places.find((place) => {
      const distance = 0 // без координат: только по названию места/адресу
      const a = tokens(place.name)
      const b = tokens(locationName || event.name)
      const nameSimilar = a.size >= 2 && b.size >= 2 && [...a].filter((w) => b.has(w)).length / Math.min(a.size, b.size) >= 0.7
      const addrMatch = address.length > 5 && norm(place.address).includes(norm(address))
      return nameSimilar || addrMatch
    })
    if (match) {
      matched += 1
      continue
    }
    const coords = await geocode(address)
    await sleep(1100)
    if (!coords) {
      noDate += 1
      continue
    }
    const id = `kuda-${url.split('/event/')[1].replace(/\/$/, '')}`.slice(0, 80)
    const name = event.name.replace(/\s+/g, ' ').trim()
    const price = Number(event.offers?.price ?? 0) || 0
    events.push({
      id,
      category: 'active',
      name,
      address,
      lat: Number(coords.lat.toFixed(6)),
      lon: Number(coords.lon.toFixed(6)),
      photo: '/cat-active.jpg',
      description: `${name} — событие в Москве (${formatDate(start)} — ${formatDate(end)}).`,
      price,
      durationMin: 90,
      minAge: 0,
      kidsFriendly: true,
      indoor: true,
      eventStart: start.toISOString().slice(0, 10),
      eventEnd: end.toISOString().slice(0, 10),
      source: 'kudamoscow.ru',
      sourceUrl: url,
      estimatedFields: ['minAge', 'kidsFriendly', 'indoor', 'durationMin'],
    })
  } catch (error) {
    console.warn(`event ${url}: ${error.message}`)
  }
}

await writeFile(OUT, `${JSON.stringify(events, null, 2)}\n`)
console.log(
  `Событий: ${eventUrls.size}; добавлено (≥7 дней): ${events.length}; коротких: ${short}; ` +
    `истекших: ${expired}; без дат/координат: ${noDate}; совпало с местами: ${matched}; файл: ${OUT}`,
)
