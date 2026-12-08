import { BrowserRouter, useRoutes } from 'react-router-dom'
import { routes } from './routes'

function RoutedApp() {
  return useRoutes(routes)
}

function App() {
  return (
    <BrowserRouter>
      <RoutedApp />
    </BrowserRouter>
  )
}

export default App
