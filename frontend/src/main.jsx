import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/globals.css'
import App from './app/App.jsx'
import { loadAnalytics, preferenceKey, readPreferences } from './features/privacy/preferences'
import { installPreloadRecovery } from './app/preloadRecovery'
import { installInputModality } from './app/inputModality'
import { syncMobileThemeColor } from './components/appearance'

syncMobileThemeColor()
// Keep optional third-party analytics off the startup animation's critical path.
function startAnalytics() {
  if ('requestIdleCallback' in window) window.requestIdleCallback(() => loadAnalytics(), { timeout: 2000 })
  else window.setTimeout(() => loadAnalytics(), 0)
}
if (document.documentElement.hasAttribute('data-compose-starting')) {
  window.addEventListener('compose:startup-finished', startAnalytics, { once: true })
} else startAnalytics()
window.addEventListener('storage', event => {
  if (event.key === preferenceKey || event.key === null) {
    if (!readPreferences()?.analytics && document.getElementById('compose-analytics')) location.reload()
  }
})
installPreloadRecovery()
installInputModality()

// Offline fallback is independent of the optional notification permission.
if (import.meta.env.PROD && window.isSecureContext && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/notifications-sw.js', { scope: '/', updateViaCache: 'none' })
    .catch(() => { /* Browsers may disable service workers or local storage. */ })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

