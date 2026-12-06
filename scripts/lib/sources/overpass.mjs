const ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
]

const CATEGORY_FILTERS = {
  museum: '["tourism"="museum"]',
  gallery: '["tourism"="gallery"]',
  theatre: '["amenity"="theatre"]',
  cinema: '["amenity"="cinema"]',
  park: '["leisure"="park"]',
  active: '["leisure"="sports_centre"]',
}

export function createOverpass(http) {
  async function around({ lat, lon, category, radius = 250 }) {
    const filter = CATEGORY_FILTERS[category]
    if (!filter) return null

    const query = `[out:json][timeout:25];nwr${filter}(around:${radius},${lat},${lon});out tags center 6;`
    const body = `data=${encodeURIComponent(query)}`
    let lastError = null

    for (const endpoint of ENDPOINTS) {
      try {
        const data = await http.fetchJson(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body,
        })
        return pickBest(data?.elements ?? [], lat, lon)
      } catch (error) {
        lastError = error
      }
    }

    throw lastError ?? new Error('Overpass недоступен')
  }

  return { around }
}

function coordinateOf(element) {
  const lat = element.lat ?? element.center?.lat
  const lon = element.lon ?? element.center?.lon
  if (lat === undefined || lon === undefined) return null
  return { lat, lon }
}

function pickBest(elements, lat, lon) {
  const candidates = elements
    .filter((element) => element.tags?.name)
    .map((element) => ({ element, coordinate: coordinateOf(element) }))
    .filter((item) => item.coordinate !== null)

  if (candidates.length === 0) return null

  const withHours = candidates.filter((item) => item.element.tags?.opening_hours)
  const pool = withHours.length > 0 ? withHours : candidates

  let best = pool[0]
  let bestDistance =
    (best.coordinate.lat - lat) ** 2 + (best.coordinate.lon - lon) ** 2

  for (const item of pool.slice(1)) {
    const distance =
      (item.coordinate.lat - lat) ** 2 + (item.coordinate.lon - lon) ** 2
    if (distance < bestDistance) {
      best = item
      bestDistance = distance
    }
  }

  return best.element
}
