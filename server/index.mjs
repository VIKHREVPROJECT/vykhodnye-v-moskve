// API-заглушка под будущего AI-гида. Побочные API (игра, UGC, отзывы)
// удалены вместе с разделами; здесь остаётся health и место под LLM-эндпоинт.
import { createServer } from 'node:http'
import { json } from './http.mjs'

const PORT = Number(process.env.PORT ?? 3001)

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { Allow: 'GET,OPTIONS' })
    res.end()
    return
  }

  if (url.pathname === '/api/health' && req.method === 'GET') {
    json(res, 200, { ok: true })
    return
  }

  json(res, 404, { error: 'Не найдено' })
})

server.listen(PORT, () => {
  console.log(`API: http://localhost:${PORT}`)
})
