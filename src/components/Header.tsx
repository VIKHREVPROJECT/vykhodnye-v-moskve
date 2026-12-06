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
            to="/app"
            className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
          >
            Подобрать места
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
