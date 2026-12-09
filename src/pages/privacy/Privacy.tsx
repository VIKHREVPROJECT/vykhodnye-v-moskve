import { Link } from 'react-router-dom'

export default function Privacy() {
  return (
    <div className="app">
      <Link className="back-link" to="/">← На главную</Link>

      <header className="header">
        <h1>Политика конфиденциальности</h1>
        <p>Как сервис «Выходные в Москве» обращается с данными.</p>
      </header>

      <div className="algo">
        <h3>Какие данные собираем</h3>
        <p>
          В форме обратной связи: возраст, сведения об использовании похожих
          сервисов, оценку полезности, пожелания и контакт — только если вы сами
          его указали.
        </p>

        <h3>Зачем</h3>
        <p>
          Чтобы улучшать сервис и, при вашем согласии, связаться по вопросам
          участия в развитии проекта.
        </p>

        <h3>Где храним</h3>
        <p>
          На сервере сервиса. Данные не передаются третьим лицам и не
          публикуются.
        </p>

        <h3>Ваши права</h3>
        <p>
          Вы можете запросить удаление своих данных — напишите владельцу проекта
          (контакты на GitHub).
        </p>

        <h3>Контакты</h3>
        <p>
          VIKHREVPROJECT ·{' '}
          <a
            href="https://github.com/VIKHREVPROJECT/vykhodnye-v-moskve"
            target="_blank"
            rel="noreferrer"
          >
            GitHub репозиторий
          </a>
        </p>
      </div>
    </div>
  )
}
