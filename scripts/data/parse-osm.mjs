#!/usr/bin/env node
// Полный обход OSM по Москве: музеи, галереи, театры, кино, парки, активный отдых.
// Только объекты с именем, адресом и координатами; ODbL-атрибуция в карточке.
//
//   node scripts/data/parse-osm.mjs --out=/tmp/osm-places.json --limit=5000
import { readFile, writeFile } from 'node:fs/promises'
import { createHttp } from '../lib/http.mjs'
import { findPlace, localizeHours, normalize, validCoords, tidy } from '../lib/catalog-parser.mjs'

const arg = (name, fallback) => {
  const found = process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))
  return found ? found.slice(name.length + 3) : fallback
}
const OUT = arg('out', '/tmp/osm-places.json')
const LIMIT = Math.max(1, Number(arg('limit', '5000')))
const ENDPOINT = arg('endpoint', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter')

const CATEGORY_LABEL = {
  museum: 'музей', gallery: 'галерея', theatre: 'театр', cinema: 'кинотеатр',
  park: 'парк', active: 'активный отдых',
}
const QUERY = `[out:json][timeout:180];
(
  nwr["tourism"="museum"](55.1,36.8,56.1,38.0);
  nwr["tourism"="gallery"](55.1,36.8,56.1,38.0);
  nwr["amenity"="theatre"](55.1,36.8,56.1,38.0);
  nwr["amenity"="cinema"](55.1,36.8,56.1,38.0);
  nwr["leisure"="park"](55.1,36.8,56.1,38.0);
  nwr["leisure"~"sports_centre|fitness_centre|stadium|swimming_pool|ice_rink"](55.1,36.8,56.1,38.0);
);
out tags center;`

const http = createHttp({
  userAgent: 'VykhodnyeVMoskve/1.0 (+https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve)',
  rateLimitMs: 1000,
  retries: 2,
  timeoutMs: 180_000,
})

console.error('OSM · запрос к Overpass…')
const elements = await (async () => {
  const r = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'user-agent': 'VykhodnyeVMoskve/1.0 (+https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve)',
    },
    body: `data=${encodeURIComponent(QUERY)}`,
  })
  if (!r.ok) throw new Error(`Overpass ${r.status}`)
  return (await r.json()).elements ?? []
})()

const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const imported = []
const report = []

function categoryOf(tags) {
  if (tags.tourism === 'museum') return 'museum'
  if (tags.tourism === 'gallery') return 'gallery'
  if (tags.amenity === 'theatre') return 'theatre'
  if (tags.amenity === 'cinema') return 'cinema'
  if (tags.leisure === 'park') return 'park'
  if (['sports_centre', 'fitness_centre', 'stadium', 'swimming_pool', 'ice_rink'].includes(tags.leisure)) return 'active'
  return null
}

function addressOf(tags) {
  if (tags['addr:full']) return tidy(tags['addr:full'])
  const street = tidy(tags['addr:street'] ?? tags['addr:place'] ?? '')
  const house = tidy(tags['addr:housenumber'] ?? '')
  return tidy([street, house].filter(Boolean).join(', '))
}

for (const element of elements) {
  if (imported.length >= LIMIT) break
  const tags = element.tags ?? {}
  const name = tidy(tags.name)
  const category = categoryOf(tags)
  const address = addressOf(tags)
  const lat = element.lat ?? element.center?.lat
  const lon = element.lon ?? element.center?.lon
  if (!name || !category || !address || !validCoords(lat, lon)) {
    report.push({ reason: !name ? 'no-name' : !category ? 'no-category' : !address ? 'no-address' : 'bad-coords', id: element.id })
    continue
  }
  const id = `osm-${element.type}-${element.id}`
  const rawWebsite = tidy(tags.website ?? tags['contact:website'] ?? '')
  const website = rawWebsite && !/^https?:\/\//i.test(rawWebsite) ? `https://${rawWebsite}` : rawWebsite
  const openingHours = localizeHours(tags.opening_hours ?? '')
  const description = tidy(tags.description ?? '') || `${name} — ${CATEGORY_LABEL[category]} в Москве.`
  const place = {
    id,
    category,
    name,
    address,
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
    photo: `/cat-${category}.jpg`,
    description: description.slice(0, 400),
    price: 0,
    durationMin: 90,
    minAge: 0,
    kidsFriendly: true,
    indoor: category !== 'park',
    ...(openingHours ? { openingHours } : {}),
    ...(website ? { website } : {}),
    source: 'OpenStreetMap',
    sourceUrl: `https://www.openstreetmap.org/${element.type}/${element.id}`,
    license: 'ODbL',
    coordinatesSource: 'OpenStreetMap',
    estimatedFields: ['minAge', 'kidsFriendly', 'indoor', 'durationMin', 'price'],
  }
  const all = [...places, ...imported]
  const known = all.some((p) => p.id === id)
  const sameAddress = all.some((p) => normalize(p.name) === normalize(name) && normalize(p.address) === normalize(address))
  const duplicate = findPlace(all, place)
  if (known || sameAddress || duplicate) {
    report.push({ reason: known ? 'existing-id' : sameAddress ? 'duplicate-address' : 'duplicate', id, name })
    continue
  }
  imported.push(place)
  report.push({ reason: 'candidate', id, name })
}

await writeFile(OUT, `${JSON.stringify(imported, null, 2)}\n`)
const counts = report.reduce((acc, item) => ({ ...acc, [item.reason]: (acc[item.reason] ?? 0) + 1 }), {})
console.log(JSON.stringify({ elements: elements.length, imported: imported.length, counts }, null, 2))
console.log(`Превью OSM: ${OUT}`)
