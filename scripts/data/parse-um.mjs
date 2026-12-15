#!/usr/bin/env node
import {
  catalogPath, cliValue, errorDetail, findMuseum, museumDateReason, parseLimit, printReport,
  readJson, reportResult, respectRobots, slugId, sourceClient, tidy, todayInMoscow, validCoords, writePreview,
} from '../lib/catalog-parser.mjs'

const origin = 'https://um.mos.ru'
const api = `${origin}/api/v2/museums`
const limit = parseLimit(20)
const out = cliValue('out', '/tmp/um-museums.json')
const http = sourceClient('um')
const checkRobots = respectRobots(http, origin)
const places = await readJson(catalogPath)
const today = todayInMoscow()
const report = []
const preview = []
const slugs = new Set()

function stripHtml(value) {
  return String(value ?? '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&laquo;/gi, '«').replace(/&raquo;/gi, '»')
    .replace(/&mdash;/gi, '—').replace(/&ndash;/gi, '–').replace(/&amp;/gi, '&')
    .replace(/[<>]/g, '')
}

function photoFor(item) {
  for (const image of item.mediaFiles?.images ?? []) {
    if (image.active === false || !image.file || !tidy(image.authorName)) continue
    try {
      const url = new URL(image.file, origin)
      if (url.origin === origin) return { photo: url.href, photoCredit: tidy(image.authorName) }
    } catch {
      continue
    }
  }
  return { photo: '/cat-museum.jpg' }
}

for (let page = 1; slugs.size < limit; page += 1) {
  console.error(`Узнай Москву · страница ${page}`)
  try {
    const url = `${api}?page=${page}`
    await checkRobots(url)
    const data = await http.fetchJson(url)
    if (!Array.isArray(data.result)) throw new Error('В ответе API отсутствует массив result')
    if (data.result.length === 0) break
    const before = slugs.size
    for (const item of data.result) {
      if (slugs.size >= limit) break
      if (typeof item.slug === 'string' && /^[a-z\d][a-z\d_-]*$/i.test(item.slug)) slugs.add(item.slug)
    }
    if (slugs.size === before) break
  } catch (error) {
    reportResult(report, 'error', `Страница ${page}`, errorDetail(error))
    break
  }
}

let checked = 0
for (const slug of slugs) {
  checked += 1
  if (checked === 1 || checked % 20 === 0) console.error(`Узнай Москву · ${checked}/${slugs.size}`)
  try {
    const url = `${api}/${slug}`
    await checkRobots(url)
    const item = await http.fetchJson(url)
    const name = tidy(item.name)
    const address = tidy(item.address)
    const [lat, lon] = Array.isArray(item.coordinates) ? item.coordinates : []
    const reason = item.entityCode !== 'museum' ? 'not-museum'
      : museumDateReason(item, today) ?? (!name || !address ? 'missing-name-or-address' : null)
        ?? (validCoords(lat, lon) ? null : 'missing-or-invalid-coords')
    if (reason) {
      reportResult(report, reason, slug, name)
      continue
    }

    const priceText = stripHtml(item.price)
    const prices = [...priceText.matchAll(/(\d(?:[\d\s]*\d)?)\s*(?:₽|руб)/gi)]
      .map((match) => Number(match[1].replace(/\s/g, ''))).filter(Number.isFinite)
    const duration = /\b(\d{1,3})\s*минут/i.exec(priceText + ' ' + stripHtml(item.workingHours))
    const openingHours = stripHtml(item.workingHours).split(/Как добраться|Расположение|Адрес/i)[0]
      .split('\n').map(tidy).filter(Boolean).join('; ')
    const website = tidy(item.contactWww)
    const sourceUrl = `${origin}/museums/${slug}/`
    const description = stripHtml(item.textBlocks?.[0]?.textText || item.announce || '').slice(0, 400)
    const place = {
      id: slugId('um', slug), category: 'museum', name, address,
      lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)),
      ...photoFor(item),
      description: description || `${name} — музей по адресу: ${address}.`,
      price: /бесплатн/i.test(priceText) || !prices.length ? 0 : Math.min(...prices),
      durationMin: Number(duration?.[1]) || 90,
      minAge: 0, kidsFriendly: true, indoor: true,
      ...(openingHours ? { openingHours } : {}),
      ...(/^(https?:\/\/)?[a-zа-я0-9.-]+\.[a-zа-я]{2,}/i.test(website) ? { website } : {}),
      source: 'um.mos.ru', sourceUrl, license: 'CC BY 3.0', umSlug: slug,
      estimatedFields: ['minAge', 'kidsFriendly', 'indoor',
        ...(!duration || !Number(duration[1]) ? ['durationMin'] : []),
        ...(!prices.length && !/бесплатн/i.test(priceText) ? ['price'] : [])],
    }
    const existing = findMuseum(places, place)
    preview.push({
      umSlug: slug, sourceUrl, publishAt: item.publishAt, unpublishAt: item.unpublishAt,
      matchedPlaceId: existing?.id ?? null, place,
    })
    reportResult(report, existing ? 'matched' : 'candidate', slug, name)
  } catch (error) {
    reportResult(report, 'error', slug, errorDetail(error))
    if ([401, 403, 429].includes(error.status)) break
  }
}

await writePreview(out, preview)
printReport(report)
console.error(`Превью музеев: ${out}`)
if (report.some(({ reason }) => reason === 'error')) process.exitCode = 1
