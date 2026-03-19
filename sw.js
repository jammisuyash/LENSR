// LENSR Service Worker v1.0
const CACHE_NAME = 'lensr-v1';
const STATIC_CACHE = 'lensr-static-v1';
const RUNTIME_CACHE = 'lensr-runtime-v1';

// Assets to precache for offline use
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/apple-touch-icon.png',
];

// External CDN resources to cache on first use
const CDN_HOSTS = [
  'cdnjs.cloudflare.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
];

// ==================== INSTALL ====================
self.addEventListener('install', event => {
  console.log('[LENSR SW] Installing...');
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then(cache => {
        console.log('[LENSR SW] Precaching app shell');
        return cache.addAll(PRECACHE_URLS);
      })
      .then(() => self.skipWaiting())
      .catch(err => console.warn('[LENSR SW] Precache failed:', err))
  );
});

// ==================== ACTIVATE ====================
self.addEventListener('activate', event => {
  console.log('[LENSR SW] Activating...');
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames
          .filter(name => name !== STATIC_CACHE && name !== RUNTIME_CACHE)
          .map(name => {
            console.log('[LENSR SW] Deleting old cache:', name);
            return caches.delete(name);
          })
      );
    }).then(() => self.clients.claim())
  );
});

// ==================== FETCH ====================
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and non-http requests
  if (request.method !== 'GET') return;
  if (!request.url.startsWith('http')) return;

  // CDN resources: cache-first with network fallback
  if (CDN_HOSTS.some(host => url.hostname.includes(host))) {
    event.respondWith(cacheFirst(request, RUNTIME_CACHE));
    return;
  }

  // Same-origin: network-first with cache fallback (keeps content fresh)
  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(request, STATIC_CACHE));
    return;
  }
});

// ==================== STRATEGIES ====================
async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return new Response('Offline', { status: 503 });
  }
}

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    // Offline fallback page
    const fallback = await caches.match('/index.html');
    return fallback || new Response('<h1>LENSR is offline</h1><p>Please reconnect to continue.</p>', {
      headers: { 'Content-Type': 'text/html' }
    });
  }
}

// ==================== PUSH NOTIFICATIONS ====================
self.addEventListener('push', event => {
  const data = event.data?.json() || {};
  const title = data.title || 'LENSR';
  const options = {
    body: data.body || 'Your camera is ready for pickup!',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-72x72.png',
    vibrate: [100, 50, 100],
    data: { url: data.url || '/' },
    actions: [
      { action: 'view', title: 'View Details' },
      { action: 'dismiss', title: 'Dismiss' }
    ]
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  if (event.action === 'view') {
    event.waitUntil(clients.openWindow(event.notification.data.url));
  }
});

// ==================== BACKGROUND SYNC ====================
self.addEventListener('sync', event => {
  if (event.tag === 'booking-sync') {
    event.waitUntil(syncBookings());
  }
});

async function syncBookings() {
  // In production: flush queued bookings to server
  console.log('[LENSR SW] Syncing pending bookings...');
}
