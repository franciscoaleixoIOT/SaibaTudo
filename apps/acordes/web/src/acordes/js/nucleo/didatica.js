// Motor didático determinístico: anatomia do acorde, conforto de posição e comparação entre leituras. Núcleo puro.
import { mod12 } from './notas.js';
import { PADROES } from './posicoes.js';

const S0 = Math.round(0.6 * PADROES.aberturaMm);
const C0 = PADROES.confortoMm;
const Q = { 1: 'T', 2: 'M', b3: 'm', 3: 'M', 4: 'J', b5: 'd', 5: 'J', '#5': 'A', 6: 'M', bb7: 'd', b7: 'm', 7: 'M', b9: 'm', 9: 'M', '#9': 'A', 11: 'J', '#11': 'A', b13: 'm', 13: 'M' };

function trit(ts) {
  let p = null;
  for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
    if (mod12(ts[j].st - ts[i].st) !== 6) continue;
    const a = ts[i]; const b = ts[j];
    if (!p || (a.rotulo === '3' && b.rotulo === 'b7') || (a.rotulo === '1' && b.rotulo === 'b5')) p = [a, b];
  }
  return p ? p.map(({ nota, rotulo, st }) => ({ nota, rotulo, st })) : null;
}

/** Anatomia harmônica de um acorde (cifra.js): intervalos, terça, trítono, 5ª omitível e baixo invertido. */
export function explicarAcorde(ac) {
  if (!ac?.estrutura || !Array.isArray(ac.tons)) return null;
  const e = ac.estrutura;
  const ts = ac.tons.filter((t) => t.papel !== 'baixo');
  const intervalos = ts.map((t) => ({ rotulo: t.rotulo, codigo: t.rotulo, qual: Q[t.rotulo] ?? 'M', grau: t.grau, st: t.st, pc: t.pc, nota: t.nota, papel: t.papel, opcional: t.opcional === true }));
  const terca = e.sus.has(2) && e.sus.has(4) ? 'sus2sus4' : e.sus.has(2) ? 'sus2' : e.sus.has(4) ? 'sus4' : (e.potencia || e.omit3) ? 'ausente' : e.terca === 3 ? 'menor' : 'maior';
  const tritono = trit(ts);
  const q5 = ts.find((t) => t.papel === 'quinta');
  let baixoInvertido = null;
  if (ac.baixo && ac.baixo.pc !== ac.tonica.pc) {
    const m = ts.find((t) => t.pc === ac.baixo.pc);
    baixoInvertido = { nota: ac.baixo, noAcorde: Boolean(m), grau: m?.rotulo ?? null };
  }
  return { intervalos, terca, temTritono: Boolean(tritono), tritono, temQuintaJusta: Boolean(q5), quintaOmitivel: Boolean(q5?.opcional), baixoInvertido };
}

/** Fatos objetivos de conforto de uma posição (posicoes.js ou diagrama.js). */
export function explicarPosicao(pos, ac = null) {
  if (!pos || !Array.isArray(pos.casas)) return null;
  const ps = Array.isArray(pos.pestanas) ? pos.pestanas : [];
  const p = ps.find((x) => !x.meia) ?? ps[0];
  const pestana = p ? { tipo: p.meia ? 'meia' : 'cheia', casa: p.casa, de: p.de, ate: p.ate, ordens: p.ate - p.de + 1 } : null;
  const mm = Number.isFinite(pos.aberturaMm) ? pos.aberturaMm : 0;
  let cs = 0; let ca = 0;
  for (const f of pos.casas) if (f === 0) cs++; else if (f < 0) ca++;
  let g = null;
  if (Array.isArray(pos.notas)) for (const l of pos.notas) for (const x of l ?? []) if (!g || x.midi < g.midi) g = x;
  const pc = g ? g.pc : (Number.isInteger(pos.baixoPc) ? pos.baixoPc : null);
  const tipo = pc == null ? 'nenhum' : !ac ? 'desconhecido' : ac.baixo && pc === ac.baixo.pc && pc !== ac.tonica.pc ? 'pedido' : pc === ac.tonica.pc ? 'tonica' : 'inversao';
  return {
    nDedos: pos.nDedos ?? 0, pestana, aberturaMm: mm, faixaAbertura: mm <= S0 ? 'confortavel' : mm <= C0 ? 'moderada' : 'larga',
    cordasSoltas: cs, cordasAbafadas: ca, baixo: { tipo, pc, nota: g?.nota ?? null },
    faltam: Array.isArray(pos.faltam) ? pos.faltam.slice() : [],
    custo: Number.isFinite(pos.custo) ? pos.custo : null, partes: pos.partes && typeof pos.partes === 'object' ? { ...pos.partes } : {}
  };
}

const pcs = (a) => [...new Set((a?.tons ?? []).map((t) => t.pc))].sort((x, y) => x - y).join(',');

/** Compara leituras alternativas de identificar(): inversão/enarmonia com mesmas notas ou 5ª omitida. */
export function compararCandidatos(cand) {
  if (!Array.isArray(cand) || cand.length < 2) return { multiplos: false, mesmasNotas: false, tipo: 'unico', principal: cand?.[0] ?? null, outros: [] };
  const p = cand[0];
  const b = pcs(p.acorde);
  const outros = cand.slice(1).map((c) => {
    const m = pcs(c.acorde) === b;
    const relacao = !c.exato || !p.exato ? 'quintaOmitida' : m && c.acorde.tonica.pc === p.acorde.tonica.pc ? 'enarmonia' : m ? 'inversao' : 'outro';
    return { acorde: c.acorde, exato: c.exato, inversao: c.inversao, mesmasNotas: m, relacao };
  });
  return {
    multiplos: true, mesmasNotas: outros.some((o) => o.mesmasNotas),
    tipo: outros.some((o) => o.relacao === 'inversao') ? 'inversao' : outros.some((o) => o.relacao === 'enarmonia') ? 'enarmonia' : 'incompleto',
    principal: p, outros
  };
}
