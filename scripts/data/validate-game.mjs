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

console.log(`Вопросов: ${questions.length}, ошибок: ${failed}`)
if (failed > 0) process.exit(1)
