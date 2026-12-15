const CACHE_NAME = 'xiaomi-multilang-ipad-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './app-icon.png',
  './static/css/style.css',
  './static/js/local_db.js',
  './static/js/local_speech.js',
  './static/js/local_export.js',
  './static/js/local_ai.js',
  './static/js/local_backend.js',
  './static/js/core.js',
  './static/js/vocab.js',
  './static/js/dictation.js',
  './static/js/oral.js',
  './static/js/similar_export.js',
  './static/js/ai_tools.js',
  './static/js/toeic_cloze.js',
  './static/js/english_mistakes.js',
  './static/js/grammar_bank.js',
  './static/js/grammar_bank_es.js',
  './static/js/grammar_dojo.js',
  './static/js/chemistry.js',
  './static/js/settings.js',
  './static/js/time_tracker.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/') || url.pathname.includes('/audio/tts')) return;

  event.respondWith(
    caches.match(req).then(cached => {
      const net = fetch(req).then(resp => {
        if (resp && resp.ok) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, clone)).catch(() => {});
        }
        return resp;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
