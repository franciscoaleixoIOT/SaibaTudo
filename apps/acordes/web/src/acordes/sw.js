/* SaibaTudo Acordes — service worker (escopo /acordes/).
 *
 * As constantes VERSAO e PRECACHE (marcadores __BUILD__ e __PRECACHE__) são preenchidas por web/build.mjs; a versão é o hash do
 * conteúdo do app.
 *
 * Estratégia: o app inteiro (HTML, CSS, JS, ícones, fonte) entra no pré-cache versionado. Não há pacote de dados nem API: toda conta
 * é feita no aparelho, então depois da primeira visita o app funciona sem rede. Navegações devolvem a casca (SPA) e, sem rede nem
 * cache, /acordes/offline. NUNCA intercepta /api/* nem /acordes/api/*, e de outros métodos além de GET só o POST do compartilhamento.
 *
 * Compartilhamento (Web Share Target do manifesto): o "Compartilhar" do celular manda um POST para /acordes/compartilhar. Ele é
 * atendido AQUI, sem rede: o texto fica na Cache API deste aparelho e a resposta é um redirecionamento 303 para a tela Música, que
 * lê e apaga o que foi guardado (js/receber.js). O texto nunca entra no endereço nem segue para o servidor.
 */
const VERSAO = /*__BUILD__*/ 'dev';
const PRECACHE = /*__PRECACHE__*/ [];

const CACHE_SHELL = `acordes-shell-${VERSAO}`;
// URLs "limpas" (cleanUrls): /acordes/index.html redireciona, e uma resposta redirecionada não pode responder a uma navegação.
const APP_SHELL = '/acordes/';
const OFFLINE = '/acordes/offline';
// as três primeiras são as mesmas de js/receber.js (o teste confere)
const ROTA_COMPARTILHAR = '/acordes/compartilhar';
const CACHE_RECEBIDO = 'acordes-recebido';
const CHAVE_RECEBIDO = '/acordes/recebido';
const LIMITE_RECEBIDO = 60000;
const TELA_MUSICA = '/acordes/musica';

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
  const url = new URL(req.url);
  if (req.method === 'POST' && url.origin === self.location.origin && url.pathname.replace(/\/+$/, '') === ROTA_COMPARTILHAR) {
    event.respondWith(receberCompartilhado(req));
    return;
  }
  if (req.method !== 'GET') return;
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

/** Guarda neste aparelho o texto compartilhado e leva à tela Música. Não chama a rede; arquivos compartilhados são ignorados. */
async function receberCompartilhado(req) {
  let estado = 'erro';
  try {
    const form = await req.formData();
    const campo = (nome) => { const v = form.get(nome); return typeof v === 'string' ? v.slice(0, LIMITE_RECEBIDO) : ''; };
    const dados = { titulo: campo('title'), texto: campo('text'), url: campo('url') };
    const cache = await caches.open(CACHE_RECEBIDO);
    await cache.put(CHAVE_RECEBIDO, new Response(JSON.stringify(dados), { headers: { 'Content-Type': 'application/json; charset=utf-8' } }));
    estado = '1';
  } catch { estado = 'erro'; }
  return Response.redirect(new URL(`${TELA_MUSICA}?compartilhado=${estado}`, self.location.origin).href, 303);
}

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
