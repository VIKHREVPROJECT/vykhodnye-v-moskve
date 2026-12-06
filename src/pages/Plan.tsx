import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORIES, DISTRICTS } from '../data'
import { buildPlan } from '../lib/plan.js'
import type { Place } from '../types'
import curatedData from '../../data/places.json'

const curatedPlaces = curatedData as Place[]

interface PlanSlot {
  period: string
  label: string
  place: Place
  startTime: string
  endTime: string
  etaFromPreviousMin: number
  price: number
  notes: string[]
}

interface PlanResult {
  slots: PlanSlot[]
  totalPrice: number
  totalTravelMin: number
  alternatives: Place[]
}

function categoryLabel(value: string) {
  return CATEGORIES.find((c) => c.slug === value)?.label ?? value
}

function districtCenter(slug: string) {
  const district = DISTRICTS.find((d) => d.slug === slug) ?? DISTRICTS[0]
  const [south, west, north, east] = district.bbox
  return { lat: (south + north) / 2, lon: (west + east) / 2 }
}

export default function Plan() {
  const [open, setOpen] = useState(false)
  const [plan, setPlan] = useState<PlanResult | null>(null)
  const [selected, setSelected] = useState<Place | null>(null)

  const [company, setCompany] = useState<'solo' | 'couple' | 'family' | 'friends'>('family')
  const [age, setAge] = useState(35)
  const [kids, setKids] = useState('5, 9')
  const [startDistrict, setStartDistrict] = useState('cao')
  const [maxTravelMin, setMaxTravelMin] = useState(40)
  const [budget, setBudget] = useState(5000)
  const [startTime, setStartTime] = useState('13:00')
  const [endTime, setEndTime] = useState('21:00')
  const [interests, setInterests] = useState<string[]>(['museum', 'park', 'active'])
  const [eveningWithKids, setEveningWithKids] = useState(true)

  function toggleInterest(slug: string) {
    setInterests((list) =>
      list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug],
    )
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const kidsAges = kids
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0)

    const result = buildPlan(
      {
        company,
        age,
        kidsAges,
        start: districtCenter(startDistrict),
        maxTravelMin,
        budget,
        startTime,
        endTime,
        interests,
        eveningWithKids: company === 'family' ? eveningWithKids : false,
        day: 5,
      },
      curatedPlaces,
    ) as PlanResult

    setPlan(result)
    setOpen(false)
  }

  return (
    <div className="app plan-page">
      <Link className="back-link" to="/">
        ← На главную
      </Link>

      <header className="header">
        <h1>Подбор плана дня</h1>
        <p>Ответьте на вопросы — сервис соберёт маршрут: утро → день → вечер.</p>
      </header>

      <section className="algo">
        <h2>Как работает подбор</h2>
        <ol className="steps">
          <li><span>1</span> Фильтр по интересам, бюджету и часам работы.</li>
          <li><span>2</span> Рейтинг: возраст, близость, бюджет, разнообразие.</li>
          <li><span>3</span> Сборка плана: утро → день → вечер с дорогой и ценой.</li>
          <li><span>4</span> Снизу — альтернативы, если план не подошёл.</li>
        </ol>
        <button type="button" className="cta" onClick={() => setOpen(true)}>
          Начать подбор →
        </button>
      </section>

      {plan && (
        <section className="plan-result">
          <div className="plan-summary">
            <span>Итого: <strong>{plan.totalPrice} ₽</strong></span>
            <span>В пути: ~{plan.totalTravelMin} мин</span>
          </div>

          <ol className="plan-slots">
            {plan.slots.map((slot) => (
              <li key={slot.period} className="plan-slot">
                <button
                  type="button"
                  className="plan-slot-btn"
                  onClick={() => setSelected(slot.place)}
                >
                  <span className="plan-time">
                    {slot.startTime}–{slot.endTime}
                  </span>
                  <div className="plan-slot-body">
                    <div className="plan-slot-title">
                      <span className="plan-period">{slot.label}</span>
                      <span className="plan-slot-name">{slot.place.name}</span>
                    </div>
                    <div className="plan-slot-meta">
                      <span>{categoryLabel(slot.place.category)}</span>
                      <span>{slot.price === 0 ? 'Бесплатно' : `${slot.price} ₽`}</span>
                      <span>дорога {slot.etaFromPreviousMin} мин</span>
                      {slot.notes.map((note) => (
                        <span key={note} className="plan-note">{note}</span>
                      ))}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ol>

          {plan.alternatives.length > 0 && (
            <div className="plan-alternatives">
              <h3>Альтернативы</h3>
              <div className="plan-alt-grid">
                {plan.alternatives.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="plan-alt"
                    onClick={() => setSelected(p)}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setOpen(false)}>
              ×
            </button>
            <h2>Параметры подбора</h2>

            <form className="plan-form" onSubmit={handleSubmit}>
              <label className="field">
                <span>Кто идёт</span>
                <select
                  value={company}
                  onChange={(e) => setCompany(e.target.value as typeof company)}
                >
                  <option value="solo">Один</option>
                  <option value="couple">Пара</option>
                  <option value="family">С детьми</option>
                  <option value="friends">С друзьями</option>
                </select>
              </label>

              <label className="field">
                <span>Возраст</span>
                <input
                  type="number"
                  min="1"
                  max="99"
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                />
              </label>

              {company === 'family' && (
                <label className="field">
                  <span>Возраст детей (через запятую)</span>
                  <input
                    type="text"
                    value={kids}
                    onChange={(e) => setKids(e.target.value)}
                  />
                </label>
              )}

              <label className="field">
                <span>Старт (район)</span>
                <select
                  value={startDistrict}
                  onChange={(e) => setStartDistrict(e.target.value)}
                >
                  {DISTRICTS.map((d) => (
                    <option key={d.slug} value={d.slug}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Время в пути, мин</span>
                <input
                  type="number"
                  min="5"
                  max="120"
                  value={maxTravelMin}
                  onChange={(e) => setMaxTravelMin(Number(e.target.value))}
                />
              </label>

              <label className="field">
                <span>Бюджет на день, ₽</span>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                />
              </label>

              <label className="field">
                <span>Начало</span>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                />
              </label>

              <label className="field">
                <span>Конец</span>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                />
              </label>

              <div className="field field-wide">
                <span>Интересы</span>
                <div className="interest-row">
                  {CATEGORIES.map((c) => (
                    <label key={c.slug} className="interest">
                      <input
                        type="checkbox"
                        checked={interests.includes(c.slug)}
                        onChange={() => toggleInterest(c.slug)}
                      />
                      <span>{c.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {company === 'family' && (
                <label className="field field-wide">
                  <span>Вечер</span>
                  <label className="interest">
                    <input
                      type="checkbox"
                      checked={eveningWithKids}
                      onChange={(e) => setEveningWithKids(e.target.checked)}
                    />
                    <span>Вечером дети с нами</span>
                  </label>
                </label>
              )}

              <div className="field field-wide">
                <button type="submit">Собрать план</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setSelected(null)}>
              ×
            </button>
            {selected.photo && (
              <img className="modal-photo" src={selected.photo} alt={selected.name} />
            )}
            <h2>{selected.name}</h2>
            {selected.description && <p className="modal-desc">{selected.description}</p>}
            {selected.address && <p className="modal-line">{selected.address}</p>}
            <div className="modal-meta">
              {selected.price !== undefined && (
                <span>{selected.price === 0 ? 'Бесплатно' : `${selected.price} ₽`}</span>
              )}
              {selected.durationMin !== undefined && <span>~{selected.durationMin} мин</span>}
              {selected.minAge !== undefined && (
                <span>{selected.minAge === 0 ? '0+' : `${selected.minAge}+`}</span>
              )}
              {selected.openingHours && <span>{selected.openingHours}</span>}
            </div>
            <div className="modal-links">
              {selected.website && (
                <a href={selected.website} target="_blank" rel="noreferrer">
                  Сайт
                </a>
              )}
              {selected.lat !== undefined && selected.lon !== undefined && (
                <a
                  href={`https://www.openstreetmap.org/?mlat=${selected.lat}&mlon=${selected.lon}#map=16/${selected.lat}/${selected.lon}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Карта
                </a>
              )}
              {selected.lat !== undefined && selected.lon !== undefined && (
                <a
                  href={`https://yandex.ru/maps/?ll=${selected.lon},${selected.lat}&z=16&text=${encodeURIComponent('кафе')}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Еда рядом
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
