import { mkdir, readFile, realpath } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { createHttp } from './http.mjs'
import { writeJsonAtomic } from './store.mjs'

const DAY_MS = 86_400_000
const moscowDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' })
const agent = 'VykhodnyeVMoskve'
export const catalogPath = 'data/places.json'
export const todayInMoscow = () => moscowDate.format(new Date())

export function cliValue(name, fallback) {
  const arg = process.argv.slice(2).find((value) => value.startsWith(`--${name}=`))
  return arg === undefined ? fallback : arg.slice(name.length + 3)
}

export function parseLimit(fallback) {
  const limit = Number(cliValue('limit', fallback))
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('--limit должен быть целым числом больше нуля')
  return limit
}

export function sourceClient(name, rateLimitMs = 1200) {
  return createHttp({
    userAgent: `${agent}/1.0 (+https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve)`,
    cacheDir: `data/cache/parsers/${name}`,
    rateLimitMs,
    retries: 3,
    timeoutMs: 25_000,
    transientRetries: true,
    redirect: 'error',
  })
}

export function robotsAllows(text, url) {
  const groups = []
  let group = { agents: [], rules: [] }
  for (const raw of text.split(/\r?\n/)) {
    const [, field, value] = /^\s*([^:]+?)\s*:\s*(.*?)\s*$/.exec(raw.split('#', 1)[0]) ?? []
    if (!field) continue
    const key = field.toLowerCase()
    if (key === 'user-agent') {
      if (group.rules.length) group = { agents: [], rules: [] }
      if (!groups.includes(group)) groups.push(group)
      group.agents.push(value.toLowerCase())
    } else if (group.agents.length && ['allow', 'disallow'].includes(key)) {
      group.rules.push({ key, value })
    }
  }
  const specific = groups.filter(({ agents }) => agents.includes(agent.toLowerCase()))
  const relevant = specific.length ? specific : groups.filter(({ agents }) => agents.includes('*'))
  const target = new URL(url)
  let best
  for (const { key, value } of relevant.flatMap(({ rules }) => rules)) {
    if (!value) continue
    const prefix = value.replace(/\$$/, '').split('*').map((part) => RegExp.escape(part)).join('.*')
    if (!new RegExp(`^${prefix}${value.endsWith('$') ? '$' : ''}`).test(target.pathname + target.search)) continue
    const length = value.replace(/[*$]/g, '').length
    if (!best || length > best.length || (length === best.length && key === 'allow')) best = { length, key }
  }
  return best?.key !== 'disallow'
}

export function respectRobots(http, origin) {
  let rulesResponse
  return async (url) => {
    if (new URL(url).origin !== origin) throw new Error(`Неожиданный источник: ${url}`)
    rulesResponse ??= http.fetchText(`${origin}/robots.txt`, { headers: { Accept: 'text/plain' } })
      .catch((error) => {
        if (error.status === 404) return ''
        throw error
      })
    const rules = await rulesResponse
    if (/^\s*<(?:!doctype|html)\b/i.test(rules)) throw new Error(`Вместо robots.txt получен HTML: ${origin}`)
    if (!robotsAllows(rules, url)) {
      const error = new Error(`Запрещено robots.txt: ${url}`)
      error.code = 'ROBOTS_DENIED'
      throw error
    }
  }
}

export const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'))
export const tidy = (text) => typeof text === 'string' ? text.replace(/\s+/gu, ' ').trim() : ''
export const normalize = (text) => tidy(text).toLowerCase().replace(/ё/g, 'е')
  .replace(/[\p{P}\p{S}]+/gu, ' ').replace(/\s+/g, ' ').trim()
export function localizeHours(value) {
  let text = tidy(value)
  if (!text) return ''
  if (/^24\/7$/i.test(text)) return 'Круглосуточно'
  text = text
    .replace(/\bMo\b/g, 'Пн').replace(/\bTu\b/g, 'Вт').replace(/\bWe\b/g, 'Ср')
    .replace(/\bTh\b/g, 'Чт').replace(/\bFr\b/g, 'Пт').replace(/\bSa\b/g, 'Сб')
    .replace(/\bSu\b/g, 'Вс').replace(/\b24\/7\b/g, 'круглосуточно')
  return text.replace(/\s*;\s*/g, '; ')
}

export const slugId = (prefix, slug) => `${prefix}-${slug.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`

export function validCoords(lat, lon) {
  return Number.isFinite(lat) && lat >= 55.1 && lat <= 56.1
    && Number.isFinite(lon) && lon >= 36.8 && lon <= 38
}

function sourceDate(value) {
  if (typeof value !== 'string') return null
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?)?$/.exec(value.trim())
  if (!match) return null
  const [, day, time, zone] = match
  const calendar = Date.parse(day)
  if (!Number.isFinite(calendar) || new Date(calendar).toISOString().slice(0, 10) !== day) return null
  const instant = Date.parse(`${day}T${time ?? '00:00:00'}${zone ?? '+03:00'}`)
  return Number.isFinite(instant) ? { instant, day: moscowDate.format(instant) } : null
}

export function eventDates(start, end, today = todayInMoscow()) {
  const from = sourceDate(start)
  const to = sourceDate(end)
  if (!from || !to) return { reason: 'missing-or-invalid-dates' }
  if (to.day < today) return { reason: 'expired' }
  if (to.instant - from.instant < 7 * DAY_MS) return { reason: 'short' }
  return { eventStart: from.day, eventEnd: to.day }
}

export function museumDateReason({ name, publishAt, unpublishAt }, today = todayInMoscow()) {
  const end = sourceDate(unpublishAt)
  const start = sourceDate(publishAt)
  if (unpublishAt && !end) return 'missing-or-invalid-dates'
  if (end?.day < today) return 'expired'
  if (start && end && end.instant - start.instant < 7 * DAY_MS) return 'short'
  if (!end && /(?:^|[^\p{L}])(?:выставка|фестиваль|форум|проект)(?![\p{L}])/iu.test(name)) return 'temporary-without-end'
  return null
}

export function isEditorial(name) {
  return /^(?:топ[\s\p{Pd}]*\d+|подборка|афиша)(?![\p{L}\d])/iu.test(tidy(name))
}

function distanceKm(a, b) {
  const rad = Math.PI / 180
  const dLat = (a.lat - b.lat) * rad
  const dLon = (a.lon - b.lon) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

function similarNames(a, b) {
  const left = new Set(a.split(' ').filter(Boolean))
  const right = new Set(b.split(' ').filter(Boolean))
  const min = Math.min(left.size, right.size)
  return min >= 2 && [...left].filter((word) => right.has(word)).length / min >= 0.7
}

export function findPlace(places, candidate) {
  const name = normalize(candidate.name)
  const sameCategory = places.filter(
    (place) => !place.eventStart && !place.eventEnd && place.category === candidate.category,
  )
  return sameCategory.find((place) => name && normalize(place.name) === name && distanceKm(place, candidate) < 5)
    ?? sameCategory.find((place) => distanceKm(place, candidate) < 2 && similarNames(normalize(place.name), name))
    ?? sameCategory.find((place) => distanceKm(place, candidate) < 0.05)
}

export function findMuseum(places, candidate) {
  const name = normalize(candidate.name)
  const museums = places.filter((place) => place.category === 'museum' && !place.eventStart && !place.eventEnd)
  const near = (place, km) => distanceKm(place, candidate) < km
  return museums.find((place) => name && normalize(place.name) === name && near(place, 5))
    ?? museums.find((place) => near(place, 2) && similarNames(normalize(place.name), name))
    ?? museums.find((place) => near(place, 0.05))
}

function addressKey(address) {
  return normalize(address).replace(/^(?:г|город) москва /u, '').replace(/^москва /u, '')
    .replace(/ москва$/u, '').replace(/^(?:(?:улица|ул) )+/u, '')
    .replace(/\s+(?:кв|квартира|офис|помещение|этаж|подъезд)\s+\d.*$/u, '')
    .replace(/ (?:дом|д) (?=\d)/gu, ' ').replace(/(?:\s+(?:корпус|корп|к)\s*|\s*к\s*)(?=\d)/gu, 'к')
    .replace(/(?:\s+(?:строение|стр|с)\s*|\s*с\s*)(?=\d)/gu, 'с')
}

export function findVenue(places, { venueName, address }) {
  const name = normalize(venueName)
  const key = addressKey(address)
  return places.find((place) => !place.eventStart && !place.eventEnd
    && ((name && name === normalize(place.name)) || (key && key === addressKey(place.address))))
}

export function sameCatalogName(places, candidate) {
  // Та же нормализация, что в scripts/dev/audit-places.mjs.
  const key = (name) => name.toLowerCase().replace(/ё/g, 'е').replace(/[«»"]/g, '').trim()
  return places.find((place) => key(place.name) === key(candidate.name))
}

export function normalizeSourceUrl(value) {
  try {
    const url = new URL(value)
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`
  } catch {
    return ''
  }
}

export function reportResult(report, reason, item, detail) {
  report.push({ reason, item, ...(detail ? { detail } : {}) })
}

export function printReport(report) {
  const counts = {}
  for (const { reason } of report) counts[reason] = (counts[reason] ?? 0) + 1
  console.log(JSON.stringify({ total: report.length, counts, items: report }, null, 2))
}

export function errorDetail(error) {
  const cause = error.cause?.code ?? error.cause?.message
  return cause ? `${error.message} (${cause})` : error.message
}

export async function writePreview(path, preview) {
  const destination = resolve(path)
  await mkdir(dirname(destination), { recursive: true })
  const canonical = join(await realpath(dirname(destination)), basename(destination))
  for (const protectedPath of [catalogPath, 'public/places.json']) {
    const target = resolve(protectedPath)
    if (canonical === join(await realpath(dirname(target)), basename(target))) {
      throw new Error('--out не может указывать на каталог мест')
    }
  }
  await writeJsonAtomic(canonical, preview)
}
