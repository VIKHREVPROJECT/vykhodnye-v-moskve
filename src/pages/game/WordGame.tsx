import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router-dom'
import questions from '../../features/game/questions.json'
import {
  isCorrect,
  lettersCount,
  levelForScore,
  scoreForAnswer,
  type GameQuestion,
} from '../../features/game/scoring'
import { drawResultCard, shareResult, shareText } from '../../features/game/share'
import { reachGoal } from '../../features/analytics/goals'

const ALL = questions as GameQuestion[]
// От коротких слов к длинным: уровень 1 — самое короткое слово.
const ORDERED = [...ALL].sort((a, b) => lettersCount(a.answer) - lettersCount(b.answer))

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

interface Point {
  x: number
  y: number
}

export default function WordGame() {
  const [status, setStatus] = useState<Status>('start')
  const [round, setRound] = useState<GameQuestion[]>([])
  const [index, setIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const [wheel, setWheel] = useState<WheelLetter[]>([])
  const [selected, setSelected] = useState<number[]>([])
  const [dragPoint, setDragPoint] = useState<Point | null>(null)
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
  const wheelRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)
  const selectedRef = useRef<number[]>([])
  const endDragRef = useRef<() => void>(() => {})

  const question = round[index]
  const level = levelForScore(score)
  const slotsCount = question ? lettersCount(question.answer) : 0

  useEffect(() => {
    document.title = 'Собери слово — игра «Исследователь города» | Выходные в Москве'
    const stored = Number(localStorage.getItem('game:best') ?? 0)
    if (Number.isFinite(stored)) setBest(stored)
    setNickname(localStorage.getItem('game:nickname') ?? '')
    if (!localStorage.getItem('game:player')) {
      localStorage.setItem('game:player', crypto.randomUUID())
    }
  }, [])

  useEffect(() => {
    selectedRef.current = selected
  }, [selected])

  useEffect(() => {
    const onUp = () => endDragRef.current()
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [])

  // Новый вопрос: буквы на колесе и пустые слоты.
  useEffect(() => {
    if (status !== 'playing' || !question) return
    setWheel(question.scramble.split('').map((letter, id) => ({ id, letter })))
    setSelected([])
    selectedRef.current = []
    setDragPoint(null)
    setFeedback(null)
    setUsedHint(false)
    startedAt.current = Date.now()
  }, [status, question])

  function start() {
    const name = nickname.trim()
    if (!name) return
    localStorage.setItem('game:nickname', name)
    setNickname(name)
    setRound(ORDERED)
    setIndex(0)
    setScore(0)
    setStreak(0)
    setCorrectCount(0)
    setSelected([])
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

  function letterAt(clientX: number, clientY: number): number | null {
    const element = document.elementFromPoint(clientX, clientY)?.closest('.game-wheel-letter')
    if (!element) return null
    const id = Number((element as HTMLElement).dataset.id)
    return Number.isInteger(id) ? id : null
  }

  function pointFromEvent(event: ReactPointerEvent<HTMLDivElement>): Point | null {
    const box = wheelRef.current?.getBoundingClientRect()
    if (!box) return null
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  function startDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (feedback) return
    const id = letterAt(event.clientX, event.clientY)
    if (id === null) return
    event.preventDefault()
    try {
      wheelRef.current?.setPointerCapture(event.pointerId)
    } catch {
      // синтетические события могут не поддерживать capture
    }
    draggingRef.current = true
    const next = [id]
    selectedRef.current = next
    setSelected(next)
    setDragPoint(pointFromEvent(event))
    reachGoal('game_drag_start')
  }

  function moveDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!draggingRef.current || feedback) return
    event.preventDefault()
    setDragPoint(pointFromEvent(event))
    const id = letterAt(event.clientX, event.clientY)
    if (id === null) return
    const current = selectedRef.current
    const last = current[current.length - 1]
    if (id === last) return
    if (current.includes(id)) {
      // провели назад — убираем последнюю букву
      if (current.length >= 2 && current[current.length - 2] === id) {
        const next = current.slice(0, -1)
        selectedRef.current = next
        setSelected(next)
      }
      return
    }
    if (current.length >= slotsCount) return
    const next = [...current, id]
    selectedRef.current = next
    setSelected(next)
  }

  function endDrag() {
    if (!draggingRef.current) return
    draggingRef.current = false
    setDragPoint(null)
    const current = selectedRef.current
    if (current.length === slotsCount && current.length > 0) {
      validate(current)
    } else if (current.length > 0) {
      selectedRef.current = []
      setSelected([])
    }
  }

  endDragRef.current = endDrag

  function validate(ids: number[]) {
    if (!question || feedback) return
    const assembled = ids
      .map((id) => wheel.find((item) => item.id === id)?.letter ?? '')
      .join('')
    const seconds = (Date.now() - startedAt.current) / 1000
    const correct = isCorrect(assembled, question.answer)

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

  function reshuffle() {
    if (feedback || draggingRef.current) return
    setWheel((prev) => shuffle(prev))
    reachGoal('game_shuffle')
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
          nickname: nickname.trim() || 'Исследователь',
          score,
          correct: correctCount,
          total: round.length,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`)
      localStorage.setItem('game:nickname', nickname.trim() || 'Исследователь')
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
        const start = acc.length ? acc[acc.length - 1].start + acc[acc.length - 1].size : 0
        acc.push({ start, size: word.replace(/\s/g, '').length })
        return acc
      }, [])
    : []

  const wheelBox = wheelRef.current?.getBoundingClientRect()
  const linePoints: Point[] = []
  if (wheelBox) {
    for (const id of selected) {
      const element = wheelRef.current?.querySelector(`[data-id="${id}"]`)
      if (!element) continue
      const rect = element.getBoundingClientRect()
      linePoints.push({
        x: rect.left - wheelBox.left + rect.width / 2,
        y: rect.top - wheelBox.top + rect.height / 2,
      })
    }
    if (dragPoint && draggingRef.current) linePoints.push(dragPoint)
  }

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
              Проведите пальцем от буквы к букве и соберите название московского
              места. 12 слов — от коротких к длинным.
            </p>
            <ul className="game-rules">
              <li>Ведите палец по буквам: слово собирается по порядку.</li>
              <li>Быстрый ответ и серия дают больше очков.</li>
              <li>Подсказка стоит 30 очков.</li>
              <li>Уровни: Новичок → Горожанин → Краевед → Знаток → Исследователь.</li>
            </ul>
            <label className="game-nickname game-start-name">
              <span>Имя для рейтинга *</span>
              <input
                value={nickname}
                maxLength={20}
                placeholder="Например, Фёдор"
                onChange={(event) => setNickname(event.target.value)}
              />
            </label>
            <p className="game-muted">
              Имя увидят в рейтинге после игры. Можно изменить перед стартом.
            </p>
            {best > 0 && <p className="game-muted">Ваш лучший результат: {best} очков.</p>}
            <button
              type="button"
              className="game-check"
              onClick={start}
              disabled={!nickname.trim()}
            >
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
              <p className="game-muted">
                Имя в рейтинге: <strong>{nickname.trim() || 'Исследователь'}</strong>
              </p>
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
          <p className="game-board-hint">Проведите пальцем по буквам — соберите название места</p>
          <div className="game-word-slots">
            {groups.map((group, groupIndex) => (
              <span className="game-word-group" key={groupIndex}>
                {Array.from({ length: group.size }).map((_, letterIndex) => {
                  const slot = group.start + letterIndex
                  const id = selected[slot]
                  const letter =
                    id === undefined ? '' : (wheel.find((item) => item.id === id)?.letter ?? '')
                  return (
                    <span key={slot} className={`game-slot${letter ? ' is-filled' : ''}`}>
                      {letter}
                    </span>
                  )
                })}
              </span>
            ))}
          </div>
          {usedHint && (
            <p className="game-board-hint game-board-hint--small">Подсказка: {question.hint}</p>
          )}
        </section>

        <div className="game-wheel-wrap">
          <div
            ref={wheelRef}
            className={`game-wheel${draggingRef.current ? ' is-dragging' : ''}`}
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onPointerLeave={(event) => {
              // курсор ушёл с колеса — продолжаем тянуть, пока не отпустят
              if (draggingRef.current) setDragPoint(pointFromEvent(event))
            }}
          >
            {wheel.map((item, wheelIndex) => {
              const angle = (wheelIndex / Math.max(wheel.length, 1)) * Math.PI * 2 - Math.PI / 2
              const radius = 104
              const x = Math.cos(angle) * radius
              const y = Math.sin(angle) * radius
              return (
                <button
                  key={item.id}
                  type="button"
                  data-id={item.id}
                  className={`game-wheel-letter${selected.includes(item.id) ? ' is-selected' : ''}`}
                  style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}
                  tabIndex={-1}
                >
                  {item.letter}
                </button>
              )
            })}
            {linePoints.length > 1 && wheelBox && (
              <svg
                className="game-wheel-line"
                viewBox={`0 0 ${wheelBox.width} ${wheelBox.height}`}
                aria-hidden="true"
              >
                <polyline
                  points={linePoints.map((point) => `${point.x},${point.y}`).join(' ')}
                  fill="none"
                  stroke="#d32f2f"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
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
            className="game-reset"
            onClick={() => {
              setSelected([])
              selectedRef.current = []
            }}
            disabled={selected.length === 0 || Boolean(feedback)}
          >
            Сбросить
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
