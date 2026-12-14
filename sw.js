/**
 * @fileoverview MomentCapture Service Worker for offline-first app shell caching.
 * Caches all local HTML, CSS, ES modules, icons, and local Chart.js bundle.
 */

const CACHE_NAME = 'momentcapture-shell-v1';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/brand/logo.svg',
  './assets/icons/favicon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/vendor/chart.umd.min.js',
  './css/tokens.css',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './css/animations.css',
  './css/views.css',
  './js/app.js',
  './js/core/i18n.js',
  './js/core/router.js',
  './js/core/store.js',
  './js/core/theme.js',
  './js/db/indexeddb.js',
  './js/db/localstorage.js',
  './js/utils/crypto.js',
  './js/utils/date.js',
  './js/utils/dom.js',
  './js/utils/sanitize.js',
  './js/utils/validate.js',
  './js/services/auth.service.js',
  './js/services/diary.service.js',
  './js/services/export.service.js',
  './js/services/media.service.js',
  './js/services/memory.service.js',
  './js/services/profile.service.js',
  './js/services/settings.service.js',
  './js/services/stats.service.js',
  './js/services/system.service.js',
  './js/components/bottom-nav.js',
  './js/components/confirm-dialog.js',
  './js/components/memory-modal.js',
  './js/components/memory-viewer.js',
  './js/components/modal.js',
  './js/components/nav-config.js',
  './js/components/photo-card.js',
  './js/components/rich-editor.js',
  './js/components/sidebar.js',
  './js/components/toast.js',
  './js/components/topbar.js',
  './js/views/auth.view.js',
  './js/views/dashboard.view.js',
  './js/views/diary.view.js',
  './js/views/favorites.view.js',
  './js/views/gallery.view.js',
  './js/views/profile.view.js',
  './js/views/search.view.js',
  './js/views/settings.view.js',
  './js/views/shell-home.view.js',
  './js/views/statistics.view.js',
  './js/views/timeline.view.js',
  './js/future/index.js',
  './js/future/ai-suggestions.stub.js',
  './js/future/calendar.stub.js',
  './js/future/face-recognition.stub.js',
  './js/future/maps.stub.js',
  './js/future/push-notifications.stub.js',
  './js/future/video.stub.js',
  './js/future/voice-notes.stub.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests fall back to cached index.html when offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Cache-first with background refresh for same-origin static assets
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
