import { useEffect, useState } from 'react'

const SHARE_TEXT =
  'Сервис «Выходные в Москве» — соберёт план дня из мест, еды и маршрута за пару минут. Попробуй!'

export default function ShareBlock() {
  const [copied, setCopied] = useState(false)

  // На сервере (prerender) window нет — берём прод-домен, чтобы разметка
  // совпала при гидратации; после монтирования подставляем фактический origin.
  const [siteUrl, setSiteUrl] = useState('https://weekendmos.ru')
  useEffect(() => {
    setSiteUrl(window.location.origin)
  }, [])
  const encodedUrl = encodeURIComponent(siteUrl)
  const encodedText = encodeURIComponent(SHARE_TEXT)

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(siteUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // clipboard недоступен — ничего страшного
    }
  }

  return (
    <section className="landing-section share">
      <h2>Поделиться с друзьями</h2>
      <p>
        Помогите сервису — отправьте ссылку знакомым и однокурсникам. На старте
        это лучшая «реклама».
      </p>
      <div className="share-links">
        <button type="button" className="cta cta-outline" onClick={copyLink}>
          {copied ? 'Скопировано ✓' : 'Скопировать ссылку'}
        </button>
        <a
          className="cta cta-outline"
          href={`https://vk.com/share.php?url=${encodedUrl}&title=${encodedText}`}
          target="_blank"
          rel="noreferrer"
        >
          ВКонтакте
        </a>
        <a
          className="cta cta-outline"
          href={`https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`}
          target="_blank"
          rel="noreferrer"
        >
          Telegram
        </a>
        <a
          className="cta cta-outline"
          href={`https://wa.me/?text=${encodedText}%20${encodedUrl}`}
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp
        </a>
      </div>
    </section>
  )
}
