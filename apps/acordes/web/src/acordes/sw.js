/* SaibaTudo Acordes — service worker (escopo /acordes/).
 *
 * As constantes VERSAO e PRECACHE (marcadores __BUILD__ e __PRECACHE__) são preenchidas por web/build.mjs; a versão é o hash do
 * conteúdo do app.
 *
 * Estratégia: o app inteiro (HTML, CSS, JS, ícones, fonte) entra no pré-cache versionado. Não há pacote de dados nem API: toda conta
 * é feita no aparelho, então depois da primeira visita o app funciona sem rede. Navegações devolvem a casca (SPA) e, sem rede nem
 * cache, /acordes/offline. NUNCA intercepta /api/*, /acordes/api/* nem outros métodos além de GET.
 */
const VERSAO = /*__BUILD__*/ 'dev';
const PRECACHE = /*__PRECACHE__*/ [];

const CACHE_SHELL = `acordes-shell-${VERSAO}`;
// URLs "limpas" (cleanUrls): /acordes/index.html redireciona, e uma resposta redirecionada não pode responder a uma navegação.
const APP_SHELL = '/acordes/';
const OFFLINE = '/acordes/offline';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(CACHE_SHELL);
    await shell.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith('acordes-shell-') && k !== CACHE_SHELL) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // outras origens: sem interceptação
  if (!url.pathname.startsWith('/acordes/') && url.pathname !== '/acordes') return; // fora do escopo do app
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/acordes/api/')) return;
  if (req.mode === 'navigate') {
    if (/\.[a-z0-9]+$/i.test(url.pathname)) return; // arquivos reais: rede normal
    event.respondWith(navegacao(req, url));
    return;
  }
  event.respondWith(estatico(event, req));
});

/** Resposta utilizável em navegações (se veio de um redirecionamento, copia o corpo para uma resposta "limpa"). */
async function limpa(r) {
  if (!r || !r.redirected) return r;
  return new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: r.headers });
}

async function navegacao(req, url) {
  const cache = await caches.open(CACHE_SHELL);
  const caminho = url.pathname.replace(/\/+$/, '') || '/';
  if (caminho === OFFLINE) {
    const off = await cache.match(OFFLINE, { ignoreVary: true });
    if (off) return limpa(off);
  }
  const shell = await cache.match(APP_SHELL, { ignoreVary: true });
  if (shell) return limpa(shell);
  try { return await fetch(req); } catch {
    const off = await cache.match(OFFLINE, { ignoreVary: true });
    return off ? limpa(off) : Response.error();
  }
}

async function estatico(event, req) {
  const cache = await caches.open(CACHE_SHELL);
  const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') event.waitUntil(cache.put(req, res.clone()));
    return res;
  } catch {
    return Response.error();
  }
}
