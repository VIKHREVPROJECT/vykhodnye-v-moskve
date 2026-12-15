#!/usr/bin/env node
// Добавление OSM-объектов (parse-osm.mjs) в data/places.json.
//   node scripts/data/merge-osm.mjs --preview=/tmp/osm-places.json [--apply]
import { readFile, writeFile } from 'node:fs/promises'
import { validatePlace } from '../lib/validate.mjs'
import { findPlace } from '../lib/catalog-parser.mjs'

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const found = args.find((a) => a.startsWith(`--${name}=`))
  return found ? found.slice(name.length + 3) : fallback
}
const APPLY = args.includes('--apply')
const PREVIEW = arg('preview', '/tmp/osm-places.json')
const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const incoming = JSON.parse(await readFile(PREVIEW, 'utf8'))
const ids = new Set(places.map((p) => p.id))
const urls = new Set(places.map((p) => p.sourceUrl))
let added = 0
let dup = 0
let bad = 0
for (const place of incoming) {
  if (ids.has(place.id) || (place.sourceUrl && urls.has(place.sourceUrl))) {
    dup += 1
    continue
  }
  const match = findPlace(places, place)
  if (match) {
    dup += 1
    continue
  }
  const errors = validatePlace(place)
  if (errors.length > 0) {
    bad += 1
    console.warn(`✗ ${place.name}: ${errors.join('; ')}`)
    continue
  }
  if (APPLY) {
    places.push(place)
    ids.add(place.id)
    if (place.sourceUrl) urls.add(place.sourceUrl)
  }
  added += 1
}
if (APPLY) await writeFile('data/places.json', `${JSON.stringify(places, null, 2)}\n`)
console.log(`OSM: добавлено ${added}, дублей ${dup}, ошибок ${bad}; всего ${places.length}`)
