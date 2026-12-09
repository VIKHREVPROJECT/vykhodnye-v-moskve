// SQLite-хранилище (H2). Встроенный node:sqlite, без отдельного сервера.
// Требуется Node.js >= 24 (в server/Dockerfile и CI обновлено).
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCHEMA_PATH = join(dirname(fileURLToPath(import.meta.url)), 'schema.sql')
const SCHEMA_VERSION = '1'

export function defaultDbPath() {
  return join(process.env.DATA_DIR ?? 'data', 'app.db')
}

export function openDatabase(dbPath = process.env.DB_PATH ?? defaultDbPath()) {
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true })
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA journal_mode = WAL;')
  db.exec('PRAGMA foreign_keys = ON;')
  db.exec('PRAGMA busy_timeout = 5000;')
  db.exec(readFileSync(SCHEMA_PATH, 'utf8'))
  db.prepare('INSERT INTO schema_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run('version', SCHEMA_VERSION)
  return db
}

export function tableCount(db, table) {
  const allowed = ['places', 'game_scores', 'game_rounds', 'suggestions', 'feedback']
  if (!allowed.includes(table)) throw new Error(`Неизвестная таблица: ${table}`)
  return db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count
}

export function backupDatabase(db, target) {
  db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`)
}
