// Raio-X harmônico (tom provável, campo harmônico, graus e funções) e Capotraste Inteligente. Núcleo puro.
import { estimarTom, grafiaDoTom } from './audio/tom.js';
import { interpretarCifra, nomeDoAcorde, transporAcorde } from './cifra.js';
import { mod12 } from './notas.js';
import { gerarPosicoes } from './posicoes.js';

const FN = { T: 'tonica', S: 'subdominante', D: 'dominante' };
const DM = [[0, 'I', '', 'T'], [2, 'ii', 'm', 'S'], [4, 'iii', 'm', 'T'], [5, 'IV', '', 'S'], [7, 'V', '', 'D'], [9, 'vi', 'm', 'T'], [11, 'vii°', 'dim', 'D']];
const Dm = [[0, 'i', 'm', 'T'], [2, 'ii°', 'dim', 'S'], [3, 'III', '', 'T'], [5, 'iv', 'm', 'S'], [7, 'v', 'm', 'D'], [8, 'VI', '', 'S'], [10, 'VII', '', 'D']];
const SM = { 9: 'ii', 11: 'iii', 0: 'IV', 2: 'V', 4: 'vi' };
const Sm = { 0: 'iv', 2: 'v', 3: 'VI', 5: 'VII' };
const EM = { '0:m': ['i', 'T'], '2:dim': ['ii°', 'S'], '3:M': ['♭III', 'T'], '5:m': ['iv', 'S'], '7:m': ['v', 'D'], '8:M': ['♭VI', 'S'], '10:M': ['♭VII', 'S'] };
const Em = { '0:M': ['I', 'T'], '2:m': ['ii', 'S'], '5:M': ['IV', 'S'], '9:m': ['vi', 'T'], '11:dim': ['vii°', 'D'] };
const CR = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];
const r2 = (x) => Math.round(x * 100) / 100;
const asc = (a) => nomeDoAcorde(a, { ascii: true });

/** Converte um acorde de cifra.js para um dos 7 tipos de nucleo/audio/tom.js. */
export function tipoParaTom(a) {
  const e = a.estrutura;
  if (e.sus.has(4)) return 'sus4';
  if (e.terca === 3 && e.quintas.has(6) && !e.quintas.has(7)) return 'dim';
  if (e.terca === 3 && !e.potencia && !e.omit3 && !e.sus.size) return e.setima === 10 ? 'm7' : 'm';
  return e.setima === 11 ? 'maj7' : e.setima === 10 ? '7' : '';
}

const qSimp = (a) => {
  const e = a.estrutura;
  return e.terca === 3 && e.quintas.has(6) && !e.quintas.has(7) ? 'dim' : e.sus.size && !e.potencia ? 'sus' : e.terca === 3 && !e.potencia && !e.omit3 ? 'm' : 'M';
};

function ler(x) {
  if (!x) return null;
  if (typeof x === 'string') { try { return { acorde: interpretarCifra(x), peso: 1 }; } catch { return null; } }
  if (x.tonica && x.estrutura) return { acorde: x, peso: 1 };
  return x.acorde?.tonica && x.acorde?.estrutura ? { acorde: x.acorde, peso: Math.max(1, Number(x.vezes) || 1) } : null;
}

/** Campo harmônico diatônico (7 graus) de um tom maior ou menor. */
export function campoHarmonico(tPc, modo = 'maior') {
  const t = mod12(tPc);
  const ns = grafiaDoTom({ tonica: t, modo });
  return (modo === 'menor' ? Dm : DM).map(([st, grau, qualidade, f]) => {
    const pc = mod12(t + st);
    return { grau, st, pc, cifra: ns[pc] + qualidade, qualidade, funcao: FN[f] };
  });
}

const res = (grau, f, fora = false, motivo = null) => ({ grau, funcao: FN[f] ?? f, foraDoCampo: fora, motivo });

/** Classifica um acorde dentro de um tom { tonica, modo }. */
export function classificarAcordeNoTom(ac, tom) {
  if (!ac || !tom) return null;
  const st = mod12(ac.tonica.pc - tom.tonica);
  const q = qSimp(ac);
  const e = ac.estrutura;
  const d7 = q === 'M' && e.setima === 10;
  const ms = q === 'M' || q === 'sus';
  const mn = tom.modo === 'menor';
  if (mn && st === 7 && ms) return res('V', 'D');
  const d = (mn ? Dm : DM).find(([s]) => s === st);
  if (d) {
    const [, g, dq, df] = d;
    if (dq === 'm' ? q === 'm' : dq === 'dim' ? q === 'dim' : ms && (!d7 || g === 'V' || g === 'VII')) return res(g, df);
  }
  const sec = mn ? Sm : SM;
  if (q === 'M' && e.setima !== 11 && Object.hasOwn(sec, st) && (st !== (mn ? 3 : 0) || d7)) return res(`V/${sec[st]}`, 'D', true, 'dominanteSecundario');
  const emp = (mn ? Em : EM)[`${st}:${q === 'sus' ? 'M' : q}`];
  if (emp) return res(emp[0], emp[1], true, 'emprestimoModal');
  const g = CR[st];
  return res(q === 'dim' ? `${g.toLowerCase()}°` : q === 'm' ? g.toLowerCase() : g, 'fora', true, 'outro');
}

/** Estima o tom provável (reutilizando tom.js), gera o campo harmônico e classifica cada acorde. */
export function analisarHarmonia(ent) {
  const its = (Array.isArray(ent) ? ent : []).map(ler).filter(Boolean);
  if (!its.length) return { tom: null, campo: [], acordes: [], porChave: new Map() };
  let cur = 0;
  const tb = estimarTom(its.map(({ acorde: a, peso: p }) => ({ tonica: a.tonica.pc, tipo: tipoParaTom(a), inicio: cur, fim: (cur += p) })));
  if (!tb) return { tom: null, campo: [], acordes: [], porChave: new Map() };
  const ns = grafiaDoTom(tb);
  const tom = { ...tb, nome: ns[tb.tonica] + (tb.modo === 'menor' ? 'm' : '') };
  const campo = campoHarmonico(tom.tonica, tom.modo);
  const porChave = new Map();
  const acordes = its.map(({ acorde }) => {
    const chave = asc(acorde);
    let c = porChave.get(chave);
    if (!c) { c = classificarAcordeNoTom(acorde, tom); porChave.set(chave, c); }
    return { acorde, chave, ...c };
  });
  return { tom, campo, acordes, porChave };
}

const grCapo = (p, d) => {
  const e = p.estrutura;
  const m = mod12(p.tonica.pc + d + (e.terca === 3 && !e.sus.size && !e.potencia && !e.omit3 ? 3 : 0));
  return [7, 2, 9, 4, 11, 6].includes(m) ? 'sustenidos' : [5, 10, 3, 8, 1].includes(m) ? 'bemois' : 'usual';
};

/** Testa capo = 0..maxCapo sobre gerarPosicoes real com cifras transpostas -capo; devolve { base, melhor, ranking }. */
export function sugerirCapotraste(cifras, af, { maxCapo = 7, casas = 15 } = {}) {
  if (!af?.ordens?.length || !Array.isArray(cifras)) return { base: null, melhor: null, ranking: [] };
  const uni = []; const vis = new Set();
  for (const x of cifras) {
    const it = ler(x);
    if (!it) continue;
    const ch = asc(it.acorde);
    if (vis.has(ch)) continue;
    vis.add(ch); uni.push(it.acorde);
    if (uni.length >= 24) break;
  }
  if (!uni.length) return { base: null, melhor: null, ranking: [] };
  const lim = Math.max(0, Math.min(maxCapo, casas - 5));
  const br = [];
  for (let capo = 0; capo <= lim; capo++) {
    const gr = capo ? grCapo(uni[0], -capo) : 'usual';
    const cd = Math.max(5, casas - capo);
    let pestanas = 0; let semPosicao = 0; let soma = 0;
    const formas = uni.map((o) => {
      const f = capo ? transporAcorde(o, -capo, gr) : o;
      const p = gerarPosicoes(af, f, { capo: 0, casas: cd, max: 1, guardar: 1 }).posicoes[0] ?? null;
      if (!p) { semPosicao++; soma += 25; } else { if (p.pestanas.length) pestanas++; soma += p.custo; }
      return { original: o, forma: f, pestana: Boolean(p?.pestanas.length), custo: p?.custo ?? null };
    });
    br.push({ capo, pestanas, semPosicao, custoMedio: r2(soma / uni.length), formas });
  }
  const base = { ...br[0], economiaPestanas: 0, economiaCusto: 0 };
  const ranking = br.map((c) => ({ ...c, economiaPestanas: base.pestanas - c.pestanas, economiaCusto: r2(base.custoMedio - c.custoMedio) }))
    .sort((a, b) => a.semPosicao - b.semPosicao || a.pestanas - b.pestanas || a.custoMedio - b.custoMedio || a.capo - b.capo);
  const k = ranking.find((c) => c.capo > 0) ?? null;
  const ok = k && (k.semPosicao < base.semPosicao || (k.semPosicao === base.semPosicao && k.pestanas < base.pestanas && k.custoMedio <= base.custoMedio + 0.5)
    || (k.semPosicao === base.semPosicao && k.pestanas <= base.pestanas && base.custoMedio - k.custoMedio >= 0.8));
  return { base, melhor: ok ? k : null, ranking };
}
