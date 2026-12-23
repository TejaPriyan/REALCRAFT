'use strict';

const CACHE_NAME = 'realcraft-pwa-v8';
const CORE_ASSETS = [
  './',
  './index.html',
  './play.html',
  './manifest.json',
  './assets/icon.svg',
  './css/site.css',
  './css/styles.css',
  './js/site.js',
  './js/zip-export.js',
  './js/constants.js',
  './js/audio.js',
  './js/noise.js',
  './js/textures.js',
  './js/icons.js',
  './js/world.js',
  './js/scene.js',
  './js/mobs.js',
  './js/state.js',
  './js/ui.js',
  './js/combat.js',
  './js/input.js',
  './js/chunks-save.js',
  './js/physics.js',
  './js/multiplayer.js',
  './js/modals.js',
  './js/loop.js',
  './js/studio.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname === '/ws') return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: req.mode === 'navigate' })
          .then((hit) => hit || caches.match(req, { ignoreSearch: true }))
      )
  );
});
