import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORIES } from '../../shared/data'
import { usePlaces } from '../../features/places/usePlaces'

const TITLE = 'Все места Москвы — каталог | Выходные в Москве'

export default function Catalog() {
  const { places, full } = usePlaces()

  useEffect(() => {
    document.title = TITLE
  }, [])

  return (
    <div className="app catalog">
      <Link className="back-link" to="/">
        ← На главную
      </Link>

      <header className="header">
        <h1>Все места Москвы</h1>
        <p>
          Каталог мест «Выходных в Москве»: музеи, галереи, театры, кино, парки и
          активный отдых. Выберите категорию — или соберите готовый план дня.
        </p>
      </header>

      <nav className="catalog-nav" aria-label="Категории">
        {CATEGORIES.map((category) => {
          const count = places?.filter((place) => place.category === category.slug).length
          return (
            <a key={category.slug} href={`#${category.slug}`}>
              {category.label}
              {typeof count === 'number' ? ` (${count})` : ''}
            </a>
          )
        })}
      </nav>

      {full && places ? (
        CATEGORIES.map((category) => {
          const items = places
            .filter((place) => place.category === category.slug)
            .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
          return (
            <section key={category.slug} id={category.slug} className="catalog-section">
              <h2>
                {category.label} <span className="catalog-count">{items.length}</span>
              </h2>
              <ul className="catalog-list">
                {items.map((place) => (
                  <li key={place.id}>
                    <Link to={`/place/${place.id}/`}>{place.name}</Link>
                    <span className="catalog-meta">
                      {place.address}
                      {place.openingHours ? ` · ${place.openingHours}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )
        })
      ) : (
        <p className="muted">Загрузка списка мест…</p>
      )}

      <p className="plan-link">
        <Link className="cta" to="/plan">
          Собрать план дня →
        </Link>{' '}
        <Link className="cta cta-secondary" to="/add">
          Добавить место
        </Link>
      </p>
    </div>
  )
}
