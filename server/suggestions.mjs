// UGC: заявки «предложить место» и их модерация.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createRateLimiter, json, readBody, requireAdmin, text } from './http.mjs'

const DATA_DIR = process.env.DATA_DIR ?? 'data'
const SUGGESTIONS_PATH = join(DATA_DIR, 'suggestions.json')
const isRateLimited = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 5 })
const CATEGORIES = ['museum', 'gallery', 'theatre', 'cinema', 'park', 'active']

async function readSuggestions() {
  try {
    return JSON.parse(await readFile(SUGGESTIONS_PATH, 'utf8'))
  } catch {
    return []
  }
}

async function saveSuggestions(list) {
  await mkdir(DATA_DIR, { recursive: true })
  await writeFile(SUGGESTIONS_PATH, `${JSON.stringify(list, null, 2)}\n`, 'utf8')
}

function sanitizeSuggestion(input) {
  if (!input || typeof input !== 'object') return null
  const name = text(input.name, 120)
  const category = String(input.category ?? '')
  const address = text(input.address, 200)
  const website = text(input.website, 200)
  const description = text(input.description ?? input.comment, 600)
  const openingHours = text(input.openingHours, 120)
  const photo = text(input.photo, 300)
  const contact = text(input.contact, 120)
  const consent = Boolean(input.consent)
  if (name.length < 2 || address.length < 3) return null
  if (!CATEGORIES.includes(category)) return null
  if (website && !/^(https?:\/\/)?[a-zа-я0-9.-]+\.[a-zа-я]{2,}(\/|$)/i.test(website)) return null
  if (photo && !/^https?:\/\//i.test(photo)) return null
  return { name, category, address, website, description, openingHours, photo, consent, contact }
}

export async function handleSuggestionCreate(req, res) {
  if (isRateLimited(req)) {
    json(res, 429, { error: 'Слишком много заявок, попробуйте позже' })
    return
  }
  const { body, tooLarge } = await readBody(req)
  if (tooLarge) {
    json(res, 413, { error: 'Слишком большой запрос' })
    return
  }
  let parsed
  try {
    parsed = JSON.parse(body)
  } catch {
    json(res, 400, { error: 'Некорректный JSON' })
    return
  }
  if (text(parsed.photo, 300) && !parsed.consent) {
    json(res, 400, { error: 'Подтвердите права на фото' })
    return
  }
  const data = sanitizeSuggestion(parsed)
  if (!data) {
    json(res, 400, { error: 'Проверьте название, категорию, адрес и ссылки' })
    return
  }
  const list = await readSuggestions()
  const item = {
    id: `sug-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    ...data,
    status: 'pending',
    createdAt: new Date().toISOString(),
  }
  list.push(item)
  await saveSuggestions(list)
  json(res, 201, { ok: true, id: item.id })
}

export async function handleSuggestionList(req, res, url) {
  if (!requireAdmin(req, res)) return
  const status = url.searchParams.get('status') ?? 'pending'
  const list = (await readSuggestions()).filter((item) => item.status === status)
  json(res, 200, list.reverse())
}

export async function handleSuggestionModerate(req, res, id, action) {
  if (!requireAdmin(req, res)) return
  const list = await readSuggestions()
  const item = list.find((entry) => entry.id === id)
  if (!item) {
    json(res, 404, { error: 'Заявка не найдена' })
    return
  }
  item.status = action === 'approve' ? 'approved' : 'rejected'
  item.moderatedAt = new Date().toISOString()
  await saveSuggestions(list)
  json(res, 200, { ok: true, status: item.status })
}
