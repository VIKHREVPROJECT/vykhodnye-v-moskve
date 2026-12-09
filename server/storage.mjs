// Слой хранения: SQLite + репозитории. API-хендлеры не знают, JSON это или БД.
import { join } from 'node:path'
import { openDatabase, tableCount } from './db.mjs'
import { migrateData } from './migrate.mjs'

let db = null

export async function initStorage({ dataDir = process.env.DATA_DIR ?? 'data' } = {}) {
  if (db) return db
  const dbPath = process.env.DB_PATH ?? join(dataDir, 'app.db')
  db = openDatabase(dbPath)
  const empty = ['places', 'suggestions', 'feedback', 'game_scores'].every(
    (table) => tableCount(db, table) === 0,
  )
  if (empty) {
    try {
      await migrateData({ dataDir, dbPath, log: console.log })
    } catch (error) {
      console.error('Не удалось импортировать JSON в SQLite:', error)
      throw error
    }
  }
  return db
}

export function getDb() {
  if (!db) throw new Error('Хранилище не инициализировано: вызовите initStorage()')
  return db
}

const nowIso = () => new Date().toISOString()

// --- UGC: заявки ---

function mapSuggestion(row) {
  if (!row) return null
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    address: row.address,
    lat: row.lat,
    lon: row.lon,
    website: row.website ?? '',
    description: row.description ?? '',
    openingHours: row.opening_hours ?? '',
    photo: row.photo ?? '',
    consent: Boolean(row.consent),
    contact: row.contact ?? '',
    status: row.status,
    reason: row.reason ?? '',
    mergedPlaceId: row.merged_place_id ?? '',
    createdAt: row.created_at,
    moderatedAt: row.moderated_at ?? '',
  }
}

export function addSuggestion(item) {
  getDb()
    .prepare(
      `INSERT INTO suggestions (id, name, category, address, lat, lon, website, description,
        opening_hours, photo, consent, contact, status, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      item.id,
      item.name,
      item.category,
      item.address,
      item.lat ?? null,
      item.lon ?? null,
      item.website || null,
      item.description || null,
      item.openingHours || null,
      item.photo || null,
      item.consent ? 1 : 0,
      item.contact || null,
      item.status ?? 'pending',
      item.reason || null,
      item.createdAt ?? nowIso(),
    )
  return mapSuggestion(getDb().prepare('SELECT * FROM suggestions WHERE id = ?').get(item.id))
}

export function listSuggestions(status = 'pending', limit = 200) {
  return getDb()
    .prepare('SELECT * FROM suggestions WHERE status = ? ORDER BY created_at DESC LIMIT ?')
    .all(status, limit)
    .map(mapSuggestion)
}

export function getSuggestion(id) {
  return mapSuggestion(getDb().prepare('SELECT * FROM suggestions WHERE id = ?').get(id))
}

export function moderateSuggestion(id, action) {
  const status = action === 'approve' ? 'approved' : 'rejected'
  const result = getDb()
    .prepare('UPDATE suggestions SET status = ?, moderated_at = ? WHERE id = ?')
    .run(status, nowIso(), id)
  if (result.changes === 0) return null
  return getSuggestion(id)
}

// --- Отзывы ---

function mapFeedback(row) {
  return {
    id: row.id,
    age: row.age,
    useSimilar: row.use_similar === null ? undefined : Boolean(row.use_similar),
    whichServices: row.which_services ?? '',
    usefulness: row.usefulness,
    wouldUseApp: row.would_use_app === null ? undefined : Boolean(row.would_use_app),
    where: row.where_text ?? '',
    bugs: row.bugs ?? '',
    improvements: row.improvements ?? '',
    participate: row.participate === null ? undefined : Boolean(row.participate),
    participateIn: row.participate_in ? JSON.parse(row.participate_in) : [],
    contact: row.contact ?? '',
    createdAt: row.created_at,
  }
}

export function addFeedback(data) {
  const result = getDb()
    .prepare(
      `INSERT INTO feedback (age, use_similar, which_services, usefulness, would_use_app,
        where_text, bugs, improvements, participate, participate_in, contact, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      data.age ?? null,
      data.useSimilar === undefined ? null : data.useSimilar ? 1 : 0,
      data.whichServices || null,
      data.usefulness ?? null,
      data.wouldUseApp === undefined ? null : data.wouldUseApp ? 1 : 0,
      data.where || null,
      data.bugs || null,
      data.improvements || null,
      data.participate === undefined ? null : data.participate ? 1 : 0,
      data.participateIn ? JSON.stringify(data.participateIn) : null,
      data.contact || null,
      nowIso(),
    )
  return Number(result.lastInsertRowid)
}

export function listFeedback() {
  return getDb().prepare('SELECT * FROM feedback ORDER BY created_at ASC').all().map(mapFeedback)
}

// --- Игра: результаты и раунды ---

export function addScore(item) {
  getDb()
    .prepare(
      `INSERT INTO game_scores (mode, player_id, nickname, score, correct, total, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      item.mode ?? 'word',
      item.playerId ?? 'anonymous',
      item.nickname ?? 'Исследователь',
      item.score,
      item.correct,
      item.total,
      item.createdAt ?? nowIso(),
    )
}

export function listScores({ mode = 'word', since = 0 } = {}) {
  return getDb()
    .prepare('SELECT * FROM game_scores WHERE mode = ? ORDER BY created_at DESC')
    .all(mode)
    .map((row) => ({
      mode: row.mode,
      playerId: row.player_id,
      nickname: row.nickname,
      score: row.score,
      correct: row.correct,
      total: row.total,
      createdAt: row.created_at,
    }))
    .filter((item) => new Date(item.createdAt).getTime() >= since)
}

export function createRound(id) {
  const dbInstance = getDb()
  dbInstance
    .prepare('INSERT INTO game_rounds (id, created_at, used) VALUES (?, ?, 0)')
    .run(id, nowIso())
  cleanupRounds()
}

export function getRound(id) {
  return getDb().prepare('SELECT * FROM game_rounds WHERE id = ?').get(id) ?? null
}

export function markRoundUsed(id) {
  getDb().prepare('UPDATE game_rounds SET used = 1 WHERE id = ?').run(id)
}

export function cleanupRounds(ttlMs = 30 * 60 * 1000) {
  const cutoff = new Date(Date.now() - ttlMs).toISOString()
  getDb().prepare('DELETE FROM game_rounds WHERE created_at < ? OR used = 1').run(cutoff)
}
