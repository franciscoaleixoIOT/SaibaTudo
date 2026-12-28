/* SaibaTudo Reforma Tributária — Service Worker offline-first (cache de shell versionado pelo hash do código + cache separado de dados). */
const VERSAO = /*__BUILD__*/ 'dev';
const CACHE_SHELL = `st-reforma-shell-${VERSAO}`;
const CACHE_DATA = 'st-reforma-data-v1';
const PRECACHE = [
  '/reforma-tributaria/',
  '/reforma-tributaria/privacidade',
  '/reforma-tributaria/css/base.css',
  '/reforma-tributaria/css/app.css',
  '/reforma-tributaria/js/theme-init.js',
  '/reforma-tributaria/js/app.js',
  '/reforma-tributaria/js/answers.js',
  '/reforma-tributaria/js/estados.js',
  '/reforma-tributaria/js/ia.js',
  '/reforma-tributaria/js/i18n.js',
  '/reforma-tributaria/js/nlu.js',
  '/reforma-tributaria/js/perfis.js',
  '/reforma-tributaria/js/relacionadas.js',
  '/reforma-tributaria/js/seguranca.js',
  '/reforma-tributaria/js/simples.js',
  '/reforma-tributaria/js/simulador.js',
  '/reforma-tributaria/js/temas.js',
  '/reforma-tributaria/js/regimes.js',
  '/reforma-tributaria/fonts/poppins-semibold.woff',
  '/reforma-tributaria/brand/reforma-tributaria-icon.svg',
  '/reforma-tributaria/manifest.webmanifest',
];
const PRECACHE_DATA = [
  '/reforma-tributaria/data/manifest.json',
  '/reforma-tributaria/data/regras.json',
  '/reforma-tributaria/data/fontes.json',
  '/reforma-tributaria/data/diff.json',
  '/reforma-tributaria/data/novidades.json',
  '/reforma-tributaria/data/tabelas/csts.json',
  '/reforma-tributaria/data/tabelas/cclasstrib.json',
  '/reforma-tributaria/data/tabelas/anexos.json',
  '/reforma-tributaria/data/tabelas/ncm_beneficios.json',
  '/reforma-tributaria/data/tabelas/imposto_seletivo_ncm.json',
  '/reforma-tributaria/data/tabelas/nbs_servicos.json',
  '/reforma-tributaria/data/tabelas/simples_nacional.json',
  '/reforma-tributaria/data/tabelas/dfe.json',
  '/reforma-tributaria/data/textos/oficial/lote-001.json',
];

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE_SHELL);
    await c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })));
    const cd = await caches.open(CACHE_DATA);
    await Promise.allSettled(PRECACHE_DATA.map((u) => cd.add(new Request(u, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith('st-reforma-') && k !== CACHE_SHELL && k !== CACHE_DATA) await caches.delete(k);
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

  // Dados oficiais (JSON/sig): rede primeiro, fallback SOMENTE no cache de dados (nunca devolve HTML para JSON!)
  if (p.startsWith('/reforma-tributaria/data/')) {
    event.respondWith((async () => {
      const c = await caches.open(CACHE_DATA);
      try {
        const r = await fetch(req);
        if (r.ok) event.waitUntil(c.put(req, r.clone()));
        return r;
      } catch {
        const hit = await c.match(req, { ignoreSearch: true });
        return hit || new Response(JSON.stringify({ ok: false, error: 'offline_data_unavailable' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }
    })());
    return;
  }

  // Navegação HTML: rede primeiro, fallback no shell em cache
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const c = await caches.open(CACHE_SHELL);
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

  // Assets estáticos (CSS/JS/fontes/ícones): stale-while-revalidate no cache versionado pelo hash do código
  event.respondWith((async () => {
    const c = await caches.open(CACHE_SHELL);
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
