import type { RouteObject } from 'react-router-dom'
import { Navigate, Outlet } from 'react-router-dom'
import Header from './layout/Header'
import Analytics from '../features/analytics/Analytics'
import Landing from '../pages/home/Landing'
import Plan from '../pages/plan/Plan'
import Privacy from '../pages/privacy/Privacy'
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

// AI-гид: только подбор, карточки мест и приватность. Старые разделы
// перенаправляем на главную, чтобы внешние ссылки не ломались.
export const routes: RouteObject[] = [
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Landing /> },
      { path: '/plan', element: <Plan /> },
      { path: '/privacy', element: <Privacy /> },
      { path: '/place/:id', element: <PlaceDetail /> },
      { path: '/places', element: <Navigate to="/" replace /> },
      { path: '/catalog', element: <Navigate to="/" replace /> },
      { path: '/game/*', element: <Navigate to="/" replace /> },
      { path: '/epochs', element: <Navigate to="/" replace /> },
      { path: '/add', element: <Navigate to="/" replace /> },
      { path: '/suggest', element: <Navigate to="/" replace /> },
      { path: '/feedback', element: <Navigate to="/" replace /> },
      { path: '/report', element: <Navigate to="/" replace /> },
      { path: '/admin/submissions', element: <Navigate to="/" replace /> },
      { path: '/app', element: <Navigate to="/" replace /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]
