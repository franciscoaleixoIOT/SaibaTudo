// Componentes de interface compartilhados pelas telas: campo com histórico, escolha do instrumento e da afinação, cartão de diagrama,
// avisos e toasts. Todo texto entra por createTextNode/textContent; os únicos innerHTML são os SVG de ícones constantes (icons.js).
// Rótulos: catálogo do idioma (t()).
import { tocar, temAudio } from '../audio.js';
import { descreverDiagrama, midisDaPosicao, svgDoDiagrama, textoAlternativo, inversaoDaPosicao } from '../diagrama.js';
import { h, icon, anunciar, trocar } from '../dom.js';
import { criarHistorico } from '../historico.js';
import { escritaDeCifras, estiloDeNotas, t } from '../i18n/index.js';
import { ErroAfinacao, INSTRUMENTOS, PREDEFINICOES, interpretarAfinacao, predefinicao, textoDaAfinacao } from '../nucleo/afinacao.js';
import { interpretarCifra, nomeDoAcorde } from '../nucleo/cifra.js';
import { nomeNota } from '../nucleo/notas.js';
import { textoDasCasas } from '../nucleo/posicoes.js';
import { atualizar, carregar, registrarNoHistorico } from '../prefs.js';

/** Ponte para a navegação (definida por app.js): evita importação circular. */
export const roteador = { ir: (href) => { globalThis.location.assign(href); } };

let _seq = 0;
export const novoId = (p = 'id') => `${p}-${++_seq}`;

/** Contexto de exibição das preferências atuais: nomes de notas e de acordes no idioma e na notação escolhidos. */
export function contexto(prefs = carregar()) {
  const estilo = estiloDeNotas(prefs.notacao);
  const alema = estilo.tipo === 'alema';
  const escrita = escritaDeCifras(prefs.escrita);
  return {
    prefs, estilo, alema, escrita,
    nota: (nota, comOitava = false) => nomeNota(nota, estilo, comOitava),
    acorde: (acorde) => nomeDoAcorde(acorde, { escrita, alema })
  };
}

/** A afinação em uso (das preferências). Uma predefinição vem inteira (escala, corda curta do banjo); texto livre é interpretado. */
export function afinacaoEmUso(prefs = carregar()) {
  const pre = prefs.afinacaoId ? predefinicao(prefs.afinacaoId) : null;
  if (pre && textoDaAfinacao(pre) === prefs.afinacao) return { ...pre, escalaMm: prefs.escalaMm };
  try { return { ...interpretarAfinacao(prefs.afinacao), escalaMm: prefs.escalaMm }; } catch { return predefinicao('violao'); }
}

/** "Mi2 Lá2 Ré3 Sol3 Si3 Mi4" (as cordas de uma ordem dupla saem juntas: "Sol3+Sol3"). */
export const afinacaoPorExtenso = (afinacao, ctx = contexto()) => afinacao.ordens.map((o) => o.notas.map((n) => ctx.nota(n, true)).join('+')).join(' ');

let _toast = null;
let _toastT = null;
export function toast(msg) {
  if (!_toast) {
    _toast = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(_toast);
  }
  _toast.textContent = msg;
  _toast.classList.add('on');
  clearTimeout(_toastT);
  _toastT = setTimeout(() => _toast.classList.remove('on'), 3800);
}

/** Aviso (role=note) ou erro (role=alert). */
export const avisoEl = (texto, { erro = false, icone = erro ? 'warning' : 'info' } = {}) =>
  h('div', { class: erro ? 'aviso erro' : 'aviso', role: erro ? 'alert' : 'note' }, icon(icone, 18), h('span', null, texto));

export function chip({ rotulo, onClick, ariaLabel = null, classe = '' }) {
  return h('button', { type: 'button', class: `chip ${classe}`.trim(), 'aria-label': ariaLabel, onClick }, rotulo);
}

/**
 * Campo de uma linha lógica que cresce com o texto: <textarea> de 1 até `maxLinhas` linhas (depois rola). Não aceita quebra
 * de linha: Enter chama `onEnter` e quebras coladas viram espaço. A altura é ajustada pelo CSSOM (el.style), permitido pela CSP.
 * Padrão dos apps SaibaTudo (docs/PADRAO_ASSISTENTE.md §1).
 */
export function campoAutoAltura({ maxLinhas = 3, onEnter = null, classe = '', ...props }) {
  const el = h('textarea', { rows: '1', ...props, class: `auto-altura ${classe}`.trim(), 'data-max-linhas': String(maxLinhas) });
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    onEnter?.(e);
  });
  el.addEventListener('beforeinput', (e) => { // teclados virtuais que não informam a tecla no keydown
    if (e.inputType !== 'insertLineBreak' && e.inputType !== 'insertParagraph') return;
    e.preventDefault();
    onEnter?.(e);
  });
  el.addEventListener('input', () => {
    if (/[\r\n]/.test(el.value)) {
      const cursor = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/[\r\n]+/g, ' ').length;
      el.value = el.value.replace(/[\r\n]+/g, ' ');
      el.setSelectionRange?.(cursor, cursor);
    }
    ajustarAltura(el);
  });
  ouvirRedimensionamento();
  (globalThis.requestAnimationFrame ?? setTimeout)(() => ajustarAltura(el));
  return el;
}

/** Ajusta a altura de um campo criado por campoAutoAltura (chame depois de mudar `value` por código). */
export function ajustarAltura(el) {
  if (!el?.isConnected) return;
  const cs = getComputedStyle(el);
  const px = (v) => parseFloat(v) || 0;
  const linha = px(cs.lineHeight) || px(cs.fontSize) * 1.4;
  const bordas = px(cs.borderTopWidth) + px(cs.borderBottomWidth);
  const maximo = Math.ceil(linha * (Number(el.dataset.maxLinhas) || 3) + px(cs.paddingTop) + px(cs.paddingBottom) + bordas);
  el.style.height = 'auto';
  const alvo = el.scrollHeight + bordas;
  el.style.height = `${Math.min(alvo, maximo)}px`;
  el.style.overflowY = alvo > maximo + 1 ? 'auto' : 'hidden';
}

let ouvindoJanela = false;
function ouvirRedimensionamento() {
  if (ouvindoJanela || typeof window === 'undefined') return;
  ouvindoJanela = true;
  let pendente = false;
  window.addEventListener('resize', () => {
    if (pendente) return;
    pendente = true;
    requestAnimationFrame(() => { pendente = false; for (const el of document.querySelectorAll('textarea.auto-altura')) ajustarAltura(el); });
  });
}

/**
 * Caixa de entrada com histórico (docs/PADRAO_ASSISTENTE.md §1–3): campo que cresce, limpo ao enviar, X para limpar, ↑/↓ no teclado e
 * botões ▲▼ (toque) para percorrer o que já foi enviado. O texto trazido do histórico pode ser enviado na hora.
 * `aoEnviar(texto)` devolve false quando o texto não foi aceito (aí o campo não é limpo nem entra no histórico).
 * @param {{ id: string, rotulo: string, exemplo: string, chaveHistorico: string, aoEnviar: (texto: string) => boolean|void, rotuloEnviar: string, icone?: string }} o
 */
export function caixaComHistorico({ id, rotulo, exemplo, chaveHistorico, aoEnviar, rotuloEnviar, icone = 'search' }) {
  const hist = criarHistorico(carregar()[chaveHistorico] ?? []);
  const limpar = h('button', { type: 'button', class: 'btn-icone mini-btn', 'aria-label': t('caixa.limpar'), title: t('caixa.limpar'), hidden: true }, icon('x', 20));
  const enviar = h('button', { type: 'submit', class: 'btn-icone mini-btn envia', 'aria-label': rotuloEnviar, title: rotuloEnviar, disabled: true }, icon(icone, 22));
  const antes = h('button', { type: 'button', class: 'btn-icone mini-btn', 'aria-label': t('caixa.anterior'), title: t('caixa.anterior') }, icon('chevUp', 20));
  const depois = h('button', { type: 'button', class: 'btn-icone mini-btn', 'aria-label': t('caixa.proximo'), title: t('caixa.proximo') }, icon('chevDown', 20));
  const setas = h('span', { class: 'caixa-setas' }, antes, depois);
  const refletir = () => {
    const vazio = campo.value.trim() === '';
    limpar.hidden = campo.value === '';
    enviar.disabled = vazio;
    setas.hidden = hist.tamanho === 0;
    antes.disabled = !hist.temAnterior();
    depois.disabled = !hist.temProximo();
  };
  const por = (texto) => {
    campo.value = texto;
    ajustarAltura(campo);
    campo.setSelectionRange?.(texto.length, texto.length);
    refletir();
  };
  const mandar = () => {
    const texto = campo.value.trim();
    if (!texto) return;
    if (aoEnviar(texto) === false) { refletir(); return; }
    hist.substituir(registrarNoHistorico(chaveHistorico, texto));
    por('');
  };
  const voltar = () => { const v = hist.anterior(campo.value); if (v != null) por(v); };
  const avancar = () => { const v = hist.proximo(); if (v != null) por(v); };
  const campo = campoAutoAltura({
    id, classe: 'caixa-campo', placeholder: exemplo, 'aria-label': rotulo, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
    enterkeyhint: 'search', maxlength: '80', onEnter: mandar
  });
  campo.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
    if (e.key === 'ArrowUp') { e.preventDefault(); voltar(); } else if (e.key === 'ArrowDown') { e.preventDefault(); avancar(); }
  });
  campo.addEventListener('input', refletir);
  limpar.addEventListener('click', () => { hist.voltarAoFim(); por(''); campo.focus(); });
  antes.addEventListener('click', () => { voltar(); campo.focus(); });
  depois.addEventListener('click', () => { avancar(); campo.focus(); });
  const form = h('form', { class: 'caixa', role: 'search', onSubmit: (e) => { e.preventDefault(); mandar(); } }, campo, limpar, setas, enviar);
  refletir();
  return { el: form, campo, por, focar: () => campo.focus() };
}

/** Mensagem de erro de afinação no idioma. */
export function mensagemDeErroDeAfinacao(e) {
  if (!(e instanceof ErroAfinacao)) return t('erros.inesperado');
  return t(`erros.afinacao.${e.codigo}`, { trecho: e.dados?.trecho ?? '' });
}

/**
 * Escolha do instrumento e da afinação: lista de predefinições (agrupadas por instrumento) e campo para digitar qualquer afinação.
 * A escolha é gravada nas preferências (vale em todas as telas). `aoMudar()` é chamado depois de cada mudança aceita.
 */
export function seletorDeAfinacao({ aoMudar, idBase = 'af' }) {
  const erro = h('div', { class: 'campo-erro', role: 'alert', hidden: true });
  const resumo = h('p', { class: 'afinacao-resumo', 'aria-live': 'polite' });
  const sel = h('select', { id: `${idBase}-sel`, class: 'campo' });
  const campo = h('input', { id: `${idBase}-txt`, class: 'campo', type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '160', 'aria-describedby': `${idBase}-ajuda` });
  const montarLista = () => {
    const prefs = carregar();
    trocar(sel, 
      ...INSTRUMENTOS.map((inst) => h('optgroup', { label: t(`instrumentos.${inst}`) },
        PREDEFINICOES.filter((p) => p.instrumento === inst).map((p) => h('option', { value: p.id, selected: prefs.afinacaoId === p.id && textoDaAfinacao(p) === prefs.afinacao }, t(`predefinicoes.${p.id}`))))),
      h('option', { value: '', selected: !prefs.afinacaoId || !predefinicao(prefs.afinacaoId) || textoDaAfinacao(predefinicao(prefs.afinacaoId)) !== prefs.afinacao }, t('afinacao.outra')));
  };
  const refletir = () => {
    const prefs = carregar();
    const ctx = contexto(prefs);
    const af = afinacaoEmUso(prefs);
    campo.value = af.ordens.map((o) => o.notas.map((n) => ctx.nota(n, true)).join('')).join(' ');
    const cordas = af.ordens.reduce((s, o) => s + o.notas.length, 0);
    resumo.textContent = cordas === af.ordens.length ? t('afinacao.resumo', { n: af.ordens.length, notas: afinacaoPorExtenso(af, ctx) }) : t('afinacao.resumoOrdens', { n: af.ordens.length, cordas, notas: afinacaoPorExtenso(af, ctx) });
    montarLista();
  };
  const aceitar = (af, id) => {
    erro.hidden = true;
    atualizar({ afinacao: textoDaAfinacao(af), afinacaoId: id ?? af.id ?? null, escalaMm: Math.round(af.escalaMm) });
    refletir();
    aoMudar?.();
  };
  sel.addEventListener('change', () => { const p = predefinicao(sel.value); if (p) aceitar(p, p.id); else { campo.focus(); campo.select(); } });
  const aplicarTexto = () => {
    const texto = campo.value.trim();
    if (!texto) { refletir(); return; }
    const prefs = carregar();
    const ctx = contexto(prefs);
    try {
      const af = interpretarAfinacao(texto, { alema: ctx.alema });
      if (textoDaAfinacao(af) === prefs.afinacao) { erro.hidden = true; refletir(); return; }
      registrarNoHistorico('historicoAfinacoes', texto);
      aceitar(af, af.id);
      if (af.presumida) { erro.textContent = t('afinacao.presumida'); erro.hidden = false; }
    } catch (e) {
      erro.textContent = mensagemDeErroDeAfinacao(e);
      erro.hidden = false;
    }
  };
  campo.addEventListener('change', aplicarTexto);
  campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); aplicarTexto(); } });
  refletir();
  const el = h('div', { class: 'afinacao-caixa' },
    h('div', { class: 'par-campos' },
      h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('afinacao.instrumento')), sel),
      h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('afinacao.cordas')), campo)),
    h('p', { class: 'ajuda-campo', id: `${idBase}-ajuda` }, t('afinacao.ajuda')), erro, resumo);
  return { el, refletir };
}

/** Botão "ouvir" de uma posição (some quando o navegador não tem Web Audio ou o som está desligado). */
export function botaoOuvir(midis, rotulo) {
  if (!temAudio() || !carregar().som) return null;
  return h('button', { type: 'button', class: 'btn-icone', 'aria-label': rotulo, title: rotulo, onClick: () => { tocar(midis); } }, icon('play', 20));
}

/**
 * Cartão com o diagrama de uma posição: desenho, casas em texto e ações (`acoes`: nós à direita).
 * `nome` é o nome do acorde para o título e a descrição; `capo` entra na descrição.
 */
export function cartaoDiagrama({ posicao, afinacao, nome, capo = 0, titulo = null, acoes = [], extra = null, acorde = null }) {
  const prefs = carregar();
  const ctx = contexto(prefs);
  // inversão: a nota mais grave não é a tônica nem o baixo pedido na cifra; o cartão e o texto alternativo dizem qual é
  const baixo = inversaoDaPosicao(posicao, acorde);
  const alt = textoAlternativo(posicao, { nome, t, nomeNota: (n) => ctx.nota(n), capo, baixo });
  const desc = descreverDiagrama(posicao, afinacao, { rotulos: prefs.rotulos, nomeNota: (n) => ctx.nota(n), rotuloCasa: (n) => t('diagrama.casaInicial', { n }), canhoto: prefs.canhoto, capo });
  const casas = textoDasCasas(posicao.casas);
  return h('article', { class: desc.largura > 200 ? 'cartao-diagrama largo' : 'cartao-diagrama' },
    titulo ? h('h3', { class: 'cartao-diagrama-titulo' }, titulo) : null,
    h('div', { class: 'cartao-diagrama-desenho' }, svgDoDiagrama(desc, alt)),
    h('p', { class: 'cartao-diagrama-casas' }, h('span', { class: 'sr-only' }, t('diagrama.casasRotulo')), h('code', null, casas)),
    baixo ? h('p', { class: 'cartao-diagrama-baixo' }, t('diagrama.baixoEm', { nota: ctx.nota(baixo), cifra: ctx.acorde({ ...acorde, baixo }) })) : null,
    extra,
    h('div', { class: 'cartao-diagrama-acoes' }, botaoOuvir(midisDaPosicao(posicao), t('diagrama.ouvir', { nome })), acoes));
}

/** Anúncio para leitores de tela (reexportado para as telas). */
export { anunciar };

/** Cifra de exemplo (escrita no código em letras internacionais) na notação e na escrita em uso, em ASCII, pronta para o campo. */
export function cifraDeExemplo(cifra, ctx = contexto()) {
  return nomeDoAcorde(interpretarCifra(cifra), { escrita: ctx.escrita, alema: ctx.alema, ascii: true });
}
