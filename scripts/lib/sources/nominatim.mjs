const ENDPOINT = 'https://nominatim.openstreetmap.org/search'

export function createNominatim(http, endpoint = ENDPOINT) {
  async function geocode(query) {
    const url = new URL(endpoint)
    url.searchParams.set('format', 'jsonv2')
    url.searchParams.set('limit', '1')
    url.searchParams.set('q', query)
    const data = await http.fetchJson(url.href)
    if (!Array.isArray(data) || data.length === 0) return null
    const first = data[0]
    const lat = Number(first.lat)
    const lon = Number(first.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
    return { lat, lon, displayName: first.display_name ?? null }
  }

  return { geocode }
}
