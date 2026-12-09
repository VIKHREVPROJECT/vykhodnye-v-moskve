import type { RouteObject } from 'react-router-dom'
import { Navigate, Outlet } from 'react-router-dom'
import Header from './layout/Header'
import Analytics from '../features/analytics/Analytics'
import Landing from '../pages/home/Landing'
import PlacesList from '../pages/places/PlacesList'
import Plan from '../pages/plan/Plan'
import Feedback from '../pages/feedback/Feedback'
import Report from '../pages/report/Report'
import Privacy from '../pages/privacy/Privacy'
import Catalog from '../pages/catalog/Catalog'
import Game from '../pages/game/Game'
import WordGame from '../pages/game/WordGame'
import GameRating from '../pages/game/GameRating'
import EpochsGame from '../pages/game/EpochsGame'
import Epochs from '../pages/epochs/Epochs'
import AddPlace from '../pages/suggest/AddPlace'
import AdminSubmissions from '../pages/admin/AdminSubmissions'
import NotFound from '../pages/not-found/NotFound'
import PlaceDetail from '../pages/place/PlaceDetail'

function Layout() {
  return (
    <>
      <Header />
      <Analytics />
      <Outlet />
    </>
  )
}

// Один список маршрутов для клиента (BrowserRouter) и для prerender (SSR).
export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Landing /> },
      { path: '/places', element: <PlacesList /> },
      { path: '/plan', element: <Plan /> },
      { path: '/feedback', element: <Feedback /> },
      { path: '/report', element: <Report /> },
      { path: '/privacy', element: <Privacy /> },
      { path: '/catalog', element: <Catalog /> },
      { path: '/game', element: <Game /> },
      { path: '/game/word', element: <WordGame /> },
      { path: '/game/rating', element: <GameRating /> },
      { path: '/game/epochs', element: <EpochsGame /> },
      { path: '/epochs', element: <Epochs /> },
      { path: '/add', element: <AddPlace /> },
      { path: '/suggest', element: <Navigate to="/add" replace /> },
      { path: '/admin/submissions', element: <AdminSubmissions /> },
      { path: '/place/:id', element: <PlaceDetail /> },
      { path: '/app', element: <Navigate to="/places" replace /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]
