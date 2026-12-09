import { useEffect, useState } from 'react'
import type { Place } from '../../shared/types'

interface PlacesState {
  list: Place[] | null
  // true — загружен весь список; false — только начальные данные (или ничего)
  full: boolean
}

// Данные, которые подкладывает prerender при SSR (scripts/prerender.mjs).
let serverState: PlacesState = { list: null, full: false }

export function setServerPlaces(list: Place[] | null, full = false) {
  serverState = { list, full }
}

function readSeed(): PlacesState {
  if (typeof window !== 'undefined') {
    const seed = window as unknown as {
      __PLACES__?: Place[]
      __PLACES_FULL__?: boolean
    }
    if (seed.__PLACES__ !== undefined) {
      return { list: seed.__PLACES__ ?? null, full: Boolean(seed.__PLACES_FULL__) }
    }
  }
  return serverState
}

// Места: сначала отдаём данные из SSR (чтобы гидратация совпала с разметкой),
// затем догружаем полный список /places.json, если пришла только часть.
export function usePlaces() {
  const [state, setState] = useState<PlacesState>(readSeed)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (state.full) return undefined
    let cancelled = false

    fetch('/places.json')
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json()
      })
      .then((data: Place[]) => {
        if (!cancelled) setState({ list: data, full: true })
      })
      .catch((err) => {
        if (!cancelled) setError(String(err))
      })

    return () => {
      cancelled = true
    }
  }, [state.full])

  return { places: state.list, full: state.full, error }
}
