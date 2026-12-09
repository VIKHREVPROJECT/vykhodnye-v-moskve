import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import data from '../../features/epochs/epochs.json'

export default function Epochs() {
  useEffect(() => {
    document.title = 'Эпохи Москвы — от древности до XXI века | Выходные в Москве'
  }, [])

  return (
    <div className="app epochs-page">
      <Link className="back-link" to="/game">
        ← К игре
      </Link>

      <header className="header">
        <h1>Эпохи Москвы</h1>
        <p>
          Семь периодов истории города: от первого упоминания в летописи до
          современного мегаполиса. Кратко — что происходило и что осталось.
        </p>
      </header>

      <div className="epoch-timeline">
        {data.epochs.map((epoch) => (
          <section key={epoch.id} className="epoch-card" id={epoch.id}>
            <span className="epoch-years">{epoch.years}</span>
            <h2>{epoch.title}</h2>
            <p>{epoch.summary}</p>
            <ul className="epoch-facts">
              {epoch.facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="game-actions">
        <Link className="cta" to="/game/epochs">
          Квиз «Эпохи Москвы» →
        </Link>
        <Link className="cta cta-secondary" to="/game/word">
          Собери слово
        </Link>
      </div>

      <p className="epoch-source">
        Периодизация — по проекту «Узнай Москву»:{' '}
        <a href={data.source} target="_blank" rel="noreferrer">
          um.mos.ru/periods
        </a>
        . Тексты — краткие пересказы, факты проверены по открытым источникам.
      </p>
    </div>
  )
}
