#!/usr/bin/env node
import {
  catalogPath, cliValue, errorDetail, findVenue, normalizeSourceUrl, parseLimit,
  printReport, readJson, reportResult, respectRobots, sameCatalogName, sourceClient,
  todayInMoscow, validCoords, writePreview,
} from '../lib/catalog-parser.mjs'
import {
  eventDescription, eventFacts, kudaOrigin, kudaPhoto, listingCards, parseEvent, placeDescription, placeFacts,
} from '../lib/kudamoscow-event.mjs'
import { createNominatim } from '../lib/sources/nominatim.mjs'

const sections = {
  museum: { kind: 'place', path: '/place/museum/', category: 'museum' },
  theatre: { kind: 'place', path: '/place/theatre/', category: 'theatre' },
  park: { kind: 'place', path: '/place/park/', category: 'park' },
  places: { kind: 'place', path: '/place/' },
  show: { kind: 'event', path: '/event/show/' },
  sport: { kind: 'event', path: '/event/sport/' },
  performance: { kind: 'event', path: '/event/performance/' },
  events: { kind: 'event', path: '/event/' },
  fun: { kind: 'event', path: '/event/fun/' },
}
const indexCategories = new Set(['gallery', 'cinema', 'active'])
const placeSections = new Set(['museum', 'park', 'walk', 'tourist', 'theatre', 'area', 'club', 'other', 'restaurant', 'more', 'alfavit'])

const limit = parseLimit(60)
const useSitemap = process.argv.includes('--sitemap')
const requested = cliValue('sections', 'all').split(',').map((value) => value.trim())
const selected = useSitemap
  ? []
  : requested.length === 1 && requested[0] === 'all' ? Object.keys(sections) : [...new Set(requested)]
if (selected.some((name) => !Object.hasOwn(sections, name))) {
  throw new Error(`--sections: укажите all или разделы из списка ${Object.keys(sections).join(', ')}`)
}

const out = cliValue('out', '/tmp/kudamoscow-events.json')
const http = sourceClient('kuda')
const checkRobots = respectRobots(http, kudaOrigin)
const nominatimUrl = cliValue('nominatim-url', undefined)
const geocoder = nominatimUrl ? createNominatim(sourceClient('geocode', 15_100), nominatimUrl) : null
const candidates = new Map()
const report = []
const preview = []
const places = await readJson(catalogPath)
const catalogUrls = new Set(places.map((place) => normalizeSourceUrl(place.sourceUrl)))
const today = todayInMoscow()
const options = { headers: { Accept: 'text/html' } }

async function collect(section) {
  const { kind, path, category } = sections[section]
  const seen = new Set()
  const indexCounts = new Map()
  for (let page = 1; seen.size < limit; page += 1) {
    const next = section === 'events' ? '/event/all/' : path
    const url = `${kudaOrigin}${page === 1 ? path : `${next}all/${page}/`}`
    console.error(`KudaMoscow · ${section} · страница ${page}`)
    let html
    try {
      await checkRobots(url)
      html = await http.fetchText(url, options)
    } catch (error) {
      if (page > 1 && error.status === 404) break
      throw error
    }
    const links = listingCards(html, kind)
    let added = 0
    for (const [link, hint] of links) {
      if (section !== 'places' && seen.size >= limit) break
      if (seen.has(link)) continue
      if (section === 'places') {
        const count = indexCounts.get(hint) ?? 0
        if (!indexCategories.has(hint) || count >= limit) continue
        indexCounts.set(hint, count + 1)
      }
      seen.add(link)
      added += 1
      if (!candidates.has(link)) candidates.set(link, { kind, category: hint ?? category })
    }
    if (!links.size && page === 1) throw new Error('В начале раздела не найдены ссылки на карточки')
    if (kind === 'place' || added === 0) break
  }
}

if (useSitemap) {
  const xml = await http.fetchText(`${kudaOrigin}/sitemap.xml`, { headers: { Accept: 'application/xml' } })
  for (const [, url] of xml.matchAll(/<loc>(https:\/\/kudamoscow\.ru\/place\/[^<]+)<\/loc>/g)) {
    const slug = new URL(url).pathname.split('/')[2] ?? ''
    if (!slug || placeSections.has(slug)) continue
    if (candidates.size >= limit) break
    candidates.set(url, { kind: 'place', category: null })
  }
  console.error(`KudaMoscow · sitemap · площадок ${candidates.size}`)
}

for (const section of selected) {
  try {
    await collect(section)
  } catch (error) {
    reportResult(report, 'error', section, errorDetail(error))
    if ([401, 403, 429].includes(error.status)) break
  }
}

let checked = 0
for (const [sourceUrl, { kind, category: hint }] of candidates) {
  checked += 1
  if (checked === 1 || checked % 20 === 0) console.error(`KudaMoscow · ${checked}/${candidates.size}`)
  try {
    if (catalogUrls.has(normalizeSourceUrl(sourceUrl))) {
      reportResult(report, 'duplicate-source', sourceUrl)
      continue
    }
    if (kind === 'event' && /\/(?:top-?\d+|podborka|afisha)(?:[-/])/i.test(sourceUrl)) {
      reportResult(report, 'editorial', sourceUrl)
      continue
    }
    await checkRobots(sourceUrl)
    const html = await http.fetchText(sourceUrl, options)
    const event = kind === 'event'
    const facts = event ? eventFacts(parseEvent(html), today) : placeFacts(html, hint)
    if (facts.reason) {
      reportResult(report, facts.reason, sourceUrl)
      continue
    }
    const knownPlaces = [...places, ...preview]
    const duplicate = sameCatalogName(knownPlaces, facts)
    if (duplicate) {
      reportResult(report, 'duplicate-place', sourceUrl, duplicate.id)
      continue
    }
    const venue = event ? findVenue(knownPlaces, { address: facts.address }) : null
    const knownCoords = facts.coords ?? (venue && validCoords(venue.lat, venue.lon) ? venue : null)
    const coords = knownCoords ?? (geocoder
      ? await geocoder.geocode(/москва/i.test(facts.address) ? facts.address : `${facts.address}, Москва`)
      : null)
    if (!coords || !validCoords(coords.lat, coords.lon)) {
      reportResult(report, 'missing-or-invalid-coords', sourceUrl, facts.address)
      continue
    }

    const { name, address, category, price, startDate, endDate, eventStart, eventEnd } = facts
    const [, directory, slug] = new URL(sourceUrl).pathname.split('/')
    const prefix = event ? 'kuda' : `kuda-${directory}`
    preview.push({
      id: `${prefix}-${slug}`, category, name, address,
      lat: Number(coords.lat.toFixed(6)), lon: Number(coords.lon.toFixed(6)),
      photo: kudaPhoto(category), description: event ? eventDescription(facts) : placeDescription(facts),
      price: price ?? 0, durationMin: 90, minAge: 0, kidsFriendly: true, indoor: category !== 'park',
      ...(facts.openingHours ? { openingHours: facts.openingHours } : {}),
      ...(facts.website ? { website: facts.website } : {}),
      ...(event ? { startDate, endDate, eventStart, eventEnd } : {}),
      source: 'kudamoscow.ru', sourceUrl,
      ...(!knownCoords || (!facts.coords && venue?.coordinatesSource === 'OpenStreetMap')
        ? { coordinatesSource: 'OpenStreetMap' } : {}),
      estimatedFields: ['minAge', 'kidsFriendly', 'indoor', 'durationMin', ...(price === null ? ['price'] : [])],
    })
    reportResult(report, 'candidate', sourceUrl, category)
  } catch (error) {
    reportResult(report, 'error', sourceUrl, errorDetail(error))
    if ([401, 403, 429].includes(error.status)) break
  }
}

await writePreview(out, preview)
printReport(report)
console.error(`Превью KudaMoscow: ${out}`)
if (report.some(({ reason }) => reason === 'error')) process.exitCode = 1
