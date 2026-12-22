// Build do site: estrutura do dist, service worker preenchido, CSP estrita, nada de rede externa, manifestos em dia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, SRC, WEB } from './apoio.mjs';
import { CATALOGOS, IDIOMAS } from '../src/acordes/js/i18n/index.js';
import { arquivoDoManifesto, manifesto, textoDoManifesto } from '../tools/gerar_manifestos.mjs';

const DIST = join(WEB, 'dist', 'acordes');
execFileSync(process.execPath, [join(WEB, 'build.mjs')], { cwd: WEB, stdio: 'pipe' });

const todos = (pasta) => readdirSync(pasta, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? todos(join(pasta, d.name)) : [join(pasta, d.name)]));
const ler = (...p) => readFileSync(join(DIST, ...p), 'utf8');
const vercel = JSON.parse(readFileSync(join(RAIZ, 'vercel.json'), 'utf8'));
const cabecalho = (nome) => vercel.headers.flatMap((h) => h.headers).find((h) => h.key.toLowerCase() === nome.toLowerCase())?.value;

test('o dist tem as páginas, os manifestos, o service worker, a marca e a fonte', () => {
  for (const f of ['index.html', 'offline.html', 'sw.js', 'css/base.css', 'css/app.css', 'js/main.js', 'js/app.js', 'js/theme-init.js', 'js/build-info.js',
    'js/nucleo/posicoes.js', 'js/nucleo/tensao.js', 'js/audio-analise.js', 'js/microfone.js', 'js/acervo.js', 'js/acervo/dados.js', 'js/nucleo/audio/afinador.js', 'js/nucleo/audio/trabalhador.js', 'js/nucleo/audio/reconhecer.js', 'js/nucleo/audio/fft.js', 'js/i18n/catalogos/fr.js', 'fonts/poppins-semibold.woff', 'brand/acordes-icon.svg', 'brand/pwa-acordes-512.png',
    'brand/pwa-acordes-maskable-512.png', 'brand/apple-touch-icon-180.png', 'brand/favicon-32.png', 'brand/og-acordes-1200.png']) {
    assert.ok(existsSync(join(DIST, ...f.split('/'))), `falta ${f}`);
  }
  for (const idioma of IDIOMAS) assert.ok(existsSync(join(DIST, idioma === 'pt-BR' ? 'manifest.webmanifest' : `manifest.${idioma}.webmanifest`)), `manifesto ${idioma}`);
  assert.ok(!existsSync(join(DIST, 'test')) && !todos(DIST).some((f) => /\.(map|md|mjs)$/.test(f)), 'nada de teste, mapa ou script de build no dist');
});

test('o service worker sai com a versão e a lista de pré-cache preenchidas', () => {
  const sw = ler('sw.js');
  const versao = sw.match(/const VERSAO = "([0-9a-f]{12})";/)?.[1];
  assert.ok(versao, 'versão (hash) no sw.js');
  assert.ok(ler('js', 'build-info.js').includes(`BUILD = "${versao}"`), 'a mesma versão em build-info.js');
  const lista = JSON.parse(sw.slice(sw.indexOf('const PRECACHE = ') + 17, sw.indexOf('];', sw.indexOf('const PRECACHE = ')) + 1));
  assert.ok(lista.length >= 40, `pré-cache com ${lista.length} URLs`);
  for (const url of lista) {
    assert.ok(url.startsWith('/acordes/'), url);
    const rel = url === '/acordes/' ? 'index.html' : url.slice('/acordes/'.length);
    assert.ok(existsSync(join(DIST, ...rel.split('/'))) || existsSync(join(DIST, `${rel}.html`)), `pré-cache aponta para arquivo que não existe: ${url}`);
  }
  // tudo o que a página carrega está no pré-cache: o app funciona offline depois da primeira visita
  for (const f of todos(join(DIST, 'js')).concat(todos(join(DIST, 'css')))) {
    const url = `/acordes/${f.slice(DIST.length + 1).replace(/\\/g, '/')}`;
    assert.ok(lista.includes(url), `fora do pré-cache: ${url}`);
  }
  assert.ok(lista.includes('/acordes/fonts/poppins-semibold.woff') && lista.includes('/acordes/'));
});

test('CSP estrita e cabeçalhos de segurança no vercel.json', () => {
  const csp = cabecalho('Content-Security-Policy');
  assert.ok(csp, 'CSP presente');
  const d = Object.fromEntries(csp.split(';').map((p) => p.trim().split(/\s+/)).map(([k, ...v]) => [k, v.join(' ')]));
  assert.equal(d['default-src'], "'self'");
  assert.equal(d['script-src'], "'self'");
  assert.equal(d['style-src'], "'self'");
  assert.equal(d['connect-src'], "'self'");
  assert.equal(d['object-src'], "'none'");
  assert.equal(d['frame-ancestors'], "'none'");
  assert.equal(d['worker-src'], "'self'", 'o worker do reconhecimento de áudio é um arquivo do próprio site');
  assert.equal(d['media-src'], 'blob:', 'o player só toca o arquivo que a pessoa escolheu (endereço blob:), nada de fora');
  assert.match(cabecalho('Permissions-Policy'), /microphone=\(self\)/, 'microfone liberado só na própria origem para o afinador local');
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval|https?:|\*/);
  assert.equal(cabecalho('X-Content-Type-Options'), 'nosniff');
  assert.ok(cabecalho('Referrer-Policy'));
  assert.ok(cabecalho('Permissions-Policy'));
  assert.deepEqual(Object.keys(vercel.functions || {}), ['api/explicar.js'], 'única função serverless permitida: Professor IA opt-in');
  assert.ok(existsSync(join(RAIZ, 'api', 'explicar.js')), 'endpoint opt-in api/explicar.js presente');
});

test('HTML e CSS sem nada inline e sem recurso de fora', () => {
  for (const arq of ['index.html', 'offline.html']) {
    const html = ler(arq);
    assert.doesNotMatch(html, /<style|style=|\son[a-z]+=|="javascript:/i, `${arq}: nada inline (CSP)`);
    assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/i, `${arq}: script só por arquivo`);
    for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const url = m[1];
      if (url.startsWith('#') || /^https:\/\/saibatudo\.net\/acordes\//.test(url)) continue; // canonical, hreflang e Open Graph
      assert.ok(url.startsWith('/acordes/'), `${arq}: recurso fora do app: ${url}`);
      if (!url.includes('?') && url !== '/acordes/') assert.ok(existsSync(join(DIST, ...url.slice('/acordes/'.length).split('/'))), `${arq}: ${url} não existe`);
    }
  }
  const html = ler('index.html');
  assert.match(html, /<html lang="pt-BR">/);
  for (const idioma of IDIOMAS) assert.match(html, new RegExp(`hreflang="${idioma}"`));
  assert.match(html, /<a class="skip" href="#conteudo">/);
});

test('nenhum arquivo do site chama rede externa, CDN, análise de acesso ou anúncio', () => {
  for (const f of todos(DIST).filter((x) => /\.(js|css|html|webmanifest|svg)$/.test(x))) {
    const s = readFileSync(f, 'utf8');
    const externos = [...s.matchAll(/https?:\/\/[a-z0-9.-]+/gi)].map((m) => m[0]).filter((u) => !/^https?:\/\/(saibatudo\.net|www\.w3\.org|127\.0\.0\.1|localhost)$/i.test(u));
    // única exceção: a tela Música tem o endereço de dois sites de cifras em links que abrem em outra aba (o app não o chama: musica-tela.test.mjs)
    // e o pacote do acervo tem o endereço de onde cada letra foi conferida, mostrado como link de crédito (acervo.test.mjs)
    const permitidos = f.endsWith(join('js', 'ui', 'musica.js')) ? ['https://www.cifraclub.com.br', 'https://www.ultimate-guitar.com']
      : f.endsWith(join('js', 'acervo', 'dados.js')) ? ['https://pt.wikisource.org', 'https://en.wikisource.org', 'https://es.wikipedia.org'] : [];
    assert.deepEqual(externos.filter((u) => !permitidos.includes(u)), [], f.slice(DIST.length));
    assert.doesNotMatch(s, /googletagmanager|google-analytics|gtag\(|doubleclick|adsbygoogle|facebook\.net|hotjar|sentry/i, f.slice(DIST.length));
  }
  // fetch é permitido SOMENTE em js/ia-professor.js e SOMENTE para a mesma origem (/acordes/api/explicar); nenhum outro arquivo faz rede
  for (const f of todos(join(SRC, 'js'))) {
    const s = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
    const permiteFetch = f.endsWith('ia-professor.js');
    assert.doesNotMatch(s, permiteFetch ? /XMLHttpRequest|WebSocket|sendBeacon|EventSource|document\.write|\beval\(|new Function/ : /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|document\.write|\beval\(|new Function/, f.slice(SRC.length));
    if (permiteFetch) assert.ok(s.includes("'/acordes/api/explicar'") && !/https?:\/\//.test(s), 'ia-professor.js só chama /acordes/api/explicar na mesma origem');
    // innerHTML só em icons.js, com os desenhos fixos do próprio arquivo (nunca com dado do usuário)
    if (!f.endsWith('icons.js')) assert.doesNotMatch(s, /innerHTML|insertAdjacentHTML|outerHTML/, f.slice(SRC.length));
  }
});

test('manifestos: gerados dos catálogos, em dia, com ícones que existem', () => {
  for (const idioma of IDIOMAS) {
    assert.equal(readFileSync(arquivoDoManifesto(idioma), 'utf8').replace(/\r\n/g, '\n'), textoDoManifesto(idioma), `manifesto ${idioma} desatualizado: rode node tools/gerar_manifestos.mjs`);
    const m = manifesto(idioma);
    assert.equal(m.scope, '/acordes/');
    assert.equal(m.id, '/acordes/');
    assert.equal(m.lang, idioma);
    assert.ok(m.start_url.startsWith('/acordes/'));
    assert.ok(m.icons.some((i) => i.purpose === 'maskable') && m.icons.some((i) => i.sizes === '512x512'));
    for (const i of m.icons) assert.ok(existsSync(join(DIST, ...i.src.slice('/acordes/'.length).split('/'))), i.src);
  }
});

test('o site é leve: JS e CSS abaixo de 600 KB e nenhum arquivo acima de 300 KB', () => {
  const pesos = todos(DIST).map((f) => [f.slice(DIST.length), statSync(f).size]);
  const codigo = pesos.filter(([f]) => /\.(js|css)$/.test(f)).reduce((s, [, n]) => s + n, 0);
  assert.ok(codigo < 600 * 1024, `JS+CSS: ${Math.round(codigo / 1024)} KB`);
  for (const [f, n] of pesos) assert.ok(n < 300 * 1024, `${f}: ${Math.round(n / 1024)} KB`);
});

test('privacidade: enquanto existir o Professor IA, os textos dos cinco idiomas dizem o que ele envia', async () => {
  const nome = { 'pt-BR': /Professor IA/, en: /AI Teacher/, es: /Profesor IA/, de: /KI-Lehrer/, fr: /Prof IA/ };
  const falso = /não envia nada|sends nothing|no envía nada|sendet nichts|n'envoie rien|sem servidor|no server|sin servidor|kein Server|sans serveur/i;
  for (const [idioma, rx] of Object.entries(nome)) {
    for (const texto of [CATALOGOS[idioma].config.privacidadeTexto, CATALOGOS[idioma].sobre.privacidade.texto]) {
      assert.match(texto, rx, idioma);
      assert.doesNotMatch(texto, falso, idioma);
    }
  }
});
