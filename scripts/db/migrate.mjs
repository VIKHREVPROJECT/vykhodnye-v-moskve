#!/usr/bin/env node
// CLI-обёртка миграции JSON → SQLite (логика — server/migrate.mjs).
//   node scripts/db/migrate.mjs
//   node scripts/db/migrate.mjs --dry-run
//   node scripts/db/migrate.mjs --db=/tmp/app.db --data-dir=data
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { migrateData } from '../../server/migrate.mjs'

function argValue(name, fallback) {
  const prefix = `--${name}=`
  const found = process.argv.slice(2).find((arg) => arg.startsWith(prefix))
  return found ? found.slice(prefix.length) : fallback
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dataDir = argValue('data-dir', process.env.DATA_DIR ?? 'data')
  const dbPath = argValue('db', process.env.DB_PATH ?? join(dataDir, 'app.db'))
  await migrateData({ dataDir, dbPath, dryRun: process.argv.includes('--dry-run') })
}
