import { useEffect } from 'react'

// Яндекс.Метрика. Включается, если задан VITE_YANDEX_METRICA_ID.
export default function Analytics() {
  useEffect(() => {
    const id = import.meta.env.VITE_YANDEX_METRICA_ID
    if (!id) return

    const w = window as any
    w.ym =
      w.ym ||
      function (...args: unknown[]) {
        ;(w.ym.a = w.ym.a || []).push(args)
      }
    w.ym.l = Date.now()

    const script = document.createElement('script')
    script.async = true
    script.src = `https://mc.yandex.ru/metrika/tag.js?id=${id}`
    document.head.appendChild(script)

    w.ym(Number(id), 'init', {
      clickmap: true,
      trackLinks: true,
      accurateTrackBounce: true,
    })
  }, [])

  return null
}
