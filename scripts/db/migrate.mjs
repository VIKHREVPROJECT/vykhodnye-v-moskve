#!/usr/bin/env node
// Миграция JSON → SQLite (H2). Идемпотентна: повторный запуск не дублирует
// места, заявки, отзывы и результаты игры.
//
//   node scripts/db/migrate.mjs                 # data/app.db
//   node scripts/db/migrate.mjs --dry-run       # во временной БД, без записи
//   node scripts/db/migrate.mjs --db=/tmp/app.db --data-dir=data
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { openDatabase, tableCount } from '../../server/db.mjs'

function argValue(name, fallback) {
  const prefix = `--${name}=`
  const found = process.argv.slice(2).find((arg) => arg.startsWith(prefix))
  return found ? found.slice(prefix.length) : fallback
}

async function readJson(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    return null
  }
}

const bool = (value) => (value ? 1 : 0)

export async function migrateData({ dataDir = 'data', dbPath, log = console.log, dryRun = false }) {
  const target = dryRun ? ':memory:' : dbPath
  const db = openDatabase(target)
  const stats = {
    places: 'upsert',
    suggestions: 'upsert',
    scores: { inserted: 0, skipped: 0 },
    feedback: { inserted: 0, skipped: 0 },
  }

  const insertPlace = db.prepare(`
    INSERT INTO places (id, name, category, address, lat, lon, description, price,
      duration_min, min_age, kids_friendly, indoor, opening_hours, website, photo,
      photos, source, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name, category = excluded.category, address = excluded.address,
      lat = excluded.lat, lon = excluded.lon, description = excluded.description,
      price = excluded.price, duration_min = excluded.duration_min,
      min_age = excluded.min_age, kids_friendly = excluded.kids_friendly,
      indoor = excluded.indoor, opening_hours = excluded.opening_hours,
      website = excluded.website, photo = excluded.photo, photos = excluded.photos,
      source = excluded.source, updated_at = datetime('now')
  `)

  const insertSuggestion = db.prepare(`
    INSERT INTO suggestions (id, name, category, address, website, description,
      opening_hours, photo, consent, contact, status, reason, merged_place_id,
      created_at, moderated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name, category = excluded.category, address = excluded.address,
      website = excluded.website, description = excluded.description,
      opening_hours = excluded.opening_hours, photo = excluded.photo,
      consent = excluded.consent, contact = excluded.contact,
      status = excluded.status, reason = excluded.reason,
      merged_place_id = excluded.merged_place_id, moderated_at = excluded.moderated_at
  `)

  const scoreExists = db.prepare(`
    SELECT 1 FROM game_scores
    WHERE player_id = ? AND created_at = ? AND score = ? AND correct = ? AND total = ?
    LIMIT 1
  `)
  const insertScore = db.prepare(`
    INSERT INTO game_scores (mode, player_id, nickname, score, correct, total, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)

  const feedbackExists = db.prepare(`
    SELECT 1 FROM feedback
    WHERE created_at = ? AND COALESCE(contact, '') = COALESCE(?, '')
      AND COALESCE(bugs, '') = COALESCE(?, '')
    LIMIT 1
  `)
  const insertFeedback = db.prepare(`
    INSERT INTO feedback (age, use_similar, which_services, usefulness, would_use_app,
      where_text, bugs, improvements, participate, participate_in, contact, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  db.exec('BEGIN')
  try {
    const places = (await readJson(join(dataDir, 'places.json'))) ?? []
    for (const place of places) {
      insertPlace.run(
        place.id,
        place.name,
        place.category,
        place.address ?? null,
        place.lat ?? null,
        place.lon ?? null,
        place.description ?? null,
        place.price ?? null,
        place.durationMin ?? null,
        place.minAge ?? null,
        place.kidsFriendly === undefined ? null : bool(place.kidsFriendly),
        place.indoor === undefined ? null : bool(place.indoor),
        place.openingHours ?? null,
        place.website ?? null,
        place.photo ?? null,
        place.photos ? JSON.stringify(place.photos) : null,
        place.source ?? null,
      )
    }

    const suggestions = (await readJson(join(dataDir, 'suggestions.json'))) ?? []
    for (const item of suggestions) {
      insertSuggestion.run(
        item.id,
        item.name,
        item.category,
        item.address,
        item.website ?? null,
        item.description ?? item.comment ?? null,
        item.openingHours ?? null,
        item.photo ?? null,
        bool(item.consent),
        item.contact ?? null,
        item.status ?? 'pending',
        item.reason ?? null,
        item.mergedPlaceId ?? null,
        item.createdAt ?? item.created_at ?? new Date().toISOString(),
        item.moderatedAt ?? null,
      )
    }

    const scores = (await readJson(join(dataDir, 'scores.json'))) ?? []
    for (const item of scores) {
      const createdAt = item.createdAt ?? item.created_at ?? new Date().toISOString()
      if (scoreExists.get(item.playerId ?? 'anonymous', createdAt, item.score, item.correct, item.total)) {
        stats.scores.skipped += 1
        continue
      }
      insertScore.run(
        item.mode ?? 'word',
        item.playerId ?? 'anonymous',
        item.nickname ?? 'Исследователь',
        item.score,
        item.correct,
        item.total,
        createdAt,
      )
      stats.scores.inserted += 1
    }

    const feedback = (await readJson(join(dataDir, 'feedback.json'))) ?? []
    for (const item of feedback) {
      const createdAt = item.createdAt ?? item.created_at ?? new Date().toISOString()
      if (feedbackExists.get(createdAt, item.contact ?? null, item.bugs ?? null)) {
        stats.feedback.skipped += 1
        continue
      }
      insertFeedback.run(
        item.age ?? null,
        item.useSimilar === undefined ? null : bool(item.useSimilar),
        item.whichServices ?? null,
        item.usefulness ?? null,
        item.wouldUseApp === undefined ? null : bool(item.wouldUseApp),
        item.where ?? null,
        item.bugs ?? null,
        item.improvements ?? null,
        item.participate === undefined ? null : bool(item.participate),
        item.participateIn ? JSON.stringify(item.participateIn) : null,
        item.contact ?? null,
        createdAt,
      )
      stats.feedback.inserted += 1
    }

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }

  const result = {
    dbPath: target,
    places: tableCount(db, 'places'),
    suggestions: tableCount(db, 'suggestions'),
    scores: tableCount(db, 'game_scores'),
    feedback: tableCount(db, 'feedback'),
    inserted: stats,
  }
  log(
    `SQLite ${dryRun ? '(dry-run, :memory:)' : target}: ` +
      `places=${result.places}, suggestions=${result.suggestions}, ` +
      `scores=${result.scores} (+${stats.scores.inserted}/-${stats.scores.skipped}), ` +
      `feedback=${result.feedback} (+${stats.feedback.inserted}/-${stats.feedback.skipped})`,
  )
  db.close()
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dataDir = argValue('data-dir', process.env.DATA_DIR ?? 'data')
  const dbPath = argValue('db', process.env.DB_PATH ?? join(dataDir, 'app.db'))
  await migrateData({ dataDir, dbPath, dryRun: process.argv.includes('--dry-run') })
}
