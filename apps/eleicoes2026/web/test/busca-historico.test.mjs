// Histórico de perguntas da caixa do assistente, exercitado de verdade (caixa montada num DOM mínimo, sem navegador; docs/PADRAO_ASSISTENTE.md):
// a pergunta trazida pelas setas ▲▼ do cartão ou pelas teclas ↑/↓ fica PRONTA PARA ENVIAR (botão de enviar ligado, X de limpar visível) e o
// X de limpar volta à caixa em branco. Defeito de 13/12/2026 (o mesmo corrigido em Química em 12/12): o X apagava o texto mas não a posição
// no histórico, e a ▲ seguinte pulava para uma pergunta mais antiga em vez de trazer a última.
import test from 'node:test';
import assert from 'node:assert/strict';

// ---- DOM mínimo: só o que dom.js, components.js e a caixa de pergunta do app.js usam
class Node {
  constructor() { this.childNodes = []; this.parentNode = null; }
  append(...nos) { for (const n of nos) { if (n instanceof Fragmento) { this.append(...n.childNodes.splice(0)); continue; } const no = n instanceof Node ? n : new Texto(String(n)); no.parentNode?.remover(no); no.parentNode = this; this.childNodes.push(no); } }
  remover(no) { const i = this.childNodes.indexOf(no); if (i >= 0) this.childNodes.splice(i, 1); no.parentNode = null; }
  replaceChildren(...nos) { for (const c of this.childNodes.splice(0)) c.parentNode = null; this.append(...nos); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.replaceChildren(...(v === '' ? [] : [new Texto(String(v))])); }
  get isConnected() { return false; } // sem layout: ajustarAltura() não mede nada
  querySelectorAll(sel) { const achados = []; todos(this, casa(sel), achados); return achados; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
}
class Texto extends Node { constructor(t) { super(); this.t = t; } get textContent() { return this.t; } set textContent(v) { this.t = String(v); } }
class Fragmento extends Node {}
class Elemento extends Node {
  constructor(tag) {
    super(); this.tagName = tag.toUpperCase(); this.attrs = new Map(); this.ouvintes = new Map(); this.className = ''; this.value = ''; this.disabled = false; this.hidden = false;
    this.style = { setProperty() {} }; this.dataset = {}; this.selectionStart = 0; this.selectionEnd = 0;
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
  removeAttribute(k) { this.attrs.delete(k); }
  addEventListener(tipo, fn) { if (!this.ouvintes.has(tipo)) this.ouvintes.set(tipo, []); this.ouvintes.get(tipo).push(fn); }
  dispatch(tipo, extra = {}) { const e = { type: tipo, target: this, isComposing: false, evitado: false, preventDefault() { this.evitado = true; }, ...extra }; for (const fn of this.ouvintes.get(tipo) ?? []) fn(e); return e; }
  focus() { documento.activeElement = this; }
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  /** Toque/clique como no navegador: botão desligado ou escondido não recebe. (O envio não é exercitado aqui: precisaria do motor e dos dados.) */
  click() { if (this.disabled || this.hidden) return false; this.dispatch('click'); return true; }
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
  activeElement: null, body: new Elemento('body'),
  createElement: (tag) => new Elemento(tag), createTextNode: (t) => new Texto(t), createDocumentFragment: () => new Fragmento(),
  addEventListener() {}, removeEventListener() {}
});
documento.append(documento.body);
documento.getElementById = (id) => documento.querySelector(`#${id}`);
globalThis.Node = Node;
globalThis.document = documento;
const memoria = new Map();
globalThis.localStorage = { getItem: (k) => (memoria.has(k) ? memoria.get(k) : null), setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };

const { _estado: S, _montarBusca } = await import('../src/eleicoes2026/js/app.js');
const prefs = await import('../src/eleicoes2026/js/prefs.js');

/** Monta a caixa de pergunta com um histórico já salvo e devolve os controles. */
function montar(historico = []) {
  memoria.clear();
  S.prefs = { ...prefs.carregar(), historicoPerguntas: historico };
  S.consulta = ''; S.iaProcessando = false;
  const busca = new Elemento('section'); busca.setAttribute('id', 'busca');
  documento.body.replaceChildren(busca);
  _montarBusca();
  const porId = (id) => documento.getElementById(id);
  const campo = porId('campo-busca');
  return {
    campo, enviar: porId('busca-envia'), limpar: porId('busca-limpar'),
    subir: () => porId('hist-subir'), descer: () => porId('hist-descer'), // o cartão é refeito a cada passo
    digitar: (txt) => { campo.value = txt; campo.selectionStart = campo.selectionEnd = txt.length; campo.dispatch('input'); },
    tecla: (key) => campo.dispatch('keydown', { key })
  };
}

test('▲ do cartão põe a pergunta anterior no campo, LIGA o botão de enviar e mostra o X de limpar', () => {
  const v = montar(['a1', 'b2', 'c3']);
  assert.equal(v.enviar.disabled, true, 'campo vazio: enviar desligado');
  assert.equal(v.limpar.hidden, true);
  assert.equal(v.descer().disabled, true, 'começa na caixa em branco');
  assert.ok(v.subir().click());
  assert.equal(v.campo.value, 'c3');
  assert.equal(v.enviar.disabled, false, 'pergunta do histórico no campo: enviar ligado');
  assert.equal(v.enviar.hidden, false);
  assert.equal(v.limpar.hidden, false, 'e o X de limpar aparece');
  assert.ok(v.subir().click());
  assert.equal(v.campo.value, 'b2');
  assert.equal(S.consulta, 'b2', 'o estado acompanha o campo (é o que o envio usa)');
  assert.equal(v.enviar.disabled, false);
  assert.ok(v.descer().click());
  assert.equal(v.campo.value, 'c3');
  assert.ok(v.descer().click());
  assert.equal(v.campo.value, '', 'depois da última: caixa em branco');
  assert.equal(v.enviar.disabled, true);
  assert.equal(v.limpar.hidden, true);
});

test('teclas ↑/↓: mesma coisa; ↓ depois da última devolve o rascunho e, com rascunho vazio, desliga o enviar de novo', () => {
  const v = montar(['a1', 'b2']);
  assert.equal(v.tecla('ArrowUp').evitado, true);
  assert.equal(v.campo.value, 'b2');
  assert.equal(v.enviar.disabled, false, 'pergunta do histórico no campo: enviar ligado');
  assert.equal(v.limpar.hidden, false);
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
  assert.equal(S.consulta, '');
  assert.equal(v.enviar.disabled, true);
  assert.equal(v.limpar.hidden, true);
  assert.equal(v.descer().disabled, true, 'sem "próxima": está na caixa em branco');
  assert.equal(v.subir().disabled, false);
  v.subir().click();
  assert.equal(v.campo.value, 'c3');
});

test('X de limpar depois de subir pela tecla ↑: a tecla ↑ seguinte traz a última pergunta e ↓ não devolve rascunho velho', () => {
  const v = montar(['a1', 'b2', 'c3']);
  v.digitar('rascunho velho');
  v.tecla('ArrowUp'); v.tecla('ArrowUp');
  assert.equal(v.campo.value, 'b2');
  assert.ok(v.limpar.click());
  v.tecla('ArrowUp');
  assert.equal(v.campo.value, 'c3');
  v.tecla('ArrowDown');
  assert.equal(v.campo.value, '', 'o rascunho foi descartado pelo X');
  assert.equal(v.enviar.disabled, true);
});

test('X de limpar na pergunta mais antiga (▲ desligada) redesenha o cartão e religa a ▲', () => {
  const v = montar(['a1', 'b2']);
  v.subir().click(); v.subir().click();
  assert.equal(v.campo.value, 'a1');
  assert.equal(v.subir().disabled, true);
  assert.ok(v.limpar.click());
  assert.equal(v.subir().disabled, false, 'o cartão é redesenhado: há pergunta anterior de novo');
  v.subir().click();
  assert.equal(v.campo.value, 'b2');
});
