/* Service worker. __VERSION__ and __PRECACHE__ are filled in by `npm run build`
 * (see vite.config.js), so every new build gets a fresh app-shell cache.
 *
 *   App shell (HTML, JS, CSS, fonts, icons)  precached at install
 *   Page navigations                         network first, cached shell offline
 *   Static files                             cache first (names contain a hash)
 *   GET /api data                            network first, last saved copy offline
 *   Writes (POST/PUT/DELETE)                 network only, never queued
 */
const VERSION = '__VERSION__';
const SHELL = `spt-shell-${VERSION}`;
const DATA = 'spt-data-v1';
const PRECACHE = self.__PRECACHE__ || [];
const OFFLINE_API = ['/api/auth/me', '/api/workouts', '/api/goals', '/api/notifications', '/api/insights'];

// Bumped whenever the account changes, so a slow response that belongs to the
// previous account can never be written back into the cache.
let generation = 0;
const clearData = () => {
  generation++;
  return caches.delete(DATA);
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('spt-shell-') && n !== SHELL).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/api/')) {
    if (request.method === 'GET') {
      // Anything not listed (CSV export, health check) goes straight to the network.
      if (OFFLINE_API.includes(url.pathname)) event.respondWith(apiData(request));
    } else if (url.pathname.startsWith('/api/auth/')) {
      event.respondWith(accountChange(request));
    }
    return;
  }
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  else event.respondWith(staticFile(request));
});

/** Sign in, sign out, delete account: forget the saved data once it succeeds. */
async function accountChange(request) {
  const response = await fetch(request);
  if (response.ok) await clearData();
  return response;
}

async function apiData(request) {
  const startedIn = generation;
  try {
    const response = await fetch(request);
    if (response.status === 401) await clearData();
    else if (response.ok && startedIn === generation) {
      const headers = new Headers(response.headers);
      headers.set('x-spt-saved-at', new Date().toISOString());
      const copy = new Response(await response.clone().blob(), { status: 200, headers });
      const cache = await caches.open(DATA);
      if (startedIn === generation) await cache.put(request.url, copy);
    }
    return response;
  } catch {
    const saved = await (await caches.open(DATA)).match(request.url, { ignoreVary: true });
    if (!saved) {
      return Response.json({ error: "You're offline and this has not been saved on this device yet." }, { status: 503 });
    }
    const headers = new Headers(saved.headers);
    headers.set('x-spt-offline', '1');
    return new Response(saved.body, { status: 200, headers });
  }
}

async function page(request) {
  try {
    return await fetch(request);
  } catch {
    // Every route is the same single-page app.
    return (await (await caches.open(SHELL)).match('/index.html')) || Response.error();
  }
}

async function staticFile(request) {
  const cached = await (await caches.open(SHELL)).match(request, { ignoreSearch: true, ignoreVary: true });
  return cached || fetch(request);
}
