import type {
  Category,
  District,
  OverpassElement,
  OverpassResponse,
  Place,
} from '../../shared/types'

// Основное зеркало в РФ + резервный публичный эндпоинт.
const ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass-api.de/api/interpreter',
]

function buildQuery(category: Category, district: District): string {
  const [south, west, north, east] = district.bbox
  const area = `${south},${west},${north},${east}`
  const f = category.filter
  return `[out:json][timeout:25];(node${f}(${area});way${f}(${area});relation${f}(${area}););out center 100;`
}

async function query(endpoint: string, q: string): Promise<OverpassResponse> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'data=' + encodeURIComponent(q),
  })
  if (!response.ok) {
    throw new Error(`Сервис данных ответил ошибкой ${response.status}`)
  }
  return (await response.json()) as OverpassResponse
}

function toPlace(el: OverpassElement, categoryLabel: string): Place {
  const t = el.tags ?? {}
  const street = t['addr:street']
  const house = t['addr:housenumber']
  const address = street ? `${street}${house ? ', ' + house : ''}` : ''
  return {
    id: `${el.type}/${el.id}`,
    name: t.name ?? 'Без названия',
    category: categoryLabel,
    address: address || 'Адрес не указан',
    lat: el.lat ?? el.center?.lat,
    lon: el.lon ?? el.center?.lon,
    website: t.website ?? t['contact:website'],
  }
}

export async function fetchPlaces(
  category: Category,
  district: District,
): Promise<Place[]> {
  const q = buildQuery(category, district)
  let lastError: unknown = null

  for (const endpoint of ENDPOINTS) {
    try {
      const data = await query(endpoint, q)
      return data.elements
        .filter((el) => el.tags?.name)
        .map((el) => toPlace(el, category.label))
        .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    } catch (error) {
      lastError = error
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Не удалось получить данные')
}
