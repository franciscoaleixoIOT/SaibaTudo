/* SaibaTudo Reforma Tributária — Service Worker offline-first (escopo /reforma-tributaria/). */
const VERSAO = /*__BUILD__*/ 'dev';
const CACHE = `st-reforma-${VERSAO}`;
const PRECACHE = [
  '/reforma-tributaria/',
  '/reforma-tributaria/css/base.css',
  '/reforma-tributaria/css/app.css',
  '/reforma-tributaria/js/theme-init.js',
  '/reforma-tributaria/js/app.js',
  '/reforma-tributaria/js/answers.js',
  '/reforma-tributaria/js/i18n.js',
  '/reforma-tributaria/js/nlu.js',
  '/reforma-tributaria/js/seguranca.js',
  '/reforma-tributaria/js/simulador.js',
  '/reforma-tributaria/fonts/poppins-semibold.woff',
  '/reforma-tributaria/brand/reforma-tributaria-icon.svg',
  '/reforma-tributaria/manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith('st-reforma-') && k !== CACHE) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  if (!p.startsWith('/reforma-tributaria/')) return;
  if (p.startsWith('/reforma-tributaria/api/')) return;

  // Dados oficiais e HTML: rede primeiro (sempre atualizado), fallback para cache offline
  if (req.mode === 'navigate' || p.startsWith('/reforma-tributaria/data/')) {
    event.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const r = await fetch(req);
        if (r.ok) event.waitUntil(c.put(req, r.clone()));
        return r;
      } catch {
        return (await c.match(req, { ignoreSearch: true })) || (await c.match('/reforma-tributaria/')) || Response.error();
      }
    })());
    return;
  }

  // Assets estáticos: cache primeiro, rede como fallback
  event.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r.ok && r.type === 'basic') event.waitUntil(c.put(req, r.clone()));
      return r;
    } catch {
      return Response.error();
    }
  })());
});
