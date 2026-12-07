import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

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

function json(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
  })
  res.end(JSON.stringify(payload))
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
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    })
    res.end()
    return
  }

  if (url.pathname === '/api/feedback' && req.method === 'POST') {
    let body = ''
    for await (const chunk of req) body += chunk
    try {
      const data = JSON.parse(body)
      const list = await readFeedback()
      list.push({ ...data, createdAt: new Date().toISOString() })
      await saveFeedback(list)
      json(res, 201, { ok: true })
    } catch {
      json(res, 400, { error: 'Некорректный JSON' })
    }
    return
  }

  if (url.pathname === '/api/feedback/stats' && req.method === 'GET') {
    const adminToken = process.env.ADMIN_TOKEN
    if (adminToken && req.headers['x-admin-token'] !== adminToken) {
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
