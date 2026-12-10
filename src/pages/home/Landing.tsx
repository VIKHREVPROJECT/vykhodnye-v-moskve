import { useEffect } from 'react'
import { Link } from 'react-router-dom'

export default function Landing() {
  useEffect(() => {
    document.title = 'AI-гид по Москве — куда сходить и что посмотреть | Выходные в Москве'
  }, [])

  return (
    <div className="landing ai-landing">
      <header className="landing-hero">
        <div className="hero-content">
          <span className="hero-badge">AI-гид · Москва · 632 места</span>
          <h1>Куда сходить в Москве?</h1>
          <p className="landing-tagline">
            Опишите, с кем идёте, сколько готовы потратить и что любите — гид
            подберёт места, объяснит выбор и соберёт маршрут на день.
          </p>
          <div className="hero-actions">
            <Link className="cta" to="/plan">
              Подобрать места →
            </Link>
            <a className="cta cta-secondary" href="#how">
              Как это работает
            </a>
          </div>
        </div>
      </header>

      <section className="landing-section" id="how">
        <h2>Как работает гид</h2>
        <ol className="steps">
          <li>
            <span>1</span> Расскажите о дне: компания, бюджет, район, интересы и
            время.
          </li>
          <li>
            <span>2</span> Гид отбирает места из базы, объясняет, почему они
            подходят, и собирает маршрут.
          </li>
          <li>
            <span>3</span> Замените место, обновите маршрут и откройте карточку —
            с адресом, часами и картой.
          </li>
        </ol>
      </section>

      <section className="landing-section">
        <h2>Что учитывает</h2>
        <ul className="ai-factors">
          <li>с кем идёте и возраст детей</li>
          <li>бюджет на день</li>
          <li>интересы: музеи, театры, парки, активный отдых</li>
          <li>район старта и время в пути</li>
          <li>общественный транспорт или машина</li>
          <li>места, где вы уже были</li>
        </ul>
      </section>

      <section className="landing-section ai-cta">
        <h2>Соберём день под вас</h2>
        <p>
          Без регистрации и оплаты: база мест, маршрут и карта — в одном
          сценарии.
        </p>
        <Link className="cta" to="/plan">
          Открыть AI-гид →
        </Link>
      </section>

      <footer className="landing-footer">
        <p>
          Данные — OpenStreetMap (Overpass API), открытые данные Москвы
          (data.mos.ru), Wikimedia Commons и{' '}
          <a href="https://um.mos.ru/" target="_blank" rel="noreferrer">
            «Узнай Москву»
          </a>{' '}
          (CC BY 3.0).
        </p>
        <p>
          <Link to="/privacy">Политика конфиденциальности</Link> ·{' '}
          <a
            href="https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </p>
      </footer>
    </div>
  )
}
