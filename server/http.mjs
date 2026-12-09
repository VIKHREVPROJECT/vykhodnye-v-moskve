// Общие HTTP-утилиты API: ответы, тело, лимиты, авторизация.
import { timingSafeEqual } from 'node:crypto'

// CORS не нужен: API ходит через тот же домен (/api/ проксирует nginx),
// а «*» разрешал бы читать отзывы с любого чужого сайта.
export function json(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(payload))
}

// Ограничение тела запроса — защита от «тяжёлых» POST.
export const MAX_BODY_BYTES = 16 * 1024

export function clientIp(req) {
  const forwarded = req.headers['x-real-ip'] || req.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded) return forwarded.split(',')[0].trim()
  return req.socket.remoteAddress ?? 'unknown'
}

// Простой анти-спам в памяти: скользящее окно по IP.
export function createRateLimiter({ windowMs, max }) {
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

export function text(value, max = 500) {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, max)
}

export function tokenMatches(expected, actual) {
  if (!expected || typeof actual !== 'string') return false
  const a = Buffer.from(expected)
  const b = Buffer.from(actual)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function requireAdmin(req, res) {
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

export async function readBody(req) {
  let body = ''
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) return { tooLarge: true }
    body += chunk
  }
  return { body }
}
