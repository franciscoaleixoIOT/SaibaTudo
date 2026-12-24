// Q3: explicação rica e segura da IA (/api/ask), seletor de nível (prefs + config), modos didáticos
// (Resumo / Passo a passo / Aprofundar), citações [id] clicáveis e paridade i18n nos 5 idiomas. Sem navegador.
import test from 'node:test';
import assert from 'node:assert/strict';

// ---- DOM mínimo para exercitar explicacao.js e inicio.js
class Node {
  constructor() { this.childNodes = []; this.parentNode = null; }
  append(...nos) {
    for (const n of nos) {
      if (n instanceof Fragmento) { this.append(...n.childNodes.splice(0)); continue; }
      const no = n instanceof Node ? n : new Texto(String(n));
      no.parentNode?.remover(no);
      no.parentNode = this;
      this.childNodes.push(no);
    }
  }
  remover(no) { const i = this.childNodes.indexOf(no); if (i >= 0) this.childNodes.splice(i, 1); no.parentNode = null; }
  replaceChildren(...nos) { for (const c of this.childNodes.splice(0)) c.parentNode = null; this.append(...nos); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.replaceChildren(...(v === '' ? [] : [new Texto(String(v))])); }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === documento.body; }
}
class Texto extends Node { constructor(t) { super(); this.t = t; } get textContent() { return this.t; } set textContent(v) { this.t = String(v); } }
class Fragmento extends Node {}
class Elemento extends Node {
  constructor(tag) {
    super();
    this.tagName = tag.toUpperCase();
    this.attrs = new Map();
    this.ouvintes = new Map();
    this.className = '';
    this.value = '';
    this.disabled = false;
    this.hidden = false;
    this.style = { setProperty() {} };
    this.dataset = {};
    this.selectionStart = 0;
    this.selectionEnd = 0;
    const classes = () => new Set(this.className.split(/\s+/).filter(Boolean));
    this.classList = {
      add: (c) => { this.className = [...classes().add(c)].join(' '); },
      remove: (c) => { const s = classes(); s.delete(c); this.className = [...s].join(' '); },
      contains: (c) => classes().has(c),
    };
    if (tag === 'template') this.content = new Fragmento();
  }
  set innerHTML(_) { this.content?.replaceChildren(new Elemento('svg')); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'id') this.id = String(v); }
  getAttribute(k) { return this.attrs.get(k) ?? null; }
  removeAttribute(k) { this.attrs.delete(k); }
  addEventListener(tipo, fn) { if (!this.ouvintes.has(tipo)) this.ouvintes.set(tipo, []); this.ouvintes.get(tipo).push(fn); }
  dispatch(tipo, extra = {}) {
    const e = { type: tipo, target: this, currentTarget: this, isComposing: false, preventDefault() {}, ...extra };
    for (const fn of this.ouvintes.get(tipo) ?? []) fn(e);
    return e;
  }
  focus() { documento.activeElement = this; }
  click() {
    if (this.disabled || this.hidden) return false;
    this.dispatch('click');
    return true;
  }
}
const documento = {
  activeElement: null,
  body: new Elemento('body'),
  createElement: (tag) => new Elemento(tag),
  createTextNode: (t) => new Texto(t),
  createDocumentFragment: () => new Fragmento(),
  getElementById: (id) => achar(documento.body, (e) => e.id === id),
};
function achar(raiz, pred) {
  if (raiz instanceof Elemento && pred(raiz)) return raiz;
  for (const c of raiz.childNodes) { const r = achar(c, pred); if (r) return r; }
  return null;
}
function acharTodos(raiz, pred, out = []) {
  if (raiz instanceof Elemento && pred(raiz)) out.push(raiz);
  for (const c of raiz.childNodes) acharTodos(c, pred, out);
  return out;
}

globalThis.Node = Node;
globalThis.document = documento;
globalThis.getComputedStyle = () => ({ lineHeight: '20px', paddingTop: '0px', paddingBottom: '0px', borderTopWidth: '0px', borderBottomWidth: '0px' });
const memoria = new Map();
globalThis.localStorage = {
  getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
  setItem: (k, v) => memoria.set(k, String(v)),
  removeItem: (k) => memoria.delete(k),
};

const prefs = await import('../src/quimica/js/prefs.js');
const { CATALOGOS, IDIOMAS, definirIdioma, t } = await import('../src/quimica/js/i18n/index.js');
const { pedirExplicacaoIa } = await import('../src/quimica/js/nuvem.js');
const { explicacaoEl } = await import('../src/quimica/js/ui/explicacao.js');
const { chaveFalhaExplicacao, limparUltimaResposta, viewInicio } = await import('../src/quimica/js/ui/inicio.js');

const tique = () => new Promise((r) => setTimeout(r, 15));

test('prefs: nivel tem padrão "medio", valida os 3 níveis e persiste em stq:prefs', () => {
  memoria.clear();
  assert.equal(prefs.PADRAO.nivel, 'medio');
  assert.equal(prefs.sanear({}).nivel, 'medio');
  assert.equal(prefs.sanear({ nivel: 'fundamental' }).nivel, 'fundamental');
  assert.equal(prefs.sanear({ nivel: 'superior' }).nivel, 'superior');
  assert.equal(prefs.sanear({ nivel: 'doutorado' }).nivel, 'medio');
  assert.equal(prefs.sanear({ nivel: 123 }).nivel, 'medio');

  prefs.salvar({ ...prefs.carregar(), nivel: 'superior' });
  assert.equal(prefs.carregar().nivel, 'superior');
  assert.equal(JSON.parse(memoria.get('stq:prefs')).nivel, 'superior');
});

test('pedirExplicacaoIa: envia idioma, nivel e modo, envia só {id, texto} em trechos, devolve metadados e propaga reason em 422', async () => {
  memoria.clear();
  prefs.salvar({ ...prefs.carregar(), nivel: 'fundamental' });
  definirIdioma('es');
  try {
    const fakeStore = {
      async textos() {
        return [{
          id: 'wikipedia-es-agua-001',
          titulo: 'Agua',
          fonte: 'Wikipedia (es)',
          licenca: 'CC BY-SA 4.0',
          url: 'https://es.wikipedia.org/wiki/Agua',
          _idioma: 'es',
          textoOriginal: 'El agua (H2O) tiene una masa molar de 18,015 g/mol y es un disolvente polar.',
          palavrasChave: ['agua'],
        }];
      },
    };
    const chamadas = [];
    const engine = { store: fakeStore, nuvem: { installId: () => '3f2b8c1e-6a4d-4c3b-9e1f-0a1b2c3d4e5f' } };
    const atual = { intent: 'MASSA_MOLAR', titulo: 'Masa molar del agua', directAnswer: '18,015 g/mol', pergunta: 'masa molar del agua', blocos: [] };

    const okRes = await pedirExplicacaoIa({
      engine, atual, pergunta: 'masa molar del agua', modo: 'passo_a_passo',
      fetchFn: async (url, init) => {
        chamadas.push({ url, body: JSON.parse(init.body) });
        return {
          ok: true, status: 200,
          json: async () => ({ ok: true, answer: '1. La masa molar de H2O es 18,015 g/mol [wikipedia-es-agua-001].', model: 'Qwen3-4B', fontes: ['wikipedia-es-agua-001'] }),
        };
      },
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.modo, 'passo_a_passo');
    assert.equal(okRes.nivel, 'fundamental');
    assert.equal(okRes.idioma, 'es');
    assert.equal(chamadas[0].body.idioma, 'es');
    assert.equal(chamadas[0].body.nivel, 'fundamental');
    assert.equal(chamadas[0].body.modo, 'passo_a_passo');
    assert.deepEqual(Object.keys(chamadas[0].body.trechos[0]).sort(), ['id', 'texto'], 'payload da API leva só id e texto');
    assert.equal(okRes.trechos[0].titulo, 'Agua');
    assert.equal(okRes.trechos[0].fonte, 'Wikipedia (es)');
    assert.equal(okRes.trechos[0].licenca, 'CC BY-SA 4.0');

    // 422 recusa_indevida propaga reason
    const recRes = await pedirExplicacaoIa({
      engine, atual, pergunta: 'masa molar del agua', modo: 'resumo', nivel: 'superior', idioma: 'en',
      fetchFn: async () => ({
        ok: false, status: 422,
        json: async () => ({ ok: false, error: 'rejected', reason: 'recusa_indevida' }),
      }),
    });
    assert.deepEqual(recRes, { ok: false, motivo: 'rejeitada', reason: 'recusa_indevida' });
    assert.equal(chaveFalhaExplicacao(recRes), 'ui.nuvem.recusaIndevidaExplicar');
    assert.equal(chaveFalhaExplicacao({ ok: false, motivo: 'rejeitada', reason: 'numero_sem_fonte' }), 'ui.nuvem.rejeitadaExplicar');
    assert.equal(chaveFalhaExplicacao({ ok: false, motivo: 'erro', reason: null }), 'ui.nuvem.erroExplicar');
  } finally {
    definirIdioma('pt-BR');
  }
});

test('explicacaoEl: renderiza listas, negrito, fórmulas com subscritos, citações [id] clicáveis e barra XSS', () => {
  definirIdioma('pt-BR');
  const trechos = [{
    id: 'wiki-agua-001',
    titulo: 'Água',
    fonte: 'Wikipédia (pt)',
    licenca: 'CC BY-SA 4.0',
    url: 'https://pt.wikipedia.org/wiki/%C3%81gua',
    texto: 'A água (H2O) tem massa molar de 18,015 g/mol.',
  }];
  const texto = [
    '### Resumo seguro',
    'A **água (H2O)** e o **Ca(OH)2** são compostos comuns, mas H314 é uma frase de perigo [wiki-agua-001].',
    '',
    '- Primeiro item com Fe2+ e <script>alert(1)</script>',
    '- Segundo item com $E = mc^2$',
    '',
    '1. Etapa um [wiki-agua-001]',
    '2. Etapa dois',
  ].join('\n');

  const card = explicacaoEl({
    answer: texto,
    model: 'SaibaTudo IA',
    fontes: ['wiki-agua-001'],
    modo: 'passo_a_passo',
    nivel: 'medio',
    trechos,
  });

  // Zero elementos <script> (XSS escapado como texto puro)
  assert.equal(achar(card, (e) => e.tagName === 'SCRIPT'), null);
  assert.ok(card.textContent.includes('<script>alert(1)</script>'), 'texto malicioso vira texto literal');

  // Estrutura rica: subtítulo, parágrafo, lista com marcadores, lista numerada, negrito
  assert.ok(achar(card, (e) => e.tagName === 'H4' && e.textContent === 'Resumo seguro'));
  assert.ok(achar(card, (e) => e.tagName === 'UL' && e.classList.contains('ia-lista')));
  assert.ok(achar(card, (e) => e.tagName === 'OL' && e.classList.contains('ia-lista-num')));
  assert.ok(achar(card, (e) => e.tagName === 'STRONG' && e.textContent.includes('água')));

  // Fórmulas químicas com <sub> / <sup>, e H314 NÃO vira fórmula
  const formulas = acharTodos(card, (e) => e.classList.contains('formula'));
  assert.ok(formulas.some((f) => achar(f, (e) => e.tagName === 'SUB' && e.textContent === '2')));
  assert.ok(formulas.some((f) => achar(f, (e) => e.tagName === 'SUP' && e.textContent === '2+')));
  assert.ok(!formulas.some((f) => f.textContent === 'H314'), 'código GHS H314 não deve ser renderizado como fórmula');

  // Matemática inline presente
  assert.ok(achar(card, (e) => e.classList.contains('math') && e.getAttribute('data-tex') === 'E = mc^2'));

  // Citações [id] clicáveis e painel oficial expansível
  const citacoes = acharTodos(card, (e) => e.classList.contains('ia-citacao'));
  assert.equal(citacoes.length, 2);
  const painel = achar(card, (e) => e.classList.contains('ia-trecho-painel'));
  assert.equal(painel.hidden, true);

  citacoes[0].click();
  assert.equal(painel.hidden, false);
  assert.equal(citacoes[0].getAttribute('aria-expanded'), 'true');
  assert.ok(painel.textContent.includes('Água'));
  assert.ok(painel.textContent.includes('Wikipédia (pt)'));
  assert.ok(painel.textContent.includes('CC BY-SA 4.0'));
  assert.ok(painel.textContent.includes('18,015 g/mol'));
  const link = achar(painel, (e) => e.tagName === 'A');
  assert.equal(link.getAttribute('href'), 'https://pt.wikipedia.org/wiki/%C3%81gua');

  // Clicar de novo fecha o painel
  citacoes[0].click();
  assert.equal(painel.hidden, true);
  assert.equal(citacoes[0].getAttribute('aria-expanded'), 'false');

  // Chip de fonte no rodapé também abre o painel
  const fonteBtn = achar(card, (e) => e.classList.contains('ia-fonte-btn'));
  assert.ok(fonteBtn);
  fonteBtn.click();
  assert.equal(painel.hidden, false);
});

test('inicio.js: barra de modos permanece após explicação, permite alternar com 1 toque e diferencia recusa_indevida', async () => {
  memoria.clear();
  limparUltimaResposta();
  definirIdioma('pt-BR');
  prefs.salvar({ ...prefs.carregar(), nivel: 'superior' });

  const envios = [];
  let modoResposta = 'ok';
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    envios.push(body);
    if (modoResposta === 'recusa_indevida') {
      return { ok: false, status: 422, json: async () => ({ ok: false, error: 'rejected', reason: 'recusa_indevida' }) };
    }
    return {
      ok: true, status: 200,
      json: async () => ({
        ok: true,
        answer: `Explicação no modo **${body.modo}** para H2O.`,
        model: 'SaibaTudo IA',
        fontes: [],
      }),
    };
  };

  try {
    const engine = {
      store: { async textos() { return []; } },
      nuvem: { installId: () => '3f2b8c1e-6a4d-4c3b-9e1f-0a1b2c3d4e5f' },
      limparContexto() {},
      responder: async (q) => ({ intent: 'MASSA_MOLAR', resolvida: true, titulo: `Massa molar`, directAnswer: '18,015 g/mol', pergunta: q, blocos: [], fontes: [], sugestoes: [] }),
    };

    const { node } = viewInicio({ engine, query: new URLSearchParams() });
    documento.body.replaceChildren(node);
    const campo = achar(node, (e) => e.id === 'pergunta');
    const form = achar(node, (e) => e.tagName === 'FORM');
    campo.value = 'massa molar da água';
    campo.dispatch('input');
    form.dispatch('submit');
    await tique();

    const respNuvem = achar(node, (e) => e.classList.contains('resp-nuvem'));
    assert.ok(respNuvem, 'bloco .resp-nuvem existe');
    const pilulas = acharTodos(respNuvem, (e) => e.classList.contains('pilula-modo'));
    assert.deepEqual(pilulas.map((p) => p.dataset.modo), ['resumo', 'passo_a_passo', 'aprofundar']);
    assert.equal(pilulas[0].getAttribute('aria-pressed'), 'true');

    // 1. Clica no botão "Explicar com IA" (modo padrão resumo)
    const btnExplicar = achar(respNuvem, (e) => e.tagName === 'BUTTON' && e.classList.contains('btn-primario'));
    btnExplicar.click();
    await tique();
    assert.equal(envios.length, 1);
    assert.equal(envios[0].modo, 'resumo');
    assert.equal(envios[0].nivel, 'superior');
    assert.equal(envios[0].idioma, 'pt-BR');

    // Barra de modos NÃO foi apagada!
    assert.equal(acharTodos(respNuvem, (e) => e.classList.contains('pilula-modo')).length, 3);
    assert.ok(respNuvem.textContent.includes('Explicação no modo resumo'));

    // 2. Alterna com 1 toque para "Passo a passo"
    pilulas[1].click();
    await tique();
    assert.equal(envios.length, 2);
    assert.equal(envios[1].modo, 'passo_a_passo');
    assert.equal(pilulas[1].getAttribute('aria-pressed'), 'true');
    assert.ok(respNuvem.textContent.includes('Explicação no modo passo_a_passo'));

    // 3. Alterna com 1 toque para "Aprofundar" simulando 422 recusa_indevida
    modoResposta = 'recusa_indevida';
    pilulas[2].click();
    await tique();
    assert.equal(envios.length, 3);
    assert.equal(envios[2].modo, 'aprofundar');
    assert.ok(respNuvem.textContent.includes(t('ui.nuvem.recusaIndevidaExplicar')));
    assert.ok(!respNuvem.textContent.includes(t('ui.nuvem.rejeitadaExplicar')));
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

test('i18n: todos os 5 idiomas trazem as novas chaves de nível, modos, citações e recusa indevida', () => {
  for (const id of IDIOMAS) {
    const cat = CATALOGOS[id];
    for (const nv of ['fundamental', 'medio', 'superior']) {
      assert.equal(typeof cat.ui.prefs.nivel[nv], 'string', `${id}: ui.prefs.nivel.${nv}`);
    }
    assert.equal(typeof cat.ui.config.nivel, 'string', `${id}: ui.config.nivel`);
    assert.equal(typeof cat.ui.config.nivelAjuda, 'string', `${id}: ui.config.nivelAjuda`);
    for (const m of ['resumo', 'passo_a_passo', 'aprofundar']) {
      assert.equal(typeof cat.ui.nuvem.modos[m], 'string', `${id}: ui.nuvem.modos.${m}`);
    }
    for (const k of ['modoAria', 'recusaIndevidaExplicar', 'fontesUsadas', 'verTrechoAria', 'fecharTrecho', 'trechoIndisponivel', 'trechoOficial']) {
      assert.equal(typeof cat.ui.nuvem[k], 'string', `${id}: ui.nuvem.${k}`);
    }
  }
});


test('IA dormindo: avisa, libera o campo durante a espera e mostra a explicação quando ela liga; nova pergunta encerra a espera', async (ctx) => {
  memoria.clear(); limparUltimaResposta(); definirIdioma('pt-BR');
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const andar = async () => { for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r)); };
  const fetchOriginal = globalThis.fetch;
  try {
    for (const sair of [false, true]) {
      let ia = 'ligando'; const idas = [];
      globalThis.fetch = async (url, init) => {
        idas.push(url);
        if (url === '/quimica/api/health?ia=1') { assert.equal(init.body, undefined); return { ok: true, status: 200, json: async () => ({ ok: true, ia }) }; }
        return ia === 'pronta' ? { ok: true, status: 200, json: async () => ({ ok: true, answer: 'Explicação depois da espera.', model: 'SaibaTudo IA', fontes: [] }) } : { ok: false, status: 504, json: async () => ({ ok: false, error: 'timeout' }) };
      };
      const engine = { store: { async textos() { return []; } }, nuvem: { installId: () => '3f2b8c1e-6a4d-4c3b-9e1f-0a1b2c3d4e5f' }, limparContexto() {},
        responder: async (q) => ({ intent: 'MASSA_MOLAR', resolvida: true, titulo: `Resposta: ${q}`, directAnswer: '18,015 g/mol', pergunta: q, blocos: [], fontes: [], sugestoes: [] }) };
      const { node } = viewInicio({ engine, query: new URLSearchParams() });
      documento.body.replaceChildren(node);
      const campo = achar(node, (e) => e.id === 'pergunta'); const form = achar(node, (e) => e.tagName === 'FORM');
      const enviar = achar(form, (e) => e.getAttribute('type') === 'submit');
      const perguntar = async (q) => { campo.value = q; campo.dispatch('input'); form.dispatch('submit'); await andar(); };
      await perguntar('massa molar da água');
      achar(node, (e) => e.tagName === 'BUTTON' && e.classList.contains('btn-primario')).click();
      await andar();
      assert.ok(node.textContent.includes(t('ui.nuvem.acordando')), 'aviso na tela');
      campo.value = 'outra'; campo.dispatch('input');
      assert.equal(enviar.disabled, false, 'dá para perguntar outra coisa enquanto espera');
      if (sair) await perguntar('massa molar do sal');
      ia = 'pronta';
      ctx.mock.timers.tick(8000); await andar();
      assert.equal(idas.filter((u) => u === '/quimica/api/ask').length, sair ? 1 : 2);
      assert.equal(node.textContent.includes('Explicação depois da espera.'), !sair);
      assert.equal(node.textContent.includes(t('ui.nuvem.acordando')), false);
      if (sair) assert.ok(node.textContent.includes('Resposta: massa molar do sal'));
    }
  } finally { globalThis.fetch = fetchOriginal; documento.body.replaceChildren(); limparUltimaResposta(); }
});

test('Q2/Q3 (Onda 2B): RAG híbrido prioriza idioma/fonte didática/título e pedirExplicacaoIa envia anterior', async () => {
  const { selecionarTrechosDetalhadosAsk } = await import('../src/quimica/js/nuvem.js');
  const fakeStore = {
    async textos() {
      return [
        {
          id: 'wiki-en-acid-1',
          titulo: 'Acid-base equilibrium',
          fonte: 'Wikipedia (en)',
          _idioma: 'en',
          textoOriginal: 'An acid-base equilibrium describes proton transfer and pH balance in aqueous solutions.',
          palavrasChave: ['acid', 'ph'],
        },
        {
          id: 'wikilivros-pt-acido-1',
          titulo: 'Equilíbrio ácido-base e pH',
          fonte: 'Wikilivros (pt)',
          _idioma: 'pt-BR',
          textoPt: 'No equilíbrio ácido-base, o pH mede a concentração de íons hidrônio em solução aquosa.',
          palavrasChave: ['acido', 'base', 'ph'],
        },
      ];
    },
  };
  const topPt = await selecionarTrechosDetalhadosAsk(fakeStore, 'como funciona o equilíbrio ácido-base e pH?', { intent: 'CONCEITO' }, { idioma: 'pt-BR' });
  assert.equal(topPt[0].id, 'wikilivros-pt-acido-1');

  const enviadas = [];
  const engine = { store: fakeStore, nuvem: { installId: () => '3f2b8c1e-6a4d-4c3b-9e1f-0a1b2c3d4e5f' } };
  const r = await pedirExplicacaoIa({
    engine,
    atual: { intent: 'CONCEITO', titulo: 'pH', directAnswer: 'Escala de acidez.', blocos: [] },
    pergunta: 'e no sangue?',
    anterior: 'como funciona o equilíbrio ácido-base e pH?',
    idioma: 'pt-BR',
    fetchFn: async (_u, init) => {
      enviadas.push(JSON.parse(init.body));
      return { ok: true, status: 200, json: async () => ({ ok: true, answer: 'No sangue o pH é tamponado [wikilivros-pt-acido-1].', model: 'Qwen3-4B', fontes: ['wikilivros-pt-acido-1'] }) };
    },
  });
  assert.equal(r.ok, true);
  assert.equal(enviadas[0].anterior, 'como funciona o equilíbrio ácido-base e pH?');
  assert.ok(enviadas[0].trechos.some((x) => x.id === 'wikilivros-pt-acido-1'));
});
