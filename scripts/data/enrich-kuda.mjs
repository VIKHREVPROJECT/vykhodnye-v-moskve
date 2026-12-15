#!/usr/bin/env node
// Обогащение уже загруженных карточек kudamoscow.ru: часы и сайт из JSON-LD.
//   node scripts/data/enrich-kuda.mjs [--apply]
import { copyFile, readFile, writeFile } from 'node:fs/promises'
import { readJson, respectRobots, sourceClient } from '../lib/catalog-parser.mjs'
import { placeFacts } from '../lib/kudamoscow-event.mjs'
import { writeJsonAtomic } from '../lib/store.mjs'

const APPLY = process.argv.includes('--apply')
const places = await readJson('data/places.json')
await copyFile('data/places.json', '/tmp/places-before-kuda-enrich.json')
const http = sourceClient('kuda')
const checkRobots = respectRobots(http, 'https://kudamoscow.ru')
let checked = 0
let updated = 0
let hours = 0
let sites = 0
let failed = 0
for (const place of places) {
  if (place.source !== 'kudamoscow.ru' || place.eventStart) continue
  if (place.openingHours && place.website) continue
  if (!place.sourceUrl) continue
  checked += 1
  if (checked % 20 === 0) console.error(`KudaMoscow enrich · ${checked}`)
  try {
    await checkRobots(place.sourceUrl)
    const html = await http.fetchText(place.sourceUrl, { headers: { Accept: 'text/html' } })
    const facts = placeFacts(html, place.category)
    if (facts.reason) {
      failed += 1
      continue
    }
    let changed = false
    if (!place.openingHours && facts.openingHours) {
      place.openingHours = facts.openingHours
      hours += 1
      changed = true
    }
    if (!place.website && facts.website) {
      place.website = facts.website
      sites += 1
      changed = true
    }
    if (changed) updated += 1
  } catch (error) {
    failed += 1
    console.warn(`✗ ${place.name}: ${error.message}`)
  }
}
if (APPLY) {
  await writeJsonAtomic('data/places.json', places)
  console.log(`Запись: обновлено ${updated}, часы +${hours}, сайты +${sites}, ошибок ${failed}`)
} else {
  console.log(`Dry-run: обработано ${checked}, обновлено ${updated}, часы +${hours}, сайты +${sites}, ошибок ${failed}`)
}
