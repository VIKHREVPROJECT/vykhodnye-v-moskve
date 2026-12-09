#!/usr/bin/env node
// Импорт музеев и парков Москвы из Wikidata (план Б по R-02, задача «Wikidata»).
//
// Что делает:
//   - SPARQL: объекты класса «музей» / «парк» в границах московской базы;
//   - строгий дедуп против текущей базы (по названию и координатам, любые категории);
//   - берёт краткое описание из русской Википедии, адрес и сайт из Wikidata;
//   - dry-run по умолчанию, --apply записывает data/places.json.
//
// Использование:
//   node scripts/data/import-wikidata.mjs
//   node scripts/data/import-wikidata.mjs --apply
import { readFile, writeFile, rename } from 'node:fs/promises'

const APPLY = process.argv.includes('--apply')
const BBOX = { latMin: 55.648, latMax: 55.853, lonMin: 37.44, lonMax: 37.78 }

const TARGETS = [
  {
    category: 'museum',
    qid: 'Q33506',
    word: /музе[йя]|галере|выставк|экспозиц/i,
    defaults: { price: 400, durationMin: 90, indoor: true },
  },
  {
    category: 'park',
    qid: 'Q22698',
    word: /парк|сад|лесопарк|сквер|бульвар/i,
    defaults: { price: 0, durationMin: 120, indoor: false },
  },
]

const UA = 'vykhodnye-v-moskve/1.0 (data enrichment; github.com/VIKHREVPROJECT)'

async function sparql(query) {
  const response = await fetch('https://query.wikidata.org/sparql?format=json', {
    method: 'POST',
    headers: {
      Accept: 'application/sparql-results+json',
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': UA,
    },
    body: new URLSearchParams({ query }),
  })
  if (!response.ok) throw new Error(`Wikidata ответила ${response.status}`)
  return response.json().then((data) => data.results.bindings)
}

function queryFor(qid) {
  return `
SELECT ?item ?itemLabel ?coord ?site ?addr ?article WHERE {
  ?item wdt:P31 wd:${qid} .
  SERVICE wikibase:box {
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerSouthWest "Point(${BBOX.lonMin} ${BBOX.latMin})"^^geo:wktLiteral .
    bd:serviceParam wikibase:cornerNorthEast "Point(${BBOX.lonMax} ${BBOX.latMax})"^^geo:wktLiteral .
  }
  OPTIONAL { ?item wdt:P856 ?site . }
  OPTIONAL { ?item wdt:P6375 ?addr . }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://ru.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "ru,en". }
}
LIMIT 1200
`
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

function cleanSite(value) {
  let site = String(value ?? '').trim().split(',')[0]
  if (!site || !/\./.test(site)) return null
  if (!/^https?:\/\//i.test(site)) site = `https://${site}`
  return site
}

async function wikiSummary(articleUrl) {
  if (!articleUrl) return null
  const title = decodeURIComponent(articleUrl.split('/wiki/')[1] ?? '')
  if (!title) return null
  const response = await fetch(
    `https://ru.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
    { headers: { 'User-Agent': UA, Accept: 'application/json' } },
  )
  if (!response.ok) return null
  const data = await response.json()
  if (data.type === 'disambiguation' || !data.extract) return null
  return data.extract.replace(/\s+/g, ' ').trim()
}

const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const ids = new Set(places.map((place) => place.id))
const created = []
const stats = []

for (const target of TARGETS) {
  let rows
  try {
    rows = await sparql(queryFor(target.qid))
  } catch (error) {
    console.error(`Wikidata (${target.category}): ${error.message}`)
    continue
  }

  let checked = 0
  let duplicates = 0
  let unsuitable = 0

  for (const row of rows) {
    const match = row.coord?.value?.match(/Point\(([-\d.]+) ([-\d.]+)\)/)
    if (!match) continue
    const lon = Number(match[1])
    const lat = Number(match[2])
    const name = String(row.itemLabel?.value ?? '').trim()
    if (!name || name.startsWith('Q')) continue
    if (lat < BBOX.latMin || lat > BBOX.latMax) continue
    if (lon < BBOX.lonMin || lon > BBOX.lonMax) continue
    checked += 1

    // Дедуп: похожее название в любой категории или очень близкая точка.
    const isDuplicate = places.some((place) => {
      if (!Number.isFinite(place.lat)) return false
      const distance = haversineKm(lat, lon, place.lat, place.lon)
      const a = tokens(place.name)
      const b = tokens(name)
      const similarity = a.size && b.size ? [...a].filter((w) => b.has(w)).length / Math.min(a.size, b.size) : 0
      return distance < 0.15 || similarity >= 0.7
    })
    if (isDuplicate) {
      duplicates += 1
      continue
    }

    const summary = await wikiSummary(row.article?.value)
    if (!summary || !target.word.test(summary)) {
      unsuitable += 1
      continue
    }

    // Не плодим странные объекты: больницы/храмы/памятники в музеи не берём.
    if (target.category === 'museum' && /больниц|церков|храм|памятник архитектур|памятник истории/i.test(name)) {
      unsuitable += 1
      continue
    }

    let id = `${target.category}-${slug(name)}`
    let unique = id
    let n = 2
    while (ids.has(unique)) unique = `${id}-${n++}`
    ids.add(unique)

    created.push({
      id: unique,
      category: target.category,
      name,
      address: String(row.addr?.value ?? '').replace(/\s+/g, ' ').trim() || 'Москва',
      lat,
      lon,
      photo: `/cat-${target.category}.jpg`,
      description: summary.slice(0, 300),
      price: target.defaults.price,
      durationMin: target.defaults.durationMin,
      minAge: 0,
      kidsFriendly: true,
      indoor: target.defaults.indoor,
      ...(cleanSite(row.site?.value) ? { website: cleanSite(row.site.value) } : {}),
      source: 'wikidata',
      estimatedFields: ['price', 'durationMin', 'minAge', 'kidsFriendly', 'indoor'],
    })
  }

  stats.push({ category: target.category, rows: rows.length, checked, duplicates, unsuitable, created: created.filter((p) => p.category === target.category).length })
}

for (const stat of stats) {
  console.log(
    `${stat.category}: строк ${stat.rows}, проверено ${stat.checked}, дублей ${stat.duplicates}, ` +
      `не подошли ${stat.unsuitable}, новых ${stat.created}`,
  )
}
console.log(`\nВсего новых: ${created.length} (из ${places.length})`)
created.slice(0, 15).forEach((place) => console.log(`- ${place.name} | ${place.address} | ${place.description.slice(0, 70)}…`))

if (!APPLY) {
  console.log('\n(dry-run: добавьте --apply)')
} else {
  places.push(...created)
  const tmp = 'data/places.json.tmp'
  await writeFile(tmp, `${JSON.stringify(places, null, 2)}\n`)
  await rename(tmp, 'data/places.json')
  console.log(`✅ Добавлено ${created.length}, всего ${places.length}`)
}
