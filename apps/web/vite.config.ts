import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function versionedServiceWorker(): Plugin {
  return {
    name: 'ethioprep-versioned-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const assets = Object.keys(bundle)
        .filter(file => /\\.(?:js|css|woff2?|svg|png|jpe?g|webp|ico)$/i.test(file))
        .sort();
      const version = createHash('sha256').update(assets.join('\\n')).digest('hex').slice(0, 12);
      const precache = ['/', '/index.html', '/manifest.webmanifest', ...assets.map(file => '/' + file)];
      const source = `
const CACHE_PREFIX = 'ethioprep-shell-';
const CACHE_NAME = CACHE_PREFIX + ${JSON.stringify(version)};
const PRECACHE_URLS = ${JSON.stringify(precache)};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then(response => {
        if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put('/index.html', response.clone()));
        return response;
      }).catch(async () => (await caches.match('/index.html')) || (await caches.match('/')))
    );
    return;
  }

  const isVersionedAsset = /\\/(?:assets)\\/.+\\.(?:js|css|woff2?|svg|png|jpe?g|webp|ico)$/i.test(url.pathname);
  if (isVersionedAsset) {
    event.respondWith(
      caches.match(request).then(cached => cached || fetch(request).then(response => {
        if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
        return response;
      }))
    );
  }
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    }
  };
}

export default defineConfig({
  plugins: [react(), versionedServiceWorker()],
  server: { port: 5173 },
  preview: { port: 4173 }
});
