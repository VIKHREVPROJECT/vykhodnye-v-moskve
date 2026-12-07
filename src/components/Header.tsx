import { NavLink } from 'react-router-dom'

export default function Header() {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <NavLink to="/" className="brand">
          ❄️ Выходные в Москве
        </NavLink>
        <nav className="site-nav">
          <NavLink
            to="/"
            end
            className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
          >
            Главная
          </NavLink>
          <NavLink
            to="/places"
            className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
          >
            Список мест
          </NavLink>
          <NavLink
            to="/plan"
            className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
          >
            Подбор
          </NavLink>
          <NavLink
            to="/feedback"
            className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
          >
            Отзыв
          </NavLink>
          <a
            className="nav-link nav-link-gh"
            href="https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </nav>
      </div>
    </header>
  )
}
