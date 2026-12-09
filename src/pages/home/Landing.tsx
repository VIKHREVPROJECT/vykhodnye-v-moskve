import { Link } from 'react-router-dom'
import { CATEGORIES } from '../../shared/data'
import Snow from '../../features/snow/Snow'
import ShareBlock from '../../features/sharing/ShareBlock'

export default function Landing() {
  return (
    <div className="landing">
      <header className="landing-hero">
        <Snow />
        <div className="hero-content">
          <span className="hero-badge">Зима в Москве · 2026–2027</span>
          <h1>Выходные в Москве</h1>
          <p className="landing-tagline">
            Сервис, который помогает спланировать выходные: выберите, как хотите
            отдохнуть и в какой части города — а мы подберём места и соберём план дня.
          </p>
          <div className="hero-actions">
            <Link className="cta" to="/plan">
              Собрать план дня →
            </Link>
            <Link className="cta cta-secondary" to="/catalog">
              Все места каталогом
            </Link>
          </div>
        </div>
      </header>

      <section className="landing-section">
        <h2>Зачем это нужно</h2>
        <p>
          Спланировать выходные в большом городе — это поиск событий по разным
          источникам и куча времени. Сервис собирает культурные места Москвы в
          одном месте и составляет из них готовый план.
        </p>
      </section>

      <section className="landing-section">
        <h2>Как это работает</h2>
        <ol className="steps">
          <li><span>1</span> Выберите формат отдыха, район и категорию.</li>
          <li>
            <span>2</span> Сервис подберёт места и соберёт{' '}
            <strong>план дня</strong>: что посмотреть утром, днём и вечером.
          </li>
          <li>
            <span>3</span> Получите маршрут на карте и сохраните план на выходные.
          </li>
        </ol>
      </section>

      <section className="landing-section roadmap">
        <h2>Дорожная карта</h2>
        <p>От списка мест — к плану дня, еде рядом и базе в 10 000 мест.</p>
        <ol className="roadmap-list">
          <li className="roadmap-item done">
            <span className="roadmap-badge">готово</span>
            <div>
              <strong>v1 — Подбор мест</strong>
              <p>Список мест по категории и округу: адрес, сайт, точка на карте.</p>
            </div>
          </li>
          <li className="roadmap-item done">
            <span className="roadmap-badge">готово</span>
            <div>
              <strong>v2 — План дня</strong>
              <p>Утро → день → вечер: сервис сам расставляет места, учитывает бюджет и часы.</p>
            </div>
          </li>
          <li className="roadmap-item done">
            <span className="roadmap-badge">готово</span>
            <div>
              <strong>v3 — Маршрут на карте</strong>
              <p>Точки и маршрут на Яндекс.Картах, время в пути.</p>
            </div>
          </li>
          <li className="roadmap-item next">
            <span className="roadmap-badge">в плане</span>
            <div>
              <strong>v4 — Еда рядом</strong>
              <p>Кафе и рестораны рядом с местами отдыха: где перекусить по пути.</p>
            </div>
          </li>
          <li className="roadmap-item next">
            <span className="roadmap-badge">в плане</span>
            <div>
              <strong>v5 — 10 000 мест</strong>
              <p>Расширение базы: тысячи мест и событий по всей Москве.</p>
            </div>
          </li>
          <li className="roadmap-item future">
            <span className="roadmap-badge">идея</span>
            <div>
              <strong>v6 — Персонализация</strong>
              <p>Погода, сохранение планов и рекомендации под профиль.</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="landing-section">
        <h2>Категории</h2>
        <div className="category-grid">
          {CATEGORIES.map((c) => (
            <div
              key={c.slug}
              className="category-card"
              style={{ backgroundImage: `url('${c.photo}')` }}
            >
              <span className="category-overlay" />
              <div className="category-body">
                <span className="category-title">{c.label}</span>
                <span className="category-fact">{c.fact}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section winter">
        <h2>Зима в Москве</h2>
        <p>
          Афиша зимних мероприятий 2026/2027 — проект мэра Москвы: ледовые шоу,
          катки, фестивали и новогодние маршруты в каждом районе столицы.
        </p>
        <ul className="winter-list">
          <li>
            <strong>Катки:</strong> Парк Горького, ВДНХ, сад «Эрмитаж»,
            Царская набережная.
          </li>
          <li>
            <strong>Фестивали:</strong> «Усадьбы Москвы», «Зарядье»,
            «Путешествие в Рождество», «Снежная фабрика».
          </li>
          <li>
            <strong>Бесплатно:</strong> часть событий — без билета; на портале
            есть карта площадок.
          </li>
        </ul>
        <div className="winter-links">
          <a
            className="cta cta-winter"
            href="https://zima.mos.ru/"
            target="_blank"
            rel="noreferrer"
          >
            Смотреть афишу
          </a>
          <a
            className="cta cta-outline"
            href="https://bilet.mos.ru/katki/"
            target="_blank"
            rel="noreferrer"
          >
            Билеты на катки
          </a>
          <a
            className="cta cta-outline"
            href="https://foto.mos.ru/photo/zima-v-moskve"
            target="_blank"
            rel="noreferrer"
          >
            Фото зимы
          </a>
        </div>
      </section>

      <section className="landing-section game-teaser">
        <h2>Скоро: игра «Исследователь города»</h2>
        <p>
          Короткие квизы о Москве: угадать место по факту, собрать слово, узнать
          «свою» Москву. 1–3 минуты, с телефона, без регистрации — и карточка
          результата для друзей.
        </p>
        <Link className="cta cta-outline" to="/game">
          Заглянуть в раздел →
        </Link>
      </section>

      <section className="landing-section add-place-teaser">
        <div className="add-place-teaser-body">
          <h2>Знаете место, которого нет в каталоге?</h2>
          <p>
            Добавьте музей, парк, театр или площадку для активного отдыха:
            проверим адрес, часы и фото — и опубликуем в «Выходных в Москве».
          </p>
        </div>
        <Link className="cta add-place-teaser-cta" to="/add">
          Добавить место →
        </Link>
      </section>

      <section className="landing-section">
        <h2>Кто делает</h2>
        <p>
          Учебный проект <strong>VIKHREVPROJECT</strong>. Цель — научиться вести
          проект «по-взрослому»: документация, Git, задачи и работающий продукт.
        </p>
      </section>

      <ShareBlock />

      <footer className="landing-footer">
        <p>
          Данные — OpenStreetMap (Overpass API), открытые данные Москвы
          (data.mos.ru) и Wikimedia Commons.
        </p>
        <p>
          <Link to="/catalog">Каталог</Link> ·{' '}
          <Link to="/add">Добавить место</Link> ·{' '}
          <Link to="/privacy">Политика конфиденциальности</Link>
        </p>
        <p>
          Зимняя афиша —{' '}
          <a href="https://zima.mos.ru/" target="_blank" rel="noreferrer">
            zima.mos.ru
          </a>
        </p>
        <a
          className="cta cta-github"
          href="https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve"
          target="_blank"
          rel="noreferrer"
        >
          GitHub репозиторий →
        </a>
      </footer>
    </div>
  )
}
