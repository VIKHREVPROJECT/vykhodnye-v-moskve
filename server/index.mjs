import { createServer } from 'node:http'
import { json } from './http.mjs'
import { handleFeedbackPost, handleFeedbackStats } from './feedback.mjs'
import { handleSuggestionCreate, handleSuggestionList, handleSuggestionModerate } from './suggestions.mjs'
import { handleLeaderboard, handleRoundStart, handleScoreSubmit } from './game.mjs'
import { initStorage } from './storage.mjs'

const PORT = Number(process.env.PORT ?? 3001)

try {
  await initStorage()
  console.log(`Хранилище: SQLite (${process.env.DB_PATH ?? `${process.env.DATA_DIR ?? 'data'}/app.db`})`)
} catch (error) {
  console.error('Не удалось инициализировать SQLite:', error)
  process.exit(1)
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { Allow: 'GET,POST,OPTIONS' })
    res.end()
    return
  }

  if (url.pathname === '/api/feedback' && req.method === 'POST') {
    return handleFeedbackPost(req, res)
  }

  if (url.pathname === '/api/feedback/stats' && req.method === 'GET') {
    return handleFeedbackStats(req, res)
  }

  if (url.pathname === '/api/suggestions' && req.method === 'POST') {
    return handleSuggestionCreate(req, res)
  }

  if (url.pathname === '/api/suggestions' && req.method === 'GET') {
    return handleSuggestionList(req, res, url)
  }

  if (url.pathname === '/api/game/round' && req.method === 'POST') {
    return handleRoundStart(req, res)
  }

  if (url.pathname === '/api/game/scores' && req.method === 'POST') {
    return handleScoreSubmit(req, res)
  }

  if (url.pathname === '/api/game/leaderboard' && req.method === 'GET') {
    return handleLeaderboard(req, res, url)
  }

  const moderation = url.pathname.match(/^\/api\/suggestions\/([a-z0-9-]+)\/(approve|reject)$/)
  if (moderation && req.method === 'POST') {
    return handleSuggestionModerate(req, res, moderation[1], moderation[2])
  }

  json(res, 404, { error: 'Не найдено' })
})

server.listen(PORT, () => {
  console.log(`API: http://localhost:${PORT}`)
})
