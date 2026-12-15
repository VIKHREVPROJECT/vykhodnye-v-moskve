import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { PLACE_CATEGORIES } from '../../shared/data'

interface SuggestForm {
  name: string
  category: string
  address: string
  website: string
  comment: string
  contact: string
}

const EMPTY: SuggestForm = {
  name: '',
  category: 'museum',
  address: '',
  website: '',
  comment: '',
  contact: '',
}

export default function Suggest() {
  const [form, setForm] = useState<SuggestForm>(EMPTY)
  const [status, setStatus] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle')
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Предложить место | Выходные в Москве'
  }, [])

  function set<K extends keyof SuggestForm>(key: K, value: SuggestForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setStatus('sending')
    setError('')
    try {
      const response = await fetch('/api/suggestions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`)
      setStatus('ok')
      setForm(EMPTY)
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error ? err.message : 'Неизвестная ошибка')
    }
  }

  if (status === 'ok') {
    return (
      <div className="app">
        <Link className="back-link" to="/">
          ← На главную
        </Link>
        <div className="algo">
          <h1>Спасибо! Заявка отправлена</h1>
          <p>
            Мы проверим место и, если всё в порядке, добавим его в базу. Это
            может занять несколько дней.
          </p>
          <p>
            <Link className="cta" to="/catalog">
              Пока посмотреть каталог →
            </Link>
          </p>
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
        <h1>Предложить место</h1>
        <p>
          Знаете музей, парк или театр, которого нет в «Выходных в Москве»?
          Напишите — мы проверим и добавим.
        </p>
      </header>

      <form className="plan-form suggest-form" onSubmit={handleSubmit}>
        <label className="field field-wide">
          <span>Название места *</span>
          <input
            required
            minLength={2}
            maxLength={120}
            value={form.name}
            placeholder="Например, Музей истории …"
            onChange={(e) => set('name', e.target.value)}
          />
        </label>

        <label className="field">
          <span>Категория *</span>
          <select value={form.category} onChange={(e) => set('category', e.target.value)}>
            {PLACE_CATEGORIES.map((category) => (
              <option key={category.slug} value={category.slug}>
                {category.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Адрес *</span>
          <input
            required
            minLength={3}
            maxLength={200}
            value={form.address}
            placeholder="Улица, дом"
            onChange={(e) => set('address', e.target.value)}
          />
        </label>

        <label className="field">
          <span>Сайт</span>
          <input
            maxLength={200}
            value={form.website}
            placeholder="example.ru"
            onChange={(e) => set('website', e.target.value)}
          />
        </label>

        <label className="field">
          <span>Контакт (не публикуем)</span>
          <input
            maxLength={120}
            value={form.contact}
            placeholder="@telegram или почта"
            onChange={(e) => set('contact', e.target.value)}
          />
        </label>

        <label className="field field-wide">
          <span>Комментарий</span>
          <textarea
            rows={3}
            maxLength={600}
            value={form.comment}
            placeholder="Чем место интересно, часы работы, цена"
            onChange={(e) => set('comment', e.target.value)}
          />
        </label>

        {status === 'error' && <p className="message error">Ошибка: {error}</p>}

        <div className="field field-wide">
          <button type="submit" disabled={status === 'sending'}>
            {status === 'sending' ? 'Отправляем…' : 'Отправить заявку'}
          </button>
        </div>
        <p className="muted">
          Поля со звёздочкой обязательны. Контакт виден только администратору.
        </p>
      </form>
    </div>
  )
}
