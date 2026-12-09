#!/usr/bin/env node
// Проверка вопросов игры «Собери слово» и их привязки к местам.
import { readFile } from 'node:fs/promises'

const questions = JSON.parse(await readFile('src/features/game/questions.json', 'utf8'))
const places = JSON.parse(await readFile('data/places.json', 'utf8'))
const placeIds = new Set(places.map((place) => place.id))
const seen = new Set()
let failed = 0

function fail(question, message) {
  failed += 1
  console.error(`✗ ${question.id ?? '?'}: ${message}`)
}

function letters(value) {
  return value.replace(/[^А-ЯA-Z]/gi, '').toUpperCase().replace(/Ё/g, 'Е').split('').sort().join('')
}

for (const question of questions) {
  for (const field of ['id', 'answer', 'scramble', 'hint', 'fact', 'source']) {
    if (!question[field]) fail(question, `не заполнено «${field}»`)
  }
  if (seen.has(question.id)) fail(question, 'повторяющийся id')
  seen.add(question.id)

  if (letters(question.answer) !== letters(question.scramble)) {
    fail(question, 'буквы scramble не совпадают с ответом')
  }
  if (question.answer.replace(/\s/g, '').toUpperCase() === question.scramble.toUpperCase()) {
    fail(question, 'scramble совпадает с ответом')
  }
  if (question.placeId && !placeIds.has(question.placeId)) {
    fail(question, `placeId не найден: ${question.placeId}`)
  }
  if (!/^https?:\/\//.test(question.source ?? '')) {
    fail(question, 'source должен быть ссылкой')
  }
}

console.log(`Вопросов «Собери слово»: ${questions.length}, ошибок: ${failed}`)

// Эпохи: периоды и вопросы квиза.
const epochsData = JSON.parse(await readFile('src/features/epochs/epochs.json', 'utf8'))
const epochIds = new Set(epochsData.epochs.map((epoch) => epoch.id))
let epochsFailed = 0
for (const epoch of epochsData.epochs) {
  for (const field of ['id', 'years', 'title', 'summary']) {
    if (!epoch[field]) {
      epochsFailed += 1
      console.error(`✗ epoch ${epoch.id ?? '?'}: нет «${field}»`)
    }
  }
  if (!Array.isArray(epoch.facts) || epoch.facts.length === 0) {
    epochsFailed += 1
    console.error(`✗ epoch ${epoch.id}: нет facts`)
  }
}
for (const question of epochsData.questions) {
  if (!epochIds.has(question.epochId)) {
    epochsFailed += 1
    console.error(`✗ ${question.id}: неизвестная эпоха ${question.epochId}`)
  }
  if (question.placeId && !placeIds.has(question.placeId)) {
    epochsFailed += 1
    console.error(`✗ ${question.id}: placeId не найден: ${question.placeId}`)
  }
  if (!question.text || !question.fact) {
    epochsFailed += 1
    console.error(`✗ ${question.id}: нет text/fact`)
  }
}
console.log(
  `Эпох: ${epochsData.epochs.length}, вопросов: ${epochsData.questions.length}, ошибок: ${epochsFailed}`,
)
if (failed + epochsFailed > 0) process.exit(1)
