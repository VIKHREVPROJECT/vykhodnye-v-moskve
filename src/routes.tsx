import type { RouteObject } from 'react-router-dom'
import { Navigate, Outlet } from 'react-router-dom'
import Header from './components/Header'
import Analytics from './components/Analytics'
import Landing from './pages/Landing'
import PlacesList from './pages/PlacesList'
import Plan from './pages/Plan'
import Feedback from './pages/Feedback'
import Report from './pages/Report'
import Privacy from './pages/Privacy'
import Catalog from './pages/Catalog'
import Game from './pages/Game'
import Suggest from './pages/Suggest'
import AdminSubmissions from './pages/AdminSubmissions'
import NotFound from './pages/NotFound'
import PlaceDetail from './pages/PlaceDetail'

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
      { path: '/suggest', element: <Suggest /> },
      { path: '/admin/submissions', element: <AdminSubmissions /> },
      { path: '/place/:id', element: <PlaceDetail /> },
      { path: '/app', element: <Navigate to="/places" replace /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]
