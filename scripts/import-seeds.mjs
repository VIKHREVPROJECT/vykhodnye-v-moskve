#!/usr/bin/env node
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const IMPORT_DIR = 'data/import'

const TRANSLIT = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
}

function translit(value) {
  return String(value ?? '')
    .toLowerCase()
    .split('')
    .map((char) => TRANSLIT[char] ?? char)
    .join('')
}

function slug(value) {
  return translit(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function normalize(value) {
  return String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
}

let files = []
try {
  files = (await readdir(IMPORT_DIR)).filter((file) => file.endsWith('.json'))
} catch {
  console.log('Папка data/import пуста или не существует')
  process.exit(0)
}

for (const file of files) {
  const data = JSON.parse(await readFile(join(IMPORT_DIR, file), 'utf8'))
  const category = data.category ?? file.replace(/\.json$/, '')
  const seedPath = `data/seeds/${category}.json`

  let seed
  try {
    seed = JSON.parse(await readFile(seedPath, 'utf8'))
  } catch {
    seed = {
      category,
      city: 'Москва',
      district: data.district ?? 'Центр + ближайшие',
      places: [],
    }
  }

  const names = new Set(seed.places.map((place) => normalize(place.name)))
  const ids = new Set(seed.places.map((place) => place.id))

  let added = 0
  for (const place of data.places ?? []) {
    if (!place.name) continue
    const nameKey = normalize(place.name)
    if (names.has(nameKey)) continue

    let id = slug(place.id || `${category}-${place.name}`)
    if (!id) id = `${category}-${seed.places.length + added + 1}`
    while (ids.has(id)) id = `${id}-x`

    seed.places.push({
      id,
      name: place.name,
      address: place.address ?? '',
      district: place.district ?? '',
      website: place.website ?? '',
      wikipedia: place.wikipedia ?? '',
    })
    names.add(nameKey)
    ids.add(id)
    added += 1
  }

  await writeFile(seedPath, `${JSON.stringify(seed, null, 2)}\n`, 'utf8')
  console.log(`${category}: +${added}, всего ${seed.places.length}`)
}
