import { eventDates, isEditorial, localizeHours, normalize, tidy, validCoords } from './catalog-parser.mjs'

export const kudaOrigin = 'https://kudamoscow.ru'
export const kudaPlaceCategories = ['museum', 'gallery', 'theatre', 'cinema', 'park', 'active']
export const kudaEventCategories = [...kudaPlaceCategories, 'offer']
const eventSections = new Set(['all', 'fun', 'free', 'freebies', 'show', 'fest', 'kids', 'sport',
  'concert', 'performance', 'learn', 'exhibition', 'standup', 'today', 'tomorrow', 'weekend', 'month', 'year'])
const placeSections = new Set(['museum', 'park', 'walk', 'tourist', 'theatre', 'area', 'club', 'other', 'restaurant'])
const eventTypes = new Map([
  ['Event', null], ['ExhibitionEvent', 'gallery'], ['TheaterEvent', 'theatre'],
  ['ScreeningEvent', 'cinema'], ['SportsEvent', 'active'], ['MusicEvent', 'offer'],
  ['Festival', null], ['EducationEvent', 'offer'], ['ComedyEvent', 'offer'],
  ['DanceEvent', 'offer'], ['SaleEvent', 'offer'], ['VisualArtsEvent', 'gallery'],
  ['FoodEvent', 'offer'], ['ChildrensEvent', null], ['LiteraryEvent', 'offer'],
])
const placeTypes = new Map([
  ['Museum', 'museum'], ['ArtGallery', 'gallery'], ['PerformingArtsTheater', 'theatre'],
  ['MovieTheater', 'cinema'], ['Park', 'park'], ['SportsActivityLocation', 'active'],
  ['ExerciseGym', 'active'], ['BowlingAlley', 'active'],
])

function htmlText(value) {
  return tidy(String(value ?? '').replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|quot|apos|nbsp|laquo|raquo|ndash|mdash|lt|gt);/g, (_, key) => ({
      amp: '&', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»',
      ndash: '–', mdash: '—', lt: '', gt: '',
    })[key]))
}

function placeCategory(name) {
  const title = normalize(name)
  if (/(?:^| )(?:галерея|арт галерея|выставочный зал|выставочный центр|выставочный комплекс)(?: |$)/u.test(title)) return 'gallery'
  if (/(?:^| )(?:кинотеатр|киноцентр|кинозал|киноконцертный зал|кино холл|дом кино)(?: |$)/u.test(title)) return 'cinema'
  if (/(?:^| )театр(?: |$)/u.test(title)) return 'theatre'
  if (/(?:^| )музей(?: |$)/u.test(title)) return 'museum'
  if (/(?:^| )(?:каток|скалодром|картинг|боулинг|аквапарк|батутный (?:центр|парк)|веревочный парк|парк аттракционов|спорткомплекс|спортивный (?:комплекс|центр)|пейнтбольный клуб|ледовый дворец|теннисный клуб)(?: |$)/u.test(title)) return 'active'
  if (/(?:^| )(?:парк|сад|сквер)(?: |$)/u.test(title)) return 'park'
  return null
}

export function listingCards(html, kind) {
  const cards = new Map()
  const pattern = /<a\b[^>]*?\s+href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a\s*>/gi
  const path = kind === 'event' ? /^\/(event)\/([a-z\d-]+)\/?$/i : /^\/(place|cinema)\/([a-z\d-]+)\/?$/i
  for (const [, quoted, single, bare, content] of html.matchAll(pattern)) {
    let url
    try {
      url = new URL(quoted ?? single ?? bare, kudaOrigin)
    } catch {
      continue
    }
    const match = path.exec(url.pathname)
    if (url.origin !== kudaOrigin || !match) continue
    const [, directory, slug] = match
    if ((kind === 'event' ? eventSections : placeSections).has(slug)) continue
    const canonical = `${kudaOrigin}/${directory}/${slug}/`
    const category = directory === 'cinema' ? 'cinema' : placeCategory(htmlText(content))
    if (category || !cards.has(canonical)) cards.set(canonical, category)
  }
  return cards
}

export function listingLinks(html) {
  return new Set(listingCards(html, 'event').keys())
}

function types(node) {
  return [node?.['@type']].flat().filter((type) => typeof type === 'string').map((type) => type.split('/').at(-1))
}

function* structuredData(html) {
  function* collect(node) {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      for (const item of node) yield* collect(item)
    } else {
      yield node
      yield* collect(node['@graph'])
      yield* collect(node.mainEntity)
    }
  }

  for (const [, attributes, raw] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!/\stype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json(?=\s|$))/i.test(attributes)) continue
    try {
      yield* collect(JSON.parse(raw.trim()))
    } catch {
      continue
    }
  }
}

export function parseEvent(html) {
  return [...structuredData(html)].find((node) => types(node).some((type) => eventTypes.has(type))) ?? null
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

function locationFacts(location) {
  const raw = location?.address
  const address = htmlText(typeof raw === 'string' ? raw : raw?.streetAddress)
  const lat = Number(location?.geo?.latitude)
  const lon = Number(location?.geo?.longitude)
  return { address, coords: validCoords(lat, lon) ? { lat, lon } : null }
}

function eventCategory(event, name) {
  const typed = types(event).map((type) => eventTypes.get(type)).filter(Boolean)
  const specific = typed.find((category) => category !== 'offer')
  if (specific) return specific
  const title = normalize(name)
  if (/(?:^| )(?:выставк[аиу]|экспозици[яию]|вернисаж)(?: |$)/u.test(title)) return 'gallery'
  if (/(?:^| )(?:спектакл[ьи]|мюзикл[ы]?|пьеса|театральная постановка)(?: |$)/u.test(title)) return 'theatre'
  if (/(?:^| )(?:кинопоказ|кинопремьера|показ фильма|кинофестиваль)(?: |$)/u.test(title)) return 'cinema'
  if (/(?:^| )(?:каток|забег|велозаезд|скалолазание|картинг|лыжная трасса|пейнтбол)(?: |$)/u.test(title)) return 'active'
  const genre = normalize(event.genre)
  return new Map([['выставки', 'gallery'], ['активный отдых', 'active'], ['театр', 'theatre'], ['кино', 'cinema']]).get(genre) ?? 'offer'
}

export function eventFacts(event, today) {
  if (!event) return { reason: 'missing-event' }
  const name = htmlText(event.name)
  if (isEditorial(name)) return { reason: 'editorial' }
  const dates = eventDates(event.startDate, event.endDate, today)
  if (dates.reason) return dates
  const location = Array.isArray(event.location) ? event.location[0] : event.location
  const { address, coords } = locationFacts(location)
  if (!name || !address) return { reason: 'missing-name-or-address' }
  return {
    ...dates, name, address, category: eventCategory(event, name), venueName: htmlText(location?.name),
    price: priceOf(event.offers), coords, startDate: event.startDate, endDate: event.endDate,
  }
}

export function placeFacts(html, hint) {
  const heading = htmlText(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i.exec(html)?.[1])
  const allNodes = [...structuredData(html)]
  if (allNodes.some((node) => types(node).some((type) => eventTypes.has(type))
    && normalize(node.name) === normalize(heading))) return { reason: 'event-in-place-list' }
  const nodes = allNodes.filter((node) => node.address && !types(node).some((type) => eventTypes.has(type)))
  const structured = nodes.find((node) => heading && normalize(node.name) === normalize(heading))
    ?? nodes.find((node) => types(node).some((type) => placeTypes.has(type)))
  const name = heading || htmlText(structured?.name)
  if (isEditorial(name)) return { reason: 'editorial' }
  if (/^(?:выставка|показ|фестиваль|акция|праздник|спектакль|форум|проект)(?: |$)/u.test(normalize(name))) {
    return { reason: 'event-in-place-list' }
  }
  const category = types(structured).map((type) => placeTypes.get(type)).find(Boolean) ?? placeCategory(name) ?? hint
  if (!kudaPlaceCategories.includes(category)) return { reason: 'unclassified-place' }
  const { address: suppliedAddress, coords } = locationFacts(structured)
  const address = suppliedAddress || addressFromHeading(html)
  if (!name || !address) return { reason: 'missing-name-or-address' }
  const rawHours = Array.isArray(structured?.openingHours)
    ? structured.openingHours.join('; ')
    : structured?.openingHours ?? ''
  const website = [structured?.sameAs].flat().find((value) => typeof value === 'string' && /^https?:\/\//i.test(value)) ?? ''
  return {
    name, address, category, price: priceOf(structured?.offers), coords,
    ...(rawHours ? { openingHours: localizeHours(rawHours) } : {}),
    ...(website ? { website } : {}),
  }
}

function addressFromHeading(html) {
  for (const match of html.matchAll(/<h([23])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    if (normalize(htmlText(match[2])) !== 'адрес') continue
    const tail = html.slice(match.index + match[0].length)
    const block = /^\s*<(p|div|address|dd|span)\b[^>]*>([\s\S]*?)<\/\1>/i.exec(tail)
    if (block) return htmlText(block[2])
  }
  return ''
}

export function eventDescription({ name, eventStart, eventEnd }) {
  const ru = (day) => day.split('-').reverse().join('.')
  return `${name} — событие в Москве с ${ru(eventStart)} по ${ru(eventEnd)}.`
}

export const kudaPhoto = (category) => `/cat-${category === 'offer' ? 'active' : category}.jpg`
export const placeDescription = ({ name, address }) => `${name}. Адрес: ${address}.`
