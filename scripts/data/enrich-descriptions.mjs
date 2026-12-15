#!/usr/bin/env node
// Фактическое описание для карточек OSM/KudaMoscow, где был шаблон в одну строку.
// Без копирования чужих текстов: название, адрес, часы и сайт из уже проверенных полей.
import { readJson } from '../lib/catalog-parser.mjs'
import { writeJsonAtomic } from '../lib/store.mjs'

const LABEL = { museum: 'музей', gallery: 'галерея', theatre: 'театр', cinema: 'кинотеатр', park: 'парк', active: 'место активного отдыха', offer: 'событие' }
const places = await readJson('data/places.json')
let changed = 0
for (const place of places) {
  if (!['kudamoscow.ru', 'OpenStreetMap'].includes(place.source) || place.eventStart) continue
  const generic = place.description === `${place.name}. Адрес: ${place.address}.`
    || place.description === `${place.name} — ${LABEL[place.category]} в Москве.`
  if (!generic) continue
  const parts = [
    `${place.name} — ${LABEL[place.category] ?? 'место'} в Москве.`,
    `Адрес: ${place.address}.`,
    ...(place.openingHours ? [`Часы работы: ${place.openingHours}.`] : []),
    ...(place.website ? [`Сайт: ${place.website}.`] : []),
  ]
  const next = parts.join(' ').slice(0, 400)
  if (next !== place.description) {
    place.description = next
    changed += 1
  }
}
await writeJsonAtomic('data/places.json', places)
console.log(`Описания обновлены: ${changed}`)
