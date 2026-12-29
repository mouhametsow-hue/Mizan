/**
 * Service Worker — "Mizan" (PWA 100 % Hors Ligne)
 * Stratégie : Cache-First avec pré-cache complet des fichiers de l'app + Adhan_Net.mp3
 * Inclut la gestion des requêtes HTTP Range (206 Partial Content) pour l'audio hors ligne sur iOS/Android.
 */

const CACHE_NAME = 'mizan-offline-v32';
const QURAN_USER_CACHE = 'ma-journee-quran-cache-v1';
const QURAN_VERSES_CACHE = 'ma-journee-quran-verses-v1';

// Fichiers essentiels mis en cache dès l'installation (application + polices locales + icônes PNG + Adhan + 16 Duas + Guide Coran + 6 récitateurs + versets courts)
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './sw.js',
  './fonts/plus-jakarta-sans-400-800-latin.woff2',
  './fonts/plus-jakarta-sans-400-800-latin-ext.woff2',
  './fonts/playfair-display-500-700-latin.woff2',
  './fonts/playfair-display-500-700-latin-ext.woff2',
  './fonts/amiri-400-arabic.woff2',
  './fonts/amiri-700-arabic.woff2',
  './icon-192.png',
  './icon-512.png',
  './Adhan_Net.mp3',
  './quran-guide-114.mp3',
  './quran-verses-short.json',
  './quran-audio/001.mp3',
  './quran-audio/108.mp3',
  './quran-audio/109.mp3',
  './quran-audio/110.mp3',
  './quran-audio/111.mp3',
  './quran-audio/112.mp3',
  './quran-audio/113.mp3',
  './quran-audio/114.mp3',
  './quran-audio/afasy-001.mp3',
  './quran-audio/abdulbasit-001.mp3',
  './quran-audio/sudais-001.mp3',
  './quran-audio/minshawi-001.mp3',
  './quran-audio/maher-001.mp3',
  './duas-audio/after-adhan.mp3',
  './duas-audio/constance-coeur.mp3',
  './duas-audio/science-revision.mp3',
  './duas-audio/facilite-moussa.mp3',
  './duas-audio/tache-difficile.mp3',
  './duas-audio/matin-confiance.mp3',
  './duas-audio/soir-serenite.mp3',
  './duas-audio/protection-matin-soir.mp3',
  './duas-audio/contre-anxiete.mp3',
  './duas-audio/detresse-younous.mp3',
  './duas-audio/sayyid-istighfar.mp3',
  './duas-audio/rizq-fajr.mp3',
  './duas-audio/bien-ici-au-dela.mp3',
  './duas-audio/sortie-maison.mp3',
  './duas-audio/avant-dormir.mp3',
  './duas-audio/pour-parents.mp3'
];

// 1. INSTALLATION : mise en cache immédiate de tous les fichiers locaux + Adhan
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS_TO_CACHE))
      .then(() => self.skipWaiting())
  );
});

// 2. ACTIVATION : suppression des anciens caches de l'app (tout en préservant les sourates téléchargées par l'utilisateur)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME && name !== QURAN_USER_CACHE && name !== QURAN_VERSES_CACHE)
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

/** Construit une réponse 206 Partial Content depuis le cache pour les lecteurs audio (Safari iOS / Chrome). */
async function buildRangeResponse(request, cachedResponse) {
  const rangeHeader = request.headers.get('range');
  const buf = await cachedResponse.arrayBuffer();
  const total = buf.byteLength;
  const match = /bytes=(\d*)-(\d*)/i.exec(rangeHeader || '');

  if (!match) {
    return new Response(buf, {
      status: 200,
      headers: {
        'Content-Type': cachedResponse.headers.get('Content-Type') || 'audio/mpeg',
        'Content-Length': String(total),
        'Accept-Ranges': 'bytes'
      }
    });
  }

  const start = match[1] ? parseInt(match[1], 10) : 0;
  const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;

  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` }
    });
  }

  const chunk = buf.slice(start, end + 1);
  return new Response(chunk, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': cachedResponse.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(chunk.byteLength),
      'Accept-Ranges': 'bytes'
    }
  });
}

// 3. INTERCEPTION RÉSEAU (FETCH) : stratégie Cache-First stricte
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // On ne traite que les requêtes GET de même origine
  if (request.method !== 'GET') return;
  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;

  // Pour la navigation (ouverture de l'app ou rechargement), servir index.html depuis le cache
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html', { ignoreSearch: true })
        .then((cachedPage) => cachedPage || fetch(request))
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Requêtes audio avec en-tête Range (iOS Safari / lecteur audio natif)
  if (request.headers.has('range')) {
    event.respondWith(
      caches.match(request.url, { ignoreSearch: true }).then((cached) => {
        if (cached) return buildRangeResponse(request, cached);
        return fetch(request);
      })
    );
    return;
  }

  // Cache-First pour toutes les ressources locales (CSS, JS, manifest, Adhan_Net.mp3)
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});

// 4. CLIC SUR UNE NOTIFICATION LOCALE : ouvrir/focus l'app, onglet Prières ou terminer une tâche
self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const data = notification.data || {};
  const action = event.action;

  notification.close();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if (action === 'complete' && data.taskId) {
            client.postMessage({ type: 'COMPLETE_TASK', taskId: data.taskId });
          } else if (data.view === 'prayers') {
            client.postMessage({ type: 'OPEN_VIEW', view: 'prayers' });
          }
          return;
        }
      }

      if (self.clients.openWindow) {
        let targetUrl = './index.html';
        if (action === 'complete' && data.taskId) {
          targetUrl = `./index.html?complete=${encodeURIComponent(data.taskId)}`;
        } else if (data.view === 'prayers') {
          targetUrl = './index.html?view=prayers';
        }
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

// 5. MESSAGES DE L'APPLICATION
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
