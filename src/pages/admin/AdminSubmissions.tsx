import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORIES } from '../../shared/data'

interface Suggestion {
  id: string
  name: string
  category: string
  address: string
  website?: string
  description?: string
  openingHours?: string
  photo?: string
  consent?: boolean
  comment?: string
  contact?: string
  status: string
  createdAt: string
}

function categoryLabel(value: string) {
  return CATEGORIES.find((category) => category.slug === value)?.label ?? value
}

export default function AdminSubmissions() {
  const [token, setToken] = useState('')
  const [input, setInput] = useState('')
  const [items, setItems] = useState<Suggestion[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Модерация заявок | Выходные в Москве'
    // Служебная страница: не индексировать.
    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null
    if (!meta) {
      meta = document.createElement('meta')
      meta.name = 'robots'
      document.head.appendChild(meta)
    }
    meta.content = 'noindex'
  }, [])

  useEffect(() => {
    if (!token) return undefined
    let cancelled = false
    setError(null)
    fetch('/api/suggestions?status=pending', { headers: { 'x-admin-token': token } })
      .then(async (response) => {
        if (response.status === 401) throw new Error('Неверный пароль')
        if (response.status === 503) throw new Error('ADMIN_TOKEN не настроен на сервере')
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json()
      })
      .then((data: Suggestion[]) => {
        if (!cancelled) setItems(data)
      })
      .catch((err) => {
        if (!cancelled) {
          setItems(null)
          setError(String(err.message ?? err))
        }
      })
    return () => {
      cancelled = true
    }
  }, [token])

  async function moderate(id: string, action: 'approve' | 'reject') {
    setBusy(id)
    setError(null)
    try {
      const response = await fetch(`/api/suggestions/${id}/${action}`, {
        method: 'POST',
        headers: { 'x-admin-token': token },
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      setItems((prev) => (prev ? prev.filter((item) => item.id !== id) : prev))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Неизвестная ошибка')
    } finally {
      setBusy(null)
    }
  }

  if (!token) {
    return (
      <div className="app">
        <Link className="back-link" to="/">
          ← На главную
        </Link>
        <div className="algo">
          <h1>Модерация заявок</h1>
          <p>Введите пароль администратора — заявки содержат контакты.</p>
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

  return (
    <div className="app">
      <Link className="back-link" to="/">
        ← На главную
      </Link>

      <header className="header">
        <h1>Заявки на модерации</h1>
        <p>Одобренные места добавляются в базу вручную или скриптом слияния.</p>
      </header>

      {error && <p className="message error">Ошибка: {error}</p>}
      {items === null && !error && <p className="muted">Загружаем заявки…</p>}
      {items && items.length === 0 && <p className="muted">Новых заявок нет.</p>}

      {items && items.length > 0 && (
        <ul className="suggestions-list">
          {items.map((item) => (
            <li key={item.id} className="suggestion-card">
              <div className="suggestion-head">
                <strong>{item.name}</strong>
                <span className="suggestion-category">{categoryLabel(item.category)}</span>
              </div>
              <p className="suggestion-address">{item.address}</p>
              {item.website && (
                <p className="suggestion-meta">
                  Сайт:{' '}
                  <a href={item.website.startsWith('http') ? item.website : `https://${item.website}`} target="_blank" rel="noreferrer">
                    {item.website}
                  </a>
                </p>
              )}
              {item.openingHours && (
                <p className="suggestion-meta">Часы: {item.openingHours}</p>
              )}
              {(item.description || item.comment) && (
                <p className="suggestion-comment">{item.description ?? item.comment}</p>
              )}
              {item.photo && (
                <p className="suggestion-meta">
                  Фото:{' '}
                  <a href={item.photo} target="_blank" rel="noreferrer">
                    {item.photo}
                  </a>{' '}
                  {item.consent ? '(права подтверждены)' : '(права НЕ подтверждены)'}
                </p>
              )}
              {item.contact && <p className="suggestion-meta">Контакт: {item.contact}</p>}
              <p className="suggestion-meta">
                {new Date(item.createdAt).toLocaleString('ru-RU')}
              </p>
              <div className="suggestion-actions">
                <button
                  type="button"
                  disabled={busy === item.id}
                  onClick={() => moderate(item.id, 'approve')}
                >
                  Одобрить
                </button>
                <button
                  type="button"
                  className="cta cta-outline"
                  disabled={busy === item.id}
                  onClick={() => moderate(item.id, 'reject')}
                >
                  Отклонить
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
