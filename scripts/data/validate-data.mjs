#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { validatePlace } from '../lib/validate.mjs'

const places = JSON.parse(await readFile('data/places.json', 'utf8'))

let failed = 0
for (const place of places) {
  const problems = validatePlace(place)
  if (problems.length > 0) {
    failed += 1
    console.error(`✗ ${place.id}: ${problems.join('; ')}`)
  }
}

console.log(`${places.length} записей, ошибок: ${failed}`)
if (failed > 0) process.exit(1)
