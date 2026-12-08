import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { timingSafeEqual } from 'node:crypto'

const PORT = Number(process.env.PORT ?? 3001)
const DATA_DIR = process.env.DATA_DIR ?? 'data'
const FEEDBACK_PATH = join(DATA_DIR, 'feedback.json')
const SUGGESTIONS_PATH = join(DATA_DIR, 'suggestions.json')

async function readFeedback() {
  try {
    return JSON.parse(await readFile(FEEDBACK_PATH, 'utf8'))
  } catch {
    return []
  }
}

async function saveFeedback(list) {
  await mkdir(DATA_DIR, { recursive: true })
  await writeFile(FEEDBACK_PATH, `${JSON.stringify(list, null, 2)}\n`, 'utf8')
}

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

// CORS не нужен: API ходит через тот же домен (/api/ проксирует nginx),
// а «*» разрешал бы читать отзывы с любого чужого сайта.
function json(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(payload))
}

// Ограничение тела запроса — защита от «тяжёлых» POST.
const MAX_BODY_BYTES = 16 * 1024

// Простой анти-спам в памяти: скользящее окно по IP.
function createRateLimiter({ windowMs, max }) {
  const buckets = new Map()
  return function isLimited(req) {
    const ip = clientIp(req)
    const now = Date.now()
    const bucket = buckets.get(ip)
    if (!bucket || now > bucket.resetAt) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs })
      return false
    }
    bucket.count += 1
    return bucket.count > max
  }
}

function clientIp(req) {
  const forwarded = req.headers['x-real-ip'] || req.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded) return forwarded.split(',')[0].trim()
  return req.socket.remoteAddress ?? 'unknown'
}

const isRateLimited = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 20 })
const isSuggestionRateLimited = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 5 })

function text(value, max = 500) {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, max)
}

// Оставляем только известные поля и приводим их к ожидаемым типам —
// в хранилище не попадает произвольный JSON с контактами.
function sanitizeFeedback(input) {
  if (!input || typeof input !== 'object') return null
  const age = Number(input.age)
  const usefulness = Number(input.usefulness)
  const where = text(input.where, 20)
  return {
    age: Number.isInteger(age) && age >= 0 && age <= 120 ? age : null,
    useSimilar: Boolean(input.useSimilar),
    whichServices: text(input.whichServices),
    usefulness: Number.isInteger(usefulness) && usefulness >= 1 && usefulness <= 10 ? usefulness : null,
    wouldUseApp: Boolean(input.wouldUseApp),
    where: ['phone', 'computer', 'both'].includes(where) ? where : null,
    bugs: text(input.bugs),
    improvements: text(input.improvements),
    participate: Boolean(input.participate),
    participateIn: Array.isArray(input.participateIn)
      ? input.participateIn
          .map((item) => text(item, 40))
          .filter((item) => ['features', 'presentation', 'advertising'].includes(item))
          .slice(0, 5)
      : [],
    contact: text(input.contact, 200),
  }
}

function requireAdmin(req, res) {
  const adminToken = process.env.ADMIN_TOKEN
  if (!adminToken) {
    json(res, 503, { error: 'ADMIN_TOKEN не настроен' })
    return false
  }
  if (!tokenMatches(adminToken, req.headers['x-admin-token'])) {
    json(res, 401, { error: 'Неверный пароль администратора' })
    return false
  }
  return true
}

function tokenMatches(expected, actual) {
  if (!expected || typeof actual !== 'string') return false
  const a = Buffer.from(expected)
  const b = Buffer.from(actual)
  return a.length === b.length && timingSafeEqual(a, b)
}

const SUGGESTION_CATEGORIES = ['museum', 'gallery', 'theatre', 'cinema', 'park', 'active']

function sanitizeSuggestion(input) {
  if (!input || typeof input !== 'object') return null
  const name = text(input.name, 120)
  const category = String(input.category ?? '')
  const address = text(input.address, 200)
  const website = text(input.website, 200)
  const comment = text(input.comment, 600)
  const contact = text(input.contact, 120)
  if (name.length < 2 || address.length < 3) return null
  if (!SUGGESTION_CATEGORIES.includes(category)) return null
  if (website && !/^(https?:\/\/)?[a-zа-я0-9.-]+\.[a-zа-я]{2,}(\/|$)/i.test(website)) return null
  return { name, category, address, website, comment, contact }
}

async function readBody(req) {
  let body = ''
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) return { tooLarge: true }
    body += chunk
  }
  return { body }
}

function countBy(values) {
  const result = {}
  for (const value of values) result[value] = (result[value] ?? 0) + 1
  return result
}

function average(values) {
  if (values.length === 0) return 0
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10
}

function ageGroup(age) {
  if (!Number.isFinite(age)) return 'не указан'
  if (age < 25) return '16–24'
  if (age < 35) return '25–34'
  if (age < 45) return '35–44'
  return '45+'
}

function buildStats(list) {
  const ages = list.map((item) => Number(item.age)).filter(Number.isFinite)
  const usefulness = list.map((item) => Number(item.usefulness)).filter(Number.isFinite)

  return {
    count: list.length,
    avgAge: average(ages),
    avgUsefulness: average(usefulness),
    useSimilar: countBy(list.map((item) => (item.useSimilar ? 'да' : 'нет'))),
    wouldUseApp: countBy(list.map((item) => (item.wouldUseApp ? 'да' : 'нет'))),
    where: countBy(list.map((item) => item.where ?? 'не указал')),
    participate: countBy(list.map((item) => (item.participate ? 'да' : 'нет'))),
    participateIn: countBy(list.flatMap((item) => item.participateIn ?? [])),
    ageGroups: countBy(list.map((item) => ageGroup(Number(item.age)))),
    recent: list.slice(-10).reverse(),
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { Allow: 'GET,POST,OPTIONS' })
    res.end()
    return
  }

  if (url.pathname === '/api/feedback' && req.method === 'POST') {
    if (isRateLimited(req)) {
      json(res, 429, { error: 'Слишком много отзывов, попробуйте позже' })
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

    const data = sanitizeFeedback(parsed)
    if (!data) {
      json(res, 400, { error: 'Некорректные данные' })
      return
    }

    const list = await readFeedback()
    list.push({ ...data, createdAt: new Date().toISOString() })
    await saveFeedback(list)
    json(res, 201, { ok: true })
    return
  }

  if (url.pathname === '/api/feedback/stats' && req.method === 'GET') {
    if (!requireAdmin(req, res)) return
    const list = await readFeedback()
    json(res, 200, buildStats(list))
    return
  }

  // UGC: «Предложить место».
  if (url.pathname === '/api/suggestions' && req.method === 'POST') {
    if (isSuggestionRateLimited(req)) {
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
    const data = sanitizeSuggestion(parsed)
    if (!data) {
      json(res, 400, { error: 'Проверьте название, категорию и адрес' })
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
    return
  }

  if (url.pathname === '/api/suggestions' && req.method === 'GET') {
    if (!requireAdmin(req, res)) return
    const status = url.searchParams.get('status') ?? 'pending'
    const list = (await readSuggestions()).filter((item) => item.status === status)
    json(res, 200, list.reverse())
    return
  }

  const moderation = url.pathname.match(/^\/api\/suggestions\/([a-z0-9-]+)\/(approve|reject)$/)
  if (moderation && req.method === 'POST') {
    if (!requireAdmin(req, res)) return
    const [, id, action] = moderation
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
    return
  }

  json(res, 404, { error: 'Не найдено' })
})

server.listen(PORT, () => {
  console.log(`Feedback API: http://localhost:${PORT}`)
})
