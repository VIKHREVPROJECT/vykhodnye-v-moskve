#!/usr/bin/env node
// Добавление длительных событий kudamoscow.ru (≥7 дней) в data/places.json.
//   node scripts/data/parse-kudamoscow.mjs --limit=200
//   node scripts/data/merge-kudamoscow.mjs --preview=/tmp/kudamoscow-events.json --apply
import { readFile, writeFile } from 'node:fs/promises'
import { validatePlace } from '../lib/validate.mjs'

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const found = args.find((a) => a.startsWith(`--${name}=`))
  return found ? found.slice(name.length + 3) : fallback
}
const APPLY = args.includes('--apply')
const PREVIEW = arg('preview', '/tmp/kudamoscow-events.json')
const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const incoming = JSON.parse(await readFile(PREVIEW, 'utf8'))
const byId = new Map(places.map((p) => [p.id, p]))
let added = 0
let skipped = 0
for (const place of incoming) {
  if (byId.has(place.id)) {
    skipped += 1
    continue
  }
  const errors = validatePlace(place)
  if (errors.length > 0) {
    skipped += 1
    console.warn(`✗ ${place.name}: ${errors.join('; ')}`)
    continue
  }
  if (APPLY) {
    places.push(place)
    byId.set(place.id, place)
  }
  added += 1
}
if (APPLY) await writeFile('data/places.json', `${JSON.stringify(places, null, 2)}\n`)
console.log(`Добавлено: ${added}; пропущено: ${skipped}; всего: ${places.length}`)
