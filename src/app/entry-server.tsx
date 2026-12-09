import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { RouterProvider, createMemoryRouter } from 'react-router-dom'
import { routes } from './routes'
import { setServerPlaces } from '../features/places/usePlaces'
import type { Place } from '../shared/types'

// Рендер одной страницы для prerender.
// places — данные, которые попадут в SSR и затем в window.__PLACES__.
export function render(url: string, places: Place[] | null, full: boolean): string {
  setServerPlaces(places, full)
  const router = createMemoryRouter(routes, { initialEntries: [url] })
  return renderToString(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  )
}
