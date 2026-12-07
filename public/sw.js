// Service Worker PWA — EEAD La Bénédiction
// Met en cache uniquement les ressources statiques de l'interface.
// Les requêtes /api/* (données financières) ne sont JAMAIS mises en cache.

const CACHE_NOM = 'eead-shell-v1'
const RESSOURCES_INITIALES = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/pwa-icon.svg',
  '/logo.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NOM).then((cache) => cache.addAll(RESSOURCES_INITIALES)).catch(() => undefined),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cles) =>
      Promise.all(cles.filter((c) => c !== CACHE_NOM).map((c) => caches.delete(c))),
    ),
  )
  self.clients.claim()
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Sécurité : ne jamais mettre en cache l'API ni les requêtes authentifiées
  if (url.pathname.startsWith('/api') || request.headers.has('Authorization')) return

  // Navigation SPA : réseau en priorité, repli sur /index.html hors-ligne
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((rep) => {
          if (rep && rep.ok) {
            const clone = rep.clone()
            void caches.open(CACHE_NOM).then((c) => c.put('/index.html', clone))
          }
          return rep
        })
        .catch(() => caches.match('/index.html').then((r) => r || Response.error())),
    )
    return
  }

  // Ressources statiques (JS, CSS, images, PDF) : Stale-While-Revalidate
  event.respondWith(
    caches.match(request).then((enCache) => {
      const majReseau = fetch(request)
        .then((rep) => {
          if (rep && rep.ok && rep.type === 'basic') {
            const clone = rep.clone()
            void caches.open(CACHE_NOM).then((c) => c.put(request, clone))
          }
          return rep
        })
        .catch(() => enCache || Response.error())

      return enCache || majReseau
    }),
  )
})
