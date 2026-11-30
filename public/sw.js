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
 * Web Push (V2, D14): a push carries no content. On one, this worker asks the
 * API for the newest unread notification (with the person's own session) and
 * shows its title; a tap opens that role's Notifications page. If the API cannot be
 * reached, a plain "You have a new update" is shown instead, because a push
 * that shows nothing is not allowed.
 *
 * Registered as sw.js?push-only in development (src/services/pushService.js):
 * then it handles pushes and nothing else, so Vite's changing modules are
 * never cached.
 *
 * Bump VERSION to drop old caches after a change to this file.
 */
const VERSION = 'v1'
const SHELL = `paws-shell-${VERSION}`
const FILES = `paws-files-${VERSION}`
const BASE = new URL(self.registration.scope).pathname
const PUSH_ONLY = new URL(self.location.href).searchParams.has('push-only')

self.addEventListener('install', (event) => {
  if (PUSH_ONLY) {
    event.waitUntil(self.skipWaiting())
    return
  }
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
  if (PUSH_ONLY) return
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

self.addEventListener('push', (event) => {
  const get = (path) => fetch(`${BASE}api/${path}`, { credentials: 'include', headers: { Accept: 'application/json' } })
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
  // Each role reads its notifications in its own workspace.
  const PAGE = { user: 'dashboard/notifications', staff: 'staff/notifications', admin: 'admin' }
  const show = (title, body, tag, role) => self.registration.showNotification(title, {
    body,
    tag,
    icon: `${BASE}icons/icon-192.png`,
    badge: `${BASE}icons/icon-192.png`,
    data: { url: `${BASE}${PAGE[role] ?? 'dashboard/notifications'}` },
  })
  event.waitUntil(
    Promise.all([get('notifications?unread=true'), get('auth/me').catch(() => null)])
      .then(([payload, me]) => {
        const newest = payload.data?.[0]
        const role = me?.user?.role
        return newest
          ? show(newest.title, newest.body ?? '', `paws-${newest.notification_id}`, role)
          : show('Paws&Found', 'You have a new update.', 'paws-update', role)
      })
      .catch(() => show('Paws&Found', 'You have a new update.', 'paws-update')),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url ?? BASE, self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => client.url.startsWith(self.location.origin))
      return open ? open.navigate(url).then((client) => client?.focus()) : self.clients.openWindow(url)
    }),
  )
})
