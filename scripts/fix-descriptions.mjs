#!/usr/bin/env node
// Чистит обрезанные описания мест: обрезает по целому предложению,
// убирает хвосты-сокращения и незакрытые скобки. Полные описания не трогает.
import { readFile, writeFile, rename } from 'node:fs/promises'

const APPLY = process.argv.includes('--apply')

const ABBREVIATIONS = /^(др|г|гг|в|вв|разг|сокр|им|ул|пр|пер|д|т|см|тыс|млн|млрд|рис|стр|напр|т\.д|т\.п)\.?$/i
const ABBR_TAIL = /(?:^|\s)(разг|сокр|др|т\.д|т\.п|им|ул|пер|стр|д|г|гг|вв|[А-ЯA-Z])\.$/

function balance(text) {
  let result = text
  while ((result.match(/\(/g) ?? []).length > (result.match(/\)/g) ?? []).length) {
    const index = result.lastIndexOf('(')
    if (index <= 0) break
    result = result.slice(0, index).trim()
  }
  while ((result.match(/«/g) ?? []).length > (result.match(/»/g) ?? []).length) {
    const index = result.lastIndexOf('«')
    if (index <= 0) break
    result = result.slice(0, index).trim()
  }
  return result.replace(/[;,:]+$/, '').trim()
}

function cleanDescription(raw) {
  let text = String(raw ?? '').replace(/\s+/g, ' ').trim()
  const truncated = text.endsWith('…')
  if (!truncated && !ABBR_TAIL.test(text)) return text // полное описание — не трогаем

  let base = text.replace(/…$/, '').trim()
  const tail = /\s+(?:(?:разг|сокр|др|т\.д|т\.п|им|ул|пер|стр|д|г|гг|вв|[А-ЯA-Z])\.)$/
  while (tail.test(base)) base = base.replace(tail, '').trim()

  const sentences = [...base.matchAll(/[.!?](?=\s|$)/g)]
  let cut = -1
  for (let i = sentences.length - 1; i >= 0; i -= 1) {
    const end = sentences[i].index + 1
    const start = i === 0 ? 0 : sentences[i - 1].index + 1
    const sentence = base.slice(start, end).trim()
    if (sentence.length >= 15 && !ABBREVIATIONS.test(sentence)) {
      cut = end
      break
    }
  }

  if (cut > 40) {
    base = base.slice(0, cut).trim()
  } else if (base.length > 240) {
    base = base.slice(0, 240).replace(/\s+\S*$/, '').trim()
    if (!/[.!?…]$/.test(base)) base += '…'
  }

  base = balance(base)
  if (base && !/[.!?…]$/.test(base)) base += '.'
  return base
}

const places = JSON.parse(await readFile('data/places.json', 'utf8'))
let changed = 0

for (const place of places) {
  const before = String(place.description ?? '')
  const after = cleanDescription(before)
  if (after && after !== before) {
    place.description = after
    changed += 1
    if (changed <= 6) console.log(`- ${place.name}: …${after.slice(-70)}`)
  }
}

console.log(`Изменено описаний: ${changed} из ${places.length}`)

if (!APPLY) {
  console.log('(dry-run: добавьте --apply)')
} else {
  const tmp = 'data/places.json.tmp'
  await writeFile(tmp, `${JSON.stringify(places, null, 2)}\n`)
  await rename(tmp, 'data/places.json')
  console.log('✅ data/places.json обновлён')
}
