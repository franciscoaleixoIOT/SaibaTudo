// Ponte opt-in (mesma origem) para o Professor de Harmonia IA em /acordes/api/explicar.
// Só roda quando a pessoa toca no botão; envia exclusivamente JSON musical estruturado (nunca áudio nem letra).
import { h, icon } from './dom.js';
import { idiomaAtual, t } from './i18n/index.js';

export const ENDPOINT_PROFESSOR = '/acordes/api/explicar';
export const MODOS_PROFESSOR = ['simples', 'detalhado', 'tecnico'];

function linhaFormatada(txt) {
  const nos = [];
  const rx = /\*\*([^*\n]{1,140})\*\*/g;
  let pos = 0; let m;
  while ((m = rx.exec(txt)) !== null) {
    if (m.index > pos) nos.push(txt.slice(pos, m.index));
    nos.push(h('strong', null, m[1]));
    pos = m.index + m[0].length;
  }
  if (pos < txt.length) nos.push(txt.slice(pos));
  return nos;
}

/** Renderiza texto do Professor IA em DOM puro (parágrafos, listas e negrito; zero innerHTML). */
export function renderRespostaProfessor(texto) {
  const raiz = h('div', { class: 'ia-prof-corpo' });
  let lista = null; let tipoLista = null;
  const fechar = () => { if (lista) { raiz.append(lista); lista = null; tipoLista = null; } };
  for (const bruta of String(texto || '').replace(/\r\n?/g, '\n').split('\n')) {
    const l = bruta.trim();
    if (!l) { fechar(); continue; }
    const mUl = l.match(/^(?:[-•*])\s+(.+)$/);
    const mOl = l.match(/^\d+[.)]\s+(.+)$/);
    if (mUl) {
      if (tipoLista !== 'ul') { fechar(); lista = h('ul', { class: 'didatica-fatos' }); tipoLista = 'ul'; }
      lista.append(h('li', null, ...linhaFormatada(mUl[1])));
    } else if (mOl) {
      if (tipoLista !== 'ol') { fechar(); lista = h('ol', { class: 'didatica-fatos' }); tipoLista = 'ol'; }
      lista.append(h('li', null, ...linhaFormatada(mOl[1])));
    } else {
      fechar();
      raiz.append(h('p', null, ...linhaFormatada(l)));
    }
  }
  fechar();
  return raiz;
}

/** Chama /acordes/api/explicar (mesma origem) com timeout seguro e degradação graciosa offline. */
export async function consultarProfessorIa({ tipo, modo = 'detalhado', dados, idioma = idiomaAtual(), fetchFn = null }) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, motivo: 'offline' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  const chamar = fetchFn ?? ((u, o) => globalThis.fetch(u, o));
  try {
    const r = await chamar(ENDPOINT_PROFESSOR, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ v: 1, tipo, idioma, modo, dados }),
      signal: ctrl.signal,
    });
    const j = await r.json().catch(() => null);
    if (r.ok && j?.ok && j.answer) return { ok: true, answer: j.answer, model: j.model || 'SaibaTudo IA', modo: j.modo || modo };
    return { ok: false, motivo: j?.error || `http_${r.status}` };
  } catch (e) {
    return { ok: false, motivo: e?.name === 'AbortError' ? 'timeout' : 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

/** Componente opt-in do Professor IA (3 modos + botão + saída em DOM puro) para Acordes e Música. */
export function blocoProfessorIa({ tipo, montarDados }) {
  let modoAtual = 'detalhado';
  let ocupado = false;
  let jaGerou = false;
  const cache = new Map();
  const saida = h('div', { class: 'ia-prof-saida', 'aria-live': 'polite' });
  const botoesModo = [];
  let btnPedir;

  const atualizarPills = () => {
    for (const b of botoesModo) {
      const on = b.dataset.modo === modoAtual;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };
  const setDisabled = (dis) => {
    if (btnPedir) btnPedir.disabled = dis;
    for (const b of botoesModo) b.disabled = dis;
  };

  const pedir = async (modo) => {
    if (ocupado) return;
    modoAtual = modo;
    atualizarPills();
    if (cache.has(modo)) {
      const hit = cache.get(modo);
      saida.replaceChildren(h('div', { class: 'ia-prof-caixa' },
        h('p', { class: 'ia-prof-cab' }, h('strong', null, hit.model), ' · ', t(`ia.modos.${hit.modo}`)),
        renderRespostaProfessor(hit.answer),
        h('p', { class: 'ajuda-campo' }, t('ia.aviso'))));
      return;
    }
    ocupado = true;
    setDisabled(true);
    saida.replaceChildren(h('p', { class: 'ajuda-campo', role: 'status' }, t('ia.consultando')));
    try {
      const res = await consultarProfessorIa({ tipo, modo, dados: montarDados() });
      if (res.ok) {
        jaGerou = true;
        cache.set(modo, res);
        saida.replaceChildren(h('div', { class: 'ia-prof-caixa' },
          h('p', { class: 'ia-prof-cab' }, h('strong', null, res.model), ' · ', t(`ia.modos.${res.modo}`)),
          renderRespostaProfessor(res.answer),
          h('p', { class: 'ajuda-campo' }, t('ia.aviso'))));
      } else {
        const chave = res.motivo === 'offline' ? 'ia.offline' : 'ia.indisponivel';
        saida.replaceChildren(h('p', { class: 'aviso', role: 'status' }, icon('info', 16), t(chave)));
      }
    } finally {
      ocupado = false;
      setDisabled(false);
    }
  };

  for (const m of MODOS_PROFESSOR) {
    const b = h('button', {
      type: 'button',
      class: m === modoAtual ? 'chip on' : 'chip',
      'aria-pressed': m === modoAtual ? 'true' : 'false',
      onClick: () => { if (jaGerou) pedir(m); else { modoAtual = m; atualizarPills(); } },
    }, t(`ia.modos.${m}`));
    b.dataset.modo = m;
    botoesModo.push(b);
  }
  btnPedir = h('button', { type: 'button', class: 'btn btn-contorno peq', onClick: () => pedir(modoAtual) }, icon('spark', 16), t('ia.explicar'));

  return h('div', { class: 'ia-prof' },
    h('div', { class: 'ia-prof-barra' },
      btnPedir,
      h('div', { class: 'ia-prof-modos', role: 'group', 'aria-label': t('ia.modosAria') }, botoesModo)),
    h('p', { class: 'ajuda-campo' }, t('ia.consent')),
    saida);
}
