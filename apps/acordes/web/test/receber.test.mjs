// Outras entradas da tela Música: o fragmento do endereço (favorito do navegador), o "Compartilhar" do celular (Web Share Target,
// atendido pelo service worker) e o código do favorito. Em nenhum caminho o texto vai à rede. Os textos usados aqui foram inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { RAIZ, SRC, lerFonte } from './apoio.mjs';
import { CATALOGOS, IDIOMAS } from '../src/acordes/js/i18n/index.js';
import { LIMITE_TEXTO, analisarMusica } from '../src/acordes/js/nucleo/musica.js';
import { CACHE_RECEBIDO, CHAVE_RECEBIDO, MARCA_FRAGMENTO, ROTA_COMPARTILHAR, codigoDoFavorito, destinoDoFavorito, escolherCompartilhado, lerFragmento, limparRecebido, pegarCompartilhado } from '../src/acordes/js/receber.js';
import { manifesto } from '../tools/gerar_manifestos.mjs';

const CIFRA = 'C        G/B\nUm verso inventado, só de teste\nAm   F#m7(b5)\nOutro verso: 100% inventado & “com sinais” #1';
const ORIGEM = 'https://saibatudo.net';

/** Cache API de mentira (só o que o app usa). */
function cachesDeTeste() {
  const caixas = new Map();
  return {
    caixas,
    async open(nome) {
      if (!caixas.has(nome)) caixas.set(nome, new Map());
      const c = caixas.get(nome);
      return { async put(k, r) { c.set(String(k), r); }, async match(k) { return c.get(String(k))?.clone(); }, async delete(k) { return c.delete(String(k)); } };
    },
    async keys() { return [...caixas.keys()]; }
  };
}

/** Carrega o sw.js num contexto isolado e devolve os ouvintes e o que ele pediu à rede. */
function carregarSw() {
  const ouvintes = {};
  const rede = [];
  const caches = cachesDeTeste();
  const self = { addEventListener: (tipo, fn) => { ouvintes[tipo] = fn; }, location: { origin: ORIGEM }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  const fetch = async (...a) => { rede.push(a); throw new Error('sem rede no teste'); };
  vm.runInNewContext(readFileSync(join(SRC, 'sw.js'), 'utf8'), { self, caches, fetch, Response, Request, URL, JSON });
  const enviar = async (request) => {
    let resposta;
    ouvintes.fetch({ request, respondWith: (p) => { resposta = p; }, waitUntil: () => {} });
    return resposta === undefined ? undefined : await resposta;
  };
  return { caches, rede, enviar };
}

const formulario = (campos) => { const f = new FormData(); for (const [k, v] of Object.entries(campos)) f.append(k, v); return f; };
const postar = (campos, caminho = ROTA_COMPARTILHAR) => new Request(`${ORIGEM}${caminho}`, { method: 'POST', body: formulario(campos) });

test('fragmento do endereço: lê #cifra=…, ignora outros, não quebra com endereço estragado e corta no limite', () => {
  assert.deepEqual(lerFragmento(`#${MARCA_FRAGMENTO}${encodeURIComponent(CIFRA)}`), { texto: CIFRA });
  assert.deepEqual(lerFragmento(`${MARCA_FRAGMENTO}${encodeURIComponent(CIFRA)}`), { texto: CIFRA }, 'com ou sem o #');
  for (const outro of ['', '#', '#instalar', '#titulo-pagina', '#c=Am', '#xcifra=Am', null, undefined]) assert.equal(lerFragmento(outro), null, String(outro));
  assert.deepEqual(lerFragmento('#cifra='), { texto: '' });
  assert.deepEqual(lerFragmento('#cifra=%E0%A4%A'), { texto: '' }, 'codificação estragada: vazio, sem erro');
  assert.deepEqual(lerFragmento('#cifra=Am%0D%0AUm%20verso%00%07%1B%0Bfim'), { texto: 'Am\nUm versofim' }, 'CRLF vira LF e os caracteres de controle saem');
  assert.equal(lerFragmento(`#cifra=${'x'.repeat(LIMITE_TEXTO + 500)}`).texto.length, LIMITE_TEXTO);
  // o que chega é só texto: marcação não é interpretada em lugar algum (a tela usa createTextNode)
  const html = '<img src=x onerror=alert(1)>\n<script>alert(2)</script>';
  assert.equal(lerFragmento(`#cifra=${encodeURIComponent(html)}`).texto, html);
  assert.deepEqual(analisarMusica(html).linhas.map((l) => l.tipo), ['letra', 'letra']);
  assert.equal(limparRecebido(7), '');
  assert.equal(limparRecebido('a\tb'), 'a\tb', 'a tabulação fica (alinha as cifras)');
});

test('compartilhado: texto vale; só endereço (no texto ou no campo url) pede o texto; título vira o nome', () => {
  assert.deepEqual(escolherCompartilhado({ titulo: '  Canção   de teste ', texto: CIFRA, url: 'https://exemplo.invalid/p' }), { texto: CIFRA, nome: 'Canção de teste', soUrl: false });
  assert.deepEqual(escolherCompartilhado({ titulo: 'Página', texto: '', url: 'https://exemplo.invalid/p' }), { texto: '', nome: '', soUrl: true });
  assert.deepEqual(escolherCompartilhado({ titulo: 'Página', texto: '  https://exemplo.invalid/p?x=1  ', url: '' }), { texto: '', nome: '', soUrl: true }, 'alguns apps mandam o endereço no campo de texto');
  assert.deepEqual(escolherCompartilhado({ titulo: '', texto: '   \n ', url: '' }), { texto: '', nome: '', soUrl: false });
  for (const lixo of [null, undefined, 'texto', 7, [], { texto: 5, url: {}, titulo: [] }]) assert.deepEqual(escolherCompartilhado(lixo), { texto: '', nome: '', soUrl: false });
  assert.equal(escolherCompartilhado({ texto: 'x'.repeat(LIMITE_TEXTO * 2) }).texto.length, LIMITE_TEXTO);
  assert.equal(escolherCompartilhado({ texto: 'Am', titulo: 'n'.repeat(999) }).nome.length, 120);
  assert.equal(escolherCompartilhado({ texto: 'veja em https://exemplo.invalid/p\nAm  G' }).soUrl, false, 'texto que só cita um endereço é texto');
});

test('service worker: o POST do compartilhamento é guardado no aparelho e vira 303 para a tela Música, sem rede e sem texto no endereço', async () => {
  const sw = carregarSw();
  const r = await sw.enviar(postar({ title: 'Canção de teste', text: CIFRA, url: '' }));
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), `${ORIGEM}/acordes/musica?compartilhado=1`);
  assert.equal(sw.rede.length, 0, 'nenhuma requisição saiu');
  assert.deepEqual(await sw.caches.keys(), [CACHE_RECEBIDO]);
  assert.deepEqual([...sw.caches.caixas.get(CACHE_RECEBIDO).keys()], [CHAVE_RECEBIDO]);
  // a tela pega o que foi guardado e apaga
  const dados = await pegarCompartilhado(sw.caches);
  // o formulário multipart leva as quebras de linha como CRLF (regra do formato); a tela normaliza ao ler
  assert.deepEqual(dados, { titulo: 'Canção de teste', texto: CIFRA.replace(/\n/g, '\r\n'), url: '' });
  assert.deepEqual(escolherCompartilhado(dados), { texto: CIFRA, nome: 'Canção de teste', soUrl: false });
  assert.equal(sw.caches.caixas.get(CACHE_RECEBIDO).size, 0, 'lido uma vez, apagado');
  assert.equal(await pegarCompartilhado(sw.caches), null);
  // com a barra no fim também; só endereço; arquivo é ignorado; texto grande é cortado
  assert.equal((await sw.enviar(postar({ url: 'https://exemplo.invalid/p' }, `${ROTA_COMPARTILHAR}/`))).status, 303);
  assert.deepEqual(escolherCompartilhado(await pegarCompartilhado(sw.caches)), { texto: '', nome: '', soUrl: true });
  await sw.enviar(postar({ text: new Blob(['Am G']), title: 'x'.repeat(LIMITE_TEXTO + 9) }));
  const cortado = await pegarCompartilhado(sw.caches);
  assert.deepEqual([cortado.texto, cortado.titulo.length], ['', LIMITE_TEXTO]);
  assert.equal(sw.rede.length, 0);
});

test('service worker: corpo estragado leva à tela com aviso; outros POST e outras origens não são tocados', async () => {
  const sw = carregarSw();
  const ruim = new Request(`${ORIGEM}${ROTA_COMPARTILHAR}`, { method: 'POST', body: 'isto não é um formulário', headers: { 'Content-Type': 'multipart/form-data; boundary=x' } });
  const r = await sw.enviar(ruim);
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), `${ORIGEM}/acordes/musica?compartilhado=erro`);
  assert.equal(await pegarCompartilhado(sw.caches), null);
  assert.equal(await sw.enviar(postar({ text: 'Am' }, '/acordes/musica')), undefined, 'POST em outra rota: o service worker não responde');
  assert.equal(await sw.enviar(postar({ text: 'Am' }, '/acordes/api/x')), undefined);
  assert.equal(await sw.enviar(new Request(`https://outro.invalid${ROTA_COMPARTILHAR}`, { method: 'POST', body: formulario({ text: 'Am' }) })), undefined, 'outra origem');
  assert.equal(await sw.enviar(new Request(`${ORIGEM}${ROTA_COMPARTILHAR}`, { method: 'PUT', body: 'x' })), undefined);
  assert.equal(sw.rede.length, 0);
  assert.equal(await pegarCompartilhado(null), null, 'navegador sem Cache API');
  assert.equal(await pegarCompartilhado({ open: async () => { throw new Error('bloqueado'); } }), null);
});

test('service worker e tela usam as mesmas constantes; o que é guardado sai em "Apagar os dados" e não é tocado na troca de versão', () => {
  const sw = readFileSync(join(SRC, 'sw.js'), 'utf8');
  assert.ok(sw.includes(`const ROTA_COMPARTILHAR = '${ROTA_COMPARTILHAR}';`));
  assert.ok(sw.includes(`const CACHE_RECEBIDO = '${CACHE_RECEBIDO}';`));
  assert.ok(sw.includes(`const CHAVE_RECEBIDO = '${CHAVE_RECEBIDO}';`));
  assert.ok(sw.includes(`const LIMITE_RECEBIDO = ${LIMITE_TEXTO};`));
  assert.ok(CACHE_RECEBIDO.startsWith('acordes-') && !CACHE_RECEBIDO.startsWith('acordes-shell-'));
  assert.ok(lerFonte('js/ui/config.js').includes("k.startsWith('acordes-')"), 'Configurações apaga todos os caches do app');
  assert.doesNotMatch(sw.slice(sw.indexOf('async function receberCompartilhado'), sw.indexOf('/** Resposta utilizável')), /fetch\(/, 'o compartilhamento não chama a rede');
});

test('manifesto: share_target por POST multipart para uma rota do app, que não dá 404 em GET direto', () => {
  const vercel = JSON.parse(readFileSync(join(RAIZ, 'vercel.json'), 'utf8'));
  const spa = vercel.rewrites.map((r) => ({ rx: new RegExp(`^${r.source.replace(/:[A-Za-z]+\((.*)\)$/, '$1')}$`), destino: r.destination }));
  for (const idioma of IDIOMAS) {
    const m = manifesto(idioma);
    assert.deepEqual(m.share_target, { action: ROTA_COMPARTILHAR, method: 'POST', enctype: 'multipart/form-data', params: { title: 'title', text: 'text', url: 'url' } });
    assert.ok(m.share_target.action.startsWith(m.scope), 'dentro do escopo do app e do service worker');
    assert.ok(m.shortcuts.some((a) => a.url.startsWith('/acordes/musica?')));
  }
  for (const rota of [ROTA_COMPARTILHAR, '/acordes/musica']) assert.equal(spa.find((r) => r.rx.test(rota))?.destino, '/acordes/', `${rota}: casca do app`);
  const app = lerFonte('js/app.js');
  assert.ok(app.includes("url.searchParams.set('compartilhado', 'semapp');") && app.includes('compartilhar\\/?$/'), 'GET direto vira a tela Música com o aviso');
  assert.ok(lerFonte('js/main.js').includes("register('/acordes/sw.js', { scope: '/acordes/' })"));
});

/** Roda o código do favorito numa página de mentira e devolve o que ele abriu. */
function clicarFavorito(codigo, { selecao = '', pres = [] } = {}) {
  const abertos = [];
  const proibido = () => { throw new Error('o favorito não pode chamar a rede'); };
  const window = { getSelection: () => ({ toString: () => selecao }), open: (...a) => { abertos.push(a); return null; } };
  const document = { getElementsByTagName: (tag) => (tag === 'pre' ? pres.map((x) => (typeof x === 'string' ? { innerText: x } : x)) : []) };
  vm.runInNewContext(codigo.slice('javascript:'.length), { window, document, fetch: proibido, XMLHttpRequest: proibido });
  return abertos;
}

test('código do favorito: pega a seleção ou o maior <pre>, abre a tela Música com o texto no fragmento e não faz requisição', () => {
  const codigo = codigoDoFavorito();
  assert.ok(codigo.startsWith('javascript:(function(){') && codigo.endsWith('})();'));
  assert.doesNotMatch(codigo, /[#%\n\r"]|fetch|XMLHttpRequest|sendBeacon|cookie|localStorage|eval|innerHTML|cifraclub|ultimate|querySelector/, 'sem # nem % (o endereço do favorito não é cortado), sem rede e sem seletor de site');
  assert.ok(codigo.includes(`slice(0,${LIMITE_TEXTO})`));
  assert.ok(codigo.length < 600, `${codigo.length} caracteres`);
  // com seleção
  const [[url, alvo]] = clicarFavorito(codigo, { selecao: CIFRA, pres: ['outro texto, maior do que a seleção, que não deve ser usado'.repeat(5)] });
  assert.equal(alvo, '_blank');
  const u = new URL(url);
  assert.equal(u.origin + u.pathname, 'https://saibatudo.net/acordes/musica');
  assert.equal(u.search, '', 'nada na query string: o texto vai só no fragmento, que o navegador não envia');
  assert.deepEqual(lerFragmento(u.hash), { texto: CIFRA });
  // sem seleção: o maior <pre>, por innerText ou textContent
  const semSelecao = clicarFavorito(codigo, { selecao: '  \n', pres: ['curto', CIFRA, { textContent: 'médio médio' }, { innerText: '' }] });
  assert.deepEqual(lerFragmento(new URL(semSelecao[0][0]).hash), { texto: CIFRA });
  assert.deepEqual(lerFragmento(new URL(clicarFavorito(codigo, { pres: [{ textContent: CIFRA }] })[0][0]).hash), { texto: CIFRA });
  // página sem nada: abre a tela, que avisa
  assert.deepEqual(lerFragmento(new URL(clicarFavorito(codigo)[0][0]).hash), { texto: '' });
  // teto de tamanho, o mesmo da tela
  const grande = clicarFavorito(codigo, { selecao: 'Am G\n'.repeat(30000) });
  assert.equal(lerFragmento(new URL(grande[0][0]).hash).texto.length, LIMITE_TEXTO);
  assert.equal(lerFragmento(new URL(clicarFavorito(codigoDoFavorito({ limite: 10 }), { selecao: CIFRA })[0][0]).hash).texto, CIFRA.slice(0, 10));
  assert.ok(codigoDoFavorito({ limite: 9e9 }).includes(`slice(0,${LIMITE_TEXTO})`), 'o teto não passa do limite da tela');
});

test('código do favorito: o destino é o site (ou a própria máquina, em desenvolvimento) e não aceita aspas nem código', () => {
  assert.equal(destinoDoFavorito({ hostname: 'saibatudo.net', origin: 'https://saibatudo.net' }), 'https://saibatudo.net/acordes/musica');
  assert.equal(destinoDoFavorito({ hostname: 'saibatudo-acordes.vercel.app', origin: 'https://saibatudo-acordes.vercel.app' }), 'https://saibatudo.net/acordes/musica');
  assert.equal(destinoDoFavorito({ hostname: '127.0.0.1', origin: 'http://127.0.0.1:4173' }), 'http://127.0.0.1:4173/acordes/musica');
  assert.equal(destinoDoFavorito(undefined), 'https://saibatudo.net/acordes/musica');
  const local = codigoDoFavorito({ destino: 'http://127.0.0.1:4173/acordes/musica' });
  assert.equal(new URL(clicarFavorito(local, { selecao: 'Am' })[0][0]).origin, 'http://127.0.0.1:4173');
  const malicioso = codigoDoFavorito({ destino: "https://saibatudo.net/x');alert(1);('" });
  assert.doesNotMatch(malicioso, /alert\(/);
  const abertos = clicarFavorito(malicioso, { selecao: 'Am' });
  assert.equal(abertos.length, 1);
  assert.equal(new URL(abertos[0][0]).origin, 'https://saibatudo.net');
});

test('tela: favorito para arrastar, código para copiar, recados e os dois sites de busca, nos cinco idiomas', async () => {
  const { urlDaBusca } = await import('../src/acordes/js/ui/musica.js');
  assert.equal(urlDaBusca('Canção de teste', 'ultimate'), 'https://www.ultimate-guitar.com/search.php?search_type=title&value=Can%C3%A7%C3%A3o%20de%20teste');
  assert.equal(urlDaBusca('  ', 'ultimate'), 'https://www.ultimate-guitar.com/');
  assert.equal(urlDaBusca('a&value=b#c', 'ultimate'), 'https://www.ultimate-guitar.com/search.php?search_type=title&value=a%26value%3Db%23c');
  assert.equal(urlDaBusca('x', 'constructor'), urlDaBusca('x'), 'site desconhecido cai no primeiro');
  const tela = lerFonte('js/ui/musica.js');
  assert.ok(tela.includes("href: codigo, draggable: 'true'") && tela.includes('e.preventDefault(); toast(t(\'musica.favorito.arraste\'))'), 'o link do favorito não roda dentro do app');
  assert.ok(tela.includes('readonly: true, value: codigo'));
  assert.ok(tela.includes('history.replaceState(history.state') && tela.includes("url.searchParams.delete('compartilhado')"), 'o fragmento e a marca saem do endereço');
  assert.doesNotMatch(tela, /location\.hash\s*=|innerHTML|\bfetch\(/);
  // a CSP não foi afrouxada para o favorito
  const csp = JSON.parse(readFileSync(join(RAIZ, 'vercel.json'), 'utf8')).headers.flatMap((x) => x.headers).find((x) => x.key === 'Content-Security-Policy').value;
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.doesNotMatch(csp, /unsafe|https?:/);
  for (const idioma of IDIOMAS) {
    const m = CATALOGOS[idioma].musica;
    assert.match(m.procurarUg, /Ultimate Guitar/);
    assert.deepEqual(Object.keys(m.receber), ['dica', 'recebida', 'nada', 'soUrl', 'semApp']);
    assert.deepEqual(Object.keys(m.favorito), ['titulo', 'ajuda', 'link', 'arraste', 'codigo', 'codigoAjuda', 'copiar', 'copiado', 'naoCopiou']);
    assert.ok(m.favorito.ajuda.includes('#') && m.receber.soUrl.length > 60, idioma);
  }
});
