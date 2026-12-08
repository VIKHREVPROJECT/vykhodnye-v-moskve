import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { timingSafeEqual } from 'node:crypto'

const PORT = Number(process.env.PORT ?? 3001)
const DATA_DIR = process.env.DATA_DIR ?? 'data'
const FEEDBACK_PATH = join(DATA_DIR, 'feedback.json')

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

// Простой анти-спам: не больше 20 отзывов в час с одного IP (in-memory).
const RATE_LIMIT = { windowMs: 60 * 60 * 1000, max: 20 }
const rateBuckets = new Map()

function clientIp(req) {
  const forwarded = req.headers['x-real-ip'] || req.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded) return forwarded.split(',')[0].trim()
  return req.socket.remoteAddress ?? 'unknown'
}

function isRateLimited(req) {
  const ip = clientIp(req)
  const now = Date.now()
  const bucket = rateBuckets.get(ip)
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT.windowMs })
    return false
  }
  bucket.count += 1
  return bucket.count > RATE_LIMIT.max
}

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

function tokenMatches(expected, actual) {
  if (!expected || typeof actual !== 'string') return false
  const a = Buffer.from(expected)
  const b = Buffer.from(actual)
  return a.length === b.length && timingSafeEqual(a, b)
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
    const adminToken = process.env.ADMIN_TOKEN
    // Fail-closed: без пароля в окружении отчёт (с контактами) не отдаём.
    if (!adminToken) {
      json(res, 503, { error: 'ADMIN_TOKEN не настроен' })
      return
    }
    if (!tokenMatches(adminToken, req.headers['x-admin-token'])) {
      json(res, 401, { error: 'Неверный пароль администратора' })
      return
    }
    const list = await readFeedback()
    json(res, 200, buildStats(list))
    return
  }

  json(res, 404, { error: 'Не найдено' })
})

server.listen(PORT, () => {
  console.log(`Feedback API: http://localhost:${PORT}`)
})
