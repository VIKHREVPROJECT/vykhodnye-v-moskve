import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORIES, DISTRICTS } from '../data'
import { fetchPlaces } from '../api'
import type { Place } from '../types'

function Planner() {
  const [category, setCategory] = useState(CATEGORIES[0].slug)
  const [district, setDistrict] = useState(DISTRICTS[0].slug)
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const categoryObj = CATEGORIES.find((c) => c.slug === category) ?? CATEGORIES[0]
  const districtObj = DISTRICTS.find((d) => d.slug === district) ?? DISTRICTS[0]

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    setPlaces(null)
    try {
      const result = await fetchPlaces(categoryObj, districtObj)
      setPlaces(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Неизвестная ошибка')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="app">
      <Link className="back-link" to="/">
        ← На главную
      </Link>

      <header className="header">
        <h1>Выходные в Москве</h1>
        <p>Подбор культурных мест: музеи, галереи, театры и кинотеатры</p>
      </header>

      <form className="filters" onSubmit={handleSubmit}>
        <label className="field">
          <span>Категория</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.emoji} {c.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Часть Москвы</span>
          <select value={district} onChange={(e) => setDistrict(e.target.value)}>
            {DISTRICTS.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.label}
              </option>
            ))}
          </select>
        </label>

        <button type="submit" disabled={loading}>
          {loading ? 'Ищем…' : 'Подобрать места'}
        </button>
      </form>

      <p className="hint">
        Границы округов приблизительные. Источник данных — OpenStreetMap (Overpass API).
      </p>

      {loading && <p className="message loading">Загружаем данные…</p>}
      {error && <p className="message error">Ошибка: {error}</p>}
      {places && places.length === 0 && (
        <p className="message empty">
          По вашему запросу ничего не найдено. Попробуйте другую категорию или район.
        </p>
      )}

      {places && places.length > 0 && (
        <>
          <p className="count">Найдено: {places.length}</p>
          <ul className="places">
            {places.map((p) => (
              <li key={p.id} className="place">
                <div className="place-title">
                  <span className="place-name">{p.name}</span>
                  <span className="badge">
                    {categoryObj.emoji} {p.category}
                  </span>
                </div>
                {p.address && <div className="place-address">{p.address}</div>}
                <div className="place-links">
                  {p.website && (
                    <a href={p.website} target="_blank" rel="noreferrer">
                      Сайт
                    </a>
                  )}
                  {p.lat !== undefined && p.lon !== undefined && (
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=16/${p.lat}/${p.lon}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Открыть на карте
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

export default Planner
