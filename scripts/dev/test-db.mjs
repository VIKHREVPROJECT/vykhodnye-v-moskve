// Проверка схемы и миграции JSON → SQLite (H2). Запуск: pnpm run test:db.
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { migrateData } from '../../server/migrate.mjs'
import { backupDatabase, openDatabase, tableCount } from '../../server/db.mjs'

const dir = await mkdtemp(join(tmpdir(), 'vykhodnye-db-'))
const dbPath = join(dir, 'app.db')
let failures = 0

function check(label, condition) {
  console.log(`${condition ? '✓' : '✗'} ${label}`)
  if (!condition) failures += 1
}

try {
  await writeFile(
    join(dir, 'places.json'),
    JSON.stringify([
      {
        id: 'test-place',
        name: 'Тестовый музей',
        category: 'museum',
        address: 'Тверская, 1',
        lat: 55.76,
        lon: 37.6,
        price: 500,
        durationMin: 90,
        kidsFriendly: true,
        indoor: true,
        photos: ['/places/a.jpg', '/places/b.jpg'],
        source: 'test',
      },
    ]),
  )
  await writeFile(
    join(dir, 'suggestions.json'),
    JSON.stringify([
      {
        id: 'sug-1',
        name: 'Новое место',
        category: 'park',
        address: 'Парк, 2',
        consent: true,
        status: 'approved',
        createdAt: '2026-12-09T10:00:00.000Z',
      },
    ]),
  )
  await writeFile(
    join(dir, 'scores.json'),
    JSON.stringify([
      {
        mode: 'word',
        playerId: 'player-1',
        nickname: 'Тест',
        score: 420,
        correct: 4,
        total: 12,
        createdAt: '2026-12-09T11:00:00.000Z',
      },
    ]),
  )
  await writeFile(
    join(dir, 'feedback.json'),
    JSON.stringify([
      {
        age: 30,
        usefulness: 8,
        useSimilar: true,
        where: 'computer',
        participation: true,
        participateIn: ['features'],
        contact: '@test',
        createdAt: '2026-12-09T12:00:00.000Z',
      },
    ]),
  )

  const first = await migrateData({ dataDir: dir, dbPath, log: () => {} })
  check('импортировано 1 место', first.places === 1)
  check('импортирована 1 заявка', first.suggestions === 1)
  check('импортирован 1 результат игры', first.scores === 1)
  check('импортирован 1 отзыв', first.feedback === 1)

  const db = openDatabase(dbPath)
  const place = db.prepare('SELECT * FROM places WHERE id = ?').get('test-place')
  check('boolean → integer', place.kids_friendly === 1 && place.indoor === 1)
  check('photos хранится как JSON', JSON.parse(place.photos).length === 2)
  check('заявка approved', db.prepare('SELECT status FROM suggestions WHERE id = ?').get('sug-1').status === 'approved')
  check('score сохранён', db.prepare('SELECT score FROM game_scores WHERE player_id = ?').get('player-1').score === 420)
  check('feedback сохранён', db.prepare('SELECT age FROM feedback').get().age === 30)
  check('schema_meta version', db.prepare("SELECT value FROM schema_meta WHERE key = 'version'").get().value === '1')
  db.close()

  const second = await migrateData({ dataDir: dir, dbPath, log: () => {} })
  check('повторная миграция не дублирует места', second.places === 1)
  check('повторная миграция не дублирует отзывы', second.feedback === 1)
  check('повторная миграция не дублирует результаты', second.scores === 1)

  const backupPath = join(dir, 'backup.db')
  const source = openDatabase(dbPath)
  backupDatabase(source, backupPath)
  source.close()
  check('VACUUM INTO создаёт бэкап', existsSync(backupPath))

  const emptyDir = join(dir, 'empty')
  await mkdir(emptyDir)
  const empty = await migrateData({ dataDir: emptyDir, dbPath: join(dir, 'empty.db'), log: () => {} })
  check('пустая папка → пустая БД', empty.places === 0 && empty.suggestions === 0)
} finally {
  await rm(dir, { recursive: true, force: true })
}

if (failures > 0) process.exitCode = 1
