import { useEffect } from 'react'
import { Link } from 'react-router-dom'

export default function NotFound() {
  useEffect(() => {
    document.title = 'Страница не найдена | Выходные в Москве'
  }, [])

  return (
    <div className="app">
      <Link className="back-link" to="/">
        ← На главную
      </Link>

      <header className="header">
        <h1>Страница не найдена</h1>
        <p>
          Такой страницы нет или ссылка устарела. Возможно, место переехало —
          начните с каталога.
        </p>
      </header>

      <p className="plan-link">
        <Link className="cta" to="/catalog">
          Открыть каталог мест →
        </Link>
      </p>
    </div>
  )
}
