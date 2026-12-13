// Tema e topo iguais aos dos outros apps SaibaTudo: as mesmas conferências de tests/tema.test.mjs (raiz), para o app já
// nascer pronto para entrar lá. O tema é do site (st26:prefs); a chave própria do app é sta:prefs.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { lerFonte } from './apoio.mjs';

function rodar(guardado) {
  const dados = new Map(Object.entries(guardado).map(([k, v]) => [k, JSON.stringify(v)]));
  const atributos = new Map();
  const ouvintes = {};
  vm.runInNewContext(lerFonte('js/theme-init.js'), {
    localStorage: { getItem: (k) => dados.get(k) ?? null },
    document: { documentElement: { setAttribute: (k, v) => atributos.set(k, v), removeAttribute: (k) => atributos.delete(k), style: { setProperty: () => {} } } },
    window: { addEventListener: (tipo, f) => { ouvintes[tipo] = f; } }
  });
  return { tema: () => atributos.get('data-theme') ?? null, dados, ouvintes };
}

test('o tema da página principal vale', () => {
  assert.equal(rodar({ 'st26:prefs': { tema: 'CLARO' } }).tema(), 'light');
  assert.equal(rodar({ 'st26:prefs': { tema: 'ESCURO' } }).tema(), 'dark');
  assert.equal(rodar({}).tema(), null);
  assert.equal(rodar({ 'st26:prefs': { tema: 'CLARO' }, 'sta:prefs': { tema: 'SISTEMA' } }).tema(), 'light');
  assert.equal(rodar({ 'st26:prefs': { tema: 'SISTEMA' }, 'sta:prefs': { tema: 'ESCURO' } }).tema(), null);
  assert.equal(rodar({ 'sta:prefs': { tema: 'ESCURO' } }).tema(), 'dark');
});

test('troca em outra aba é aplicada, e a volta pelo histórico também', () => {
  const p = rodar({ 'st26:prefs': { tema: 'ESCURO' } });
  p.dados.set('st26:prefs', JSON.stringify({ tema: 'SISTEMA' }));
  p.ouvintes.storage({ key: 'st26:prefs' });
  assert.equal(p.tema(), null);
  p.dados.set('st26:prefs', JSON.stringify({ tema: 'CLARO' }));
  p.ouvintes.pageshow({ persisted: true });
  assert.equal(p.tema(), 'light');
});

test('botão de tema e link para a página principal no topo', async () => {
  const fonte = lerFonte('js/app.js');
  assert.match(fonte, /id: 'btn-tema', class: 'btn-tema'/);
  assert.match(fonte, /class: 'appbar-portal', href: urlPortal\(\)/);
  assert.match(fonte, /urlPortal = \(idioma = idiomaAtual\(\)\) => \(idioma === 'pt-BR' \? '\/' : `\/\$\{idioma\}\/`\)/);
  const css = lerFonte('css/app.css');
  assert.match(css, /\.btn-tema \{/);
  assert.match(css, /\.appbar-portal \{/);
  const { proximoTema } = await import('../src/acordes/js/prefs.js');
  assert.deepEqual(['SISTEMA', 'CLARO', 'ESCURO'].map(proximoTema), ['CLARO', 'ESCURO', 'SISTEMA']);
  assert.equal(proximoTema('invalido'), 'SISTEMA');
});

test('as duas cores de tema do navegador (claro e escuro) estão no HTML', () => {
  for (const arq of ['index.html', 'offline.html']) {
    const html = lerFonte(arq);
    assert.match(html, /<meta name="theme-color" media="\(prefers-color-scheme: light\)" content="#FFFFFF">/);
    assert.match(html, /<meta name="theme-color" media="\(prefers-color-scheme: dark\)" content="#0C2340">/);
    assert.match(html, /<script src="\/acordes\/js\/theme-init\.js"><\/script>/);
  }
});

test('preferências do app leem, gravam e apagam o tema do site', async () => {
  const dados = new Map();
  globalThis.localStorage = { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, String(v)), removeItem: (k) => dados.delete(k) };
  try {
    const prefs = await import('../src/acordes/js/prefs.js');
    const site = () => JSON.parse(dados.get('st26:prefs') ?? 'null');
    dados.set('st26:prefs', JSON.stringify({ tema: 'CLARO', uf: 'SP' }));
    assert.equal(prefs.carregar().tema, 'CLARO');
    prefs.salvar({ ...prefs.carregar(), tema: 'ESCURO' });
    assert.deepEqual(site(), { tema: 'ESCURO', uf: 'SP' }, 'grava o tema sem perder as outras preferências do site');
    prefs.apagar();
    assert.deepEqual(site(), { tema: 'ESCURO', uf: 'SP' }, 'não apaga preferências de outro app');
    dados.set('st26:prefs', JSON.stringify({ tema: 'ESCURO' }));
    prefs.apagar();
    assert.equal(site(), null);
  } finally { delete globalThis.localStorage; }
});

test('topo no celular: o nome do app não é cortado (faixa compacta até 800 px, como nos outros apps)', () => {
  const css = lerFonte('css/app.css');
  const i = css.indexOf('@media (max-width: 800px) {');
  assert.ok(i > 0, 'faixa compacta até 800 px');
  const bloco = css.slice(i, css.indexOf('\n}', i));
  assert.match(bloco, /\.appbar-titulo \{[^}]*white-space: normal;[^}]*overflow: visible;[^}]*text-overflow: clip;/, 'o título quebra em linhas em vez de ganhar reticências');
  assert.match(bloco, /\.appbar-logo \{ width: 28px; height: 28px;/);
  assert.match(bloco, /\.appbar-sub, \.appbar-portal-rot, \.tema-rot, \.appbar-idioma > \.btn-icone \{ display: none; \}/, 'controles só com ícone');
  assert.match(css, /@media \(max-width: 380px\) \{ \.appbar-logo \{ display: none; \} \}/);
  // nenhuma regra de tela estreita esconde o nome do app
  assert.doesNotMatch(css, /\.appbar-(titulo|textos|marca)[^{}]*\{[^}]*display: none/);
  // os controles que perdem o rótulo continuam com nome acessível
  const app = lerFonte('js/app.js');
  assert.match(app, /class: 'appbar-portal', href: urlPortal\(\), 'aria-label': t\('app\.portalAria'\)/);
  assert.match(app, /t\('app\.temaAria'/);
});
