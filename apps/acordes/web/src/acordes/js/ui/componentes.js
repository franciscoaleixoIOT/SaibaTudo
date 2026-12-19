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
import { explicarPosicao } from '../nucleo/didatica.js';
import { nomeNota, notaDeMidi, notaDePc } from '../nucleo/notas.js';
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
export function caixaComHistorico({ id, rotulo, exemplo, chaveHistorico, aoEnviar, rotuloEnviar, icone = 'search', maxLength = 80 }) {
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
    enterkeyhint: 'search', maxlength: String(maxLength), onEnter: mandar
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

const ORDEM_INST = ['violao', 'ukulele', 'cavaquinho', 'bandolim', 'viola', 'violao7', 'violao12', 'baixo', 'banjo'];
const tituloCurtoPredef = (texto) => {
  const i = texto.indexOf(':');
  if (i < 0) return texto;
  const resto = texto.slice(i + 1).trim();
  return resto ? resto[0].toUpperCase() + resto.slice(1) : texto;
};

/**
 * Escolha do instrumento e da afinação: botões de toque por instrumento e variações, afinador corda a corda (+/- semitom) e
 * lista/campo para digitar qualquer afinação. A escolha é gravada nas preferências (vale em todas as telas).
 */
export function seletorDeAfinacao({ aoMudar, idBase = 'af' }) {
  const erro = h('div', { class: 'campo-erro', role: 'alert', hidden: true });
  const resumo = h('p', { class: 'afinacao-resumo', 'aria-live': 'polite' });
  const instBarra = h('div', { class: 'inst-barra', role: 'group', 'aria-label': t('afinacao.instrumento') });
  const varBarra = h('div', { class: 'af-variacoes', role: 'group', 'aria-label': t('afinacao.variacao'), hidden: true });
  const cordasGrade = h('div', { class: 'af-cordas-grade' });
  const sel = h('select', { id: `${idBase}-sel`, class: 'campo' });
  const campo = h('input', { id: `${idBase}-txt`, class: 'campo', type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '160', 'aria-describedby': `${idBase}-ajuda` });
  const instLista = [...ORDEM_INST.filter((id) => INSTRUMENTOS.includes(id)), ...INSTRUMENTOS.filter((id) => !ORDEM_INST.includes(id))];

  const aceitar = (af, id) => {
    erro.hidden = true;
    atualizar({ afinacao: textoDaAfinacao(af), afinacaoId: id ?? af.id ?? null, escalaMm: Math.round(af.escalaMm) });
    refletir();
    aoMudar?.();
  };

  const ajustarOrdem = (idx, delta) => {
    const af = afinacaoEmUso(carregar());
    const ord = af.ordens[idx];
    if (!ord) return;
    const novasNotas = ord.notas.map((n) => {
      const m = n.midi + delta;
      return m >= 24 && m <= 108 ? notaDeMidi(m) : null;
    });
    if (novasNotas.some((n) => !n)) return;
    const ordens = af.ordens.map((o, i) => (i === idx ? { ...o, notas: novasNotas } : o));
    aceitar({ ...af, ordens, id: null }, null);
  };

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
    const preAtiva = prefs.afinacaoId ? predefinicao(prefs.afinacaoId) : null;
    const preExata = preAtiva && textoDaAfinacao(preAtiva) === prefs.afinacao ? preAtiva : null;
    const instAtivo = preExata?.instrumento ?? null;

    trocar(instBarra, instLista.map((inst) => {
      const ativo = inst === instAtivo;
      return h('button', {
        type: 'button',
        class: ativo ? 'chip inst-pill on' : 'chip inst-pill',
        'aria-pressed': ativo ? 'true' : 'false',
        onClick: () => {
          const primeira = PREDEFINICOES.find((p) => p.instrumento === inst);
          if (primeira && (!preExata || preExata.instrumento !== inst)) aceitar(primeira, primeira.id);
        }
      }, t(`instrumentos.${inst}`));
    }));

    const variacoes = instAtivo ? PREDEFINICOES.filter((p) => p.instrumento === instAtivo) : [];
    varBarra.hidden = variacoes.length < 2;
    trocar(varBarra, variacoes.length >= 2 ? variacoes.map((p) => {
      const ativo = preExata?.id === p.id;
      const nomeCompleto = t(`predefinicoes.${p.id}`);
      return h('button', {
        type: 'button',
        class: ativo ? 'chip var-pill on' : 'chip var-pill',
        'aria-pressed': ativo ? 'true' : 'false',
        'aria-label': nomeCompleto,
        onClick: () => aceitar(p, p.id)
      }, tituloCurtoPredef(nomeCompleto));
    }) : []);

    const totalOrdens = af.ordens.length;
    trocar(cordasGrade, af.ordens.map((o, idx) => {
      const nCorda = totalOrdens - idx;
      const rotuloNota = o.notas.map((n) => ctx.nota(n, true)).join('+');
      return h('div', { class: 'af-corda-card' },
        h('span', { class: 'af-corda-num' }, t('afinacao.cordaN', { n: nCorda })),
        h('button', { type: 'button', class: 'btn-icone af-step', 'aria-label': t('afinacao.subirCorda', { n: nCorda }), onClick: () => ajustarOrdem(idx, 1) }, '+'),
        h('strong', { class: 'af-corda-nota' }, rotuloNota),
        h('button', { type: 'button', class: 'btn-icone af-step', 'aria-label': t('afinacao.descerCorda', { n: nCorda }), onClick: () => ajustarOrdem(idx, -1) }, '−'));
    }));

    campo.value = af.ordens.map((o) => o.notas.map((n) => ctx.nota(n, true)).join('')).join(' ');
    const cordas = af.ordens.reduce((s, o) => s + o.notas.length, 0);
    resumo.textContent = cordas === af.ordens.length ? t('afinacao.resumo', { n: af.ordens.length, notas: afinacaoPorExtenso(af, ctx) }) : t('afinacao.resumoOrdens', { n: af.ordens.length, cordas, notas: afinacaoPorExtenso(af, ctx) });
    montarLista();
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
  const detalhes = h('details', { class: 'opcoes af-detalhes' },
    h('summary', null, t('afinacao.personalizar')),
    cordasGrade,
    h('div', { class: 'par-campos' },
      h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('afinacao.instrumento')), sel),
      h('label', { class: 'campo-grupo' }, h('span', { class: 'campo-rotulo' }, t('afinacao.cordas')), campo)),
    h('p', { class: 'ajuda-campo', id: `${idBase}-ajuda` }, t('afinacao.ajuda')), erro);
  const el = h('div', { class: 'afinacao-caixa' }, instBarra, varBarra, resumo, detalhes);
  return { el, refletir };
}

export const QUALIDADES_PRINCIPAIS = Object.freeze(['', 'm', '7', 'maj7', 'm7', 'sus4', 'sus2', 'dim', 'aug', '5']);
export const QUALIDADES_EXTRAS = Object.freeze(['6', 'm6', '9', 'm9', 'add9', 'm7b5', 'dim7', '7sus4', '7(b9)', '7(#9)', '6/9', 'm(maj7)']);

/** Monta a cifra canônica a partir de tônica (pc 0..11), sufixo internacional e baixo opcional, respeitando idioma e escrita. */
export function montarCifraPorPartes(pc, sufixo = '', { grafia = 'usual', baixoPc = null, alema = false, escrita = 'internacional', ascii = true } = {}) {
  const raiz = nomeNota(notaDePc(pc, grafia), { tipo: 'letras', ascii: true });
  const baixo = baixoPc != null && baixoPc !== pc ? `/${nomeNota(notaDePc(baixoPc, grafia), { tipo: 'letras', ascii: true })}` : '';
  const acorde = interpretarCifra(`${raiz}${sufixo}${baixo}`, { alema: false });
  return nomeDoAcorde(acorde, { escrita, alema, ascii });
}

const rotuloQualidade = (sufixo, ctx) => {
  if (!sufixo) return t('acordes.maior');
  return nomeDoAcorde(interpretarCifra(`C${sufixo}`), { escrita: ctx.escrita, alema: ctx.alema }).replace(/^C/, '');
};

const sufixoCanonico = (acorde) => {
  const semBaixo = { ...acorde, baixo: null };
  const s = nomeDoAcorde(semBaixo, { escrita: 'internacional', alema: false, ascii: true });
  const raiz = nomeNota(acorde.tonica, { tipo: 'letras', ascii: true });
  return s.startsWith(raiz) ? s.slice(raiz.length) : '';
};

/**
 * Montador visual de acordes por toque (sem precisar digitar): 12 tônicas, botão ♯/♭, qualidades essenciais + extras e baixo opcional.
 * Cada toque chama `aoEscolher(cifraAscii)` na hora. `sincronizar(cifraTexto)` alinha o destaque quando a cifra veio por texto ou URL.
 */
export function seletorDeAcorde({ aoEscolher, comBaixo = true, inicial = null }) {
  const estado = { pc: 0, grafia: 'usual', sufixo: '', baixoPc: null, mais: false, abrirBaixo: false, ativo: false };
  const todasQualidades = [...QUALIDADES_PRINCIPAIS, ...QUALIDADES_EXTRAS];
  const raizEl = h('div', { class: 'montador', role: 'region', 'aria-label': t('acordes.montar') });

  const emitir = () => {
    estado.ativo = true;
    const ctx = contexto();
    const cifra = montarCifraPorPartes(estado.pc, estado.sufixo, { grafia: estado.grafia, baixoPc: comBaixo ? estado.baixoPc : null, alema: ctx.alema, escrita: ctx.escrita, ascii: true });
    desenhar();
    aoEscolher?.(cifra);
  };

  const alternarAcidentes = () => {
    estado.grafia = estado.grafia === 'bemois' ? 'sustenidos' : 'bemois';
    if (estado.ativo) emitir(); else desenhar();
  };

  const desenhar = () => {
    const ctx = contexto();
    const estiloBotao = { tipo: ctx.alema ? 'alema' : 'letras' };
    const atualTexto = montarCifraPorPartes(estado.pc, estado.sufixo, { grafia: estado.grafia, baixoPc: comBaixo ? estado.baixoPc : null, alema: ctx.alema, escrita: ctx.escrita, ascii: false });
    const atualBaixo = estado.baixoPc != null && estado.baixoPc !== estado.pc ? nomeNota(notaDePc(estado.baixoPc, estado.grafia), estiloBotao) : null;

    const notas = Array.from({ length: 12 }, (_, pc) => {
      const nota = notaDePc(pc, estado.grafia);
      const rot = nomeNota(nota, estiloBotao);
      const acidente = nota.acidente !== 0;
      const on = estado.ativo && estado.pc === pc;
      return h('button', {
        type: 'button',
        class: `pad-btn pad-nota${acidente ? ' acid' : ''}${on ? ' on' : ''}`,
        'aria-pressed': on ? 'true' : 'false',
        'aria-label': `${rot} (${ctx.nota(nota)})`,
        onClick: () => { estado.pc = pc; if (estado.baixoPc === pc) estado.baixoPc = null; emitir(); }
      }, rot);
    });

    const listaTipos = estado.mais ? todasQualidades : QUALIDADES_PRINCIPAIS;
    const tipos = listaTipos.map((suf) => {
      const on = estado.ativo && estado.sufixo === suf;
      return h('button', {
        type: 'button',
        class: on ? 'pad-btn pad-tipo on' : 'pad-btn pad-tipo',
        'aria-pressed': on ? 'true' : 'false',
        onClick: () => { estado.sufixo = suf; emitir(); }
      }, rotuloQualidade(suf, ctx));
    });

    const acoesLinha = h('div', { class: 'montador-controles' },
      h('button', {
        type: 'button',
        class: estado.mais ? 'chip on' : 'chip',
        'aria-expanded': estado.mais ? 'true' : 'false',
        onClick: () => { estado.mais = !estado.mais; desenhar(); }
      }, estado.mais ? t('acordes.menosTipos') : t('acordes.maisTipos')),
      comBaixo ? h('button', {
        type: 'button',
        class: atualBaixo || estado.abrirBaixo ? 'chip on' : 'chip',
        'aria-expanded': estado.abrirBaixo ? 'true' : 'false',
        onClick: () => { estado.abrirBaixo = !estado.abrirBaixo; desenhar(); }
      }, atualBaixo ? `${t('acordes.baixoBotao')}${atualBaixo}` : t('acordes.baixoBotao')) : null);

    let baixoBloco = null;
    if (comBaixo && estado.abrirBaixo) {
      const botoesBaixo = [
        h('button', {
          type: 'button',
          class: estado.baixoPc == null ? 'pad-btn pad-baixo on' : 'pad-btn pad-baixo',
          'aria-pressed': estado.baixoPc == null ? 'true' : 'false',
          onClick: () => { estado.baixoPc = null; emitir(); }
        }, t('acordes.semBaixo')),
        ...Array.from({ length: 12 }, (_, pc) => {
          const nota = notaDePc(pc, estado.grafia);
          const rot = nomeNota(nota, estiloBotao);
          const on = estado.ativo && estado.baixoPc === pc;
          return h('button', {
            type: 'button',
            class: on ? 'pad-btn pad-baixo on' : 'pad-btn pad-baixo',
            'aria-pressed': on ? 'true' : 'false',
            'aria-label': `/${rot} (${ctx.nota(nota)})`,
            onClick: () => { estado.baixoPc = estado.baixoPc === pc || pc === estado.pc ? null : pc; emitir(); }
          }, `/${rot}`);
        })
      ];
      baixoBloco = h('div', { class: 'pad-baixos', role: 'group', 'aria-label': t('acordes.baixoBotao') }, botoesBaixo);
    }

    trocar(raizEl,
      h('div', { class: 'montador-cab' },
        h('div', { class: 'montador-titulo-grupo' },
          h('span', { class: 'campo-rotulo' }, t('acordes.tonica')),
          estado.ativo ? h('span', { class: 'montador-atual', 'aria-live': 'polite' }, atualTexto) : null),
        h('button', {
          type: 'button',
          class: estado.grafia === 'bemois' ? 'chip montador-acidente on' : 'chip montador-acidente',
          'aria-label': t('acordes.acidentes'),
          'aria-pressed': estado.grafia === 'bemois' ? 'true' : 'false',
          onClick: alternarAcidentes
        }, estado.grafia === 'bemois' ? '♭ → ♯' : '♯ / ♭')),
      h('div', { class: 'pad-notas', role: 'group', 'aria-label': t('acordes.tonica') }, notas),
      h('span', { class: 'campo-rotulo montador-subrotulo' }, t('acordes.tipo')),
      h('div', { class: 'pad-tipos', role: 'group', 'aria-label': t('acordes.tipo') }, tipos),
      acoesLinha,
      baixoBloco);
  };

  const sincronizar = (texto) => {
    if (!texto) { estado.ativo = false; desenhar(); return; }
    try {
      const ctx = contexto();
      const acorde = interpretarCifra(texto, { alema: ctx.alema });
      estado.pc = acorde.tonica.pc;
      if (acorde.tonica.acidente < 0) estado.grafia = 'bemois';
      else if (acorde.tonica.acidente > 0) estado.grafia = 'sustenidos';
      const suf = sufixoCanonico(acorde);
      estado.sufixo = todasQualidades.includes(suf) ? suf : '';
      if (QUALIDADES_EXTRAS.includes(estado.sufixo)) estado.mais = true;
      estado.baixoPc = comBaixo && acorde.baixo && acorde.baixo.pc !== acorde.tonica.pc ? acorde.baixo.pc : null;
      if (estado.baixoPc != null) estado.abrirBaixo = true;
      estado.ativo = true;
    } catch { /* cifra não reconhecida: mantém destaque anterior */ }
    desenhar();
  };

  if (inicial) sincronizar(inicial); else desenhar();
  return { el: raizEl, sincronizar, refletir: desenhar };
}

/** Botão "ouvir" de uma posição (some quando o navegador não tem Web Audio ou o som está desligado). */
export function botaoOuvir(midis, rotulo) {
  if (!temAudio() || !carregar().som) return null;
  return h('button', { type: 'button', class: 'btn-icone', 'aria-label': rotulo, title: rotulo, onClick: () => { tocar(midis); } }, icon('play', 20));
}

/** Resumo objetivo de conforto de uma posição (dedos, pestana, abertura em mm, cordas soltas/abafadas). */
export function resumoDeConforto(posicao, acorde = null) {
  const exp = explicarPosicao(posicao, acorde);
  if (!exp) return null;
  const itens = [t('didatica.dedos', { n: exp.nDedos })];
  if (exp.pestana) itens.push(t(exp.pestana.tipo === 'cheia' ? 'didatica.pestanaCheia' : 'didatica.pestanaMeia', { casa: exp.pestana.casa }));
  if (exp.aberturaMm > 0) itens.push(t('didatica.abertura', { mm: Math.round(exp.aberturaMm), faixa: t(`didatica.faixa.${exp.faixaAbertura}`) }));
  if (exp.cordasSoltas > 0) itens.push(t('didatica.soltas', { n: exp.cordasSoltas }));
  if (exp.cordasAbafadas > 0) itens.push(t('didatica.abafadas', { n: exp.cordasAbafadas }));
  return itens.join(' · ');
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
  const conforto = posicao.aberturaMm != null ? resumoDeConforto(posicao, acorde) : null;
  return h('article', { class: desc.largura > 200 ? 'cartao-diagrama largo' : 'cartao-diagrama' },
    titulo ? h('h3', { class: 'cartao-diagrama-titulo' }, titulo) : null,
    h('div', { class: 'cartao-diagrama-desenho' }, svgDoDiagrama(desc, alt)),
    h('p', { class: 'cartao-diagrama-casas' }, h('span', { class: 'sr-only' }, t('diagrama.casasRotulo')), h('code', null, casas)),
    baixo ? h('p', { class: 'cartao-diagrama-baixo' }, t('diagrama.baixoEm', { nota: ctx.nota(baixo), cifra: ctx.acorde({ ...acorde, baixo }) })) : null,
    conforto ? h('p', { class: 'cartao-diagrama-conforto' }, conforto) : null,
    extra,
    h('div', { class: 'cartao-diagrama-acoes' }, botaoOuvir(midisDaPosicao(posicao), t('diagrama.ouvir', { nome })), acoes));
}

/** Anúncio para leitores de tela (reexportado para as telas). */
export { anunciar };

/** Cifra de exemplo (escrita no código em letras internacionais) na notação e na escrita em uso, em ASCII, pronta para o campo. */
export function cifraDeExemplo(cifra, ctx = contexto()) {
  return nomeDoAcorde(interpretarCifra(cifra), { escrita: ctx.escrita, alema: ctx.alema, ascii: true });
}
