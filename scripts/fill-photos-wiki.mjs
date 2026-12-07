#!/usr/bin/env node
// Дозаполнение фото для мест с заглушкой: поиск статьи в ru.wikipedia + главное фото.
import { readFile, writeFile } from 'node:fs/promises'

const UA = {
  'User-Agent': 'weekend-moscow/1.0 (educational project; VIKHREVPROJECT)',
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const STOP = new Set([
  'москва', 'музей', 'театр', 'кинотеатр', 'парк', 'галерея', 'центр', 'дом',
  'имени', 'им', 'кино', 'зал', 'выставка', 'площадь', 'улица', 'заповедник',
])
const BAD = /logo|лого|icon|икон|coat|герб|flag|флаг|signature|подпись|emblem|poster|афиш/i

function keywords(name) {
  return name
    .toLowerCase()
    .replace(/[«»".,()—–-]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 4 && !STOP.has(word))
}

async function searchWiki(name) {
  const url =
    'https://ru.wikipedia.org/w/api.php?' +
    new URLSearchParams({
      action: 'query',
      format: 'json',
      list: 'search',
      srsearch: name,
      srlimit: '4',
    })
  const response = await fetch(url, { headers: UA })
  if (!response.ok) return []
  const data = await response.json()
  return data?.query?.search ?? []
}

async function pageImage(title) {
  const url =
    'https://ru.wikipedia.org/w/api.php?' +
    new URLSearchParams({
      action: 'query',
      format: 'json',
      prop: 'pageimages',
      piprop: 'thumbnail|original',
      pithumbsize: '1000',
      titles: title,
    })
  const response = await fetch(url, { headers: UA })
  if (!response.ok) return null
  const data = await response.json()
  const page = Object.values(data?.query?.pages ?? {})[0]
  const source = page?.thumbnail?.source ?? page?.original?.source
  if (!source || /\.svg$/i.test(source)) return null
  return source
}

const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const target = places.filter((place) => /^\/cat-[a-z]+\.jpg$/.test(place.photo || ''))

let filled = 0
let skipped = 0

for (const place of target) {
  try {
    const words = keywords(place.name)
    const results = await searchWiki(place.name)
    const match = results.find(
      (result) =>
        words.length === 0 ||
        words.some((word) => result.title.toLowerCase().includes(word)),
    )

    if (!match) {
      skipped += 1
      console.log('skip |', place.name)
      await sleep(250)
      continue
    }

    const source = await pageImage(match.title)
    if (!source || BAD.test(source)) {
      skipped += 1
      console.log('noimg |', place.name, '->', match.title)
      await sleep(250)
      continue
    }

    const image = await fetch(source, { headers: UA })
    if (!image.ok) {
      skipped += 1
      continue
    }
    await writeFile(`public/places/${place.id}.jpg`, Buffer.from(await image.arrayBuffer()))
    place.photo = `/places/${place.id}.jpg`
    filled += 1
    console.log('ok   |', place.name, '->', match.title)
  } catch (error) {
    skipped += 1
    console.log('err  |', place.name, String(error.message ?? error))
  }
  await sleep(250)
}

await writeFile('data/places.json', `${JSON.stringify(places, null, 2)}\n`)
console.log(`Готово: заполнено ${filled}, пропущено ${skipped} из ${target.length}`)
