// Проверка репозиториев SQLite (без HTTP). Запуск: pnpm run test:storage.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  addFeedback,
  addScore,
  addSuggestion,
  createRound,
  getRound,
  initStorage,
  listFeedback,
  listScores,
  listSuggestions,
  markRoundUsed,
  moderateSuggestion,
} from '../../server/storage.mjs'

const dir = await mkdtemp(join(tmpdir(), 'vykhodnye-storage-'))
process.env.DATA_DIR = dir
process.env.DB_PATH = join(dir, 'app.db')
let failures = 0
function check(label, condition) {
  console.log(`${condition ? '✓' : '✗'} ${label}`)
  if (!condition) failures += 1
}

try {
  await initStorage({ dataDir: dir })

  addSuggestion({
    id: 'sug-1',
    name: 'Тестовая заявка',
    category: 'museum',
    address: 'Тверская, 1',
    description: 'Описание',
    consent: true,
    status: 'pending',
    createdAt: '2026-12-09T10:00:00.000Z',
  })
  check('заявка создана', listSuggestions('pending').length === 1)
  const moderated = moderateSuggestion('sug-1', 'approve')
  check('заявка одобрена', moderated.status === 'approved')
  check('pending пуст', listSuggestions('pending').length === 0)

  addFeedback({ age: 30, usefulness: 8, useSimilar: true, where: 'phone', participateIn: ['features'] })
  const feedback = listFeedback()
  check('отзыв сохранён', feedback.length === 1 && feedback[0].age === 30)
  check('participateIn JSON', feedback[0].participateIn[0] === 'features')

  addScore({ mode: 'word', playerId: 'p1', nickname: 'Тест', score: 300, correct: 3, total: 12 })
  check('результат игры сохранён', listScores({ mode: 'word' }).length === 1)

  createRound('round-1')
  check('раунд создан', Boolean(getRound('round-1')) && getRound('round-1').used === 0)
  markRoundUsed('round-1')
  check('раунд использован', getRound('round-1').used === 1)
} finally {
  await rm(dir, { recursive: true, force: true })
}

if (failures > 0) process.exitCode = 1
