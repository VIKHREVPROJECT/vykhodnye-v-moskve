#!/usr/bin/env node
// Список URL для «Переобхода страниц» Вебмастера (лимит 150/день).
//   node scripts/seo/recrawl-list.mjs                 # первая партия → docs/webmaster-recrawl.txt
//   node scripts/seo/recrawl-list.mjs --offset=150 --out=/tmp/recrawl-2.txt
import { readFile, writeFile } from 'node:fs/promises'

const args = process.argv.slice(2)
const getArg = (name, fallback) => {
  const found = args.find((a) => a.startsWith(`--${name}=`))
  return found ? found.slice(name.length + 3) : fallback
}
const offset = Math.max(0, Number(getArg('offset', '0')) || 0)
const limit = Math.max(1, Number(getArg('limit', '150')) || 150)
const out = getArg('out', 'docs/webmaster-recrawl.txt')

const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const priority = [
  'museum-tretyakovka',
  'park-zaryadye',
  'museum-pushkin',
  'park-gorky',
  'museum-muzey-pavla-i-sergeya-tretyakovykh',
  'gallery-new-tretyakovka',
  'museum-pushkin-state',
]
const categoryWeight = { museum: 5, park: 4, gallery: 3, theatre: 2, cinema: 1, active: 0 }
const score = (p) =>
  (priority.indexOf(p.id) >= 0 ? 100 - priority.indexOf(p.id) : 0) +
  (p.source === 'curated' || p.source === 'mosdata' ? 10 : 0) +
  categoryWeight[p.category] +
  (p.openingHours ? 2 : 0) +
  (p.photo && !p.photo.startsWith('/cat-') ? 2 : 0)

const candidates = [...places].sort(
  (a, b) => score(b) - score(a) || a.name.localeCompare(b.name, 'ru'),
)

const mainPages = [
  'https://weekendmos.ru/',
  'https://weekendmos.ru/catalog',
  'https://weekendmos.ru/places',
  'https://weekendmos.ru/plan',
  'https://weekendmos.ru/feedback',
  'https://weekendmos.ru/add',
  'https://weekendmos.ru/privacy',
]
if (args.includes('--skip-home')) mainPages.splice(mainPages.indexOf('https://weekendmos.ru/'), 1)
const urls = [
  ...mainPages,
  ...candidates.map((p) => encodeURI(`https://weekendmos.ru/place/${p.id}/`)),
]
const list = urls.slice(offset, offset + limit)
await writeFile(out, `${list.join('\n')}\n`)
console.log(`URL: ${list.length}; offset: ${offset}; файл: ${out}`)
console.log(`Партия ${Math.floor(offset / limit) + 1}; всего URL: ${urls.length}`)
