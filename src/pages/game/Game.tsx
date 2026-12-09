import { useEffect } from 'react'
import { Link } from 'react-router-dom'

const MODES = [
  {
    title: '«Собери слово»',
    text: 'Из перемешанных букв — имя улицы или места: Тверская, Арбат, Зарядье. Подсказка — факт из базы.',
  },
  {
    title: '«Эпохи Москвы»',
    text: 'Событие или здание — определите, к какой эпохе оно относится: от XII века до наших дней.',
  },
  {
    title: '«В какой Москве ты родился»',
    text: '5–7 вопросов о районе, доме и дворе — результат «моя Москва» и карточка для шеринга.',
  },
  {
    title: '«Тур по великим людям»',
    text: 'Где жил, работал или гулял человек — угадать место по подсказкам.',
  },
  {
    title: '«Литературный квиз»',
    text: 'Цитата из книги — угадать дом, улицу или место, о котором идёт речь.',
  },
  {
    title: '«Необычные места»',
    text: 'Кино на крыше, двор-колодец, сталинка с историей — угадать и открыть место на карте.',
  },
]

export default function Game() {
  useEffect(() => {
    document.title = 'Игра «Исследователь города» — скоро | Выходные в Москве'
  }, [])

  return (
    <div className="app game-page">
      <Link className="back-link" to="/">
        ← На главную
      </Link>

      <header className="game-hero">
        <span className="game-badge">Первый режим уже доступен</span>
        <h1>Исследователь города</h1>
        <p className="game-lead">
          «Собери слово» уже играется: 12 слов за 2–3 минуты, очки, серии и
          уровни. Остальные режимы и рейтинг — в разработке.
        </p>
      </header>

      <div className="game-actions game-actions--hero">
        <Link className="cta" to="/game/word">
          Играть в «Собери слово» →
        </Link>
        <Link className="cta cta-secondary" to="/game/epochs">
          Эпохи Москвы
        </Link>
        <Link className="cta cta-secondary" to="/game/rating">
          Рейтинг
        </Link>
        <Link className="cta cta-secondary" to="/plan">
          Пока собрать план дня
        </Link>
      </div>

      <section className="landing-section">
        <h2>Что будет в игре</h2>
        <ul className="game-modes">
          {MODES.map((mode) => (
            <li key={mode.title}>
              <strong>{mode.title}</strong>
              <span>{mode.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing-section">
        <h2>Как идёт разработка</h2>
        <ol className="game-steps">
          <li className="done">
            <span>1</span> Концепция и режимы — готово
          </li>
          <li className="done">
            <span>2</span> Страница-анонс и план — готово
          </li>
          <li>
            <span>3</span> Вопросы и движок квиза — в работе
          </li>
          <li className="done">
            <span>4</span> Карточка результата и шеринг — готово
          </li>
          <li>
            <span>5</span> Рейтинг и бейджи — после пилота
          </li>
        </ol>
      </section>

      <p className="game-note">
        Хотите помочь с вопросами, фактами или тестами?{' '}
        <Link to="/feedback">Напишите в отзыве</Link> — это сильно ускорит запуск.
      </p>

      <div className="place-actions">
        <Link className="cta" to="/plan">
          Пока — собрать план дня →
        </Link>
        <Link className="cta cta-secondary" to="/catalog">
          Все места каталогом
        </Link>
      </div>
    </div>
  )
}
