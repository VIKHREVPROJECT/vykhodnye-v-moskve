import { useEffect, useRef, useState } from 'react'

// Карты предоставлены сервисом Яндекс.Карты (API Яндекс.Карт).
// Все права на картографические данные принадлежат Яндексу;
// использование выполняется в рамках условий сервиса.
const YANDEX_MAPS_API_KEY = import.meta.env.VITE_YANDEX_MAPS_API_KEY as string | undefined

export interface RoutePoint {
  lat: number
  lon: number
  label: string
}

declare global {
  interface Window {
    ymaps?: any
  }
}

function loadYmaps(): Promise<any> {
  if (!YANDEX_MAPS_API_KEY) {
    return Promise.reject(new Error('Не задан ключ Яндекс.Карт (VITE_YANDEX_MAPS_API_KEY)'))
  }
  if (window.ymaps) {
    return new Promise((resolve) => window.ymaps.ready(() => resolve(window.ymaps)))
  }

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-ymaps-api]')
    if (!existing) {
      const script = document.createElement('script')
      script.src = `https://api-maps.yandex.ru/2.1/?apikey=${YANDEX_MAPS_API_KEY}&lang=ru_RU`
      script.async = true
      script.dataset.ymapsApi = 'true'
      script.onerror = () => reject(new Error('Не удалось загрузить Яндекс.Карты'))
      document.head.appendChild(script)
    }

    const wait = () => {
      if (window.ymaps) {
        window.ymaps.ready(() => resolve(window.ymaps))
      } else {
        setTimeout(wait, 150)
      }
    }
    wait()
  })
}

interface Props {
  start: { lat: number; lon: number }
  points: RoutePoint[]
}

export default function RouteMap({ start, points }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let map: any = null
    let destroyed = false

    loadYmaps()
      .then((ymaps) => {
        if (destroyed || !containerRef.current) return
        const all = [{ lat: start.lat, lon: start.lon, label: 'Старт' }, ...points]

        map = new ymaps.Map(
          containerRef.current,
          {
            center: [start.lat, start.lon],
            zoom: 12,
            controls: ['zoomControl'],
          },
          { suppressMapOpenBlock: true },
        )

        all.forEach((point, index) => {
          map.geoObjects.add(
            new ymaps.Placemark(
              [point.lat, point.lon],
              {
                balloonContent: index === 0 ? 'Старт' : `${index}. ${point.label}`,
              },
              {
                preset: index === 0 ? 'islands#greenIcon' : 'islands#redIcon',
              },
            ),
          )
        })

        if (all.length > 1) {
          const route = new ymaps.multiRouter.MultiRoute(
            {
              referencePoints: all.map((point) => [point.lat, point.lon]),
              params: { routingMode: 'auto' },
            },
            { boundsAutoApply: true },
          )

          // Если сервис маршрутов недоступен (401/сеть) — рисуем пунктир по
          // точкам, чтобы карта не оставалась без линии.
          let fallback: any = null
          const drawFallback = () => {
            if (fallback) return
            fallback = new ymaps.Polyline(
              all.map((point) => [point.lat, point.lon]),
              {},
              { strokeColor: '#d32f2f', strokeWidth: 4, strokeStyle: 'dash' },
            )
            map.geoObjects.add(fallback)
          }
          route.model.events.add('requestfail', drawFallback)
          route.model.events.add('requestsuccess', () => {
            if (fallback) {
              map.geoObjects.remove(fallback)
              fallback = null
            }
          })
          map.geoObjects.add(route)
        }
      })
      .catch(() => setFailed(true))

    return () => {
      destroyed = true
      if (map) map.destroy()
    }
    // Компонент перемонтируется по key при смене точек.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (failed) {
    return (
      <div className="route-map route-map-error">
        Не удалось загрузить Яндекс.Карты. Проверьте API-ключ и доступ к api-maps.yandex.ru.
      </div>
    )
  }

  return <div ref={containerRef} className="route-map" />
}
