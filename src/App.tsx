import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Header from './components/Header'
import Landing from './pages/Landing'
import PlacesList from './pages/PlacesList'
import Plan from './pages/Plan'

function App() {
  return (
    <BrowserRouter>
      <Header />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/places" element={<PlacesList />} />
        <Route path="/plan" element={<Plan />} />
        <Route path="/app" element={<Navigate to="/places" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
