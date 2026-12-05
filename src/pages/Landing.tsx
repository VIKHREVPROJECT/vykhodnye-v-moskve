import { Link } from 'react-router-dom'
import { CATEGORIES } from '../data'

export default function Landing() {
  return (
    <div className="landing">
      <header className="landing-hero">
        <h1>Выходные в Москве</h1>
        <p className="landing-tagline">
          Сервис, который помогает спланировать выходные: выберите, как хотите
          отдохнуть и в какой части города — а мы подберём культурные места.
        </p>
        <Link className="cta" to="/app">
          Подобрать места →
        </Link>
      </header>

      <section className="landing-section">
        <h2>Зачем это нужно</h2>
        <p>
          Спланировать выходные в большом городе — это поиск событий по разным
          источникам и куча времени. Сервис собирает культурные места Москвы в
          одном месте: музеи, галереи, театры и кинотеатры.
        </p>
      </section>

      <section className="landing-section">
        <h2>Как это работает</h2>
        <ol className="steps">
          <li><span>1</span> Выберите категорию — музеи, галереи, театры или кино.</li>
          <li><span>2</span> Укажите часть Москвы — округ, где планируете отдых.</li>
          <li><span>3</span> Получите список мест с адресом, сайтом и картой.</li>
        </ol>
      </section>

      <section className="landing-section">
        <h2>Категории</h2>
        <div className="category-grid">
          {CATEGORIES.map((c) => (
            <div key={c.slug} className="category-card">
              <span className="category-emoji">{c.emoji}</span>
              <span>{c.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <h2>Кто делает</h2>
        <p>
          Учебный проект <strong>VIKHREVPROJECT</strong>. Цель — научиться вести
          проект «по-взрослому»: документация, Git, задачи и работающий продукт.
        </p>
      </section>

      <footer className="landing-footer">
        <p>Данные — OpenStreetMap (Overpass API), бесплатно и без ключа.</p>
        <p>Репозиторий: github.com/VIKHREVPROJECT/vykhodnye-v-moskve</p>
        <Link className="cta cta-secondary" to="/app">
          Перейти к подбору →
        </Link>
      </footer>
    </div>
  )
}
