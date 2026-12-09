#!/usr/bin/env node
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { createHttp } from '../lib/http.mjs'
import { savePhoto, writeJsonAtomic } from '../lib/store.mjs'

const config = JSON.parse(await readFile('config/parser.json', 'utf8'))
const http = createHttp(config)

const titleById = {}
for (const file of await readdir('data/seeds')) {
  if (!file.endsWith('.json')) continue
  const seed = JSON.parse(await readFile(join('data/seeds', file), 'utf8'))
  for (const place of seed.places ?? []) {
    if (place.wikipedia) titleById[place.id] = place.wikipedia
  }
}

const places = JSON.parse(await readFile('data/places.json', 'utf8'))

async function wiki(params) {
  const data = await http.fetchJson(
    `https://ru.wikipedia.org/w/api.php?${new URLSearchParams(params)}`,
  )
  return data?.query?.pages ?? []
}

async function enrichPlace(place) {
  const title = titleById[place.id]
  if (!title) return

  const pages = await wiki({
    action: 'query',
    format: 'json',
    formatversion: '2',
    redirects: '1',
    prop: 'images',
    imlimit: '20',
    titles: title,
  })
  const page = pages[0]
  const imageTitles = (page?.images ?? [])
    .map((image) => image.title)
    .filter((t) => /\.(jpe?g|png|webp)$/i.test(t))
    .filter(
      (t) =>
        !/icon|logo|emblem|flag|coat|seal|star|commons|wikidata|edit|question|disambig/i.test(
          t,
        ),
    )
    .slice(0, 4)

  if (imageTitles.length === 0) return

  const infoPages = await wiki({
    action: 'query',
    format: 'json',
    formatversion: '2',
    prop: 'imageinfo',
    iiprop: 'url',
    iiurlwidth: '1000',
    titles: imageTitles.join('|'),
  })

  const urls = infoPages
    .map((p) => p.imageinfo?.[0]?.thumburl ?? p.imageinfo?.[0]?.url)
    .filter(Boolean)

  const photos = place.photo ? [place.photo] : []
  for (const url of urls) {
    if (photos.length >= 3) break
    const dest = join('public/places', `${place.id}-${photos.length}.jpg`)
    const saved = await savePhoto(http, url, dest)
    if (saved) photos.push(`/places/${place.id}-${photos.length}.jpg`)
  }

  if (photos.length > 1) {
    place.photos = photos
  }
}

let updated = 0

for (const place of places) {
  try {
    await enrichPlace(place)
    if (place.photos && place.photos.length > 1) updated += 1
    await writeJsonAtomic('data/places.json', places)
  } catch {
    // пропускаем место
  }
}

console.log(`Галереи обновлены: ${updated} из ${places.length}`)
