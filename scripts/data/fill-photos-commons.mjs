#!/usr/bin/env node
// Дозаполнение фото для мест с категорией-заглушкой через Wikimedia Commons.
// Строгий фильтр: ключевые слова из названия, без портретов/карт/логотипов.
import { readFile, writeFile } from 'node:fs/promises'

const UA = {
  'User-Agent': 'weekend-moscow/1.0 (educational project; VIKHREVPROJECT)',
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const STOP = new Set([
  'москва', 'музей', 'театр', 'кинотеатр', 'парк', 'галерея', 'центр', 'дом',
  'имени', 'им', 'кино', 'зал', 'выставка', 'площадь', 'улица', 'заповедник',
  'музей-квартира', 'музей-панорама', 'театр-студия',
])
const BAD =
  /portrait|портрет|map|карт|logo|лого|icon|икон|coat|герб|flag|флаг|signature|подпись|diagram|схем|plan\b|план|emblem|poster|афиш|billboard|banknote|марк/i

function keywords(name) {
  return name
    .toLowerCase()
    .replace(/[«»".,()—–-]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 4 && !STOP.has(word))
}

async function searchCommons(name) {
  const query = `${name} Москва`
  const url =
    'https://commons.wikimedia.org/w/api.php?' +
    new URLSearchParams({
      action: 'query',
      format: 'json',
      generator: 'search',
      gsrsearch: query,
      gsrnamespace: '6',
      gsrlimit: '8',
      prop: 'imageinfo',
      iiprop: 'url',
      iiurlwidth: '1000',
    })
  const response = await fetch(url, { headers: UA })
  if (!response.ok) return []
  const data = await response.json()
  return Object.values(data?.query?.pages ?? {})
}

const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const target = places.filter((place) => /^\/cat-[a-z]+\.jpg$/.test(place.photo || ''))

let filled = 0
let skipped = 0

for (const place of target) {
  try {
    const words = keywords(place.name)
    const pages = await searchCommons(place.name)
    const candidates = pages
      .map((page) => ({
        title: page.title,
        url: page.imageinfo?.[0]?.thumburl ?? page.imageinfo?.[0]?.url,
      }))
      .filter((c) => c.url && /\.(jpe?g|png|webp)$/i.test(c.title))
      .filter((c) => !BAD.test(c.title))
      .filter(
        (c) =>
          words.length === 0 ||
          words.some((word) => c.title.toLowerCase().includes(word)),
      )

    if (candidates.length === 0) {
      skipped += 1
      console.log('skip |', place.name)
      await sleep(250)
      continue
    }

    const pick = candidates[0]
    const image = await fetch(pick.url, { headers: UA })
    if (!image.ok) {
      skipped += 1
      continue
    }
    const buffer = Buffer.from(await image.arrayBuffer())
    await writeFile(`public/places/${place.id}.jpg`, buffer)
    place.photo = `/places/${place.id}.jpg`
    filled += 1
    console.log('ok   |', place.name, '|', pick.title)
  } catch (error) {
    skipped += 1
    console.log('err  |', place.name, String(error.message ?? error))
  }
  await sleep(250)
}

await writeFile('data/places.json', `${JSON.stringify(places, null, 2)}\n`)
console.log(`Готово: заполнено ${filled}, пропущено ${skipped} из ${target.length}`)
