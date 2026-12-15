import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { PLACE_CATEGORIES } from '../../shared/data'

interface AddForm {
  name: string
  category: string
  address: string
  website: string
  openingHours: string
  description: string
  photo: string
  contact: string
  consent: boolean
}

const EMPTY: AddForm = {
  name: '',
  category: 'museum',
  address: '',
  website: '',
  openingHours: '',
  description: '',
  photo: '',
  contact: '',
  consent: false,
}

export default function AddPlace() {
  const [form, setForm] = useState<AddForm>(EMPTY)
  const [status, setStatus] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle')
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Добавить место | Выходные в Москве'
  }, [])

  function set<K extends keyof AddForm>(key: K, value: AddForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (form.photo && !form.consent) {
      setStatus('error')
      setError('Подтвердите права на фото или уберите ссылку на него')
      return
    }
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
      <div className="app add-place">
        <Link className="back-link" to="/">
          ← На главную
        </Link>
        <div className="algo">
          <h1>Спасибо! Заявка отправлена</h1>
          <p>
            Мы проверим место, его адрес и фотографии. Если всё в порядке —
            добавим в каталог. Обычно это занимает несколько дней.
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
    <div className="app add-place">
      <Link className="back-link" to="/">
        ← На главную
      </Link>

      <header className="header">
        <h1>Добавить место</h1>
        <p>
          Знаете музей, парк, театр или место для активного отдыха, которого нет
          в «Выходных в Москве»? Заполните заявку — мы проверим и добавим.
        </p>
      </header>

      <form className="plan-form add-place-form" onSubmit={handleSubmit}>
        <label className="field field-wide">
          <span>Название места *</span>
          <input
            required
            minLength={2}
            maxLength={120}
            value={form.name}
            placeholder="Например, Музей истории …"
            onChange={(event) => set('name', event.target.value)}
          />
        </label>

        <label className="field">
          <span>Категория *</span>
          <select value={form.category} onChange={(event) => set('category', event.target.value)}>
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
            onChange={(event) => set('address', event.target.value)}
          />
        </label>

        <label className="field">
          <span>Сайт</span>
          <input
            maxLength={200}
            value={form.website}
            placeholder="example.ru"
            onChange={(event) => set('website', event.target.value)}
          />
        </label>

        <label className="field">
          <span>Часы работы</span>
          <input
            maxLength={120}
            value={form.openingHours}
            placeholder="Например, Вт-Вс 10:00–18:00"
            onChange={(event) => set('openingHours', event.target.value)}
          />
        </label>

        <label className="field field-wide">
          <span>Описание</span>
          <textarea
            rows={4}
            maxLength={600}
            value={form.description}
            placeholder="Чем место интересно, что посмотреть, цена"
            onChange={(event) => set('description', event.target.value)}
          />
        </label>

        <label className="field field-wide">
          <span>Ссылка на фото</span>
          <input
            maxLength={300}
            value={form.photo}
            placeholder="https://… (необязательно)"
            onChange={(event) => set('photo', event.target.value)}
          />
        </label>

        <label className="checkbox-field field-wide">
          <input
            type="checkbox"
            checked={form.consent}
            onChange={(event) => set('consent', event.target.checked)}
          />
          <span>
            Фото моё или распространяется по свободной лицензии (CC BY / CC0), и я
            разрешаю использовать его на сайте. Без подтверждения фото не
            публикуем.
          </span>
        </label>

        <label className="field">
          <span>Контакт (не публикуем)</span>
          <input
            maxLength={120}
            value={form.contact}
            placeholder="@telegram или почта"
            onChange={(event) => set('contact', event.target.value)}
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
          Адрес проверяем по карте при модерации.
        </p>
      </form>
    </div>
  )
}
