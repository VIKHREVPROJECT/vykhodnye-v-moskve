#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { createHttp } from '../lib/http.mjs'
import { createOverpass } from '../lib/sources/overpass.mjs'
import { writeJsonAtomic } from '../lib/store.mjs'
import { formatOpeningHours } from '../lib/normalize.mjs'

const args = process.argv.slice(2)
const categoryIndex = args.indexOf('--category')
const categoryFilter = categoryIndex === -1 ? null : args[categoryIndex + 1]

const config = JSON.parse(await readFile('config/parser.json', 'utf8'))
const http = createHttp(config)
const overpass = createOverpass(http)

const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const targets = categoryFilter
  ? places.filter((place) => place.category === categoryFilter)
  : places

let updated = 0

for (const place of targets) {
  try {
    const osm = await overpass.around({
      lat: place.lat,
      lon: place.lon,
      category: place.category,
    })

    const hours = formatOpeningHours(osm?.tags?.opening_hours)
    if (hours && hours !== place.openingHours) {
      place.openingHours = hours
      updated += 1
    }

    if (osm?.tags?.fee === 'no' && place.price !== 0) {
      place.price = 0
      place.estimatedFields = place.estimatedFields.filter((field) => field !== 'price')
    }
  } catch {
    // пропускаем место, если Overpass недоступен
  }
}

await writeJsonAtomic('data/places.json', places)
console.log(`Обновлено часов: ${updated} (из ${targets.length})`)
