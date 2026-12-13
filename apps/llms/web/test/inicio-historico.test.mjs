// Histórico de perguntas na tela inicial, exercitado de verdade (viewInicio montada num DOM mínimo, sem navegador; docs/PADRAO_ASSISTENTE.md):
// a pergunta trazida pelas setas ▲▼ ou pelas teclas ↑/↓ fica PRONTA PARA ENVIAR (botão de enviar ligado, X de limpar visível) e o X de limpar
// volta à caixa em branco. Defeito de 13/12/2026 (o mesmo corrigido em Química em 12/12): o X apagava o texto mas não a posição no histórico,
// e a ▲ seguinte pulava para uma pergunta mais antiga em vez de trazer a última.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE, CHAVE_TESTE_B64, fetchDeDisco } from './support.mjs';

// ---- DOM mínimo: só o que dom.js, componentes.js, o explorador e inicio.js usam
class Node {
  constructor() { this.childNodes = []; this.parentNode = null; }
  append(...nos) { for (const n of nos) { if (n instanceof Fragmento) { this.append(...n.childNodes.splice(0)); continue; } const no = n instanceof Node ? n : new Texto(String(n)); no.parentNode?.remover(no); no.parentNode = this; this.childNodes.push(no); } }
  appendChild(no) { this.append(no); return no; }
  remover(no) { const i = this.childNodes.indexOf(no); if (i >= 0) this.childNodes.splice(i, 1); no.parentNode = null; }
  remove() { this.parentNode?.remover(this); }
  replaceChildren(...nos) { for (const c of this.childNodes.splice(0)) c.parentNode = null; this.append(...nos); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get children() { return this.childNodes.filter((c) => c instanceof Elemento); }
  get options() { return this.querySelectorAll("option"); }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.replaceChildren(...(v === '' ? [] : [new Texto(String(v))])); }
  get isConnected() { return false; } // sem layout: ajustarAltura() não mede nada
  querySelectorAll(sel) { const achados = []; todos(this, casa(sel), achados); return achados; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
}
class Texto extends Node { constructor(t) { super(); this.t = t; } get textContent() { return this.t; } set textContent(v) { this.t = String(v); } }
class Fragmento extends Node {}
const nada = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : nada), apply: () => nada, set: () => true });
class Elemento extends Node {
  constructor(tag) {
    super(); this.tagName = tag.toUpperCase(); this.attrs = new Map(); this.ouvintes = new Map(); this.className = ''; this.value = ''; this.disabled = false; this.hidden = false;
    this.style = { setProperty() {} }; this.dataset = {}; this.selectionStart = 0; this.selectionEnd = 0; this.clientWidth = 0; this.clientHeight = 0;
    const classes = () => new Set(this.className.split(/\s+/).filter(Boolean));
    this.classList = {
      add: (c) => { this.className = [...classes().add(c)].join(' '); }, remove: (c) => { const s = classes(); s.delete(c); this.className = [...s].join(' '); },
      contains: (c) => classes().has(c), toggle: (c, on = !classes().has(c)) => { this.classList[on ? 'add' : 'remove'](c); return on; }
    };
    if (tag === 'template') this.content = new Fragmento();
  }
  set innerHTML(_) { this.content?.replaceChildren(new Elemento('svg')); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'id') this.id = String(v); }
  getAttribute(k) { return this.attrs.get(k) ?? null; }
  hasAttribute(k) { return this.attrs.has(k); }
  removeAttribute(k) { this.attrs.delete(k); }
  addEventListener(tipo, fn) { if (!this.ouvintes.has(tipo)) this.ouvintes.set(tipo, []); this.ouvintes.get(tipo).push(fn); }
  removeEventListener() {}
  dispatch(tipo, extra = {}) { const e = { type: tipo, target: this, isComposing: false, evitado: false, preventDefault() { this.evitado = true; }, ...extra }; for (const fn of this.ouvintes.get(tipo) ?? []) fn(e); return e; }
  focus() { documento.activeElement = this; }
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  getContext() { return nada; } // <canvas> do gráfico: desenhar não faz nada
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 }; }
  /** Toque/clique como no navegador: botão desligado ou escondido não recebe; botão de envio dispara o `submit` do formulário. */
  click() {
    if (this.disabled || this.hidden) return false;
    this.dispatch('click');
    if (this.tagName === 'BUTTON' && this.getAttribute('type') === 'submit') { let f = this.parentNode; while (f && f.tagName !== 'FORM') f = f.parentNode; f?.dispatch('submit'); }
    return true;
  }
}
/** Seletores simples: `tag`, `.classe`, `#id`, `tag.classe`. */
function casa(sel) {
  const m = /^([a-z0-9]*)(?:([.#])([\w-]+))?$/i.exec(sel.trim());
  if (!m) throw new Error(`seletor não suportado no DOM de teste: ${sel}`);
  const [, tag, tipo, nome] = m;
  return (e) => (!tag || e.tagName === tag.toUpperCase()) && (!tipo || (tipo === '#' ? e.id === nome : e.classList.contains(nome)));
}
function todos(raiz, pred, achados) { for (const c of raiz.childNodes) { if (c instanceof Elemento && pred(c)) achados.push(c); todos(c, pred, achados); } }
const documento = Object.assign(new Node(), {
  activeElement: null, body: new Elemento('body'), documentElement: new Elemento('html'),
  createElement: (tag) => new Elemento(tag), createElementNS: (_, tag) => new Elemento(tag), createTextNode: (t) => new Texto(t), createDocumentFragment: () => new Fragmento(),
  addEventListener() {}, removeEventListener() {}
});
documento.append(documento.body);
documento.getElementById = (id) => documento.querySelector(`#${id}`);
globalThis.Node = Node;
globalThis.document = documento;
globalThis.requestAnimationFrame ??= (fn) => setTimeout(fn, 0);
globalThis.cancelAnimationFrame ??= (id) => clearTimeout(id);
globalThis.location ??= new URL('http://teste.local/llms/');
globalThis.history ??= { replaceState() {}, pushState() {} };
globalThis.addEventListener ??= () => {};
globalThis.removeEventListener ??= () => {};
globalThis.getComputedStyle ??= () => nada;
const memoria = new Map();
globalThis.localStorage = { getItem: (k) => (memoria.has(k) ? memoria.get(k) : null), setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };

const { Vetores } = await import('../src/llms/js/data.js');
const { definirIdioma, t } = await import('../src/llms/js/i18n/index.js');
const prefs = await import('../src/llms/js/prefs.js');
const { viewInicio, limparUltimaResposta, limparEstadoExplorador } = await import('../src/llms/js/ui/inicio.js');

const V = await Vetores.carregar({ fetch: fetchDeDisco(), base: BASE, chavePublicaB64: CHAVE_TESTE_B64 });
const tique = () => new Promise((r) => setTimeout(r, 5));

/** Monta a tela inicial com um histórico já salvo e devolve os controles. */
function montar(historico = []) {
  memoria.clear();
  definirIdioma('pt-BR');
  limparUltimaResposta(); limparEstadoExplorador();
  if (historico.length) prefs.salvar({ ...prefs.carregar(), historicoPerguntas: historico });
  const { node } = viewInicio({ vetores: V, query: new URLSearchParams(), navegar() {} });
  documento.body.replaceChildren(node);
  const campo = node.querySelector('#pergunta');
  const form = node.querySelector('form.assistente-form');
  const cartao = node.querySelector('.ultima-pergunta');
  const porRotulo = (chave) => cartao.querySelectorAll('button').find((b) => b.getAttribute('aria-label') === t(chave));
  return {
    node, campo,
    enviar: form.querySelectorAll('button').find((b) => b.getAttribute('type') === 'submit'),
    limpar: form.querySelector('.btn-limpar-campo'),
    subir: () => porRotulo('ui.inicio.anterior'), descer: () => porRotulo('ui.inicio.proxima'), // o cartão é refeito a cada passo
    cartao: () => cartao.querySelector('.link')?.textContent ?? null,
    resposta: () => node.querySelector('#titulo-resposta')?.textContent ?? null,
    digitar: (txt) => { campo.value = txt; campo.selectionStart = campo.selectionEnd = txt.length; campo.dispatch('input'); },
    tecla: (key) => campo.dispatch('keydown', { key })
  };
}

test('▲ do cartão põe a pergunta anterior no campo e LIGA o botão de enviar; o toque em enviar pergunta de novo', async () => {
  const v = montar(['mostre king e queen', 'o que é um vetor', 'vizinhos de king']);
  assert.equal(v.cartao(), 'vizinhos de king');
  assert.equal(v.enviar.disabled, true, 'campo vazio: enviar desligado');
  assert.equal(v.limpar.hidden, true);
  assert.ok(v.subir().click());
  assert.equal(v.campo.value, 'vizinhos de king');
  assert.equal(v.enviar.disabled, false, 'pergunta do histórico no campo: enviar ligado');
  assert.equal(v.limpar.hidden, false, 'e o X de limpar aparece');
  assert.ok(v.subir().click());
  assert.equal(v.campo.value, 'o que é um vetor');
  assert.equal(v.enviar.disabled, false);
  assert.ok(v.enviar.click(), 'o botão de enviar aceita o toque');
  await tique();
  assert.ok(v.resposta(), 'a resposta aparece');
  assert.equal(v.campo.value, '', 'campo limpo depois de enviar');
  assert.equal(v.enviar.disabled, true);
  assert.equal(v.cartao(), 'o que é um vetor', 'a pergunta reenviada vira a última');
  assert.deepEqual(prefs.carregar().historicoPerguntas, ['mostre king e queen', 'o que é um vetor', 'vizinhos de king', 'o que é um vetor']);
  assert.equal(v.subir().disabled, false);
  assert.equal(v.descer().disabled, true, 'depois de enviar, volta à caixa em branco');
});

test('teclas ↑/↓: mesma coisa; ↓ depois da última devolve o rascunho e, com rascunho vazio, desliga o enviar de novo', () => {
  const v = montar(['a1', 'b2']);
  assert.equal(v.tecla('ArrowUp').evitado, true);
  assert.equal(v.campo.value, 'b2');
  assert.equal(v.enviar.disabled, false, 'pergunta do histórico no campo: enviar ligado');
  assert.equal(v.limpar.hidden, false);
  v.campo.selectionStart = v.campo.selectionEnd = 0;
  v.tecla('ArrowUp');
  assert.equal(v.campo.value, 'a1');
  assert.equal(v.subir().disabled, true);
  v.campo.selectionStart = v.campo.selectionEnd = 2;
  v.tecla('ArrowDown'); v.campo.selectionStart = v.campo.selectionEnd = 2; v.tecla('ArrowDown');
  assert.equal(v.campo.value, '', 'rascunho vazio');
  assert.equal(v.enviar.disabled, true, 'caixa em branco: enviar desligado');
  assert.equal(v.limpar.hidden, true);
  assert.equal(v.descer().disabled, true);

  v.digitar('meu rascunho');
  v.campo.selectionStart = v.campo.selectionEnd = 0;
  v.tecla('ArrowUp');
  assert.equal(v.campo.value, 'b2');
  v.campo.selectionStart = v.campo.selectionEnd = 2;
  v.tecla('ArrowDown');
  assert.equal(v.campo.value, 'meu rascunho', '↓ depois da última devolve o que estava escrito');
  assert.equal(v.enviar.disabled, false);
});

test('X de limpar depois de subir volta à caixa em branco: a seta ▲ seguinte traz de novo a ÚLTIMA pergunta', () => {
  const v = montar(['a1', 'b2', 'c3']);
  v.subir().click(); v.subir().click();
  assert.equal(v.campo.value, 'b2');
  assert.equal(v.cartao(), 'b2');
  assert.ok(v.limpar.click(), 'o X está visível depois de subir');
  assert.equal(v.campo.value, '');
  assert.equal(v.enviar.disabled, true);
  assert.equal(v.cartao(), 'c3', 'o cartão volta a mostrar a última pergunta');
  assert.equal(v.descer().disabled, true, 'sem "próxima": está na caixa em branco');
  v.subir().click();
  assert.equal(v.campo.value, 'c3');
});

test('X de limpar depois de subir pela tecla ↑: a tecla ↑ seguinte traz a última pergunta e ↓ não devolve rascunho velho', () => {
  const v = montar(['a1', 'b2', 'c3']);
  v.digitar('rascunho velho');
  v.campo.selectionStart = v.campo.selectionEnd = 0;
  v.tecla('ArrowUp'); v.campo.selectionStart = v.campo.selectionEnd = 0; v.tecla('ArrowUp');
  assert.equal(v.campo.value, 'b2');
  assert.ok(v.limpar.click());
  v.campo.selectionStart = v.campo.selectionEnd = 0;
  v.tecla('ArrowUp');
  assert.equal(v.campo.value, 'c3');
  v.campo.selectionStart = v.campo.selectionEnd = 2;
  v.tecla('ArrowDown');
  assert.equal(v.campo.value, '', 'o rascunho foi descartado pelo X');
  assert.equal(v.enviar.disabled, true);
});
