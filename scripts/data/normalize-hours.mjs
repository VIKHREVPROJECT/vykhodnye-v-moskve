#!/usr/bin/env node
// Переводит OSM-часы (Mo-Fr 09:00-18:00) в русский вид (Пн-Пт 09:00-18:00).
import { readJson, localizeHours } from '../lib/catalog-parser.mjs'
import { writeJsonAtomic } from '../lib/store.mjs'

const places = await readJson('data/places.json')
let changed = 0
for (const place of places) {
  if (!place.openingHours) continue
  const next = localizeHours(place.openingHours)
  if (next !== place.openingHours) {
    place.openingHours = next
    changed += 1
  }
}
await writeJsonAtomic('data/places.json', places)
console.log(`Нормализовано часов: ${changed}`)
