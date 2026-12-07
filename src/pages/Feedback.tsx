import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

export default function Feedback() {
  const [age, setAge] = useState('')
  const [useSimilar, setUseSimilar] = useState(false)
  const [whichServices, setWhichServices] = useState('')
  const [usefulness, setUsefulness] = useState(5)
  const [wouldUseApp, setWouldUseApp] = useState(false)
  const [where, setWhere] = useState<'phone' | 'computer' | 'both'>('phone')
  const [bugs, setBugs] = useState('')
  const [improvements, setImprovements] = useState('')
  const [participate, setParticipate] = useState(false)
  const [participateIn, setParticipateIn] = useState<string[]>([])
  const [contact, setContact] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')

  function toggleParticipateIn(value: string) {
    setParticipateIn((list) =>
      list.includes(value) ? list.filter((item) => item !== value) : [...list, value],
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setStatus('sending')
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          age: Number(age) || null,
          useSimilar,
          whichServices,
          usefulness,
          wouldUseApp,
          where: wouldUseApp ? where : null,
          bugs,
          improvements,
          participate,
          participateIn: participate ? participateIn : [],
          contact: participate ? contact : '',
        }),
      })
      if (!response.ok) throw new Error(String(response.status))
      setStatus('done')
    } catch {
      setStatus('error')
    }
  }

  if (status === 'done') {
    return (
      <div className="app">
        <Link className="back-link" to="/">← На главную</Link>
        <div className="algo">
          <h2>Спасибо за отзыв! 🙌</h2>
          <p>Ответ сохранён — он поможет сделать сервис лучше.</p>
          <p style={{ marginTop: 16 }}>
            <Link className="cta" to="/">На главную →</Link>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="app">
      <Link className="back-link" to="/">← На главную</Link>

      <header className="header">
        <h1>Обратная связь</h1>
        <p>Пара вопросов помогут улучшить сервис. Займёт ~1 минуту.</p>
      </header>

      <form className="plan-form feedback-form" onSubmit={handleSubmit}>
        <label className="field">
          <span>Сколько вам лет?</span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={2}
            autoComplete="off"
            value={age}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 2)
              setAge(digits.replace(/^0+(?=\d)/, ''))
            }}
            required
          />
        </label>

        <label className="field">
          <span>Пользуетесь похожими сервисами?</span>
          <select
            value={useSimilar ? 'yes' : 'no'}
            onChange={(e) => setUseSimilar(e.target.value === 'yes')}
          >
            <option value="no">Нет</option>
            <option value="yes">Да</option>
          </select>
        </label>

        {useSimilar && (
          <label className="field">
            <span>Какими?</span>
            <input
              type="text"
              value={whichServices}
              onChange={(e) => setWhichServices(e.target.value)}
              placeholder="Например: Яндекс.Афиша, KudaGo…"
            />
          </label>
        )}

        <label className="field">
          <span>Насколько полезен сервис (1–10): {usefulness}</span>
          <input
            type="range"
            min="1"
            max="10"
            value={usefulness}
            onChange={(e) => setUsefulness(Number(e.target.value))}
          />
        </label>

        <label className="field">
          <span>Хотели бы приложение вместо веб-сервиса?</span>
          <select
            value={wouldUseApp ? 'yes' : 'no'}
            onChange={(e) => setWouldUseApp(e.target.value === 'yes')}
          >
            <option value="no">Нет</option>
            <option value="yes">Да</option>
          </select>
        </label>

        {wouldUseApp && (
          <label className="field">
            <span>Где удобнее?</span>
            <select value={where} onChange={(e) => setWhere(e.target.value as typeof where)}>
              <option value="phone">На телефоне</option>
              <option value="computer">На компьютере</option>
              <option value="both">И там, и там</option>
            </select>
          </label>
        )}

        <label className="field field-wide">
          <span>Какие баги заметили?</span>
          <textarea
            rows={3}
            value={bugs}
            onChange={(e) => setBugs(e.target.value)}
            placeholder="Что не работает или работает странно"
          />
        </label>

        <label className="field field-wide">
          <span>Возможности для улучшения</span>
          <textarea
            rows={3}
            value={improvements}
            onChange={(e) => setImprovements(e.target.value)}
            placeholder="Что добавить или поменять"
          />
        </label>

        <label className="field field-wide">
          <span>Хотите участвовать в улучшении?</span>
          <label className="interest">
            <input
              type="checkbox"
              checked={participate}
              onChange={(e) => setParticipate(e.target.checked)}
            />
            <span>Да, готов(а) помочь</span>
          </label>
        </label>

        {participate && (
          <>
            <div className="field field-wide">
              <span>В каких функциях?</span>
              <div className="interest-row">
                {[
                  { value: 'presentation', label: 'Презентация' },
                  { value: 'advertising', label: 'Реклама' },
                  { value: 'features', label: 'Новые функции' },
                ].map((item) => (
                  <label key={item.value} className="interest">
                    <input
                      type="checkbox"
                      checked={participateIn.includes(item.value)}
                      onChange={() => toggleParticipateIn(item.value)}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <label className="field">
              <span>Способ связи</span>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Телефон, Telegram, почта…"
              />
            </label>
          </>
        )}

        <div className="field field-wide">
          <p className="muted">
            Отправляя форму, вы соглашаетесь с{' '}
            <Link to="/privacy">политикой конфиденциальности</Link>.
          </p>
          <button type="submit" disabled={status === 'sending'}>
            {status === 'sending' ? 'Отправляем…' : 'Отправить'}
          </button>
          {status === 'error' && (
            <p className="message error">Не удалось отправить. Попробуйте ещё раз.</p>
          )}
        </div>
      </form>
    </div>
  )
}
