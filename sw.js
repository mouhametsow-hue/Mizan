/**
 * Service Worker — "Mizan" (PWA 100 % Hors Ligne · Ultra-Rapide)
 * Architecture 2 étages :
 *   1. CORE_CACHE (mizan-core-v73) : 16 fichiers essentiels (~1,2 Mo) pré-cachés instantanément.
 *   2. AUDIO_BUNDLE_CACHE (mizan-audio-bundle-v7) : 96 fichiers audio locaux (~10,6 Mo : Adhan optimisé, 10 récitateurs Coran, 41 Duas, 16 Tasbih & 20 Adhkar voix humaines, 20 voix coach remasterisées)
 *      pré-cachés doucement en arrière-plan (2 par 2) et conservés entre les mises à jour.
 * Inclut la gestion HTTP Range (206 Partial Content) pour iOS/Android.
 */

const CACHE_NAME = 'mizan-core-v73';
const AUDIO_BUNDLE_CACHE = 'mizan-audio-bundle-v7';
const QURAN_USER_CACHE = 'ma-journee-quran-cache-v1';
const QURAN_VERSES_CACHE = 'ma-journee-quran-verses-v2';
const QURAN_TIMINGS_CACHE = 'mizan-quran-timings-v1';

const PRESERVED_CACHES = new Set([
  CACHE_NAME,
  AUDIO_BUNDLE_CACHE,
  QURAN_USER_CACHE,
  QURAN_VERSES_CACHE,
  QURAN_TIMINGS_CACHE
]);

// Étage 1 : fichiers essentiels au démarrage instantané (~1,2 Mo : interface, polices, logo, versets & horodatages courts)
const CORE_ASSETS = [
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
  './quran-verses-short.json',
  './quran-timings-short.json'
];

// Étage 2 : bibliothèque audio intégrée (Adhan en priorité n°1, puis sourates & Duas — persistante entre mises à jour)
const AUDIO_BUNDLE_ASSETS = [
  './Adhan_Net.mp3',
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
  './quran-audio/ghamdi-001.mp3',
  './quran-audio/dosari-001.mp3',
  './quran-audio/kurdi-001.mp3',
  './quran-audio/ajmi-001.mp3',
  './duas-audio/after-adhan.mp3',
  './duas-audio/constance-coeur.mp3',
  './duas-audio/apres-wudu.mp3',
  './duas-audio/entre-prosternations.mp3',
  './duas-audio/apres-salam.mp3',
  './duas-audio/apres-priere-gloire.mp3',
  './duas-audio/science-revision.mp3',
  './duas-audio/facilite-moussa.mp3',
  './duas-audio/tache-difficile.mp3',
  './duas-audio/secours-gestion.mp3',
  './duas-audio/dette-suffisance.mp3',
  './duas-audio/matin-confiance.mp3',
  './duas-audio/soir-serenite.mp3',
  './duas-audio/matin-royaute.mp3',
  './duas-audio/sante-corps.mp3',
  './duas-audio/satisfaction-allah.mp3',
  './duas-audio/ayat-kursi.mp3',
  './duas-audio/nuit-reveil.mp3',
  './duas-audio/protection-matin-soir.mp3',
  './duas-audio/contre-anxiete.mp3',
  './duas-audio/detresse-younous.mp3',
  './duas-audio/esperance-misericorde.mp3',
  './duas-audio/grande-detresse.mp3',
  './duas-audio/hasbiyallah.mp3',
  './duas-audio/protection-lieu.mp3',
  './duas-audio/sayyid-istighfar.mp3',
  './duas-audio/rizq-fajr.mp3',
  './duas-audio/pardon-assemblee.mp3',
  './duas-audio/protection-ame.mp3',
  './duas-audio/pardon-allegement.mp3',
  './duas-audio/bien-ici-au-dela.mp3',
  './duas-audio/sortie-maison.mp3',
  './duas-audio/protection-sortie.mp3',
  './duas-audio/avant-dormir.mp3',
  './duas-audio/au-reveil.mp3',
  './duas-audio/pour-parents.mp3',
  './duas-audio/pour-famille.mp3',
  './duas-audio/apres-repas.mp3',
  './duas-audio/en-voiture.mp3',
  './duas-audio/pluie-benefique.mp3',
  './duas-audio/visite-malade.mp3',
  './dhikr-audio/subhanallah.mp3',
  './dhikr-audio/alhamdulillah.mp3',
  './dhikr-audio/allahuakbar.mp3',
  './dhikr-audio/tahlil.mp3',
  './dhikr-audio/istighfar.mp3',
  './dhikr-audio/istighfar-azim.mp3',
  './dhikr-audio/salawat.mp3',
  './dhikr-audio/subhanallah-bihamdih.mp3',
  './dhikr-audio/kalimatayn.mp3',
  './dhikr-audio/hawqalah.mp3',
  './dhikr-audio/baqiyat.mp3',
  './dhikr-audio/tahlil-complet.mp3',
  './dhikr-audio/subhanallah-adada.mp3',
  './dhikr-audio/bienfaits-gratitude.mp3',
  './dhikr-audio/pardon-securite.mp3',
  './dhikr-audio/fitra-islam.mp3',
  './dhikr-audio/muawwidhat.mp3',
  './coach-audio/task-1.mp3',
  './coach-audio/task-2.mp3',
  './coach-audio/task-3.mp3',
  './coach-audio/task-4.mp3',
  './coach-audio/task-5.mp3',
  './coach-audio/task-6.mp3',
  './coach-audio/task-sport.mp3',
  './coach-audio/task-travail.mp3',
  './coach-audio/last-one-1.mp3',
  './coach-audio/last-one-2.mp3',
  './coach-audio/all-done-1.mp3',
  './coach-audio/all-done-2.mp3',
  './coach-audio/prayers-done.mp3',
  './coach-audio/timer-1h.mp3',
  './coach-audio/timer-30m.mp3',
  './coach-audio/timer-10m.mp3',
  './coach-audio/timer-break.mp3',
  './coach-audio/timer-resume.mp3',
  './coach-audio/timer-done.mp3',
  './coach-audio/cheers-on.mp3'
];

let audioWarmupRunning = false;

/** Pré-cache les 96 fichiers audio locaux doucement (2 par 2) sans ralentir le téléphone. */
async function warmAudioBundleInBackground() {
  if (audioWarmupRunning) return;
  audioWarmupRunning = true;
  try {
    const cache = await caches.open(AUDIO_BUNDLE_CACHE);
    for (let i = 0; i < AUDIO_BUNDLE_ASSETS.length; i += 2) {
      const batch = AUDIO_BUNDLE_ASSETS.slice(i, i + 2);
      await Promise.all(
        batch.map(async (assetUrl) => {
          try {
            const existing = await cache.match(assetUrl, { ignoreSearch: true });
            if (existing) return;
            const resp = await fetch(assetUrl, { cache: 'default' });
            if (resp && resp.status === 200) {
              await cache.put(assetUrl, resp);
            }
          } catch (_) {
            // Hors ligne temporaire : sera réessayé au prochain lancement
          }
        })
      );
    }
  } finally {
    audioWarmupRunning = false;
  }
}

function isAudioAssetPath(pathname) {
  return pathname.endsWith('/Adhan_Net.mp3')
    || pathname.includes('/quran-audio/')
    || pathname.includes('/duas-audio/')
    || pathname.includes('/dhikr-audio/')
    || pathname.includes('/coach-audio/');
}

function isStandaloneHtmlPage(pathname) {
  return pathname.endsWith('/download.html') || pathname.endsWith('/privacy.html');
}

function isAdminAssetPath(pathname) {
  return pathname.endsWith('/admin.html')
    || pathname.endsWith('/admin.css')
    || pathname.endsWith('/admin.js');
}

// 1. INSTALLATION RAPIDE : uniquement les 15 fichiers cœur (~1,2 Mo)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// 2. ACTIVATION : purge les anciens caches cœur & retire l'ancien fichier audio obsolète (2,9 Mo libérés)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches.keys().then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => !PRESERVED_CACHES.has(name))
            .map((name) => caches.delete(name))
        )
      ),
      caches.open(AUDIO_BUNDLE_CACHE)
        .then((cache) => cache.delete('./quran-guide-114.mp3', { ignoreSearch: true }))
        .catch(() => {})
    ]).then(() => self.clients.claim())
  );
});

// Message de l'application pour lancer le pré-chargement silencieux des audios après affichage
self.addEventListener('message', (event) => {
  if (event.source && event.source.url && !event.source.url.startsWith(self.location.origin)) return;
  if (event.data && event.data.type === 'WARM_AUDIO_CACHE') {
    event.waitUntil(warmAudioBundleInBackground());
  }
});

/** Construit une réponse 206 Partial Content conforme RFC 9110 depuis le cache pour les lecteurs audio. */
async function buildRangeResponse(request, cachedResponse) {
  const rangeHeader = request.headers.get('range');
  const buf = await cachedResponse.arrayBuffer();
  const total = buf.byteLength;
  const match = /^bytes=(\d*)-(\d*)$/i.exec((rangeHeader || '').trim());

  if (!match || (!match[1] && !match[2])) {
    return new Response(buf, {
      status: 200,
      headers: {
        'Content-Type': cachedResponse.headers.get('Content-Type') || 'audio/mpeg',
        'Content-Length': String(total),
        'Accept-Ranges': 'bytes'
      }
    });
  }

  let start;
  let end;
  if (!match[1] && match[2]) {
    // Suffix-byte-range-spec (ex. bytes=-500)
    const suffixLen = parseInt(match[2], 10);
    if (Number.isNaN(suffixLen) || suffixLen <= 0) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
    }
    start = Math.max(0, total - suffixLen);
    end = total - 1;
  } else {
    start = parseInt(match[1], 10);
    end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
  }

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

// 3. INTERCEPTION RÉSEAU (FETCH) : Cache-First pour l'app, Network-Only pour version.json, Network-First pour pages annexes
self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;
  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;

  // version.json & portail Admin : toujours frais depuis le réseau (jamais figés en cache)
  if (requestUrl.pathname.endsWith('/version.json') || isAdminAssetPath(requestUrl.pathname)) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  // Navigation : préserve download.html et privacy.html en Network-First, sert index.html immédiatement pour l'app
  if (request.mode === 'navigate') {
    if (isStandaloneHtmlPage(requestUrl.pathname)) {
      event.respondWith(
        fetch(request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
              const clone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return networkResponse;
          })
          .catch(() => caches.match(request, { ignoreSearch: true }).then((c) => c || caches.match('./index.html')))
      );
      return;
    }

    event.respondWith(
      caches.match('./index.html', { ignoreSearch: true })
        .then((cachedPage) => cachedPage || fetch(request))
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  const targetCacheName = isAudioAssetPath(requestUrl.pathname) ? AUDIO_BUNDLE_CACHE : CACHE_NAME;

  // Requêtes audio avec en-tête Range (iOS Safari / lecteur audio natif)
  if (request.headers.has('range')) {
    event.respondWith(
      caches.match(request.url, { ignoreSearch: true }).then((cached) => {
        if (cached) return buildRangeResponse(request, cached);
        if (isAudioAssetPath(requestUrl.pathname)) {
          fetch(requestUrl.href)
            .then((fullResp) => {
              if (fullResp && fullResp.status === 200) {
                caches.open(AUDIO_BUNDLE_CACHE).then((c) => c.put(requestUrl.href, fullResp));
              }
            })
            .catch(() => {});
        }
        return fetch(request);
      })
    );
    return;
  }

  // Cache-First pour toutes les ressources locales (CSS, JS, polices, icônes, audio)
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      return fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const responseClone = networkResponse.clone();
            caches.open(targetCacheName).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => new Response('Offline', { status: 503, statusText: 'Service Unavailable' }));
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
          targetUrl = `./index.html?view=prayers`;
        }
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
