// Аудит карточек мест: битые фото/ссылки, сырые описания, дубли.
// Запуск: node scripts/dev/audit-places.mjs
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { validatePlace } from '../lib/validate.mjs'

const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const issues = []
const ids = new Map()
const names = new Map()

for (const place of places) {
  const errors = validatePlace(place)
  if (errors.length > 0) issues.push({ id: place.id, type: 'validate', detail: errors.join('; ') })
  if (ids.has(place.id)) issues.push({ id: place.id, type: 'duplicate-id' })
  ids.set(place.id, true)

  // Одинаковые названия у разных адресов — это филиалы (World Class, Каро и т.п.),
  // а не дубли. Дублем считаем только совпадение названия и адреса.
  const key = [
    String(place.name).toLowerCase().replace(/ё/g, 'е').replace(/[«»"]/g, '').replace(/\s+/g, ' ').trim(),
    String(place.address ?? '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(),
  ].join('|')
  if (names.has(key)) issues.push({ id: place.id, type: 'duplicate-name', detail: place.name })
  names.set(key, place.id)

  const photo = place.photo ?? ''
  if (!photo.startsWith('/cat-') && photo.startsWith('/') && !existsSync(`public${photo}`)) {
    issues.push({ id: place.id, type: 'missing-photo', detail: photo })
  }

  if (place.description && /<\/?[a-z][^>]*>/i.test(place.description)) {
    issues.push({ id: place.id, type: 'raw-html', detail: place.description.slice(0, 80) })
  }
  if (place.description && /(?:…|\.\.\.|подробнее|читать далее)\s*$/i.test(place.description)) {
    issues.push({ id: place.id, type: 'truncated-description', detail: place.description.slice(-80) })
  }
  if (place.website && !/^(https?:\/\/)?[a-zа-я0-9.-]+\.[a-zа-я]{2,}/i.test(place.website)) {
    issues.push({ id: place.id, type: 'bad-website', detail: place.website })
  }
}

const grouped = {}
for (const issue of issues) grouped[issue.type] = (grouped[issue.type] ?? 0) + 1
console.log(`Мест: ${places.length}; проблем: ${issues.length}`)
console.log(grouped)
for (const issue of issues.slice(0, 20)) console.log(`- ${issue.type}: ${issue.id} ${issue.detail ?? ''}`)
