import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, unlink, writeFile } from 'node:fs/promises'
import {
  catalogPath, cliValue, errorDetail, eventDates, findMuseum, findPlace, isEditorial, museumDateReason,
  normalizeSourceUrl, printReport, readJson, reportResult, respectRobots, sameCatalogName,
  slugId, sourceClient, tidy, todayInMoscow, validCoords,
} from './catalog-parser.mjs'
import {
  eventDescription, kudaEventCategories, kudaPhoto, kudaPlaceCategories, placeDescription,
} from './kudamoscow-event.mjs'
import { writeJsonAtomic } from './store.mjs'
import { validatePlace } from './validate.mjs'

const umOrigin = 'https://um.mos.ru'
const museumPhoto = '/cat-museum.jpg'
const empty = (value) => value == null || value === ''
const bySource = (places, url) => places.find((place) => normalizeSourceUrl(place.sourceUrl) === url)

function uniqueId(places, id) {
  const ids = new Set(places.map((place) => place.id))
  let candidate = id
  for (let suffix = 2; ids.has(candidate); suffix += 1) candidate = `${id}-${suffix}`
  return candidate
}

function validate(candidate) {
  if (!tidy(candidate.name) || !tidy(candidate.address)) return 'missing-name-or-address'
  if (!validCoords(candidate.lat, candidate.lon)) return 'missing-or-invalid-coords'
  if (!Number.isFinite(candidate.price)) return 'invalid-price'
  if (!Array.isArray(candidate.estimatedFields)) return 'invalid-estimated-fields'
  const errors = validatePlace(candidate)
  return errors.length ? errors.join(', ') : null
}

function museumPhotoUrl(place) {
  if (place.license !== 'CC BY 3.0' || !tidy(place.photoCredit)) return null
  try {
    const url = new URL(place.photo)
    if (url.origin === umOrigin && url.pathname !== '/' && !url.username && !url.password) return url.href
  } catch {
    return null
  }
  return null
}

export function planMerge(original, incoming, kind, today = todayInMoscow()) {
  const places = original.map((place) => ({ ...place }))
  const report = []
  const photos = []
  for (const item of incoming) {
    const museum = kind === 'um'
    const raw = museum ? item?.place : item
    const sourceUrl = normalizeSourceUrl(raw?.sourceUrl || (museum ? item?.sourceUrl : ''))
    const key = sourceUrl || raw?.id || '(без id)'
    const match = museum
      ? /^https:\/\/um\.mos\.ru\/museums\/([a-z\d][a-z\d_-]*)$/i.exec(sourceUrl)
      : /^https:\/\/kudamoscow\.ru\/(event|place|cinema)\/([a-z\d-]+)$/i.exec(sourceUrl)
    const event = !museum && match?.[1] === 'event'
    const categories = museum ? ['museum'] : event ? kudaEventCategories : kudaPlaceCategories
    const source = museum ? 'um.mos.ru' : 'kudamoscow.ru'
    if (!match || raw?.source !== source || !categories.includes(raw.category)
      || (match[1] === 'cinema' && raw.category !== 'cinema')) {
      reportResult(report, 'invalid-source', key)
      continue
    }

    const slug = museum ? match[1] : match[2]
    const prefix = museum || event ? kind : `kuda-${match[1]}`
    const candidate = { ...raw, sourceUrl: `${sourceUrl}/`, id: slugId(prefix, slug) }
    const dates = event ? eventDates(raw.startDate ?? raw.eventStart, raw.endDate ?? raw.eventEnd, today) : null
    const reason = museum
      ? museumDateReason({ ...item, name: candidate.name }, today)
      : isEditorial(candidate.name) ? 'editorial' : dates?.reason
    if (reason) {
      reportResult(report, reason, key)
      continue
    }

    const remotePhoto = museum ? museumPhotoUrl(raw) : null
    if (museum) {
      if (!candidate.description) {
        candidate.description = `${candidate.name} — музей по адресу: ${candidate.address}.`
      }
      candidate.umSlug = slug
      candidate.photo = museumPhoto
      candidate.license = 'CC BY 3.0'
    } else {
      candidate.photo = kudaPhoto(candidate.category)
      if (event) {
        Object.assign(candidate, dates)
        candidate.description = eventDescription(candidate)
      } else {
        candidate.description = placeDescription(candidate)
        delete candidate.eventStart
        delete candidate.eventEnd
      }
      delete candidate.license
      delete candidate.startDate
      delete candidate.endDate
      delete candidate.venueName
    }
    delete candidate.photoCredit

    const invalid = validate(candidate)
    if (invalid) {
      reportResult(report, 'invalid-place', key, invalid)
      continue
    }

    const sameSource = bySource(places, sourceUrl)
    const existing = museum && (sameSource ?? findMuseum(places, candidate))
    if (existing && existing.category === 'museum') {
      const fields = ['openingHours', 'website', 'description', 'price']
        .filter((field) => empty(existing[field]) && !empty(candidate[field]))
      for (const field of fields) existing[field] = candidate[field]
      if (fields.includes('price') && candidate.estimatedFields.includes('price')) {
        existing.estimatedFields = [...new Set([...(existing.estimatedFields ?? []), 'price'])]
      }
      const needsPhoto = empty(existing.photo)
        || (sameSource && existing.source === source && existing.photo === museumPhoto)
      if (needsPhoto && remotePhoto && empty(existing.photoCredit)
        && (empty(existing.sourceUrl) || sameSource) && (empty(existing.license) || existing.license === candidate.license)) {
        photos.push({ place: existing, photoId: candidate.id, url: remotePhoto, credit: raw.photoCredit, sourceUrl: candidate.sourceUrl })
        fields.push('photo')
      }
      reportResult(report, fields.length ? 'enriched' : 'duplicate', key, `${existing.id}${fields.length ? `: ${fields.join(', ')}` : ''}`)
      continue
    }
    const permanentMuseum = !event && candidate.category === 'museum'
    const duplicate = sameSource
      ?? (event ? sameCatalogName(places, candidate) : findPlace(places, candidate))
      ?? (permanentMuseum ? findMuseum(places, candidate) : undefined)
    if (duplicate) {
      reportResult(report, 'duplicate', key, duplicate.id)
      continue
    }

    candidate.id = uniqueId(places, candidate.id)
    places.push(candidate)
    if (remotePhoto) photos.push({ place: candidate, photoId: candidate.id, url: remotePhoto, credit: raw.photoCredit, sourceUrl: candidate.sourceUrl })
    reportResult(report, 'added', key, candidate.id)
  }
  return { places, photos, report }
}

async function downloadPhoto(http, checkRobots, { place, photoId, url, credit, sourceUrl }) {
  const local = `/places/${photoId}.webp`
  const destination = `public${local}`
  const isWebp = (buffer) => buffer.length > 12 && buffer.length <= 1_500_000
    && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'
  const old = await readFile(destination).catch((error) => {
    if (error.code !== 'ENOENT') throw error
    return null
  })
  if (!old) {
    const encoded = Buffer.from(url).toString('base64url')
    const imageUrl = `${umOrigin}/img/unsafe/rs:fit:800:0:0/f:webp/q:80/${encoded}`
    await checkRobots(url)
    await checkRobots(imageUrl)
    const image = await http.fetchBinary(imageUrl)
    if (!isWebp(image)) throw new Error('Сервер не вернул WebP ожидаемого размера')
    await mkdir('public/places', { recursive: true })
    const file = await open(destination, 'wx')
    try {
      await file.writeFile(image)
    } catch (error) {
      await unlink(destination)
      throw error
    } finally {
      await file.close()
    }
  } else if (!isWebp(old)) {
    throw new Error(`Уже существует файл с неверным форматом: ${local}`)
  }
  Object.assign(place, { photo: local, photoCredit: credit, sourceUrl, license: 'CC BY 3.0' })
}

export async function mergeCli(kind) {
  const apply = process.argv.includes('--apply')
  const previewPath = cliValue('preview', kind === 'um' ? '/tmp/um-museums.json' : '/tmp/kudamoscow-events.json')
  const incoming = await readJson(previewPath)
  if (!Array.isArray(incoming)) throw new Error('Превью должно быть массивом')
  let lock
  const lockPath = 'data/cache/parsers/catalog.lock'
  if (apply) {
    await mkdir('data/cache/parsers', { recursive: true })
    lock = await open(lockPath, 'wx').catch((error) => {
      if (error.code === 'EEXIST') throw new Error(`Каталог заблокирован: ${lockPath}`)
      throw error
    })
  }
  try {
    const snapshot = await readFile(catalogPath, 'utf8')
    const original = JSON.parse(snapshot)
    const { places, photos, report } = planMerge(original, incoming, kind)
    if (places.length < original.length && !process.argv.includes('--force')) {
      throw new Error('Итоговый каталог короче исходного')
    }
    if (apply && (photos.length || JSON.stringify(places) !== JSON.stringify(original))) {
      const dir = 'data/cache/parsers/backups'
      await mkdir(dir, { recursive: true })
      const backup = `${dir}/places-${new Date().toISOString().replaceAll(':', '-')}-${randomUUID()}.json`
      await writeFile(backup, snapshot, { flag: 'wx' })
      console.error(`Снимок каталога: ${backup}`)
      const http = sourceClient('um')
      const checkRobots = respectRobots(http, umOrigin)
      for (const photo of photos) {
        try {
          await downloadPhoto(http, checkRobots, photo)
        } catch (error) {
          reportResult(report, 'photo-error', photo.place.id, errorDetail(error))
          if ([401, 403, 429].includes(error.status)) break
        }
      }
      if (await readFile(catalogPath, 'utf8') !== snapshot) {
        throw new Error('Каталог изменился во время слияния')
      }
      if (JSON.stringify(places) !== JSON.stringify(original)) await writeJsonAtomic(catalogPath, places)
    }
    printReport(report)
    console.error(`${apply ? 'Запись' : 'Dry-run'} · мест: ${original.length} → ${places.length}`)
    if (report.some(({ reason }) => reason === 'photo-error')) process.exitCode = 1
  } finally {
    if (lock) {
      await lock.close()
      await unlink(lockPath)
    }
  }
}
