// Le service worker de l'application installée. Il ne précharge rien d'autre
// que la coquille : les parties se jouent par websocket, hors ligne il n'y a
// rien à jouer, mais l'application doit s'ouvrir et dire ce qui se passe au
// lieu d'afficher la page d'erreur du navigateur.
//
// Deux caches, remis à neuf quand VERSION change :
//   shell-*   la page, le manifeste, les icônes ; rafraîchis à chaque visite
//   assets-*  /assets/… ; le nom porte une empreinte, le contenu ne bouge pas
//
// Ce fichier est servi sans cache (« Cache-Control: no-cache » du bloc nginx) :
// le navigateur le revérifie à chaque chargement et installe la nouvelle
// version dès qu'il change.

const VERSION = 'v1'
const SHELL = `shell-${VERSION}`
const ASSETS = `assets-${VERSION}`
const KEEP = [SHELL, ASSETS]

// La coquille : ce qu'il faut pour ouvrir l'application sans réseau.
const SHELL_URLS = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL)
      // Un fichier manquant ne doit pas faire échouer toute l'installation.
      await Promise.all(
        SHELL_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => {}),
        ),
      )
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(names.filter((n) => !KEEP.includes(n)).map((n) => caches.delete(n)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // Le serveur du jeu (/api/, websocket compris) n'est jamais mis en cache :
  // une partie répond en direct ou ne répond pas.
  if (url.pathname.startsWith('/api/')) return

  // Les pages : le réseau d'abord, pour qu'une mise en ligne arrive tout de
  // suite ; la dernière page connue sinon, le routeur reprend la main.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request)
          const cache = await caches.open(SHELL)
          cache.put('/', response.clone())
          return response
        } catch {
          const cached = await caches.match('/', { cacheName: SHELL })
          if (cached) return cached
          throw new Error('hors ligne, et aucune page en cache')
        }
      })(),
    )
    return
  }

  // Les fichiers au nom haché : le cache d'abord, leur contenu ne change pas.
  // Le reste (icônes, manifeste) : le cache d'abord aussi, rafraîchi en fond.
  const hashed = url.pathname.startsWith('/assets/')
  event.respondWith(
    (async () => {
      const cacheName = hashed ? ASSETS : SHELL
      const cached = await caches.match(request, { cacheName })
      if (cached) {
        if (!hashed) event.waitUntil(refresh(request, cacheName))
        return cached
      }
      const response = await fetch(request)
      if (response.ok && response.type === 'basic') {
        const cache = await caches.open(cacheName)
        cache.put(request, response.clone())
      }
      return response
    })(),
  )
})

async function refresh(request, cacheName) {
  try {
    const response = await fetch(request)
    if (response.ok && response.type === 'basic') {
      const cache = await caches.open(cacheName)
      await cache.put(request, response)
    }
  } catch {
    // Hors ligne : la copie en cache fait l'affaire.
  }
}
