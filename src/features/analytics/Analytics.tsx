import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

// Яндекс.Метрика. Включается, если задан VITE_YANDEX_METRICA_ID.
export default function Analytics() {
  const location = useLocation()

  useEffect(() => {
    const id = import.meta.env.VITE_YANDEX_METRICA_ID
    if (!id) return

    const w = window as any
    if (!w.ym) {
      w.ym = function (...args: unknown[]) {
        ;(w.ym.a = w.ym.a || []).push(args)
      }
      w.ym.l = Date.now()

      const script = document.createElement('script')
      script.async = true
      script.src = `https://mc.yandex.ru/metrika/tag.js?id=${id}`
      document.head.appendChild(script)

      w.ym(Number(id), 'init', {
        ssr: true,
        clickmap: true,
        trackLinks: true,
        accurateTrackBounce: true,
      })
    }
  }, [])

  // SPA: отправляем «хит» при смене маршрута
  useEffect(() => {
    const id = import.meta.env.VITE_YANDEX_METRICA_ID
    if (!id) return
    const w = window as any
    if (w.ym) {
      w.ym(Number(id), 'hit', window.location.href, { title: document.title })
    }
  }, [location.pathname])

  return null
}
