import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORIES, DISTRICTS } from '../../shared/data'
import { fetchPlaces } from '../../features/places/api'
import type { Place } from '../../shared/types'
import { usePlaces } from '../../features/places/usePlaces'

function categoryLabel(value: string) {
  return CATEGORIES.find((c) => c.slug === value)?.label ?? value
}

function PlacesList() {
  const { places: curatedPlaces } = usePlaces()
  const [category, setCategory] = useState(CATEGORIES[0].slug)
  const [district, setDistrict] = useState('cao')
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fromCurated, setFromCurated] = useState(false)

  const categoryObj = CATEGORIES.find((c) => c.slug === category) ?? CATEGORIES[0]
  const districtObj = DISTRICTS.find((d) => d.slug === district) ?? DISTRICTS[0]

  function curatedFor(cat: string, dist: string) {
    if (!curatedPlaces || (dist !== 'cao' && dist !== 'all')) return []
    return curatedPlaces.filter((p) => p.category === cat)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    setPlaces(null)

    const curated = curatedFor(category, district)
    if (curated.length > 0) {
      setFromCurated(true)
      setPlaces(curated)
      setLoading(false)
      return
    }

    setFromCurated(false)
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
        <h1>Список мест</h1>
        <p>
          Курируемая база мест Москвы — по категории и округу. Это именно
          список — для готового маршрута перейдите в «Подбор».
        </p>
      </header>

      <p className="plan-link">
        <Link className="cta" to="/plan">
          Собрать план дня →
        </Link>
      </p>

      <form className="filters" onSubmit={handleSubmit}>
        <label className="field">
          <span>Категория</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.label}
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
          {loading ? 'Ищем…' : 'Показать места'}
        </button>
      </form>

      <p className="hint">
        ЦАО и «Вся Москва» — курируемая база (632 места); для остальных округов — live-данные OpenStreetMap (Overpass API).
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
          <p className="count">
            Найдено: {places.length}
            {fromCurated ? ' · курируемая база' : ''}
          </p>
          <ul className="places">
            {places.map((p) => (
              <li key={p.id} className="place">
                {p.photo && (
                  <img className="place-photo" src={p.photo} alt={p.name} loading="lazy" />
                )}
                <div className="place-body">
                  <div className="place-title">
                    <span className="place-name">{p.name}</span>
                    <span className="badge">{categoryLabel(p.category)}</span>
                  </div>
                  {p.description && <p className="place-description">{p.description}</p>}
                  {p.sourceUrl && (
                    <p className="photo-credit">
                      Материалы: {p.source === 'kudamoscow.ru' ? 'kudamoscow.ru' : p.source === 'OpenStreetMap' ? 'OpenStreetMap' : '«Узнай Москву»'}
                      {p.license ? ` · ${p.license}` : ''}
                      {p.photoCredit ? ` · фото: ${p.photoCredit}` : ''}
                    </p>
                  )}
                  {p.address && <div className="place-address">{p.address}</div>}
                  {(p.price !== undefined ||
                    p.durationMin !== undefined ||
                    p.minAge !== undefined ||
                    p.openingHours) && (
                    <div className="place-meta">
                      {p.price !== undefined && (
                        <span>{p.price === 0 ? 'Бесплатно' : `${p.price} ₽`}</span>
                      )}
                      {p.durationMin !== undefined && <span>~{p.durationMin} мин</span>}
                      {p.minAge !== undefined && (
                        <span>{p.minAge === 0 ? '0+' : `${p.minAge}+`}</span>
                      )}
                      {p.openingHours && <span>{p.openingHours}</span>}
                      {p.eventEnd && <span>до {p.eventEnd}</span>}
                    </div>
                  )}
                  <div className="place-links">
                    <Link to={`/place/${p.id}/`}>Подробнее</Link>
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
                    {p.lat !== undefined && p.lon !== undefined && (
                      <a
                        href={`https://yandex.ru/maps/?ll=${p.lon},${p.lat}&z=16&text=${encodeURIComponent('кафе')}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Еда рядом
                      </a>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

export default PlacesList
