import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import questions from '../../features/game/questions.json'
import {
  ROUND_SIZE,
  isCorrect,
  levelForScore,
  scoreForAnswer,
  type GameQuestion,
} from '../../features/game/scoring'
import { drawResultCard, shareResult, shareText } from '../../features/game/share'
import { reachGoal } from '../../features/analytics/goals'

const ALL = questions as GameQuestion[]

function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

interface WheelLetter {
  id: number
  letter: string
}

type Status = 'start' | 'playing' | 'done'

export default function WordGame() {
  const [status, setStatus] = useState<Status>('start')
  const [round, setRound] = useState<GameQuestion[]>([])
  const [index, setIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const [wheel, setWheel] = useState<WheelLetter[]>([])
  const [placed, setPlaced] = useState<(number | null)[]>([])
  const [feedback, setFeedback] = useState<{ correct: boolean; answer: string } | null>(null)
  const [usedHint, setUsedHint] = useState(false)
  const [best, setBest] = useState(0)
  const [shareState, setShareState] = useState('')
  const [roundId, setRoundId] = useState('')
  const [nickname, setNickname] = useState('')
  const [submitState, setSubmitState] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle')
  const [submitError, setSubmitError] = useState('')
  const startedAt = useRef(0)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const question = round[index]
  const level = levelForScore(score)

  useEffect(() => {
    document.title = 'Собери слово — игра «Исследователь города» | Выходные в Москве'
    const stored = Number(localStorage.getItem('game:best') ?? 0)
    if (Number.isFinite(stored)) setBest(stored)
    setNickname(localStorage.getItem('game:nickname') ?? '')
    if (!localStorage.getItem('game:player')) {
      localStorage.setItem('game:player', crypto.randomUUID())
    }
  }, [])

  // Новый вопрос: буквы на колесе и пустые слоты.
  useEffect(() => {
    if (status !== 'playing' || !question) return
    const letters = question.scramble.split('').map((letter, id) => ({ id, letter }))
    setWheel(letters)
    setPlaced(Array(question.answer.replace(/\s/g, '').length).fill(null))
    setFeedback(null)
    setUsedHint(false)
    startedAt.current = Date.now()
  }, [status, question])

  const usedIds = new Set(placed.filter((value): value is number => value !== null))

  function start() {
    setRound(shuffle(ALL).slice(0, ROUND_SIZE))
    setIndex(0)
    setScore(0)
    setStreak(0)
    setCorrectCount(0)
    setPlaced([])
    setWheel([])
    setFeedback(null)
    setUsedHint(false)
    setShareState('')
    setSubmitState('idle')
    setRoundId('')
    setStatus('playing')
    reachGoal('game_start')
    fetch('/api/game/round', { method: 'POST' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data?.roundId) setRoundId(data.roundId)
      })
      .catch(() => setRoundId(''))
  }

  function tapLetter(id: number) {
    if (feedback || usedIds.has(id)) return
    setPlaced((prev) => {
      const slot = prev.indexOf(null)
      if (slot === -1) return prev
      const next = [...prev]
      next[slot] = id
      return next
    })
  }

  function tapSlot(slot: number) {
    if (feedback) return
    setPlaced((prev) => prev.map((value, i) => (i === slot ? null : value)))
  }

  function reshuffle() {
    if (feedback) return
    setWheel((prev) => shuffle(prev))
    reachGoal('game_shuffle')
  }

  function assembledWord() {
    return placed
      .map((id) => (id === null ? '' : (wheel.find((item) => item.id === id)?.letter ?? '')))
      .join('')
  }

  function check() {
    if (!question || feedback || placed.some((value) => value === null)) return
    const seconds = (Date.now() - startedAt.current) / 1000
    const correct = isCorrect(assembledWord(), question.answer)

    if (correct) {
      const points = scoreForAnswer({ seconds, streak, usedHint })
      setScore((value) => value + points)
      setStreak((value) => value + 1)
      setCorrectCount((value) => value + 1)
    } else {
      setStreak(0)
    }
    setFeedback({ correct, answer: question.answer })
    reachGoal('game_answer')
  }

  function next() {
    if (!question) return
    if (index + 1 >= round.length) {
      setStatus('done')
      const nextBest = Math.max(best, score)
      setBest(nextBest)
      localStorage.setItem('game:best', String(nextBest))
      reachGoal('game_finish')
      return
    }
    setIndex((value) => value + 1)
  }

  function skip() {
    if (!question || feedback) return
    setStreak(0)
    setFeedback({ correct: false, answer: question.answer })
    reachGoal('game_skip')
  }

  async function submitScore() {
    if (!roundId || submitState === 'sending' || submitState === 'ok') return
    setSubmitState('sending')
    setSubmitError('')
    try {
      const response = await fetch('/api/game/scores', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          roundId,
          playerId: localStorage.getItem('game:player') ?? '',
          nickname,
          score,
          correct: correctCount,
          total: round.length,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`)
      localStorage.setItem('game:nickname', nickname)
      setSubmitState('ok')
      reachGoal('game_score_submit')
    } catch (error) {
      setSubmitState('error')
      setSubmitError(error instanceof Error ? error.message : 'Не удалось отправить')
    }
  }

  async function share() {
    const text = shareText({ score, level, correct: correctCount, total: round.length })
    const result = await shareResult(text)
    setShareState(
      result === 'shared' ? 'Отправлено' : result === 'copied' ? 'Скопировано' : 'Не удалось',
    )
    reachGoal('game_share')
  }

  function downloadCard() {
    const canvas = canvasRef.current
    if (!canvas) return
    drawResultCard(canvas, { score, level, correct: correctCount, total: round.length })
    const link = document.createElement('a')
    link.href = canvas.toDataURL('image/png')
    link.download = 'issledovatel-goroda.png'
    link.click()
    reachGoal('game_card')
  }

  const groups = question
    ? question.answer.split(' ').reduce<{ start: number; size: number }[]>((acc, word) => {
        const start = acc.length
          ? acc[acc.length - 1].start + acc[acc.length - 1].size
          : 0
        acc.push({ start, size: word.replace(/\s/g, '').length })
        return acc
      }, [])
    : []

  if (status === 'start') {
    return (
      <div className="game-sky">
        <div className="app game-word">
          <div className="game-topbar">
            <Link className="game-icon" to="/game" aria-label="К игре">
              ←
            </Link>
            <span className="game-topbar-title">Собери слово</span>
          </div>
          <section className="game-start-panel">
            <h1>Собери слово</h1>
            <p>
              Из букв на колесе соберите название московского места. 10 слов,
              1–2 минуты, без регистрации.
            </p>
            <ul className="game-rules">
              <li>Быстрый ответ и серия дают больше очков.</li>
              <li>Подсказка стоит 30 очков.</li>
              <li>Уровни: Новичок → Горожанин → Краевед → Знаток → Исследователь.</li>
            </ul>
            {best > 0 && <p className="game-muted">Ваш лучший результат: {best} очков.</p>}
            <button type="button" className="game-check" onClick={start}>
              Начать раунд →
            </button>
          </section>
        </div>
      </div>
    )
  }

  if (status === 'done') {
    return (
      <div className="game-sky">
        <div className="app game-word">
          <div className="game-topbar">
            <Link className="game-icon" to="/game" aria-label="К игре">
              ←
            </Link>
            <span className="game-topbar-title">Результат</span>
          </div>
          <section className="game-start-panel game-result">
            <p className="game-muted">Ваш уровень</p>
            <h1>{level}</h1>
            <p className="game-result-score">{score} очков</p>
            <p className="game-muted">
              Слов собрано: {correctCount} из {round.length}
              {best > 0 ? ` · лучший результат: ${best}` : ''}
            </p>

            <div className="game-rating-submit">
              <label className="game-nickname">
                <span>Имя для рейтинга</span>
                <input
                  value={nickname}
                  maxLength={20}
                  placeholder="Исследователь"
                  disabled={submitState === 'sending' || submitState === 'ok'}
                  onChange={(event) => setNickname(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="game-check"
                disabled={!roundId || submitState === 'sending' || submitState === 'ok'}
                onClick={submitScore}
              >
                {submitState === 'sending'
                  ? 'Отправляем…'
                  : submitState === 'ok'
                    ? 'В рейтинге ✓'
                    : 'Отправить в рейтинг'}
              </button>
              <Link className="game-link" to="/game/rating">
                Рейтинг
              </Link>
              {!roundId && <p className="game-muted">Рейтинг недоступен — не удалось начать раунд.</p>}
              {submitState === 'error' && <p className="game-error">Ошибка: {submitError}</p>}
              {submitState === 'ok' && <p className="game-muted">Результат в рейтинге. Спасибо!</p>}
            </div>

            <div className="game-actions">
              <button type="button" className="game-check" onClick={start}>
                Ещё раунд
              </button>
              <button type="button" className="game-link" onClick={share}>
                Поделиться
              </button>
              <button type="button" className="game-link" onClick={downloadCard}>
                Скачать карточку
              </button>
            </div>
            {shareState && <p className="game-muted">{shareState}</p>}
            <p>
              <Link className="game-link" to="/plan">
                Собрать план дня по местам из игры →
              </Link>
            </p>
            <canvas ref={canvasRef} className="game-canvas" aria-hidden="true" />
          </section>
        </div>
      </div>
    )
  }

  if (!question) return null

  return (
    <div className="game-sky">
      <div className="app game-word">
        <div className="game-topbar">
          <Link className="game-icon" to="/game" aria-label="К игре">
            ←
          </Link>
          <div className="game-progress-mini">
            <span>
              {index + 1}/{round.length}
            </span>
            <i>
              <b style={{ width: `${((index + 1) / round.length) * 100}%` }} />
            </i>
          </div>
          <span className="game-combo">КОМБО: {streak}</span>
          <span className="game-coins">★ {score}</span>
        </div>

        <div className="game-level">Уровень: {index + 1}</div>

        <section className="game-board">
          <p className="game-board-hint">Соберите название места</p>
          <div className="game-word-slots">
            {groups.map((group, groupIndex) => (
              <span className="game-word-group" key={groupIndex}>
                {Array.from({ length: group.size }).map((_, letterIndex) => {
                  const slot = group.start + letterIndex
                  const id = placed[slot]
                  const letter = id === null ? '' : (wheel.find((item) => item.id === id)?.letter ?? '')
                  return (
                    <button
                      key={slot}
                      type="button"
                      className={`game-slot${letter ? ' is-filled' : ''}`}
                      onClick={() => tapSlot(slot)}
                      disabled={Boolean(feedback)}
                    >
                      {letter}
                    </button>
                  )
                })}
              </span>
            ))}
          </div>
          {usedHint && <p className="game-board-hint game-board-hint--small">Подсказка: {question.hint}</p>}
        </section>

        <div className="game-wheel-wrap">
          <div className="game-wheel">
            {wheel.map((item, wheelIndex) => {
              const angle = (wheelIndex / Math.max(wheel.length, 1)) * Math.PI * 2 - Math.PI / 2
              const radius = 104
              const x = Math.cos(angle) * radius
              const y = Math.sin(angle) * radius
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`game-wheel-letter${usedIds.has(item.id) ? ' is-used' : ''}`}
                  style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}
                  onClick={() => tapLetter(item.id)}
                  disabled={Boolean(feedback) || usedIds.has(item.id)}
                >
                  {item.letter}
                </button>
              )
            })}
            <button
              type="button"
              className="game-wheel-shuffle"
              onClick={reshuffle}
              aria-label="Перемешать буквы"
              disabled={Boolean(feedback)}
            >
              ⇄
            </button>
          </div>
        </div>

        <div className="game-controls">
          <button
            type="button"
            className="game-round-btn"
            onClick={() => setUsedHint(true)}
            disabled={usedHint || Boolean(feedback)}
            aria-label="Подсказка"
          >
            💡
          </button>
          <button
            type="button"
            className="game-check"
            onClick={check}
            disabled={placed.some((value) => value === null) || Boolean(feedback)}
          >
            Проверить
          </button>
          <button type="button" className="game-skip" onClick={skip} disabled={Boolean(feedback)}>
            Пропустить
          </button>
        </div>

        {feedback && (
          <div className={`game-feedback ${feedback.correct ? 'is-correct' : 'is-wrong'}`} role="status">
            <p className="game-feedback-title">
              {feedback.correct ? 'Верно!' : `Правильный ответ: ${feedback.answer}`}
            </p>
            <p>{question.fact}</p>
            <div className="game-actions">
              {question.placeId && (
                <Link className="game-link" to={`/place/${question.placeId}/`}>
                  Посмотреть место
                </Link>
              )}
              <button type="button" className="game-check" onClick={next}>
                {index + 1 >= round.length ? 'Результат →' : 'Дальше →'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
