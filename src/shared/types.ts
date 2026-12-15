export interface OverpassElement {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

export interface OverpassResponse {
  elements: OverpassElement[]
}

export interface Place {
  id: string
  name: string
  category: string
  address: string
  lat?: number
  lon?: number
  website?: string
  photo?: string
  photos?: string[]
  description?: string
  price?: number
  durationMin?: number
  minAge?: number
  kidsFriendly?: boolean
  indoor?: boolean
  openingHours?: string
  source?: string
  sourceUrl?: string
  license?: string
  photoCredit?: string
  coordinatesSource?: 'OpenStreetMap'
  umSlug?: string
  eventStart?: string
  eventEnd?: string
}

export interface Category {
  slug: string
  label: string
  filter: string
  photo: string
  fact: string
}

export interface District {
  slug: string
  label: string
  bbox: [number, number, number, number]
}
