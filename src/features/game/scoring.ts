// Правила игры «Собери слово»: очки, серия, уровни.

export interface GameQuestion {
  id: string
  answer: string
  scramble: string
  hint: string
  fact: string
  placeId: string
  source: string
}

export const ROUND_SIZE = 12

export const LEVELS = [
  { min: 1100, title: 'Исследователь' },
  { min: 750, title: 'Знаток' },
  { min: 450, title: 'Краевед' },
  { min: 200, title: 'Горожанин' },
  { min: 0, title: 'Новичок' },
]

export function levelForScore(score: number): string {
  return LEVELS.find((level) => score >= level.min)?.title ?? 'Новичок'
}

export function normalizeAnswer(value: string): string {
  return value
    .toUpperCase()
    .replace(/Ё/g, 'Е')
    .replace(/[^А-ЯA-Z0-9]/g, '')
}

export function isCorrect(input: string, answer: string): boolean {
  const normalized = normalizeAnswer(input)
  return normalized.length > 0 && normalized === normalizeAnswer(answer)
}

// 100 за ответ + до 60 за скорость + до 50 за серию, минус 30 за подсказку.
export function scoreForAnswer({
  seconds,
  streak,
  usedHint,
}: {
  seconds: number
  streak: number
  usedHint: boolean
}): number {
  const base = 100
  const speed = Math.max(0, Math.round((30 - Math.min(seconds, 30)) * 2))
  const streakBonus = Math.min(streak * 10, 50)
  const hintPenalty = usedHint ? 30 : 0
  return Math.max(0, base + speed + streakBonus - hintPenalty)
}

export function lettersCount(answer: string): number {
  return answer.replace(/\s/g, '').length
}
