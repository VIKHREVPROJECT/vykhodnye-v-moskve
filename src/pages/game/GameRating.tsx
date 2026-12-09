import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

interface Row {
  rank: number
  nickname: string
  score: number
  correct: number
  total: number
  createdAt: string
}

type Period = 'week' | 'all'

export default function GameRating() {
  const [period, setPeriod] = useState<Period>('week')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Рейтинг игры «Исследователь города» | Выходные в Москве'
  }, [])

  useEffect(() => {
    let cancelled = false
    setRows(null)
    setError('')
    fetch(`/api/game/leaderboard?period=${period}`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json()
      })
      .then((data: { rows: Row[] }) => {
        if (!cancelled) setRows(data.rows)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(String(err.message ?? err))
          setRows([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [period])

  return (
    <div className="app game-rating">
      <Link className="back-link" to="/game">
        ← К игре
      </Link>

      <header className="header">
        <h1>Рейтинг</h1>
        <p>
          Лучшие результаты в «Собери слово». Один игрок — одна строка (лучший
          результат за период).
        </p>
      </header>

      <div className="rating-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={period === 'week'}
          className={period === 'week' ? 'active' : ''}
          onClick={() => setPeriod('week')}
        >
          За неделю
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={period === 'all'}
          className={period === 'all' ? 'active' : ''}
          onClick={() => setPeriod('all')}
        >
          За всё время
        </button>
      </div>

      {error && <p className="message error">Не удалось загрузить рейтинг: {error}</p>}
      {rows === null && !error && <p className="muted">Загружаем рейтинг…</p>}
      {rows && rows.length === 0 && !error && (
        <div className="game-panel">
          <p>Пока пусто — станьте первым в рейтинге.</p>
          <Link className="cta" to="/game/word">
            Играть →
          </Link>
        </div>
      )}

      {rows && rows.length > 0 && (
        <ol className="rating-list">
          {rows.map((row) => (
            <li key={`${row.rank}-${row.nickname}`}>
              <span className="rating-rank">{row.rank}</span>
              <span className="rating-name">{row.nickname}</span>
              <span className="rating-detail">
                {row.correct} из {row.total}
              </span>
              <span className="rating-score">{row.score}</span>
            </li>
          ))}
        </ol>
      )}

      <p className="game-actions">
        <Link className="cta" to="/game/word">
          Сыграть раунд →
        </Link>
      </p>
    </div>
  )
}
