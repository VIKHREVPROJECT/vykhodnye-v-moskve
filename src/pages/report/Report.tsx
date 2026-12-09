import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

interface Stats {
  count: number
  avgAge: number
  avgUsefulness: number
  useSimilar: Record<string, number>
  wouldUseApp: Record<string, number>
  where: Record<string, number>
  participate: Record<string, number>
  participateIn: Record<string, number>
  ageGroups: Record<string, number>
  recent: Array<{
    createdAt: string
    age: number | null
    usefulness: number
    bugs?: string
    improvements?: string
    contact?: string
  }>
}

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  const width = max > 0 ? Math.round((value / max) * 100) : 0
  return (
    <div className="bar-row">
      <span className="bar-label">{label}</span>
      <span className="bar-track">
        <span className="bar-fill" style={{ width: `${width}%` }} />
      </span>
      <span className="bar-value">{value}</span>
    </div>
  )
}

function Bars({ data }: { data: Record<string, number> }) {
  const entries = Object.entries(data)
  const max = Math.max(1, ...entries.map(([, value]) => value))
  if (entries.length === 0) return <p className="muted">Нет данных</p>
  return (
    <div className="bars">
      {entries.map(([label, value]) => (
        <Bar key={label} label={label} value={value} max={max} />
      ))}
    </div>
  )
}

export default function Report() {
  const [token, setToken] = useState('')
  const [input, setInput] = useState('')
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    let cancelled = false
    setError(null)
    fetch('/api/feedback/stats', { headers: { 'x-admin-token': token } })
      .then((response) => {
        if (response.status === 401) throw new Error('Неверный пароль')
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json()
      })
      .then((data) => {
        if (!cancelled) setStats(data)
      })
      .catch((err) => {
        if (!cancelled) setError(String(err.message ?? err))
      })
    return () => {
      cancelled = true
    }
  }, [token])

  if (!token) {
    return (
      <div className="app">
        <Link className="back-link" to="/">← На главную</Link>
        <div className="algo">
          <h1>Отчёт по отзывам</h1>
          <p>Введите пароль администратора — отчёт содержит контакты.</p>
          <form
            className="plan-form"
            onSubmit={(event) => {
              event.preventDefault()
              setToken(input)
            }}
          >
            <label className="field">
              <span>Пароль</span>
              <input
                type="password"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                autoFocus
              />
            </label>
            <div className="field">
              <button type="submit">Войти</button>
            </div>
          </form>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="app">
        <Link className="back-link" to="/">← На главную</Link>
        <p className="message error">{error}</p>
        <button
          type="button"
          className="cta"
          onClick={() => {
            setToken('')
            setInput('')
            setStats(null)
          }}
        >
          Ввести другой пароль
        </button>
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="app">
        <p className="message loading">Загружаем отчёт…</p>
      </div>
    )
  }

  return (
    <div className="app">
      <Link className="back-link" to="/">← На главную</Link>

      <header className="header">
        <h1>Отчёт по обратной связи</h1>
        <p>Всего ответов: {stats.count}</p>
      </header>

      <div className="stats-grid">
        <div className="stat-card">
          <span>{stats.count}</span>
          <small>ответов</small>
        </div>
        <div className="stat-card">
          <span>{stats.avgAge || '—'}</span>
          <small>средний возраст</small>
        </div>
        <div className="stat-card">
          <span>{stats.avgUsefulness || '—'}</span>
          <small>полезность /10</small>
        </div>
      </div>

      <div className="report-grid">
        <section className="report-card">
          <h3>Возраст</h3>
          <Bars data={stats.ageGroups} />
        </section>
        <section className="report-card">
          <h3>Полезность</h3>
          <p className="big-number">{stats.avgUsefulness} / 10</p>
          <div className="bar-row">
            <span className="bar-label">средняя</span>
            <span className="bar-track">
              <span
                className="bar-fill"
                style={{ width: `${Math.round((stats.avgUsefulness / 10) * 100)}%` }}
              />
            </span>
            <span className="bar-value">{stats.avgUsefulness}</span>
          </div>
        </section>
        <section className="report-card">
          <h3>Похожие сервисы</h3>
          <Bars data={stats.useSimilar} />
        </section>
        <section className="report-card">
          <h3>Хотели бы приложение</h3>
          <Bars data={stats.wouldUseApp} />
        </section>
        <section className="report-card">
          <h3>Где удобнее</h3>
          <Bars data={stats.where} />
        </section>
        <section className="report-card">
          <h3>Участие в улучшении</h3>
          <Bars data={stats.participate} />
          <p className="report-sub">В каких функциях:</p>
          <Bars data={stats.participateIn} />
        </section>
      </div>

      <section className="report-card">
        <h3>Последние ответы</h3>
        {stats.recent.length === 0 ? (
          <p className="muted">Пока нет ответов</p>
        ) : (
          <div className="report-table-wrap">
            <table className="report-table">
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Возраст</th>
                  <th>Полезность</th>
                  <th>Баги</th>
                  <th>Контакт</th>
                </tr>
              </thead>
              <tbody>
                {stats.recent.map((item, index) => (
                  <tr key={index}>
                    <td>{new Date(item.createdAt).toLocaleString('ru-RU')}</td>
                    <td>{item.age ?? '—'}</td>
                    <td>{item.usefulness}</td>
                    <td className="wrap">{item.bugs || '—'}</td>
                    <td>{item.contact || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
