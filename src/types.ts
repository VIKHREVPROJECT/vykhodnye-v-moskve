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
}

export interface Category {
  slug: string
  label: string
  emoji: string
  filter: string
  photo: string
  fact: string
}

export interface District {
  slug: string
  label: string
  bbox: [number, number, number, number]
}
