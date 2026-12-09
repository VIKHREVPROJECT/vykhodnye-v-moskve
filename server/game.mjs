// Игра: раунды (анти-чит) и рейтинг.
import { randomUUID } from 'node:crypto'
import { createRateLimiter, json, readBody, text } from './http.mjs'
import {
  addScore,
  createRound,
  getRound,
  listScores,
  markRoundUsed,
} from './storage.mjs'

const MAX_SCORE = 3200
const ROUND_TTL_MS = 30 * 60 * 1000
const MIN_ROUND_MS = 5 * 1000
const isRateLimited = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 20 })
const isRoundRateLimited = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 30 })

// Раунды — в SQLite: одноразовый токен на игру, переживает рестарт API.

function cleanNickname(value) {
  const name = text(value, 20).replace(/[<>]/g, '').trim()
  return name || 'Исследователь'
}

function startOfWeekUtc(now) {
  const date = new Date(now)
  const day = (date.getUTCDay() + 6) % 7 // понедельник = 0
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCDate(date.getUTCDate() - day)
  return date.getTime()
}

export function handleRoundStart(req, res) {
  if (isRoundRateLimited(req)) {
    json(res, 429, { error: 'Слишком много раундов, попробуйте позже' })
    return
  }
  const id = randomUUID()
  createRound(id)
  json(res, 201, { roundId: id })
}

export async function handleScoreSubmit(req, res) {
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

  const roundId = String(parsed.roundId ?? '')
  const round = getRound(roundId)
  if (!round || round.used) {
    json(res, 409, { error: 'Раунд не найден или уже завершён — начните игру заново' })
    return
  }
  const elapsed = Date.now() - new Date(round.created_at).getTime()
  if (elapsed < MIN_ROUND_MS) {
    json(res, 400, { error: 'Слишком быстро — так не бывает' })
    return
  }
  if (elapsed > ROUND_TTL_MS) {
    markRoundUsed(roundId)
    json(res, 409, { error: 'Раунд истёк — начните игру заново' })
    return
  }

  const score = Number(parsed.score)
  const correct = Number(parsed.correct)
  const total = Number(parsed.total)
  if (
    !Number.isInteger(score) ||
    score < 0 ||
    score > MAX_SCORE ||
    !Number.isInteger(correct) ||
    !Number.isInteger(total) ||
    total < 1 ||
    total > 20 ||
    correct < 0 ||
    correct > total
  ) {
    json(res, 400, { error: 'Некорректный результат' })
    return
  }

  // Потолок очков за один верный ответ: 100 + скорость 60 + серия 50.
  if (score > correct * 210) {
    json(res, 400, { error: 'Некорректный результат: очки не сходятся с ответами' })
    return
  }

  // Лимит считаем только по успешным отправкам: неудачные попытки не съедают квоту.
  if (isRateLimited(req)) {
    json(res, 429, { error: 'Слишком много результатов за час, попробуйте позже' })
    return
  }

  markRoundUsed(roundId) // одноразовый токен
  addScore({
    playerId: text(parsed.playerId, 40) || 'anonymous',
    nickname: cleanNickname(parsed.nickname),
    mode: 'word',
    score,
    correct,
    total,
    createdAt: new Date().toISOString(),
  })
  json(res, 201, { ok: true })
}

export async function handleLeaderboard(req, res, url) {
  const period = url.searchParams.get('period') === 'week' ? 'week' : 'all'
  const limit = Math.min(Number(url.searchParams.get('limit') ?? 50) || 50, 100)
  const since = period === 'week' ? startOfWeekUtc(Date.now()) : 0

  const list = listScores({ mode: 'word', since })

  // Лучший результат каждого игрока.
  const best = new Map()
  for (const item of list) {
    const current = best.get(item.playerId)
    if (!current || item.score > current.score) best.set(item.playerId, item)
  }

  const rows = [...best.values()]
    .sort((a, b) => b.score - a.score || a.createdAt.localeCompare(b.createdAt))
    .slice(0, limit)
    .map((item, index) => ({
      rank: index + 1,
      nickname: item.nickname,
      score: item.score,
      correct: item.correct,
      total: item.total,
      createdAt: item.createdAt,
    }))

  json(res, 200, { period, rows })
}
