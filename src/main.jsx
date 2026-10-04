import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import * as Sentry from '@sentry/react'
import './styles/index.css'
import App from './App.jsx'
import { applyTheme, getStoredTheme } from './lib/themes'
import { startPrefetch } from './lib/prefetch'
import { translate, getStoredLang } from './lib/i18n'

// The inline script in index.html already set data-theme before first paint;
// this validates the stored value and syncs the browser theme-color meta.
applyTheme(getStoredTheme(), { persist: false })

// Landing on Home while signed in: start the data it needs now, in parallel with
// the "who am I?" and cart requests, instead of after them.
try {
  if (window.location.pathname === '/' && localStorage.getItem('sne_token')) {
    ['/categories', '/products?pageSize=1000', '/products/popular-list?limit=5', '/cart'].forEach(startPrefetch);
  }
} catch {
  // storage unavailable: no prefetch, everything still loads normally
}

// No-ops entirely if VITE_SENTRY_DSN isn't set (unset locally is fine).
if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.MODE,
  })
}

// This app had no error boundary at all before — a render error anywhere
// took down the entire page to a blank white screen with no recovery path.
// Sentry's also reports the error, so this doubles as the "no crash
// reporting" and "no error boundary" fixes in one place.
function ErrorFallback() {
  // Rendered by the boundary, which sits outside LangProvider, so it reads the
  // stored language directly instead of using the hook.
  const t = (text) => translate(getStoredLang(), text)
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-8 max-w-sm text-center">
        <h1 className="text-lg font-bold text-slate-900 mb-2">{t('Something went wrong')}</h1>
        <p className="text-sm text-slate-500 mb-4">{t('Please refresh the page. If this keeps happening, contact support.')}</p>
        <button
          onClick={() => window.location.reload()}
          className="px-4 py-2 rounded-md bg-primary text-white text-sm font-semibold"
        >
          {t('Refresh')}
        </button>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={<ErrorFallback />}>
      <App />
    </Sentry.ErrorBoundary>
  </StrictMode>,
)

// Registered only in production — in dev this would cache Vite's own dev
// assets and serve stale modules back on reload (issue #118: no
// manifest/service worker despite a mobile-heavy audience).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.error('Service worker registration failed:', err)
    })
  })
}
