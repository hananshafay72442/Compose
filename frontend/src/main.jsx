import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/globals.css'
import App from './app/App.jsx'
import { loadAnalytics, preferenceKey, readPreferences } from './features/privacy/preferences'
import { installPreloadRecovery } from './app/preloadRecovery'
import { installInputModality } from './app/inputModality'
import { syncMobileThemeColor } from './components/appearance'

syncMobileThemeColor()
loadAnalytics()
window.addEventListener('storage', event => {
  if (event.key === preferenceKey || event.key === null) {
    if (!readPreferences()?.analytics && document.getElementById('compose-analytics')) location.reload()
  }
})
installPreloadRecovery()
installInputModality()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

