// Only this static, public fallback is cached. Live HTML and API data never are.
// Increment the version whenever the fallback changes.
const CACHE_PREFIX = 'gitscope-offline-'
const CACHE_NAME = CACHE_PREFIX + 'v1'
const OFFLINE_URL = '/offline.html'

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const request = new Request(new URL(OFFLINE_URL, self.location.origin), {
      cache: 'reload', credentials: 'omit', redirect: 'error',
    })
    const response = await fetch(request)
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
      throw new Error('Offline fallback unavailable')
    }
    // Avoid accepting an SPA fallback or unexpected HTML as the offline page.
    if (!(await response.clone().text()).includes('<title>GitScope — Connection unavailable</title>')) {
      throw new Error('Invalid offline fallback')
    }
    const cache = await caches.open(CACHE_NAME)
    await cache.put(request, response)
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  // Never intercept APIs, OAuth redirects, mutations, assets, cross-origin
  // traffic or navigations with query parameters (including auth results).
  if (request.method !== 'GET' || request.mode !== 'navigate' ||
      url.origin !== self.location.origin || url.search ||
      !['/', '/index.html'].includes(url.pathname)) return
  event.respondWith((async () => {
    try {
      return await fetch(request, { cache: 'no-store' })
    } catch (error) {
      const cache = await caches.open(CACHE_NAME)
      const fallback = await cache.match(OFFLINE_URL)
      if (fallback) return fallback
      throw error
    }
  })())
})
