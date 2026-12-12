// Histórico de perguntas na tela inicial, exercitado de verdade (viewInicio montada num DOM mínimo, sem navegador): escolher uma pergunta
// anterior pelas setas ▲▼ do cartão ou pelas teclas ↑/↓ tem de deixar a pergunta PRONTA PARA ENVIAR. Defeito de 12/12/2026: `campo.value`
// mudava por código (sem evento `input`), o botão de enviar continuava desligado e o X de limpar escondido; o toque em enviar não fazia nada.
import test from 'node:test';
import assert from 'node:assert/strict';

// ---- DOM mínimo: só o que dom.js, componentes.js e inicio.js usam
class Node {
  constructor() { this.childNodes = []; this.parentNode = null; }
  append(...nos) { for (const n of nos) { if (n instanceof Fragmento) { this.append(...n.childNodes.splice(0)); continue; } const no = n instanceof Node ? n : new Texto(String(n)); no.parentNode?.remover(no); no.parentNode = this; this.childNodes.push(no); } }
  remover(no) { const i = this.childNodes.indexOf(no); if (i >= 0) this.childNodes.splice(i, 1); no.parentNode = null; }
  replaceChildren(...nos) { for (const c of this.childNodes.splice(0)) c.parentNode = null; this.append(...nos); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.replaceChildren(...(v === '' ? [] : [new Texto(String(v))])); }
  get isConnected() { return false; } // sem layout: ajustarAltura() não mede nada
}
class Texto extends Node { constructor(t) { super(); this.t = t; } get textContent() { return this.t; } set textContent(v) { this.t = String(v); } }
class Fragmento extends Node {}
class Elemento extends Node {
  constructor(tag) {
    super(); this.tagName = tag.toUpperCase(); this.attrs = new Map(); this.ouvintes = new Map(); this.className = ''; this.value = ''; this.disabled = false; this.hidden = false;
    this.style = { setProperty() {} }; this.dataset = {}; this.selectionStart = 0; this.selectionEnd = 0;
    const classes = () => new Set(this.className.split(/\s+/).filter(Boolean));
    this.classList = { add: (c) => { this.className = [...classes().add(c)].join(' '); }, remove: (c) => { const s = classes(); s.delete(c); this.className = [...s].join(' '); }, contains: (c) => classes().has(c) };
    if (tag === 'template') this.content = new Fragmento();
  }
  set innerHTML(_) { this.content?.replaceChildren(new Elemento('svg')); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'id') this.id = String(v); }
  getAttribute(k) { return this.attrs.get(k) ?? null; }
  removeAttribute(k) { this.attrs.delete(k); }
  addEventListener(tipo, fn) { if (!this.ouvintes.has(tipo)) this.ouvintes.set(tipo, []); this.ouvintes.get(tipo).push(fn); }
  dispatch(tipo, extra = {}) { const e = { type: tipo, target: this, isComposing: false, evitado: false, preventDefault() { this.evitado = true; }, ...extra }; for (const fn of this.ouvintes.get(tipo) ?? []) fn(e); return e; }
  focus() { documento.activeElement = this; }
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  /** Toque/clique como no navegador: botão desligado ou escondido não recebe; botão de envio dispara o `submit` do formulário. */
  click() {
    if (this.disabled || this.hidden) return false;
    this.dispatch('click');
    if (this.tagName === 'BUTTON' && this.getAttribute('type') === 'submit') { let f = this.parentNode; while (f && f.tagName !== 'FORM') f = f.parentNode; f?.requestSubmit(); }
    return true;
  }
  requestSubmit() { this.dispatch('submit'); }
}
const documento = {
  activeElement: null, body: new Elemento('body'),
  createElement: (tag) => new Elemento(tag), createTextNode: (t) => new Texto(t), createDocumentFragment: () => new Fragmento(),
  getElementById: (id) => achar(documento.body, (e) => e.id === id)
};
function achar(raiz, pred) {
  if (raiz instanceof Elemento && pred(raiz)) return raiz;
  for (const c of raiz.childNodes) { const r = achar(c, pred); if (r) return r; }
  return null;
}
globalThis.Node = Node;
globalThis.document = documento;
const memoria = new Map();
globalThis.localStorage = { getItem: (k) => (memoria.has(k) ? memoria.get(k) : null), setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };

const { viewInicio, limparUltimaResposta } = await import('../src/quimica/js/ui/inicio.js');
const prefs = await import('../src/quimica/js/prefs.js');

const engine = {
  store: null, limparContexto() {},
  responder: async (q) => ({ intent: 'MASSA_MOLAR', resolvida: true, titulo: `Resposta: ${q}`, directAnswer: q, pergunta: q, blocos: [], fontes: [], sugestoes: ['sugestão da resposta'] })
};
const tique = () => new Promise((r) => setTimeout(r, 5));

/** Monta a tela inicial com um histórico já salvo e devolve os controles. */
function montar(historico = []) {
  memoria.clear();
  limparUltimaResposta();
  if (historico.length) prefs.salvar({ ...prefs.carregar(), historicoPerguntas: historico });
  const { node } = viewInicio({ engine, query: new URLSearchParams() });
  documento.body.replaceChildren(node);
  const porId = (id) => achar(node, (e) => e.id === id);
  const porClasse = (c) => achar(node, (e) => e.classList.contains(c));
  const campo = porId('pergunta');
  const form = achar(node, (e) => e.tagName === 'FORM');
  return {
    node, campo,
    enviar: achar(form, (e) => e.classList.contains('envia')),
    limpar: achar(form, (e) => e.tagName === 'BUTTON' && !e.classList.contains('envia')),
    subir: () => porId('hist-subir'), descer: () => porId('hist-descer'),
    cartao: () => porClasse('busca-historico-pergunta')?.textContent ?? null,
    resposta: () => porId('resp-titulo')?.textContent ?? null,
    digitar: (txt) => { campo.value = txt; campo.selectionStart = campo.selectionEnd = txt.length; campo.dispatch('input'); },
    tecla: (key) => campo.dispatch('keydown', { key }),
    chipDaResposta: () => achar(porId('resposta'), (e) => e.classList.contains('chip'))
  };
}

test('▲ do cartão põe a pergunta anterior no campo e LIGA o botão de enviar; o toque em enviar pergunta de novo', async () => {
  const v = montar(['massa molar da água', 'o que é o sódio', 'ponto de fusão do ferro']);
  assert.equal(v.cartao(), 'ponto de fusão do ferro');
  assert.equal(v.enviar.disabled, true, 'campo vazio: enviar desligado');
  assert.equal(v.limpar.hidden, true);
  assert.ok(v.subir().click());
  assert.equal(v.campo.value, 'ponto de fusão do ferro');
  assert.equal(v.enviar.disabled, false, 'pergunta do histórico no campo: enviar ligado');
  assert.equal(v.limpar.hidden, false, 'e o X de limpar aparece');
  assert.ok(v.subir().click());
  assert.equal(v.campo.value, 'o que é o sódio');
  assert.equal(v.enviar.disabled, false);
  assert.ok(v.enviar.click(), 'o botão de enviar aceita o toque');
  await tique();
  assert.equal(v.resposta(), 'Resposta: o que é o sódio');
  assert.equal(v.campo.value, '', 'campo limpo depois de enviar');
  assert.equal(v.enviar.disabled, true);
  assert.equal(v.cartao(), 'o que é o sódio', 'a pergunta reenviada vira a última');
  assert.equal(v.subir().disabled, false);
  assert.equal(v.descer().disabled, true, 'depois de enviar, volta à caixa em branco');
});

test('teclas ↑/↓: mesma coisa; ↓ depois da última devolve o rascunho e, com rascunho vazio, desliga o enviar de novo', async () => {
  const v = montar(['a1', 'b2']);
  assert.equal(v.tecla('ArrowUp').evitado, true);
  assert.equal(v.campo.value, 'b2');
  assert.equal(v.enviar.disabled, false);
  v.tecla('ArrowUp');
  assert.equal(v.campo.value, 'a1');
  assert.equal(v.subir().disabled, true);
  assert.equal(v.tecla('ArrowUp').evitado, false, 'no começo do histórico a tecla ↑ não é capturada');
  v.tecla('ArrowDown'); v.tecla('ArrowDown');
  assert.equal(v.campo.value, '', 'rascunho vazio');
  assert.equal(v.enviar.disabled, true, 'caixa em branco: enviar desligado');
  assert.equal(v.limpar.hidden, true);
  assert.equal(v.descer().disabled, true);

  v.digitar('meu rascunho');
  v.tecla('ArrowUp');
  assert.equal(v.campo.value, 'b2');
  v.tecla('ArrowDown');
  assert.equal(v.campo.value, 'meu rascunho', '↓ depois da última devolve o que estava escrito');
  assert.equal(v.enviar.disabled, false);
});

test('X de limpar depois de subir volta à caixa em branco: a seta ▲ seguinte traz de novo a ÚLTIMA pergunta', () => {
  const v = montar(['a1', 'b2', 'c3']);
  v.subir().click(); v.subir().click();
  assert.equal(v.campo.value, 'b2');
  assert.ok(v.limpar.click(), 'o X está visível depois de subir');
  assert.equal(v.campo.value, '');
  assert.equal(v.enviar.disabled, true);
  assert.equal(v.descer().disabled, true, 'sem "próxima": está na caixa em branco');
  v.subir().click();
  assert.equal(v.campo.value, 'c3');
});

test('pergunta feita por sugestão entra no histórico e reinicia a posição', async () => {
  const v = montar(['a1', 'b2']);
  v.subir().click(); v.subir().click();
  assert.ok(v.enviar.click());
  await tique();
  assert.equal(v.cartao(), 'a1');
  v.chipDaResposta().click();
  await tique();
  assert.equal(v.cartao(), 'sugestão da resposta');
  assert.deepEqual(prefs.carregar().historicoPerguntas, ['a1', 'b2', 'a1', 'sugestão da resposta']);
  v.subir().click();
  assert.equal(v.campo.value, 'sugestão da resposta');
  assert.equal(v.enviar.disabled, false);
});
