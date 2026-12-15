#!/usr/bin/env node
// Метрики качества каталога: часы, сайт, реальное фото, полноценное описание.
import { readFile, writeFile } from 'node:fs/promises'

const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const realPhoto = (p) => Boolean(p.photo) && !p.photo.startsWith('/cat-')
const genericDesc = (p) => {
  const d = p.description ?? ''
  return /^[^.]*\. Адрес: [^.]*\.$/.test(d) || /— .* в Москве\.$/.test(d)
}
const goodDesc = (p) => {
  const d = p.description ?? ''
  return d.length >= 80 && !genericDesc(p)
}
const bucket = (p) => {
  const has = [realPhoto(p), Boolean(p.openingHours), Boolean(p.website), goodDesc(p)]
  if (p.source === 'OpenStreetMap' || p.source === 'kudamoscow.ru') {
    if (has[0] && has[1] && has[3]) return 'A'
    if (has[3] && has.filter(Boolean).length >= 3) return 'B'
    return 'C'
  }
  return has.filter(Boolean).length >= 3 ? 'A' : has.filter(Boolean).length >= 2 ? 'B' : 'C'
}

const tiers = { A: 0, B: 0, C: 0 }
const bySource = {}
const issues = { englishHours: 0, genericDesc: 0, shortDesc: 0, noProtocolSite: 0, missingPhoto: 0 }
for (const place of places) {
  tiers[bucket(place)] += 1
  bySource[place.source] ??= { total: 0, photo: 0, hours: 0, site: 0, goodDesc: 0 }
  const s = bySource[place.source]
  s.total += 1
  s.photo += Number(realPhoto(place))
  s.hours += Number(Boolean(place.openingHours))
  s.site += Number(Boolean(place.website))
  s.goodDesc += Number(goodDesc(place))
  if (/\b(Mo|Tu|We|Th|Fr|Sa|Su)\b/.test(place.openingHours ?? '')) issues.englishHours += 1
  if (genericDesc(place)) issues.genericDesc += 1
  if ((place.description ?? '').length < 80) issues.shortDesc += 1
  if (place.website && !/^https?:\/\//.test(place.website)) issues.noProtocolSite += 1
  if (!realPhoto(place)) issues.missingPhoto += 1
}
const total = places.length
const pct = (n) => `${Math.round((n / total) * 100)}%`
console.log(JSON.stringify({
  total,
  photo: { count: places.filter(realPhoto).length, percent: pct(places.filter(realPhoto).length) },
  hours: { count: places.filter((p) => p.openingHours).length, percent: pct(places.filter((p) => p.openingHours).length) },
  site: { count: places.filter((p) => p.website).length, percent: pct(places.filter((p) => p.website).length) },
  goodDesc: { count: places.filter(goodDesc).length, percent: pct(places.filter(goodDesc).length) },
  tiers, issues, bySource,
}, null, 2))
if (process.argv.includes('--write')) {
  const report = [
    '# Качество каталога', '',
    `- Всего: ${total}`,
    `- Реальные фото: ${places.filter(realPhoto).length} (${pct(places.filter(realPhoto).length)})`,
    `- Часы: ${places.filter((p) => p.openingHours).length} (${pct(places.filter((p) => p.openingHours).length)})`,
    `- Сайт: ${places.filter((p) => p.website).length} (${pct(places.filter((p) => p.website).length)})`,
    `- Полноценное описание: ${places.filter(goodDesc).length} (${pct(places.filter(goodDesc).length)})`,
    `- Уровни A/B/C: ${tiers.A}/${tiers.B}/${tiers.C}`,
    `- Замечания: ${JSON.stringify(issues)}`, '',
    '## По источникам', '', '| Источник | Всего | Фото | Часы | Сайт | Описание |', '|---|---|---|---|---|---|',
    ...Object.entries(bySource).map(([k, v]) => `| ${k} | ${v.total} | ${v.photo} | ${v.hours} | ${v.site} | ${v.goodDesc} |`),
  ].join('\n')
  await writeFile('docs/reports/quality-2026-12-15.md', `${report}\n`)
}
