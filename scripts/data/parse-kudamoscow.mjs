#!/usr/bin/env node
import {
  catalogPath, cliValue, errorDetail, findVenue, normalizeSourceUrl, parseLimit,
  printReport, readJson, reportResult, respectRobots, sameCatalogName, sourceClient, tidy,
  todayInMoscow, validCoords, writePreview,
} from '../lib/catalog-parser.mjs'
import { eventDescription, eventFacts, kudaOrigin, listingLinks, parseEvent } from '../lib/kudamoscow-event.mjs'
import { createNominatim } from '../lib/sources/nominatim.mjs'

const limit = parseLimit(60)
const out = cliValue('out', '/tmp/kudamoscow-events.json')
const http = sourceClient('kuda')
const checkRobots = respectRobots(http, kudaOrigin)
const nominatimUrl = cliValue('nominatim-url', undefined)
const geocoder = nominatimUrl ? createNominatim(sourceClient('geocode', 15_100), nominatimUrl) : null
const events = new Set()
const report = []
const preview = []
const places = await readJson(catalogPath)
const catalogUrls = new Set(places.map((place) => normalizeSourceUrl(place.sourceUrl)))
const today = todayInMoscow()
const options = { headers: { Accept: 'text/html' } }

for (let page = 1; events.size < limit; page += 1) {
  const url = page === 1 ? `${kudaOrigin}/event/fun/` : `${kudaOrigin}/event/fun/all/${page}/`
  console.error(`KudaMoscow · страница ${page}`)
  try {
    await checkRobots(url)
    const html = await http.fetchText(url, options)
    const links = listingLinks(html)
    if (!links.size && page === 1) throw new Error('В начале раздела не найдены ссылки на карточки событий')
    const before = events.size
    for (const link of links) {
      if (events.size >= limit) break
      events.add(link)
    }
    if (events.size === before) break
  } catch (error) {
    if (error.status !== 404 || page === 1) reportResult(report, 'error', url, errorDetail(error))
    break
  }
}

let checked = 0
for (const sourceUrl of events) {
  checked += 1
  if (checked === 1 || checked % 20 === 0) console.error(`KudaMoscow · ${checked}/${events.size}`)
  try {
    if (catalogUrls.has(normalizeSourceUrl(sourceUrl))) {
      reportResult(report, 'duplicate-source', sourceUrl)
      continue
    }
    if (/\/(?:top-?\d+|podborka|afisha)(?:[-/])/i.test(sourceUrl)) {
      reportResult(report, 'editorial', sourceUrl)
      continue
    }
    await checkRobots(sourceUrl)
    const facts = eventFacts(parseEvent(await http.fetchText(sourceUrl, options)), today)
    if (facts.reason) {
      reportResult(report, facts.reason, sourceUrl)
      continue
    }
    const duplicate = findVenue(places, facts) ?? sameCatalogName([...places, ...preview], facts)
    if (duplicate) {
      reportResult(report, 'duplicate-place', sourceUrl, duplicate.id)
      continue
    }
    const coords = facts.coords ?? (geocoder
      ? await geocoder.geocode(/москва/i.test(facts.address) ? facts.address : `${facts.address}, Москва`)
      : null)
    if (!coords || !validCoords(coords.lat, coords.lon)) {
      reportResult(report, 'missing-or-invalid-coords', sourceUrl, facts.address)
      continue
    }

    const { name, address, venueName, price, startDate, endDate, eventStart, eventEnd } = facts
    preview.push({
      id: `kuda-${new URL(sourceUrl).pathname.split('/')[2]}`, category: 'active', name, address,
      lat: Number(coords.lat.toFixed(6)), lon: Number(coords.lon.toFixed(6)),
      photo: '/cat-active.jpg', description: eventDescription(facts),
      price: price ?? 0, durationMin: 90, minAge: 0, kidsFriendly: true, indoor: true,
      venueName, startDate, endDate, eventStart, eventEnd, source: 'kudamoscow.ru', sourceUrl,
      ...(!facts.coords ? { coordinatesSource: 'OpenStreetMap' } : {}),
      estimatedFields: ['minAge', 'kidsFriendly', 'indoor', 'durationMin', ...(price === null ? ['price'] : [])],
    })
    reportResult(report, 'candidate', sourceUrl, tidy(name))
  } catch (error) {
    reportResult(report, 'error', sourceUrl, errorDetail(error))
    if ([401, 403, 429].includes(error.status)) break
  }
}

await writePreview(out, preview)
printReport(report)
console.error(`Превью событий: ${out}`)
if (report.some(({ reason }) => reason === 'error')) process.exitCode = 1
