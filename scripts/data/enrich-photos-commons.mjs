#!/usr/bin/env node
// Дозаполнение реальных фото из Wikimedia Commons только при совпадении названия
// и свободной лицензии. Атрибуция сохраняется в photoCredit/photoLicense/photoSource.
//   node scripts/data/enrich-photos-commons.mjs --limit=100 [--apply]
import { readFile, writeFile } from 'node:fs/promises'
import { readJson } from '../lib/catalog-parser.mjs'
import { writeJsonAtomic } from '../lib/store.mjs'

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const found = args.find((a) => a.startsWith(`--${name}=`))
  return found ? found.slice(name.length + 3) : fallback
}
const LIMIT = Math.max(1, Number(arg('limit', '500')))
const APPLY = args.includes('--apply')
const UA = 'weekend-moscow/1.0 (educational project; VIKHREVPROJECT; contact via GitHub)'
const STOP = new Set(['музей', 'театр', 'кинотеатр', 'парк', 'галерея', 'центр', 'дом', 'имени', 'им', 'кино', 'зал', 'выставка', 'площадь', 'улица', 'заповедник', 'москва', 'музей-квартира', 'музей-панорама', 'театр-студия', 'улица', 'проспект', 'переулок', 'шоссе', 'бульвар', 'набережная'])
const BAD = /portrait|портрет|\bmap\b|карт|logo|лого|icon|икон|coat|герб|flag|флаг|signature|подпись|diagram|схем|plan\b|план|emblem|poster|афиш|billboard|banknote|марк|interior|интерьер/i
const okLicense = /^(cc[ -]?by([ -]?sa)?\s*\d|cc0|public domain|pd\b|public domain mark)/i
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const norm = (s) => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[«»".,()—–\-]/g, ' ').replace(/\s+/g, ' ').trim()
const words = (name) => norm(name).split(' ').filter((w) => w.length >= 5 && !STOP.has(w))
const strip = (s) => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()

async function searchCommons(name) {
  const params = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', generator: 'search',
    gsrsearch: `${name} Москва`, gsrnamespace: '6', gsrlimit: '6',
    prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '1200',
  })
  const r = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, { headers: { 'User-Agent': UA } })
  if (!r.ok) return []
  const d = await r.json()
  return Object.values(d?.query?.pages ?? {})
}

const places = await readJson('data/places.json')
const targets = places.filter(
  (p) => p.category !== 'offer' && p.photo && p.photo.startsWith('/cat-'),
)
let checked = 0
let filled = 0
let skipped = 0
for (const place of targets) {
  if (checked >= LIMIT) break
  checked += 1
  if (checked % 20 === 0) console.error(`Commons · ${checked}/${Math.min(LIMIT, targets.length)}`)
  try {
    const tokens = words(place.name)
    const pages = await searchCommons(place.name)
    let pick = null
    for (const page of pages) {
      const title = page.title ?? ''
      const low = title.toLowerCase()
      if (!tokens.length || !tokens.some((w) => low.includes(w))) continue
      if (BAD.test(title)) continue
      const info = page.imageinfo?.[0]
      const meta = info?.extmetadata ?? {}
      const license = strip(meta.LicenseShortName?.value)
      if (!license || !okLicense.test(license)) continue
      const url = info?.thumburl ?? info?.url
      if (!url || !/\.(jpe?g|png|webp)$/i.test(url)) continue
      pick = { title, url, license, artist: strip(meta.Artist?.value), source: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}` }
      break
    }
    if (!pick) { skipped += 1; await sleep(200); continue }
    if (!APPLY) { filled += 1; continue }
    const img = await fetch(pick.url, { headers: { 'User-Agent': UA } })
    if (!img.ok) { skipped += 1; continue }
    const buffer = Buffer.from(await img.arrayBuffer())
    const dest = `public/places/${place.id}.jpg`
    await writeFile(dest, buffer)
    place.photo = `/places/${place.id}.jpg`
    place.photoCredit = pick.artist || 'Wikimedia Commons'
    place.photoLicense = pick.license
    place.photoSource = pick.source
    filled += 1
    console.log(`ok | ${place.name} | ${pick.title} | ${pick.license}`)
  } catch (error) {
    skipped += 1
    console.warn(`err | ${place.name} | ${error.message}`)
  }
  await sleep(250)
}
if (APPLY) await writeJsonAtomic('data/places.json', places)
console.log(`Commons: обработано ${checked}, заполнено ${filled}, пропущено ${skipped}`)
