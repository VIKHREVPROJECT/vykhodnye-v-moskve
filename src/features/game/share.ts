// Результат игры: текст для шеринга и карточка-картинка.

export function shareText({
  score,
  level,
  correct,
  total,
}: {
  score: number
  level: string
  correct: number
  total: number
}): string {
  return (
    `Собрал ${correct} из ${total} слов в игре «Исследователь города» — ` +
    `${score} очков, уровень «${level}». Попробуй побить: ` +
    'https://weekendmos.ru/game/word'
  )
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export async function shareResult(text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Исследователь города', text })
      return 'shared'
    } catch {
      // пользователь отменил — падать не нужно
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed'
}

export function drawResultCard(
  canvas: HTMLCanvasElement,
  { score, level, correct, total }: { score: number; level: string; correct: number; total: number },
): void {
  const width = 1080
  const height = 1350
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const gradient = ctx.createLinearGradient(0, 0, width, height)
  gradient.addColorStop(0, '#1f2430')
  gradient.addColorStop(0.6, '#3a2a2a')
  gradient.addColorStop(1, '#7a1f1f')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.font = '28px -apple-system, Arial, sans-serif'
  ctx.fillText('ВЫХОДНЫЕ В МОСКВЕ', 80, 110)

  ctx.fillStyle = '#fff'
  ctx.font = 'bold 64px -apple-system, Arial, sans-serif'
  ctx.fillText('ИССЛЕДОВАТЕЛЬ', 80, 220)
  ctx.fillText('ГОРОДА', 80, 300)

  ctx.font = 'bold 180px -apple-system, Arial, sans-serif'
  ctx.fillText(String(score), 80, 560)

  ctx.font = '36px -apple-system, Arial, sans-serif'
  ctx.fillText('очков', 90, 620)

  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.font = '40px -apple-system, Arial, sans-serif'
  ctx.fillText(`Уровень: ${level}`, 80, 730)
  ctx.fillText(`Слов собрано: ${correct} из ${total}`, 80, 800)

  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(80, 900)
  ctx.lineTo(width - 80, 900)
  ctx.stroke()

  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.font = '32px -apple-system, Arial, sans-serif'
  ctx.fillText('Собери своё слово:', 80, 1000)
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 38px -apple-system, Arial, sans-serif'
  ctx.fillText('weekendmos.ru/game/word', 80, 1060)
}
