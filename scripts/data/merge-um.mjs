#!/usr/bin/env node
// Слияние превью музеев «Узнай Москву» в data/places.json.
//
//   node scripts/data/parse-um.mjs --limit=414 --out=/tmp/um-museums.json
//   node scripts/data/merge-um.mjs --preview=/tmp/um-museums.json          # dry-run
//   node scripts/data/merge-um.mjs --preview=/tmp/um-museums.json --apply  # запись + фото
//
// Фото um.mos.ru — CC BY 3.0, скачиваем уменьшенные webp в public/places.
// Источник/автор сохраняются в sourceUrl/photoCredit/license и показываются в карточке.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { validatePlace } from '../lib/validate.mjs'

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const found = args.find((item) => item.startsWith(`--${name}=`))
  return found ? found.slice(name.length + 3) : fallback
}
const APPLY = args.includes('--apply')
const PREVIEW = arg('preview', '/tmp/um-museums.json')
const UA = 'vykhodnye-v-moskve/1.0 (data enrichment; github.com/VIKHREVPROJECT)'
const PHOTO_DIR = 'public/places'

const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const byId = new Map(places.map((place) => [place.id, place]))

function normName(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»".,()/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function nameTokens(value) {
  return new Set(normName(value).split(' ').filter((word) => word.length >= 4))
}

function distanceKm(a, b, c, d) {
  const R = 6371
  const rad = (x) => (x * Math.PI) / 180
  const dLat = rad(c - a)
  const dLon = rad(d - b)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

function findExisting(candidate) {
  return places.find((place) => {
    const distance = distanceKm(candidate.lat, candidate.lon, place.lat, place.lon)
    const exact = normName(place.name) === normName(candidate.name)
    if (exact && distance < 5) return true
    if (place.category === 'museum' && distance < 0.05) return true
    const a = nameTokens(place.name)
    const b = nameTokens(candidate.name)
    if (a.size < 2 || b.size < 2) return false
    const common = [...a].filter((word) => b.has(word)).length
    return common / Math.min(a.size, b.size) >= 0.7 && distance < 2
  })
}
const preview = JSON.parse(await readFile(PREVIEW, 'utf8'))

function isStub(photo) {
  return !photo || photo.startsWith('/cat-')
}

async function downloadPhoto(sourceUrl, slug) {
  const encoded = Buffer.from(sourceUrl).toString('base64')
  const url = `https://um.mos.ru/img/unsafe/rs:fit:800:0:0/f:webp/q:80/${encoded}`
  const response = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'image/webp' } })
  if (!response.ok) return null
  const type = response.headers.get('content-type') ?? ''
  if (!type.startsWith('image/')) return null
  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.length < 1000 || buffer.length > 1_500_000) return null
  const file = `um-${slug}.webp`
  await mkdir(PHOTO_DIR, { recursive: true })
  await writeFile(join(PHOTO_DIR, file), buffer)
  return `/places/${file}`
}

const stats = { matched: 0, enriched: 0, added: 0, photos: 0, skipped: 0, fields: {} }
const newPlaces = []

for (const item of preview) {
  const candidate = { ...item.place }
  if (!candidate.sourceUrl) candidate.sourceUrl = item.sourceUrl
  const existing = findExisting(candidate)

  if (existing) {
    stats.matched += 1
    const changes = []
    if (!existing.openingHours && candidate.openingHours) {
      existing.openingHours = candidate.openingHours
      changes.push('openingHours')
    }
    if (!existing.website && candidate.website) {
      existing.website = candidate.website
      changes.push('website')
    }
    const shortDescription =
      !existing.description ||
      existing.description.length < 80 ||
      existing.description === `${existing.name} — музей в Москве.`
    if (shortDescription && candidate.description.length > existing.description.length) {
      existing.description = candidate.description
      changes.push('description')
    }
    let photoFromUm = false
    if (isStub(existing.photo) && candidate.photo) {
      if (APPLY) {
        const photo = await downloadPhoto(candidate.photo, item.umSlug)
        if (photo) {
          existing.photo = photo
          existing.photoCredit = candidate.photoCredit
          photoFromUm = true
          stats.photos += 1
          changes.push('photo')
        }
      } else {
        changes.push('photo')
      }
    }
    if (changes.length > 0) {
      existing.sourceUrl = candidate.sourceUrl
      existing.license = 'CC BY 3.0'
      if (!photoFromUm && !existing.photoCredit) delete existing.photoCredit
      existing.umSlug = item.umSlug
      stats.enriched += 1
      for (const field of changes) stats.fields[field] = (stats.fields[field] ?? 0) + 1
    }
    continue
  }

  if (byId.has(candidate.id)) {
    stats.skipped += 1
    continue
  }
  const errors = validatePlace(candidate)
  if (errors.length > 0) {
    stats.skipped += 1
    console.warn(`✗ ${candidate.name}: ${errors.join('; ')}`)
    continue
  }
  if (APPLY && candidate.photo) {
    const photo = await downloadPhoto(candidate.photo, item.umSlug)
    if (photo) {
      candidate.photo = photo
      stats.photos += 1
    } else {
      candidate.photo = '/cat-museum.jpg'
    }
  }
  candidate.license = 'CC BY 3.0'
  if (!candidate.photoCredit || candidate.photo.startsWith('/cat-')) delete candidate.photoCredit
  byId.set(candidate.id, candidate)
  newPlaces.push(candidate)
  stats.added += 1
}

if (APPLY) {
  places.push(...newPlaces)
  await writeFile('data/places.json', `${JSON.stringify(places, null, 2)}\n`)
}

console.log(
  `Совпало: ${stats.matched}; обогащено: ${stats.enriched}; новых: ${stats.added}; ` +
    `фото: ${stats.photos}; пропущено: ${stats.skipped}`,
)
console.log('Изменённые поля:', stats.fields)
if (!APPLY) console.log('(dry-run: добавьте --apply; фото не скачиваются)')
else console.log(`data/places.json: ${places.length} мест`)
