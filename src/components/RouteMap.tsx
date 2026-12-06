import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export interface RoutePoint {
  lat: number
  lon: number
  label: string
}

interface Props {
  start: { lat: number; lon: number }
  points: RoutePoint[]
}

export default function RouteMap({ start, points }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = ref.current
    if (!container) return

    const map = L.map(container, { scrollWheelZoom: false }).setView(
      [start.lat, start.lon],
      12,
    )

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19,
    }).addTo(map)

    const startIcon = L.divIcon({
      className: 'route-marker route-marker-start',
      html: '<span>С</span>',
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    })
    L.marker([start.lat, start.lon], { icon: startIcon })
      .addTo(map)
      .bindPopup('Старт')

    const coords: [number, number][] = [[start.lat, start.lon]]

    points.forEach((point, index) => {
      const icon = L.divIcon({
        className: 'route-marker',
        html: `<span>${index + 1}</span>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      })
      L.marker([point.lat, point.lon], { icon })
        .addTo(map)
        .bindPopup(`${index + 1}. ${point.label}`)
      coords.push([point.lat, point.lon])
    })

    if (coords.length > 1) {
      L.polyline(coords, { color: '#d32f2f', weight: 4, opacity: 0.7 }).addTo(map)
      map.fitBounds(coords, { padding: [30, 30] })
    }

    return () => {
      map.remove()
    }
    // Компонент перемонтируется по key при смене точек.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <div ref={ref} className="route-map" />
}
