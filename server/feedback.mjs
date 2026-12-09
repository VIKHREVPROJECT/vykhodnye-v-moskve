// Отзывы: приём и сводный отчёт для администратора.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createRateLimiter, json, readBody, requireAdmin, text } from './http.mjs'

const DATA_DIR = process.env.DATA_DIR ?? 'data'
const FEEDBACK_PATH = join(DATA_DIR, 'feedback.json')
const isRateLimited = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 20 })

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

export async function handleFeedbackPost(req, res) {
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
}

export async function handleFeedbackStats(req, res) {
  if (!requireAdmin(req, res)) return
  const list = await readFeedback()
  json(res, 200, buildStats(list))
}
