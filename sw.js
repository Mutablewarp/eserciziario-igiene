// Service worker: rende il sito utilizzabile offline.
// Quando pubblichi una nuova versione del sito, cambia VERSIONE: i vecchi file in cache vengono eliminati.
const VERSIONE = 'eserciziario-2026-12-03a';

const FILE = [
  './',
  'index.html',
  'css/app.css',
  'js/app.js',
  'js/util.js',
  'js/dati.js',
  'js/archivio.js',
  'js/deposito.js',
  'js/ui.js',
  'js/esercizio.js',
  'js/prove.js',
  'js/pagine.js',
  'js/orale.js',
  'js/manuale.js',
  'js/visore.js',
  'data/domande.json',
  'data/orale.json',
  'data/pagine.json',
  'manifest.webmanifest',
  'icone/icona.svg',
  'icone/icona-32.png',
  'icone/icona-192.png',
  'icone/icona-512.png',
  'icone/icona-maskable-512.png',
  'icone/apple-touch-icon.png',
  'vendor/pdfjs/pdf.mjs',
  'vendor/pdfjs/pdf.worker.mjs',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil((async () => {
    const cache = await caches.open(VERSIONE);
    await cache.addAll(FILE.map((f) => new Request(f, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil((async () => {
    const nomi = await caches.keys();
    await Promise.all(nomi.filter((n) => n.startsWith('eserciziario-') && n !== VERSIONE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

// Dati e pagina: prima la rete (per avere sempre le domande aggiornate), poi la cache se si è offline.
async function primaRete(richiesta, chiaveRiserva) {
  const cache = await caches.open(VERSIONE);
  try {
    const controllo = new AbortController();
    const timer = setTimeout(() => controllo.abort(), 4000);
    // Si passa l'URL e non la richiesta: una richiesta di navigazione non si può ricostruire con altre opzioni.
    const url = typeof richiesta === 'string' ? richiesta : richiesta.url;
    const risposta = await fetch(url, { signal: controllo.signal, cache: 'no-cache' });
    clearTimeout(timer);
    if (risposta.ok) cache.put(chiaveRiserva || richiesta, risposta.clone());
    return risposta;
  } catch (e) {
    const inCache = await cache.match(chiaveRiserva || richiesta, { ignoreSearch: true });
    if (inCache) return inCache;
    throw e;
  }
}

// Codice, stile, icone, PDF.js: subito dalla cache, e intanto si aggiorna la copia.
async function primaCache(richiesta, evento) {
  const cache = await caches.open(VERSIONE);
  const inCache = await cache.match(richiesta, { ignoreSearch: true });
  const aggiorna = fetch(richiesta).then((r) => {
    if (r.ok) cache.put(richiesta, r.clone());
    return r;
  }).catch(() => null);
  if (inCache) {
    evento.waitUntil(aggiorna);
    return inCache;
  }
  const r = await aggiorna;
  return r || Response.error();
}

self.addEventListener('fetch', (evento) => {
  const richiesta = evento.request;
  if (richiesta.method !== 'GET') return;
  const url = new URL(richiesta.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;

  if (richiesta.mode === 'navigate') {
    evento.respondWith(primaRete(richiesta, new URL('index.html', self.registration.scope).href));
    return;
  }
  if (url.pathname.endsWith('.json')) {
    evento.respondWith(primaRete(richiesta));
    return;
  }
  evento.respondWith(primaCache(richiesta, evento));
});
