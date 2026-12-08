import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'

const links = [
  { to: '/', label: 'Главная', end: true },
  { to: '/places', label: 'Список мест' },
  { to: '/catalog', label: 'Каталог' },
  { to: '/game', label: 'Игра' },
  { to: '/plan', label: 'Подбор' },
  { to: '/feedback', label: 'Отзыв' },
]

export default function Header() {
  const [hidden, setHidden] = useState(false)
  const [open, setOpen] = useState(false)
  const location = useLocation()

  // Прячем хедер при прокрутке вниз, показываем при прокрутке вверх
  useEffect(() => {
    let lastY = window.scrollY
    let ticking = false

    const onScroll = () => {
      if (ticking) return
      ticking = true
      window.requestAnimationFrame(() => {
        const y = window.scrollY
        const delta = y - lastY
        if (Math.abs(delta) > 6) {
          setHidden(delta > 0 && y > 80)
          lastY = y
        }
        ticking = false
      })
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Закрываем мобильное меню при смене страницы
  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  return (
    <header
      className={`site-header${hidden ? ' site-header--hidden' : ''}${open ? ' site-header--open' : ''}`}
    >
      <div className="site-header-inner">
        <NavLink to="/" className="brand" onClick={() => setOpen(false)}>
          ❄️ Выходные в Москве
        </NavLink>

        <button
          type="button"
          className="nav-toggle"
          aria-label="Меню"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <span />
          <span />
          <span />
        </button>

        <nav className={`site-nav${open ? ' site-nav--open' : ''}`}>
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
              onClick={() => setOpen(false)}
            >
              {link.label}
            </NavLink>
          ))}
          <a
            className="nav-link nav-link-gh"
            href="https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve"
            target="_blank"
            rel="noreferrer"
            onClick={() => setOpen(false)}
          >
            GitHub
          </a>
        </nav>
      </div>
    </header>
  )
}
