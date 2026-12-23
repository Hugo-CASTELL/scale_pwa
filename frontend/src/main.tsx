import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
// Starts the food log and weights sync: it listens for sign-in, changes, going online.
import './lib/sync'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
