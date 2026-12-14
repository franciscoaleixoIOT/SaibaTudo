import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { htmlBuscaVazia, htmlCarregando, htmlErroCarga } from '../src/reforma-tributaria/js/estados.js';
import { IDIOMAS, catalogo } from '../src/reforma-tributaria/js/i18n.js';

const RAIZ = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const SRC = resolve(RAIZ, 'web/src/reforma-tributaria');
const DADOS_DIR = resolve(RAIZ, 'data/reforma-tributaria');
const lerSrc = (rel) => readFileSync(resolve(SRC, rel), 'utf8');

const CHAVES_NOVAS = ['carregando', 'dadosCarregados', 'erroCargaTitulo', 'erroCargaTexto', 'tentarNovamente', 'buscaVazia', 'limparBusca'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

test('i18n: os 5 catálogos têm as chaves dos estados de carga, erro e busca vazia', () => {
  for (const idioma of IDIOMAS) {
    const c = catalogo(idioma);
    for (const chave of CHAVES_NOVAS) {
      assert.equal(typeof c[chave], 'string', `${idioma}.${chave}`);
      assert.ok(c[chave].trim().length > 0, `${idioma}.${chave} vazio`);
    }
  }
});

test('estados: HTML de erro e busca vazia localizados nos 5 idiomas, com botões de ação e escape', () => {
  for (const idioma of IDIOMAS) {
    const c = catalogo(idioma);
    const erro = htmlErroCarga(c, new Error('HTTP 503 em manifest.json'));
    assert.match(erro, /data-acao="recarregar"/, idioma);
    assert.ok(erro.includes(esc(c.tentarNovamente)), idioma);
    assert.ok(erro.includes(esc(c.erroCargaTitulo)), idioma);
    assert.ok(erro.includes(esc(c.erroCargaTexto)), idioma);
    assert.match(erro, /class="btn btn-contorno"/, idioma);
    assert.match(erro, /HTTP 503 em manifest\.json/, idioma);

    const vazio = htmlBuscaVazia(c);
    assert.match(vazio, /data-acao="limpar-busca"/, idioma);
    assert.match(vazio, /<svg/, idioma);
    assert.ok(vazio.includes(esc(c.buscaVazia)), idioma);
    assert.ok(vazio.includes(esc(c.limparBusca)), idioma);
    assert.match(vazio, /class="btn btn-contorno"/, idioma);
  }
  const hostil = htmlErroCarga(catalogo('pt-BR'), { message: '<script>alert("x")</script>' });
  assert.ok(!hostil.includes('<script>'));
  assert.match(hostil, /&lt;script&gt;/);
  assert.match(htmlCarregando(), /estado-carregando/);
  assert.match(htmlCarregando(), /aria-hidden="true"/);
  assert.match(htmlCarregando(), /skel-card/);
});

test('fiação estática: aria-live, tokens CSS, alvo de toque 44px, precache e reuso de carregarPacote', () => {
  const html = lerSrc('index.html');
  assert.match(html, /id="status-carga"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(html, /id="lista-transicao"[^>]*aria-live="polite"/);
  assert.match(html, /id="lista-novidades"[^>]*aria-live="polite"/);

  const css = lerSrc('css/app.css');
  assert.match(css, /\.bloco-erro\s*\{[^}]*var\(--err-c\)/);
  assert.match(css, /\.estado-vazio\s*\{[^}]*var\(--surface\)/);
  assert.match(css, /\.skel\s*\{[^}]*var\(--surface-v\)/);
  assert.match(lerSrc('css/base.css'), /\.btn\s*\{[^}]*min-height:\s*44px/);

  assert.match(lerSrc('sw.js'), /js\/estados\.js/);

  const app = lerSrc('js/app.js');
  assert.match(app, /async function iniciarCarga[\s\S]*?await carregarPacote\(\)/);
  assert.match(app, /data-acao="recarregar"|acao === 'recarregar'/);
});

// ---- Integração com DOM mínimo (sem dependências): carga, falha, retry e busca vazia ----

let focoAtual = null;
const elementos = new Map();
function porId(id) {
  if (!elementos.has(id)) {
    const el = {
      id,
      innerHTML: '',
      textContent: '',
      value: '',
      checked: false,
      hidden: false,
      disabled: false,
      tabIndex: 0,
      placeholder: '',
      title: '',
      href: '',
      dataset: {},
      listeners: {},
      classList: { toggle() {}, add() {}, remove() {} },
      style: { setProperty() {} },
      setAttribute() {},
      removeAttribute() {},
      addEventListener(t, fn) { (el.listeners[t] ||= []).push(fn); },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      focus() { focoAtual = el; },
      scrollIntoView() {},
    };
    elementos.set(id, el);
  }
  return elementos.get(id);
}

const CONTAINERS = { assistente: 'resultado-assistente', tabelas: 'lista-tabelas', transicao: 'lista-transicao', novidades: 'lista-novidades' };

globalThis.document = {
  documentElement: { lang: '', setAttribute() {}, removeAttribute() {}, style: { setProperty() {} } },
  title: '',
  activeElement: null,
  getElementById: porId,
  querySelectorAll: () => [],
  querySelector(sel) {
    const m = sel.match(/^#painel-(\w+) button\[data-acao="recarregar"\]$/);
    if (m && porId(CONTAINERS[m[1]]).innerHTML.includes('data-acao="recarregar"')) {
      return { focus() { focoAtual = `retry:${m[1]}`; } };
    }
    return null;
  },
};
globalThis.window = { addEventListener() {} };
Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null, setItem() {} }, configurable: true });
globalThis.location = { search: '', hash: '', pathname: '/reforma-tributaria/', protocol: 'https:', hostname: 'localhost', href: 'https://localhost/reforma-tributaria/' };
globalThis.history = { replaceState() {} };

let modoFetch = 'erro';
let liberarFetch;
const portaFetch = new Promise((r) => { liberarFetch = r; });
globalThis.fetch = async (url) => {
  await portaFetch;
  if (modoFetch === 'erro') return { ok: false, status: 503 };
  const rel = String(url).replace('/reforma-tributaria/data/', '');
  return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(resolve(DADOS_DIR, rel), 'utf8')) };
};

await import('../src/reforma-tributaria/js/app.js');

const aguardar = () => new Promise((r) => setTimeout(r, 15));
const disparar = (el, tipo, ev) => (el.listeners[tipo] || []).forEach((fn) => fn(ev));
const evClickAcao = (acao) => ({ target: { closest: (sel) => (sel === 'button[data-acao]' ? { dataset: { acao } } : null) } });
const cPt = catalogo('pt-BR');

test('carga: esqueleto visível nas 4 abas dependentes do pacote enquanto carrega', () => {
  for (const id of Object.values(CONTAINERS)) {
    assert.match(porId(id).innerHTML, /estado-carregando/, id);
    assert.match(porId(id).innerHTML, /skel-card/, id);
  }
  assert.equal(porId('status-carga').textContent, cPt.carregando);
});

test('falha de carga: aviso + Tentar novamente em todas as abas afetadas, status e foco no retry', async () => {
  liberarFetch();
  await aguardar();
  for (const id of Object.values(CONTAINERS)) {
    assert.match(porId(id).innerHTML, /data-acao="recarregar"/, id);
    assert.ok(porId(id).innerHTML.includes(cPt.erroCargaTitulo), id);
    assert.ok(porId(id).innerHTML.includes(cPt.tentarNovamente), id);
    assert.match(porId(id).innerHTML, /HTTP 503/, id);
  }
  assert.ok(porId('status-carga').textContent.includes(cPt.erroCargaTitulo));
  assert.equal(focoAtual, 'retry:assistente');
  assert.match(porId('resultado-simulador').innerHTML, /res-calc/);

  porId('input-pergunta').value = 'Como funciona o Cashback?';
  disparar(porId('form-busca'), 'submit', { preventDefault() {} });
  assert.match(porId('resultado-assistente').innerHTML, /data-acao="recarregar"/);
});

test('Tentar novamente reusa carregarPacote: sucesso restaura as abas e anuncia status', async () => {
  modoFetch = 'ok';
  disparar(porId('conteudo'), 'click', evClickAcao('recarregar'));
  await aguardar();
  for (const id of Object.values(CONTAINERS)) {
    assert.ok(!porId(id).innerHTML.includes('data-acao="recarregar"'), id);
    assert.ok(!porId(id).innerHTML.includes('estado-carregando'), `esqueleto ficou em ${id}`);
  }
  assert.match(porId('lista-tabelas').innerHTML, /contagem-tabela/);
  assert.match(porId('lista-transicao').innerHTML, /class="card"/);
  assert.match(porId('lista-novidades').innerHTML, /class="card"/);
  assert.ok(porId('meta-pacote').textContent.length > 0);
  assert.equal(porId('status-carga').textContent, cPt.dadosCarregados);
  assert.equal(focoAtual?.id, 'tab-assistente');
});

test('busca sem resultado: ícone + texto + Limpar busca; limpar restaura a lista e foca o filtro', () => {
  porId('input-tabela').value = 'zzz-sem-correspondencia-xyz';
  disparar(porId('input-tabela'), 'input', {});
  const html = porId('lista-tabelas').innerHTML;
  assert.match(html, /data-acao="limpar-busca"/);
  assert.match(html, /<svg/);
  assert.ok(html.includes(cPt.buscaVazia));
  assert.ok(html.includes(cPt.limparBusca));
  assert.ok(!html.includes('contagem-tabela'));

  disparar(porId('conteudo'), 'click', evClickAcao('limpar-busca'));
  assert.equal(porId('input-tabela').value, '');
  assert.match(porId('lista-tabelas').innerHTML, /contagem-tabela/);
  assert.equal(focoAtual, porId('input-tabela'));
});
test('consulta de código e resposta exata (simulação, anexo, busca de produto) não oferecem "Explicar com IA" e dizem por quê; as outras respostas oferecem', () => {
  const perguntar = (q) => {
    porId('input-pergunta').value = q;
    disparar(porId('form-busca'), 'submit', { preventDefault() {} });
    return porId('resultado-assistente').innerHTML;
  };
  const semIa = [
    'Consultar NCM 02071100', 'cClassTrib 200034', 'CST 200', 'Consultar NBS 1.0101.11.00', 'NCM 99999999', // consulta de código
    'Simular IBS e CBS de R$ 10.000 em 2033', 'Calcular o IBS de uma venda de 5 mil', // simulação
    'Quanto de cashback recebo numa conta de luz de R$ 200?', // conta com valor dentro de um tema
    'O que tem no Anexo XV?', 'Quais alimentos estão na Cesta Básica com alíquota zero?', 'Qual o imposto do tomate?', // anexo
    'Qual o imposto da carne?', 'Qual o imposto do leite?', // busca de produto
  ];
  for (const q of semIa) {
    const html = perguntar(q);
    assert.match(html, /class="resposta/, q);
    assert.ok(!html.includes('btn-explicar-ia'), `${q}: botão de IA oferecido`);
    assert.ok(!html.includes(cPt.iaConsent), `${q}: aviso de envio à nuvem sem botão`);
    assert.ok(!html.includes('id="area-ia"'), q);
    assert.ok(html.includes(esc(cPt.iaSemExata)), `${q}: falta a frase que explica a ausência da IA`);
    assert.match(html, /id="btn-copiar"/, `${q}: copiar continua`);
    assert.ok(html.includes(cPt.relatar), `${q}: relatar continua`);
  }
  for (const q of ['Como funciona o Cashback?', 'O que é cashback?', 'Como funciona o split payment?', 'O que é o Imposto Seletivo?', 'O que muda em 2026?']) {
    const html = perguntar(q);
    assert.match(html, /id="btn-explicar-ia"/, q);
    assert.ok(html.includes(cPt.iaConsent), q);
    assert.match(html, /id="area-ia"/, q);
    assert.ok(!html.includes(esc(cPt.iaSemExata)), `${q}: frase de "sem IA" numa resposta com IA`);
  }
  // pedido de fraude: recusa local, sem botão e sem a frase (não é resposta da base)
  const recusa = perguntar('Como sonegar imposto numa venda de R$ 1.000?');
  assert.ok(!recusa.includes('btn-explicar-ia') && !recusa.includes(esc(cPt.iaSemExata)));
});
