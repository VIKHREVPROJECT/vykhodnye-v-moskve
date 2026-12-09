import { useEffect, useRef, useState, type FormEvent } from 'react'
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

type Status = 'start' | 'playing' | 'done'

export default function WordGame() {
  const [status, setStatus] = useState<Status>('start')
  const [round, setRound] = useState<GameQuestion[]>([])
  const [index, setIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const [input, setInput] = useState('')
  const [feedback, setFeedback] = useState<{ correct: boolean; answer: string } | null>(null)
  const [usedHint, setUsedHint] = useState(false)
  const [best, setBest] = useState(0)
  const [shareState, setShareState] = useState('')
  const [roundId, setRoundId] = useState('')
  const [nickname, setNickname] = useState('')
  const [submitState, setSubmitState] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle')
  const [submitError, setSubmitError] = useState('')
  const startedAt = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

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
    if (status === 'playing' && !feedback) inputRef.current?.focus()
  }, [status, index, feedback])

  const question = round[index]
  const level = levelForScore(score)

  function start() {
    setRound(shuffle(ALL).slice(0, ROUND_SIZE))
    setIndex(0)
    setScore(0)
    setStreak(0)
    setCorrectCount(0)
    setInput('')
    setFeedback(null)
    setUsedHint(false)
    setShareState('')
    startedAt.current = Date.now()
    setStatus('playing')
    setRoundId('')
    setSubmitState('idle')
    reachGoal('game_start')
    fetch('/api/game/round', { method: 'POST' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (data?.roundId) setRoundId(data.roundId)
      })
      .catch(() => setRoundId(''))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question || feedback) return
    const seconds = (Date.now() - startedAt.current) / 1000
    const correct = isCorrect(input, question.answer)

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
    setInput('')
    setFeedback(null)
    setUsedHint(false)
    startedAt.current = Date.now()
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

  if (status === 'start') {
    return (
      <div className="app game-word">
        <Link className="back-link" to="/game">
          ← К игре
        </Link>
        <header className="header">
          <h1>Собери слово</h1>
          <p>
            Из перемешанных букв соберите название московского места. 10 слов,
            1–2 минуты, без регистрации.
          </p>
        </header>
        <section className="game-panel">
          <ul className="game-rules">
            <li>100 очков за верное слово, бонус за скорость и серию.</li>
            <li>Подсказка стоит 30 очков.</li>
            <li>Уровни: Новичок → Горожанин → Краевед → Знаток → Исследователь.</li>
          </ul>
          {best > 0 && <p className="muted">Ваш лучший результат: {best} очков.</p>}
          <button type="button" className="cta" onClick={start}>
            Начать раунд →
          </button>
        </section>
      </div>
    )
  }

  if (status === 'done') {
    return (
      <div className="app game-word">
        <Link className="back-link" to="/game">
          ← К игре
        </Link>
        <section className="game-panel game-result">
          <p className="game-result-label">Ваш уровень</p>
          <h1>{level}</h1>
          <p className="game-result-score">{score} очков</p>
          <p className="muted">
            Слов собрано: {correctCount} из {round.length}
            {best > 0 ? ` · лучший результат: ${best}` : ''}
          </p>
          <div className="game-rating-submit">
            <label className="field">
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
              className="cta"
              disabled={!roundId || submitState === 'sending' || submitState === 'ok'}
              onClick={submitScore}
            >
              {submitState === 'sending'
                ? 'Отправляем…'
                : submitState === 'ok'
                  ? 'В рейтинге ✓'
                  : 'Отправить в рейтинг'}
            </button>
            <Link className="cta-secondary" to="/game/rating">
              Рейтинг
            </Link>
            {!roundId && <p className="muted">Рейтинг недоступен — не удалось начать раунд.</p>}
            {submitState === 'error' && <p className="message error">Ошибка: {submitError}</p>}
            {submitState === 'ok' && <p className="muted">Результат в рейтинге. Спасибо!</p>}
          </div>

          <div className="game-actions">
            <button type="button" className="cta" onClick={start}>
              Ещё раунд
            </button>
            <button type="button" className="cta-secondary" onClick={share}>
              Поделиться
            </button>
            <button type="button" className="cta-secondary" onClick={downloadCard}>
              Скачать карточку
            </button>
          </div>
          {shareState && <p className="muted">{shareState}</p>}
          <p>
            <Link to="/plan">Собрать план дня по местам из игры →</Link>
          </p>
          <canvas ref={canvasRef} className="game-canvas" aria-hidden="true" />
        </section>
      </div>
    )
  }

  if (!question) return null

  return (
    <div className="app game-word">
      <Link className="back-link" to="/game">
        ← К игре
      </Link>
      <div className="game-progress">
        <span>
          Вопрос {index + 1} из {round.length}
        </span>
        <span className="game-score">Очки: {score}</span>
        {streak > 1 && <span className="game-streak">Серия: ×{streak}</span>}
      </div>
      <div className="game-progress-bar">
        <span style={{ width: `${(index / round.length) * 100}%` }} />
      </div>

      <section className="game-panel">
        <p className="muted">Соберите название места из букв:</p>
        <div className="letter-tiles" aria-label="Перемешанные буквы">
          {question.scramble.split('').map((letter, letterIndex) => (
            <span key={`${letter}-${letterIndex}`} className="letter-tile">
              {letter}
            </span>
          ))}
        </div>

        <form className="game-form" onSubmit={submit}>
          <label className="field field-wide">
            <span>Ваш ответ</span>
            <input
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              disabled={Boolean(feedback)}
              autoComplete="off"
              spellCheck={false}
              placeholder="Введите слово"
            />
          </label>
          {!feedback && (
            <div className="game-actions">
              <button type="submit" className="cta" disabled={!input.trim()}>
                Проверить
              </button>
              <button type="button" className="cta-secondary" disabled={usedHint} onClick={() => setUsedHint(true)}>
                Подсказка (−30)
              </button>
              <button type="button" className="game-skip" onClick={skip}>
                Пропустить
              </button>
            </div>
          )}
        </form>

        {usedHint && !feedback && <p className="game-hint">Подсказка: {question.hint}</p>}

        {feedback && (
          <div className={`game-feedback ${feedback.correct ? 'is-correct' : 'is-wrong'}`} role="status">
            <p className="game-feedback-title">
              {feedback.correct ? 'Верно!' : `Правильный ответ: ${feedback.answer}`}
            </p>
            <p>{question.fact}</p>
            <div className="game-actions">
              {question.placeId && (
                <Link className="cta-secondary" to={`/place/${question.placeId}/`}>
                  Посмотреть место
                </Link>
              )}
              <button type="button" className="cta" onClick={next}>
                {index + 1 >= round.length ? 'Результат →' : 'Дальше →'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
