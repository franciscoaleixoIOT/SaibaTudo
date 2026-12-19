// Exportação estruturada offline para IA (A5 Fase A). Na tela Música, NUNCA inclui a letra — apenas harmonia e acordes.
import { t as t0 } from './i18n/index.js';
import { explicarPosicao } from './nucleo/didatica.js';
import { textoDasCasas } from './nucleo/posicoes.js';

/** Copia texto para o clipboard (com fallback offline). */
export async function copiarTexto(txt) {
  try { if (navigator?.clipboard?.writeText) { await navigator.clipboard.writeText(txt); return true; } } catch { /* fallback */ }
  try {
    const a = document.createElement('textarea');
    a.value = txt; a.setAttribute('readonly', ''); a.className = 'sr-only';
    document.body.append(a); a.select();
    const ok = document.execCommand?.('copy') === true;
    a.remove();
    return ok;
  } catch { return false; }
}

const cab = (ins, af, capo, t) => [
  t('marca'), `${t('afinacao.instrumento')}: ${ins}`, `${t('afinacao.variacao')}: ${af}`,
  ...(capo > 0 ? [`${t('acordes.capoCurto')}: ${t('acordes.capoCasa', { n: capo })}`] : [])
];

/** Formata contexto limpo de um acorde (anatomia + top-3 posições) para IA. */
export function contextoIaAcorde({ instrumento: ins, afinacaoTexto: af, capo = 0, nomeAcorde: nm, acorde: ac, didatica: d, posicoes: ps = [], ctx, t = t0 }) {
  const L = [...cab(ins, af, capo, t), `${t('acordes.campo')}: ${nm}`];
  if (d) {
    L.push(`${t('didatica.intervalos')}: ${d.intervalos.map((x) => `${ctx.nota(x.nota)} (${x.rotulo}, ${t(`didatica.qual.${x.qual}`)}, ${t('didatica.st', { n: x.st })})`).join(', ')}`);
    L.push(t(`didatica.terca.${d.terca}`));
    if (d.temTritono) L.push(t('didatica.tritono', { a: ctx.nota(d.tritono[0].nota), b: ctx.nota(d.tritono[1].nota) }));
    if (d.quintaOmitivel) L.push(t('didatica.quintaOmitivel'));
    if (d.baixoInvertido) L.push(d.baixoInvertido.noAcorde ? t('didatica.baixoInvertido', { nota: ctx.nota(d.baixoInvertido.nota), grau: d.baixoInvertido.grau }) : t('didatica.baixoFora', { nota: ctx.nota(d.baixoInvertido.nota) }));
  }
  const top = ps.slice(0, 3);
  if (top.length) {
    L.push(`${t('ia.posicoes')}:`);
    top.forEach((p, i) => {
      const e = explicarPosicao(p, ac);
      const dt = [t('didatica.dedos', { n: e.nDedos })];
      if (e.pestana) dt.push(t(e.pestana.tipo === 'cheia' ? 'didatica.pestanaCheia' : 'didatica.pestanaMeia', { casa: e.pestana.casa }));
      if (e.aberturaMm > 0) dt.push(t('didatica.abertura', { mm: Math.round(e.aberturaMm), faixa: t(`didatica.faixa.${e.faixaAbertura}`) }));
      if (e.custo != null) dt.push(`${t('ia.custo')} ${e.custo}`);
      L.push(`  ${i + 1}. ${textoDasCasas(p.casas)} — ${dt.join(' · ')}`);
    });
  }
  return L.join('\n');
}

/** Formata contexto harmônico de uma música para IA. NUNCA inclui a letra. */
export function contextoIaMusica({ instrumento: ins, afinacaoTexto: af, capo = 0, transposicao: tr = 0, harmonia: h, sequencia: sq = [], acordesUnicos: au = [], capoSugerido: cs = null, t = t0 }) {
  const L = cab(ins, af, capo, t);
  if (tr !== 0) L.push(`${t('musica.tom')}: ${t('musica.tomAtual', { n: tr })}`);
  if (h?.tom) {
    L.push(`${t('musica.audio.tom')}: ${h.tom.nome} (${t(`harmonia.modo.${h.tom.modo}`)})`);
    L.push(`${t('harmonia.campo')}: ${h.campo.map((g) => `${g.grau} ${g.cifra}`).join(' · ')}`);
  }
  if (au.length) L.push(`${t('ia.acordesUnicos')}: ${au.map((a) => (a.grau ? `${a.nome} (${a.grau})` : a.nome)).join(', ')}`);
  if (sq.length) L.push(`${t('ia.progressao')}: ${sq.map((s) => (s.grau ? `${s.nome}[${s.grau}]` : s.nome)).join(' | ')}`);
  if (cs?.melhor) L.push(t('harmonia.capoSugestao', { capo: cs.melhor.capo, pestanas: cs.melhor.pestanas, antes: cs.base.pestanas }));
  return L.join('\n');
}

/** Monta payload JSON estrito (sem letra, sem áudio) para POST /acordes/api/explicar no modo acorde. */
export function dadosProfessorAcorde({ instrumento: ins, afinacaoTexto: af, capo = 0, nomeAcorde: nm, acorde: ac, didatica: d, posicoes: ps = [], ctx, t = t0 }) {
  const fatos = [];
  if (d) {
    fatos.push(t(`didatica.terca.${d.terca}`));
    if (d.temTritono) fatos.push(t('didatica.tritono', { a: ctx.nota(d.tritono[0].nota), b: ctx.nota(d.tritono[1].nota) }));
    if (d.quintaOmitivel) fatos.push(t('didatica.quintaOmitivel'));
    if (d.baixoInvertido) fatos.push(d.baixoInvertido.noAcorde ? t('didatica.baixoInvertido', { nota: ctx.nota(d.baixoInvertido.nota), grau: d.baixoInvertido.grau }) : t('didatica.baixoFora', { nota: ctx.nota(d.baixoInvertido.nota) }));
  }
  return {
    instrumento: ins,
    afinacao: af,
    capo,
    acorde: nm,
    intervalos: d ? d.intervalos.map((x) => `${ctx.nota(x.nota)} (${x.rotulo})`).slice(0, 12) : [],
    fatos: fatos.slice(0, 8),
    posicoes: ps.slice(0, 3).map((p) => {
      const e = explicarPosicao(p, ac);
      const dt = [textoDasCasas(p.casas), t('didatica.dedos', { n: e.nDedos })];
      if (e.pestana) dt.push(t(e.pestana.tipo === 'cheia' ? 'didatica.pestanaCheia' : 'didatica.pestanaMeia', { casa: e.pestana.casa }));
      if (e.aberturaMm > 0) dt.push(`${Math.round(e.aberturaMm)}mm`);
      return dt.join(' · ');
    }),
  };
}

/** Monta payload JSON estrito (sem letra, sem áudio) para POST /acordes/api/explicar no modo música. */
export function dadosProfessorMusica({ instrumento: ins, afinacaoTexto: af, capo = 0, harmonia: h, sequencia: sq = [], acordesUnicos: au = [], capoSugerido: cs = null, t = t0 }) {
  return {
    instrumento: ins,
    afinacao: af,
    capo,
    tom: h?.tom ? `${h.tom.nome} (${t(`harmonia.modo.${h.tom.modo}`)})` : '',
    campo: h?.campo ? h.campo.map((g) => `${g.grau} ${g.cifra}`).slice(0, 10) : [],
    acordes: au.map((a) => (a.grau ? `${a.nome} (${a.grau})` : a.nome)).slice(0, 32),
    progressao: sq.map((s) => (s.grau ? `${s.nome}[${s.grau}]` : s.nome)).slice(0, 64),
    capoSugerido: cs?.melhor ? t('harmonia.capoSugestao', { capo: cs.melhor.capo, pestanas: cs.melhor.pestanas, antes: cs.base.pestanas }) : '',
  };
}
