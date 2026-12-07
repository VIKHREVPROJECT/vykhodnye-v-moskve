import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Header from './components/Header'
import Analytics from './components/Analytics'
import Landing from './pages/Landing'
import PlacesList from './pages/PlacesList'
import Plan from './pages/Plan'
import Feedback from './pages/Feedback'
import Report from './pages/Report'
import Privacy from './pages/Privacy'

function App() {
  return (
    <BrowserRouter>
      <Header />
      <Analytics />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/places" element={<PlacesList />} />
        <Route path="/plan" element={<Plan />} />
        <Route path="/feedback" element={<Feedback />} />
        <Route path="/report" element={<Report />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/app" element={<Navigate to="/places" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
