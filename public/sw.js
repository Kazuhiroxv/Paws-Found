/*
 * Paws&Found service worker (V2 Phase 4A): installable, and honest offline.
 *
 *   /api/...          never touched: always the network, never cached. Report
 *                     data, photographs and sign-ins are not stored on the
 *                     device, and nothing offline pretends to have been sent.
 *   page loads        network first; offline, the app shell from the last
 *                     visit (the app then says it is offline), or offline.html
 *   /assets/...       Vite's hashed build files: cache first (they never change)
 *   other own files   icons, manifest, images: cache first, filled on use
 *
 * The site may live at / or /pawsandfound/ (vite.config.js `base`), so every
 * path is taken from the service worker's own scope.
 *
 * Bump VERSION to drop old caches after a change to this file.
 */
const VERSION = 'v1'
const SHELL = `paws-shell-${VERSION}`
const FILES = `paws-files-${VERSION}`
const BASE = new URL(self.registration.scope).pathname

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL)
      .then((cache) => cache.addAll([BASE, `${BASE}offline.html`, `${BASE}manifest.webmanifest`,
        `${BASE}icons/icon-192.png`, `${BASE}icons/icon-512.png`]))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('paws-') && ![SHELL, FILES].includes(key))
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (url.pathname.startsWith(`${BASE}api/`) || url.pathname.includes('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Every route is the same index.html: keep the newest as the shell.
          if (response.ok && (response.headers.get('content-type') ?? '').includes('text/html')) {
            const copy = response.clone()
            caches.open(SHELL).then((cache) => cache.put(BASE, copy))
          }
          return response
        })
        .catch(async () => (await caches.match(BASE)) ?? caches.match(`${BASE}offline.html`)),
    )
    return
  }

  event.respondWith(
    caches.match(request).then((cached) => cached ?? fetch(request).then((response) => {
      if (response.ok && response.type === 'basic') {
        const copy = response.clone()
        caches.open(FILES).then((cache) => cache.put(request, copy))
      }
      return response
    })),
  )
})
