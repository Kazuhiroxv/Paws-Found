/**
 * Installable app (V2 Phase 4A): registers public/sw.js.
 *
 * Production builds only. In development Vite serves modules that change on
 * every save, and a service worker caching them would serve stale code.
 * Registration failing (an old browser, a private window) changes nothing:
 * the site works exactly as a normal website.
 */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const base = import.meta.env.BASE_URL
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {})
  })
}
