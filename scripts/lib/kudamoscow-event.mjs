import { eventDates, isEditorial, tidy, validCoords } from './catalog-parser.mjs'

export const kudaOrigin = 'https://kudamoscow.ru'
const sections = new Set(['all', 'fun', 'free', 'freebies', 'show', 'fest', 'kids', 'sport',
  'concert', 'performance', 'learn', 'exhibition', 'standup', 'today', 'tomorrow', 'weekend', 'month', 'year'])

export function listingLinks(html) {
  const links = new Set()
  for (const match of html.matchAll(/<a\b[^>]*?\s+href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi)) {
    const raw = match[1] ?? match[2] ?? match[3]
    let url
    try {
      url = new URL(raw, kudaOrigin)
    } catch {
      continue
    }
    const slug = /^\/event\/([a-z\d-]+)\/?$/i.exec(url.pathname)?.[1]
    if (url.origin === kudaOrigin && slug && !sections.has(slug)) {
      links.add(`${kudaOrigin}/event/${slug}/`)
    }
  }
  return links
}

export function parseEvent(html) {
  function findEvent(node) {
    if (!node || typeof node !== 'object') return undefined
    if (Array.isArray(node)) return node.map(findEvent).find(Boolean)
    const types = [node['@type']].flat()
    if (types.some((type) => ['Event', 'https://schema.org/Event', 'http://schema.org/Event'].includes(type))) return node
    return findEvent(node['@graph'])
  }

  for (const [, attributes, raw] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!/\stype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json(?=\s|$))/i.test(attributes)) continue
    try {
      const event = findEvent(JSON.parse(raw.trim()))
      if (event) return event
    } catch {
      continue
    }
  }
  return null
}

function priceOf(offers) {
  const prices = [offers].flat().map((offer) => {
    const raw = offer?.price ?? offer?.lowPrice
    if (typeof raw === 'number') return raw
    const text = tidy(raw).replace(/\s/g, '').replace(',', '.')
    return text ? Number(text) : NaN
  }).filter((value) => Number.isFinite(value) && value >= 0)
  return prices.length ? Math.min(...prices) : null
}

export function eventFacts(event, today) {
  if (!event) return { reason: 'missing-event' }
  const name = tidy(event.name)
  if (isEditorial(name)) return { reason: 'editorial' }
  const dates = eventDates(event.startDate, event.endDate, today)
  if (dates.reason) return dates
  const location = Array.isArray(event.location) ? event.location[0] : event.location
  const address = tidy(typeof location?.address === 'string' ? location.address : location?.address?.streetAddress)
  if (!name || !address) return { reason: 'missing-name-or-address' }
  const lat = Number(location.geo?.latitude)
  const lon = Number(location.geo?.longitude)
  return {
    ...dates, name, address, venueName: tidy(location.name), price: priceOf(event.offers),
    coords: validCoords(lat, lon) ? { lat, lon } : null,
    startDate: event.startDate, endDate: event.endDate,
  }
}

export function eventDescription({ name, eventStart, eventEnd }) {
  const ru = (day) => day.split('-').reverse().join('.')
  return `${name} — событие в Москве с ${ru(eventStart)} по ${ru(eventEnd)}.`
}
