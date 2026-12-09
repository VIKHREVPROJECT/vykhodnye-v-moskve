import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import data from '../../features/epochs/epochs.json'
import { levelForScore } from '../../features/game/scoring'
import { shareResult } from '../../features/game/share'
import { reachGoal } from '../../features/analytics/goals'

interface Epoch {
  id: string
  years: string
  title: string
  summary: string
}

interface EpochQuestion {
  id: string
  epochId: string
  text: string
  fact: string
  placeId: string
}

const EPOCHS = data.epochs as Epoch[]
const QUESTIONS = data.questions as EpochQuestion[]
const BY_ID = new Map(EPOCHS.map((epoch) => [epoch.id, epoch]))
const ROUND = 8

function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

export default function EpochsGame() {
  const [status, setStatus] = useState<'start' | 'playing' | 'done'>('start')
  const [round, setRound] = useState<EpochQuestion[]>([])
  const [index, setIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const [options, setOptions] = useState<string[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [answered, setAnswered] = useState(false)
  const [best, setBest] = useState(0)
  const [shareState, setShareState] = useState('')

  const question = round[index]
  const level = levelForScore(score)

  useEffect(() => {
    document.title = 'Эпохи Москвы — квиз | Выходные в Москве'
    const stored = Number(localStorage.getItem('epochs:best') ?? 0)
    if (Number.isFinite(stored)) setBest(stored)
  }, [])

  useEffect(() => {
    if (!question) return
    const others = shuffle(EPOCHS.filter((epoch) => epoch.id !== question.epochId))
      .slice(0, 3)
      .map((epoch) => epoch.id)
    setOptions(shuffle([question.epochId, ...others]))
    setSelected(null)
    setAnswered(false)
  }, [question])

  function start() {
    setRound(shuffle(QUESTIONS).slice(0, ROUND))
    setIndex(0)
    setScore(0)
    setStreak(0)
    setCorrectCount(0)
    setSelected(null)
    setAnswered(false)
    setShareState('')
    setStatus('playing')
    reachGoal('epochs_start')
  }

  function choose(id: string) {
    if (!question || answered) return
    const correct = id === question.epochId
    setSelected(id)
    setAnswered(true)
    if (correct) {
      setScore((value) => value + 100 + streak * 10)
      setStreak((value) => value + 1)
      setCorrectCount((value) => value + 1)
    } else {
      setStreak(0)
    }
    reachGoal('epochs_answer')
  }

  function next() {
    if (index + 1 >= round.length) {
      setStatus('done')
      const nextBest = Math.max(best, score)
      setBest(nextBest)
      localStorage.setItem('epochs:best', String(nextBest))
      reachGoal('epochs_finish')
      return
    }
    setIndex((value) => value + 1)
  }

  async function share() {
    const text = `Прошёл квиз «Эпохи Москвы»: ${correctCount} из ${round.length}, ${score} очков. Попробуй: https://weekendmos.ru/game/epochs`
    const result = await shareResult(text)
    setShareState(
      result === 'shared' ? 'Отправлено' : result === 'copied' ? 'Скопировано' : 'Не удалось',
    )
    reachGoal('epochs_share')
  }

  if (status === 'start') {
    return (
      <div className="app epochs-page">
        <Link className="back-link" to="/game">
          ← К игре
        </Link>
        <section className="game-start-panel">
          <h1>Эпохи Москвы</h1>
          <p>
            Восемь событий — определите, к какой эпохе они относятся. Кратко:
            что было, что построили и что осталось.
          </p>
          <ul className="game-rules">
            <li>4 варианта ответа, верный даёт очки и серию.</li>
            <li>После ответа — факт о событии.</li>
            <li>Вопросы каждый раз перемешиваются.</li>
          </ul>
          {best > 0 && <p className="game-muted">Ваш лучший результат: {best} очков.</p>}
          <div className="game-actions">
            <button type="button" className="game-check" onClick={start}>
              Начать квиз →
            </button>
            <Link className="game-link" to="/epochs">
              Сначала прочитать про эпохи
            </Link>
          </div>
        </section>
      </div>
    )
  }

  if (status === 'done') {
    return (
      <div className="app epochs-page">
        <div className="game-topbar">
          <Link className="game-icon" to="/game" aria-label="К игре">
            ←
          </Link>
          <span className="game-topbar-title">Эпохи Москвы — результат</span>
        </div>
        <section className="game-start-panel game-result">
          <p className="game-muted">Ваш уровень</p>
          <h1>{level}</h1>
          <p className="game-result-score">{score} очков</p>
          <p className="game-muted">
            Верных ответов: {correctCount} из {round.length}
            {best > 0 ? ` · лучший результат: ${best}` : ''}
          </p>
          <div className="game-actions">
            <button type="button" className="game-check" onClick={start}>
              Ещё раунд
            </button>
            <button type="button" className="game-link" onClick={share}>
              Поделиться
            </button>
          </div>
          {shareState && <p className="game-muted">{shareState}</p>}
          <p>
            <Link className="game-link" to="/epochs">
              Все эпохи Москвы →
            </Link>
          </p>
        </section>
      </div>
    )
  }

  if (!question) return null

  const correctEpoch = BY_ID.get(question.epochId)

  return (
    <div className="app epochs-page">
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
        <span className="game-coins">★ {score}</span>
      </div>

      <section className="game-board epoch-board">
        <p className="game-board-hint">К какой эпохе относится событие?</p>
        <p className="epoch-question">{question.text}</p>
      </section>

      <div className="epoch-options">
        {options.map((id) => {
          const epoch = BY_ID.get(id)
          if (!epoch) return null
          const isCorrect = id === question.epochId
          const isSelected = id === selected
          const className = [
            'epoch-option',
            answered && isCorrect ? 'is-correct' : '',
            answered && isSelected && !isCorrect ? 'is-wrong' : '',
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <button
              key={id}
              type="button"
              className={className}
              onClick={() => choose(id)}
              disabled={answered}
            >
              <span className="epoch-option-years">{epoch.years}</span>
              <span>{epoch.title}</span>
            </button>
          )
        })}
      </div>

      {answered && (
        <div className={`game-feedback ${selected === question.epochId ? 'is-correct' : 'is-wrong'}`} role="status">
          <p className="game-feedback-title">
            {selected === question.epochId
              ? 'Верно!'
              : `Правильный ответ: ${correctEpoch?.years} — ${correctEpoch?.title}`}
          </p>
          <p>{question.fact}</p>
          {correctEpoch && <p className="game-muted">{correctEpoch.summary}</p>}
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
  )
}
