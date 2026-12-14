import { useEffect, useState, type FormEvent } from 'react'
import { reachGoal } from '../../features/analytics/goals'
import { Link } from 'react-router-dom'
import { CATEGORIES, DISTRICTS } from '../../shared/data'
import { buildPlan } from '../../features/plan/plan.js'
import type { Place } from '../../shared/types'
import RouteMap from '../../features/map/RouteMap'
import PlaceGallery from '../../features/places/PlaceGallery'
import { usePlaces } from '../../features/places/usePlaces'

interface PlanSlot {
  period: string
  label: string
  place: Place
  startTime: string
  endTime: string
  etaFromPreviousMin: number
  price: number
  notes: string[]
  reasons?: string[]
  alternatives: Place[]
}

interface PlanResult {
  slots: PlanSlot[]
  totalPrice: number
  totalTravelMin: number
  alternatives: Place[]
}

interface StartPoint {
  lat: number
  lon: number
}

function categoryLabel(value: string) {
  return CATEGORIES.find((c) => c.slug === value)?.label ?? value
}

function districtCenter(slug: string): StartPoint {
  const district = DISTRICTS.find((d) => d.slug === slug) ?? DISTRICTS[0]
  const [south, west, north, east] = district.bbox
  return { lat: (south + north) / 2, lon: (west + east) / 2 }
}

function formatDuration(min?: number): string {
  if (min === undefined) return ''
  if (min < 60) return `${min} мин`
  const hours = Math.floor(min / 60)
  const minutes = min % 60
  return minutes ? `${hours} ч ${minutes} мин` : `${hours} ч`
}

export default function Plan() {
  useEffect(() => {
    document.title = 'AI-гид по Москве — подбор мест и маршрута | Выходные в Москве'
  }, [])

  const [open, setOpen] = useState(false)
  const [plan, setPlan] = useState<PlanResult | null>(null)
  const [planStart, setPlanStart] = useState<StartPoint | null>(null)
  const [selected, setSelected] = useState<Place | null>(null)
  const [overrides, setOverrides] = useState<Record<string, Place>>({})
  const [openAlternatives, setOpenAlternatives] = useState<string | null>(null)
  const { places: dataPlaces } = usePlaces()

  const [company, setCompany] = useState<'solo' | 'couple' | 'family' | 'friends'>('family')
  const [age, setAge] = useState<number | ''>(35)
  const [kids, setKids] = useState('5, 9')
  const [startDistrict, setStartDistrict] = useState('cao')
  const [maxTravelMin, setMaxTravelMin] = useState<number | ''>(40)
  const [budget, setBudget] = useState<number | ''>(5000)
  const [startTime, setStartTime] = useState('13:00')
  const [endTime, setEndTime] = useState('21:00')
  const [interests, setInterests] = useState<string[]>(['museum', 'park', 'active'])
  const [eveningWithKids, setEveningWithKids] = useState(true)
  const [transport, setTransport] = useState<'public' | 'car'>('public')
  const [placesCount, setPlacesCount] = useState(3)
  const [visited, setVisited] = useState<string[]>([])
  const [refreshed, setRefreshed] = useState(false)
  const [variant, setVariant] = useState(0)

  useEffect(() => {
    try {
      const raw = localStorage.getItem('plan:visited')
      const parsed = raw ? JSON.parse(raw) : []
      if (Array.isArray(parsed)) {
        setVisited(parsed.filter((id) => typeof id === 'string'))
      }
    } catch {
      // ignore
    }
  }, [])

  function toggleVisited(id: string) {
    setVisited((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      try {
        localStorage.setItem('plan:visited', JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
  }

  function clearVisited() {
    setVisited([])
    try {
      localStorage.removeItem('plan:visited')
    } catch {
      // ignore
    }
  }

  function toggleInterest(slug: string) {
    setInterests((list) =>
      list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug],
    )
  }

  function buildCurrentPlan(currentVariant = variant) {
    const kidsAges = kids
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0)

    const start = districtCenter(startDistrict)
    const ageValue = age === '' ? 35 : Math.min(99, Math.max(1, Math.round(age)))
    const travelValue =
      maxTravelMin === '' ? 40 : Math.min(120, Math.max(5, Math.round(maxTravelMin)))
    const budgetValue = budget === '' ? 5000 : Math.max(0, Math.round(budget))
    const result = buildPlan(
      {
        company,
        age: ageValue,
        kidsAges,
        start,
        maxTravelMin: travelValue,
        budget: budgetValue,
        startTime,
        endTime,
        interests,
        eveningWithKids: company === 'family' ? eveningWithKids : false,
        day: 5,
        transport,
        placesCount,
        visited,
        variant: currentVariant,
      },
      dataPlaces ?? [],
    ) as PlanResult

    setPlan(result)
    setPlanStart(start)
    setOverrides({})
    setOpenAlternatives(null)
    return result
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setVariant(0)
    buildCurrentPlan(0)
    reachGoal('plan_build')
    setRefreshed(false)
    setOpen(false)
  }

  function refreshRoutes() {
    const next = variant + 1
    setVariant(next)
    buildCurrentPlan(next)
    reachGoal('plan_refresh')
    setRefreshed(true)
  }

  function swapPlace(period: string, place: Place) {
    setOverrides((current) => ({ ...current, [period]: place }))
    setOpenAlternatives(null)
  }

  const displaySlots = plan
    ? plan.slots.map((slot) => ({
        ...slot,
        place: overrides[slot.period] ?? slot.place,
      }))
    : []

  const mapPoints = displaySlots
    .filter((slot) => slot.place.lat !== undefined && slot.place.lon !== undefined)
    .map((slot) => ({
      lat: slot.place.lat as number,
      lon: slot.place.lon as number,
      label: slot.place.name,
    }))

  const mapKey = displaySlots.map((slot) => slot.place.id).join('|')

  function alternativesFor(slot: PlanSlot) {
    const current = overrides[slot.period] ?? slot.place
    return [slot.place, ...(slot.alternatives ?? [])].filter(
      (place) => place.id !== current.id,
    )
  }

  return (
    <div className="app plan-page">
      <Link className="back-link" to="/">
        ← На главную
      </Link>

      <header className="header">
        <h1>AI-гид по Москве</h1>
        <p>Опишите компанию, бюджет и интересы — гид подберёт места и соберёт маршрут на день.</p>
      </header>

      <section className="algo">
        <h2>Как работает подбор</h2>
        <ol className="steps">
          <li><span>1</span> Фильтр по интересам, бюджету и часам работы.</li>
          <li><span>2</span> Рейтинг: возраст, близость, бюджет, разнообразие.</li>
          <li><span>3</span> Сборка плана: утро → день → вечер с дорогой и ценой.</li>
          <li><span>4</span> Снизу — карта, описания мест и альтернативы.</li>
        </ol>
        <button
          type="button"
          className="cta"
          disabled={!dataPlaces}
          onClick={() => setOpen(true)}
        >
          {dataPlaces ? 'Подобрать места →' : 'Загружаем базу…'}
        </button>
      </section>

      {plan && (
        <section className="plan-result">
          <div className="plan-summary">
            <span>Итого: <strong>{plan.totalPrice} ₽</strong></span>
            <span>В пути: ~{plan.totalTravelMin} мин</span>
            <span className="plan-summary-transport">
              {transport === 'car' ? 'на машине' : 'на общественном транспорте'}
            </span>
            <button type="button" className="plan-refresh" onClick={refreshRoutes}>
              Обновить маршруты ↻
            </button>
          </div>
          {refreshed && (
            <p className="plan-refresh-note">
              Маршрут обновлён: вариант {variant + 1}, другие места
              вместо прежних. Посещённые и транспорт учтены.
            </p>
          )}

          <ol className="plan-slots">
            {displaySlots.map((slot) => {
              const alternatives = alternativesFor(slot)
              return (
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
                        <span>
                          {slot.place.price === 0 ? 'Бесплатно' : `${slot.place.price ?? 0} ₽`}
                        </span>
                        <span>дорога {slot.etaFromPreviousMin} мин</span>
                        {slot.place.durationMin !== undefined && (
                          <span className="plan-duration">
                            ≈ {formatDuration(slot.place.durationMin)}
                          </span>
                        )}
                        {slot.notes.map((note) => (
                          <span key={note} className="plan-note">{note}</span>
                        ))}
                        {slot.reasons && slot.reasons.length > 0 && (
                          <span className="plan-why">{slot.reasons.join(' · ')}</span>
                        )}
                      </div>
                    </div>
                  </button>

                  {alternatives.length > 0 && (
                    <div className="plan-slot-alts">
                      <button
                        type="button"
                        className="plan-alts-toggle"
                        onClick={() =>
                          setOpenAlternatives((current) =>
                            current === slot.period ? null : slot.period,
                          )
                        }
                      >
                        Другие варианты ({alternatives.length})
                      </button>
                      {openAlternatives === slot.period && (
                        <div className="plan-alt-chips">
                          {alternatives.map((alt) => (
                            <button
                              key={alt.id}
                              type="button"
                              className="plan-alt"
                              onClick={() => swapPlace(slot.period, alt)}
                            >
                              {alt.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ol>

          {planStart && mapPoints.length > 0 && (
            <div className="plan-map-block">
              <h3>Карта маршрута — Яндекс.Карты</h3>
              <RouteMap key={mapKey} start={planStart} points={mapPoints} />
              <p className="map-credit">
                Картографические данные © Яндекс.Карты. Все права защищены.
                Условия использования сервиса соблюдены.
              </p>
              <a
                className="yandex-route-link"
                href={`https://yandex.ru/maps/?rtext=${[planStart, ...mapPoints]
                  .map((p) => `${p.lon},${p.lat}`)
                  .join('~')}&rtt=auto`}
                target="_blank"
                rel="noreferrer"
              >
                Открыть маршрут в Яндекс.Картах →
              </a>
            </div>
          )}

          <div className="plan-descriptions">
            <h3>Описания мест</h3>
            {displaySlots.map((slot) => {
              const photos =
                slot.place.photos ?? (slot.place.photo ? [slot.place.photo] : [])
              return (
                <article key={slot.period} className="desc-card">
                  <PlaceGallery photos={photos} name={slot.place.name} />
                  <div className="desc-body">
                    <div className="desc-title">
                      <span className="plan-period">{slot.label}</span>
                      <h4>{slot.place.name}</h4>
                    </div>
                    {slot.place.description && (
                      <p className="desc-text">{slot.place.description}</p>
                    )}
                    <div className="desc-meta">
                      {slot.place.address && <span>{slot.place.address}</span>}
                      {slot.place.openingHours && <span>{slot.place.openingHours}</span>}
                      <span>
                        {slot.place.price === 0 ? 'Бесплатно' : `${slot.place.price ?? 0} ₽`}
                      </span>
                      {slot.place.durationMin !== undefined && (
                        <span className="plan-duration">
                          ≈ {formatDuration(slot.place.durationMin)}
                        </span>
                      )}
                    </div>
                    <div className="desc-links">
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => setSelected(slot.place)}
                      >
                        Подробнее
                      </button>
                      {slot.place.website && (
                        <a href={slot.place.website} target="_blank" rel="noreferrer">
                          Сайт
                        </a>
                      )}
                      {slot.place.lat !== undefined && slot.place.lon !== undefined && (
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${slot.place.lat}&mlon=${slot.place.lon}#map=16/${slot.place.lat}/${slot.place.lon}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Карта
                        </a>
                      )}
                      {slot.place.lat !== undefined && slot.place.lon !== undefined && (
                        <a
                          href={`https://yandex.ru/maps/?ll=${slot.place.lon},${slot.place.lat}&z=16&text=${encodeURIComponent('кафе')}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Еда рядом
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>

          {plan.alternatives.length > 0 && (
            <div className="plan-alternatives">
              <h3>Альтернативы вне интересов</h3>
              <div className="plan-alt-grid">
                {plan.alternatives.map((place) => (
                  <button
                    key={place.id}
                    type="button"
                    className="plan-alt"
                    onClick={() => setSelected(place)}
                  >
                    {place.name}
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
                  onChange={(e) =>
                    setAge(e.target.value === '' ? '' : Number(e.target.value))
                  }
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
                  onChange={(e) =>
                    setMaxTravelMin(e.target.value === '' ? '' : Number(e.target.value))
                  }
                />
              </label>

              <label className="field">
                <span>Транспорт</span>
                <select
                  value={transport}
                  onChange={(e) => setTransport(e.target.value as 'public' | 'car')}
                >
                  <option value="public">Общественный</option>
                  <option value="car">Личный автомобиль</option>
                </select>
              </label>

              <label className="field">
                <span>Сколько мест</span>
                <select
                  value={placesCount}
                  onChange={(e) => setPlacesCount(Number(e.target.value))}
                >
                  <option value="2">2 места — спокойно</option>
                  <option value="3">3 места — обычный день</option>
                  <option value="4">4 места — насыщенно</option>
                </select>
              </label>

              <p className="plan-visited-info field-wide">
                Уже отмечено как посещённое: <strong>{visited.length}</strong>{' '}
                {visited.length > 0 && (
                  <button type="button" className="link-btn" onClick={clearVisited}>
                    сбросить
                  </button>
                )}
              </p>

              <label className="field">
                <span>Бюджет на день, ₽</span>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={budget}
                  onChange={(e) =>
                    setBudget(e.target.value === '' ? '' : Number(e.target.value))
                  }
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
                <button type="submit">Подобрать места</button>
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
              {selected.durationMin !== undefined && (
                <span>≈ {formatDuration(selected.durationMin)}</span>
              )}
              {selected.minAge !== undefined && (
                <span>{selected.minAge === 0 ? '0+' : `${selected.minAge}+`}</span>
              )}
              {selected.openingHours && <span>{selected.openingHours}</span>}
            </div>
            <div className="modal-visited-row">
              <button
                type="button"
                className={`modal-visited${visited.includes(selected.id) ? ' is-visited' : ''}`}
                onClick={() => toggleVisited(selected.id)}
              >
                {visited.includes(selected.id)
                  ? 'Убрать из посещённых'
                  : 'Я уже был здесь'}
              </button>
              <span className="muted">
                Отметьте и нажмите «Обновить маршруты» — место исчезнет из плана.
              </span>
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
