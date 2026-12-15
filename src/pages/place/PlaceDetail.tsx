import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CATEGORIES } from '../../shared/data'
import { usePlaces } from '../../features/places/usePlaces'
import type { Place } from '../../shared/types'

function categoryLabel(value: string) {
  return CATEGORIES.find((category) => category.slug === value)?.label ?? value
}

function priceLabel(place: Place) {
  if (!place.price) return 'Бесплатно'
  return `${place.price} ₽`
}

function mapLink(place: Place) {
  const query = [place.name, place.address].filter(Boolean).join(', ')
  return `https://yandex.ru/maps/?text=${encodeURIComponent(query)}`
}

export default function PlaceDetail() {
  const { id } = useParams<{ id: string }>()
  const { places, full } = usePlaces()
  const place = places?.find((item) => item.id === id)

  useEffect(() => {
    if (!place) return
    document.title = `${place.name} — ${categoryLabel(place.category)} | Выходные в Москве`
  }, [place])

  if (!place) {
    return (
      <div className="app">
        <Link className="back-link" to="/catalog">
          ← Все места
        </Link>
        <header className="header">
          <h1>{full ? 'Место не найдено' : 'Загрузка…'}</h1>
          {full && (
            <p>
              Возможно, ссылка устарела. Откройте <Link to="/catalog">каталог</Link> и
              найдите место заново.
            </p>
          )}
        </header>
      </div>
    )
  }

  const label = categoryLabel(place.category)
  const facts: Array<[string, string]> = [
    ['Категория', label],
    ['Адрес', place.address || 'Москва'],
    ['Часы работы', place.openingHours || 'Уточните на сайте места'],
    ['Цена', priceLabel(place)],
  ]
  if (place.durationMin) facts.push(['На осмотр', `≈ ${place.durationMin} мин`])
  if (place.minAge) facts.push(['Возраст', `с ${place.minAge}+`])

  return (
    <div className="app place-page">
      <nav className="breadcrumbs" aria-label="Навигация">
        <Link to="/">Главная</Link>
        <span>/</span>
        <Link to="/catalog">Все места</Link>
        <span>/</span>
        <Link to={`/catalog#${place.category}`}>{label}</Link>
      </nav>

      <article className="place-article">
        <header className="header">
          <h1>{place.name}</h1>
          <p className="place-subtitle">
            {label} · {place.address || 'Москва'}
          </p>
        </header>

        {place.photo && (
          <img
            className="place-hero"
            src={place.photo}
            alt={place.name}
            width="960"
            height="640"
          />
        )}

        {place.description && <p className="place-description">{place.description}</p>}
        {(place.eventStart || place.eventEnd) && (
          <p className="place-event">
            Событие: {place.eventStart ?? '…'} — {place.eventEnd ?? '…'}
          </p>
        )}
        {place.sourceUrl && (
          <p className="photo-credit">
            Материалы:{' '}
            <a href={place.sourceUrl} target="_blank" rel="noreferrer">
              {place.source === 'kudamoscow.ru' ? 'kudamoscow.ru' : place.source === 'OpenStreetMap' ? 'OpenStreetMap' : '«Узнай Москву»'}
            </a>
            {place.license ? ` · ${place.license}` : ''}
            {place.photoCredit ? ` · фото: ${place.photoCredit}` : ''}
          </p>
        )}
        {place.coordinatesSource === 'OpenStreetMap' && (
          <p className="photo-credit">
            Координаты © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>
          </p>
        )}

        <dl className="place-facts">
          {facts.map(([term, value]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          {place.website && (
            <div>
              <dt>Сайт</dt>
              <dd>
                <a href={place.website} target="_blank" rel="noopener noreferrer">
                  {place.website.replace(/^https?:\/\//, '')}
                </a>
              </dd>
            </div>
          )}
        </dl>

        {place.photos && place.photos.length > 0 && (
          <div className="place-gallery">
            {place.photos.slice(0, 6).map((photo) => (
              <img key={photo} src={photo} alt={place.name} loading="lazy" />
            ))}
          </div>
        )}

        <div className="place-actions">
          <Link className="cta" to="/plan">
            Собрать план дня →
          </Link>
          <a className="place-map-link" href={mapLink(place)} target="_blank" rel="noopener noreferrer">
            Открыть на Яндекс.Картах
          </a>
        </div>

        <p className="place-note">
          Данные о месте, цене и часах могут меняться — перед визитом уточните на
          сайте места.
        </p>
      </article>
    </div>
  )
}
