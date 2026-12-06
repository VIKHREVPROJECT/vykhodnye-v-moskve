const ENDPOINT = 'https://nominatim.openstreetmap.org/search'

export function createNominatim(http) {
  async function geocode(query) {
    const url = `${ENDPOINT}?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`
    const data = await http.fetchJson(url)
    if (!Array.isArray(data) || data.length === 0) return null
    const first = data[0]
    const lat = Number(first.lat)
    const lon = Number(first.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
    return { lat, lon, displayName: first.display_name ?? null }
  }

  return { geocode }
}
