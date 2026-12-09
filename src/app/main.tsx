import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import App from './App'
import '../styles/index.css'

const container = document.getElementById('root')!

// Если страница пришла из prerender (scripts/prerender.mjs) — гидратируем её,
// иначе рендерим SPA с нуля.
const app = (
  <StrictMode>
    <App />
  </StrictMode>
)

if (container.hasChildNodes()) {
  hydrateRoot(container, app)
} else {
  createRoot(container).render(app)
}
