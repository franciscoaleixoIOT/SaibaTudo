// Renderizacao rica e segura (DOM puro, sem innerHTML) da explicacao gerada por /quimica/api/ask:
// paragrafos, listas, subtitulos, negrito, formulas quimicas com subscritos, matematica (KaTeX) e citacoes [id] clicaveis.
import { tentarFormula } from '../calc/formula.js';
import { h, icon } from '../dom.js';
import { t } from '../i18n/index.js';
import { mathEl } from '../math.js';
import { formulaEl, linkExterno } from './componentes.js';

const RX_GHS = /^[HP]\d{3}$/;
const RX_LINHA_LISTA_BULLET = /^\s*(?:[-•]|\*(?!\*))\s+(.+)$/;
const RX_LINHA_LISTA_NUM = /^\s*\d{1,2}[.)]\s+(.+)$/;
const RX_TITULO_MD = /^\s*#{1,4}\s+(.+)$/;
const RX_BLOCO_MATH = /^\s*\$\$(.+?)\$\$\s*$/;
// Tokens inline: negrito, matematica \(...\) ou $...$, citacao [id] e formula quimica candidata
const RX_INLINE = /\*\*([^*\n]+?)\*\*|\\\(([^)\n]{1,140})\\\)|\$([^$\n]{1,120})\$|\[([A-Za-z0-9._:-]{2,80}(?:\s*[;,]\s*[A-Za-z0-9._:-]{2,80})*)\]|(?<![A-Za-z0-9_.-])([A-Z][A-Za-z0-9()·^₀-₉⁰-⁹⁺⁻]*(?:\d[A-Za-z0-9()·^₀-₉⁰-⁹⁺⁻]*[+-]?|[₀-₉][A-Za-z0-9()·^₀-₉⁰-⁹⁺⁻]*[+-]?|[+-]))(?![A-Za-z0-9_.-])/g;

function ehFormulaInline(tok) {
  if (!tok || tok.length > 40 || RX_GHS.test(tok)) return false;
  if (!/[\d₀-₉+-]/.test(tok)) return false;
  const f = tentarFormula(tok);
  if (!f || !f.atomos || f.atomos.size === 0) return false;
  for (const n of f.atomos.values()) {
    if (n > 100) return false;
  }
  return true;
}

function ehMathInline(tex) {
  const s = String(tex ?? '').trim();
  if (!s) return false;
  // evita interpretar valores monetarios simples como matematica
  if (/^\d+(?:[.,]\d+)?$/.test(s)) return false;
  return /[A-Za-z\\=^_+\-*/<>α-ωΑ-Ω]/.test(s);
}

function criarBotaoCitacao(id, ctx) {
  const btn = h('button', {
    type: 'button',
    class: 'ia-citacao',
    'data-trecho-id': id,
    'aria-expanded': 'false',
    'aria-label': t('ui.nuvem.verTrechoAria', { id }),
    onClick: () => ctx.onToggle(id),
  }, `[${id}]`);
  ctx.registrarBotao(id, btn);
  return btn;
}

/** Converte texto de uma linha em nos DOM seguros (sem innerHTML). */
export function renderizarInline(texto, ctx, permitirNegrito = true) {
  const s = String(texto ?? '');
  const nos = [];
  let ult = 0;
  const rx = new RegExp(RX_INLINE.source, 'g');
  let m;
  while ((m = rx.exec(s)) !== null) {
    const [bruto, negrito, mathPar, mathDol, citacao, formula] = m;
    if (m.index > ult) nos.push(s.slice(ult, m.index));

    if (negrito !== undefined) {
      if (permitirNegrito) {
        nos.push(h('strong', null, ...renderizarInline(negrito, ctx, false)));
      } else {
        nos.push(bruto);
      }
    } else if (mathPar !== undefined) {
      const tex = mathPar.trim();
      nos.push(tex ? mathEl(tex, { display: false }) : bruto);
    } else if (mathDol !== undefined) {
      if (ehMathInline(mathDol)) nos.push(mathEl(mathDol.trim(), { display: false }));
      else nos.push(bruto);
    } else if (citacao !== undefined) {
      const partes = citacao.split(/\s*[;,]\s*/).filter(Boolean);
      const validas = partes.filter((id) => ctx.idsValidos.has(id));
      if (validas.length > 0 && validas.length === partes.length) {
        validas.forEach((id, idx) => {
          if (idx > 0) nos.push(' ');
          nos.push(criarBotaoCitacao(id, ctx));
        });
      } else {
        nos.push(bruto);
      }
    } else if (formula !== undefined) {
      if (ehFormulaInline(formula)) nos.push(formulaEl(formula));
      else nos.push(bruto);
    } else {
      nos.push(bruto);
    }
    ult = m.index + bruto.length;
  }
  if (ult < s.length) nos.push(s.slice(ult));
  return nos;
}

/** Converte texto de explicacao em blocos DOM (paragrafos, listas, subtitulos, blocos matematicos). */
export function renderizarCorpoExplicacao(texto, ctx) {
  const linhas = String(texto ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const blocos = [];
  let i = 0;
  while (i < linhas.length) {
    const linha = linhas[i];
    if (!linha.trim()) { i++; continue; }

    const mMath = RX_BLOCO_MATH.exec(linha);
    if (mMath) {
      blocos.push(h('div', { class: 'ia-math-bloco' }, mathEl(mMath[1].trim(), { display: true })));
      i++;
      continue;
    }

    const mTit = RX_TITULO_MD.exec(linha);
    if (mTit) {
      blocos.push(h('h4', { class: 'ia-subtitulo' }, ...renderizarInline(mTit[1].trim(), ctx)));
      i++;
      continue;
    }

    if (RX_LINHA_LISTA_BULLET.test(linha)) {
      const itens = [];
      while (i < linhas.length) {
        const mb = RX_LINHA_LISTA_BULLET.exec(linhas[i]);
        if (!mb) break;
        itens.push(h('li', null, ...renderizarInline(mb[1].trim(), ctx)));
        i++;
      }
      blocos.push(h('ul', { class: 'ia-lista' }, itens));
      continue;
    }

    if (RX_LINHA_LISTA_NUM.test(linha)) {
      const itens = [];
      while (i < linhas.length) {
        const mn = RX_LINHA_LISTA_NUM.exec(linhas[i]);
        if (!mn) break;
        itens.push(h('li', null, ...renderizarInline(mn[1].trim(), ctx)));
        i++;
      }
      blocos.push(h('ol', { class: 'ia-lista-num' }, itens));
      continue;
    }

    const partes = [];
    while (i < linhas.length) {
      const l = linhas[i];
      if (!l.trim() || RX_BLOCO_MATH.test(l) || RX_TITULO_MD.test(l) || RX_LINHA_LISTA_BULLET.test(l) || RX_LINHA_LISTA_NUM.test(l)) break;
      partes.push(l.trim());
      i++;
    }
    if (partes.length) {
      blocos.push(h('p', { class: 'ia-paragrafo' }, ...renderizarInline(partes.join(' '), ctx)));
    }
  }
  return blocos;
}

/**
 * Cartao rico da explicacao gerada por IA: cabecalho (modelo + modo/nivel), corpo formatado,
 * painel expansivel de trecho oficial ao clicar em [id] ou nas fontes, chips de fontes e aviso legal.
 */
export function explicacaoEl(res) {
  const trechosLista = Array.isArray(res?.trechos) ? res.trechos : [];
  const mapaTrechos = new Map(trechosLista.filter((x) => x?.id).map((x) => [x.id, x]));
  const fontesLista = [...new Set((Array.isArray(res?.fontes) ? res.fontes : []).filter((x) => typeof x === 'string' && x.trim()))];
  const idsValidos = new Set([...mapaTrechos.keys(), ...fontesLista]);

  const botoesPorId = new Map();
  let abertoId = null;
  const painel = h('div', { class: 'ia-trecho-painel', hidden: true });

  const atualizarEstados = () => {
    for (const [id, lista] of botoesPorId.entries()) {
      const ativo = id === abertoId;
      for (const b of lista) {
        b.setAttribute('aria-expanded', ativo ? 'true' : 'false');
        if (ativo) b.classList.add('on');
        else b.classList.remove('on');
      }
    }
  };

  const fecharPainel = () => {
    abertoId = null;
    painel.hidden = true;
    painel.replaceChildren();
    atualizarEstados();
  };

  const abrirTrecho = (id) => {
    if (abertoId === id) { fecharPainel(); return; }
    abertoId = id;
    const tr = mapaTrechos.get(id) ?? null;
    const metaPartes = [];
    if (tr?.fonte) metaPartes.push(tr.url ? linkExterno(tr.url, tr.fonte) : tr.fonte);
    else if (tr?.url) metaPartes.push(linkExterno(tr.url, id));
    if (tr?.licenca) metaPartes.push(metaPartes.length ? ` — ${tr.licenca}` : tr.licenca);
    if (metaPartes.length) metaPartes.push(` · ${id}`);
    else metaPartes.push(id);

    painel.replaceChildren(
      h('div', { class: 'ia-trecho-cab' },
        h('div', { class: 'ia-trecho-tit' },
          h('span', { class: 'ia-trecho-etiqueta' }, t('ui.nuvem.trechoOficial')),
          h('strong', null, tr?.titulo || id)),
        h('button', { type: 'button', class: 'btn-icone mini-btn', 'aria-label': t('ui.nuvem.fecharTrecho'), onClick: fecharPainel }, icon('x', 16))),
      h('p', { class: 'ia-trecho-texto' }, tr?.texto || t('ui.nuvem.trechoIndisponivel')),
      h('p', { class: 'ia-trecho-meta mini mudo' }, ...metaPartes)
    );
    painel.hidden = false;
    atualizarEstados();
  };

  const ctx = {
    idsValidos,
    onToggle: abrirTrecho,
    registrarBotao(id, btn) {
      if (!botoesPorId.has(id)) botoesPorId.set(id, []);
      botoesPorId.get(id).push(btn);
    },
  };

  const corpoNos = renderizarCorpoExplicacao(res?.answer ?? '', ctx);

  const metaTags = [];
  if (res?.modo) metaTags.push(h('span', { class: 'ia-tag' }, t(`ui.nuvem.modos.${res.modo}`)));
  if (res?.nivel) metaTags.push(h('span', { class: 'ia-tag' }, t(`ui.prefs.nivel.${res.nivel}`)));

  let fontesEl = null;
  if (fontesLista.length > 0) {
    const botoesFontes = fontesLista.map((id) => {
      const tr = mapaTrechos.get(id);
      const rotulo = tr?.titulo ? `${tr.titulo} (${id})` : id;
      const btn = h('button', {
        type: 'button',
        class: 'ia-fonte-btn',
        'data-trecho-id': id,
        'aria-expanded': 'false',
        'aria-label': t('ui.nuvem.verTrechoAria', { id }),
        onClick: () => abrirTrecho(id),
      }, rotulo);
      ctx.registrarBotao(id, btn);
      return btn;
    });
    fontesEl = h('div', { class: 'ia-fontes' },
      h('span', { class: 'ia-fontes-rot mini mudo' }, t('ui.nuvem.fontesUsadas')),
      h('div', { class: 'ia-fontes-lista' }, botoesFontes));
  }

  return h('div', { class: 'ia-explicacao', role: 'status' },
    h('div', { class: 'ia-cab' },
      h('strong', { class: 'ia-titulo' }, t('ui.nuvem.tituloExplicacao', { modelo: res?.model ?? 'SaibaTudo IA' })),
      metaTags.length ? h('div', { class: 'ia-tags' }, metaTags) : null),
    h('div', { class: 'ia-corpo' }, corpoNos),
    painel,
    fontesEl,
    h('p', { class: 'mini mudo ia-aviso' }, t('ui.nuvem.avisoIa')));
}
