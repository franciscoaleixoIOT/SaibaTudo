// Motor determinístico de progressões de acordes (conforto individual + facilidade de transição).
// 1. Lê progressões por cifras explícitas ("C - G - Am - F", "Dm7 G7 Cmaj7") ou gera a partir de fórmulas em graus romanos num tom.
// 2. Avalia a biomecânica da transição entre duas posições (dedos-pivô/âncora, dedos-guia na mesma corda, forma deslizante, salto em casas/mm e troca de pestana).
// 3. Encontra por programação dinâmica (Viterbi, com fechamento cíclico opcional) a sequência global ótima de diagramas segundo o foco escolhido:
//    - 'equilibrado' (padrão): equilíbrio entre formas confortáveis e trocas suaves
//    - 'conforto': prioriza as formas individualmente mais fáceis/abertas
//    - 'transicao': prioriza manter a mão na mesma região com máximo de dedos-pivô e mínimo deslocamento
import { ErroCifra, interpretarCifra, nomeDoAcorde } from './cifra.js';
import { analisarHarmonia, sugerirCapotraste } from './harmonia.js';
import { mod12, nomeNota, notaDePc } from './notas.js';
import { distanciaDaCasa, gerarPosicoes } from './posicoes.js';

export const MAX_ACORDES_PROGRESSAO = 16;
export const MODOS_OTIMIZACAO = Object.freeze(['equilibrado', 'conforto', 'transicao']);

const PESOS_MODO = Object.freeze({
  conforto: { conforto: 1.05, transicao: 0.35 },
  equilibrado: { conforto: 0.75, transicao: 0.95 },
  transicao: { conforto: 0.38, transicao: 1.55 },
});

/** Fórmulas clássicas por graus para montar progressões em 2 toques no celular (sem digitar). */
export const FORMULAS_PROGRESSAO = Object.freeze([
  { id: 'pop', modo: 'maior', rotulo: 'I – V – vi – IV', graus: [[0, ''], [7, ''], [9, 'm'], [5, '']] },
  { id: 'cinquenta', modo: 'maior', rotulo: 'I – vi – IV – V', graus: [[0, ''], [9, 'm'], [5, ''], [7, '']] },
  { id: 'cadencia251', modo: 'maior', rotulo: 'ii7 – V7 – Imaj7', graus: [[2, 'm7'], [7, '7'], [0, 'maj7']] },
  { id: 'turnaround', modo: 'maior', rotulo: 'Imaj7 – vi7 – ii7 – V7', graus: [[0, 'maj7'], [9, 'm7'], [2, 'm7'], [7, '7']] },
  { id: 'basica145', modo: 'maior', rotulo: 'I – IV – V7 – I', graus: [[0, ''], [5, ''], [7, '7'], [0, '']] },
  { id: 'blues', modo: 'maior', rotulo: 'I7 – IV7 – I7 – V7', graus: [[0, '7'], [5, '7'], [0, '7'], [7, '7']] },
  { id: 'menorPop', modo: 'menor', rotulo: 'i – VI – III – VII', graus: [[0, 'm'], [8, ''], [3, ''], [10, '']] },
  { id: 'andaluz', modo: 'menor', rotulo: 'i – VII – VI – V7', graus: [[0, 'm'], [10, ''], [8, ''], [7, '7']] },
  { id: 'menor251', modo: 'menor', rotulo: 'iim7b5 – V7 – im7', graus: [[2, 'm7b5'], [7, '7'], [0, 'm7']] },
]);

/** Escolhe grafia usual (# ou b) coerente com a tonalidade. */
export function grafiaDaTonica(tonicaPc, modo = 'maior') {
  const relMaior = mod12(tonicaPc + (modo === 'menor' ? 3 : 0));
  if ([7, 2, 9, 4, 11, 6].includes(relMaior)) return 'sustenidos';
  if ([5, 10, 3, 8, 1].includes(relMaior)) return 'bemois';
  return 'usual';
}

/** Gera lista de cifras ASCII a partir de uma fórmula de graus e uma tônica (0..11). */
export function cifrasDaFormula(formulaId, tonicaPc = 0, { escrita = 'internacional', alema = false, ascii = true } = {}) {
  const f = FORMULAS_PROGRESSAO.find((x) => x.id === formulaId) ?? FORMULAS_PROGRESSAO[0];
  const grafia = grafiaDaTonica(tonicaPc, f.modo);
  return f.graus.map(([st, suf]) => {
    const pc = mod12(tonicaPc + st);
    const raiz = nomeNota(notaDePc(pc, grafia), { tipo: 'letras', ascii: true });
    const ac = interpretarCifra(`${raiz}${suf}`, { alema: false });
    return nomeDoAcorde(ac, { escrita, alema, ascii });
  });
}

// Mapa de graus romanos digitados manualmente (ex.: "I - V - vi - IV" ou "ii7 V7 Imaj7")
const ROMANOS = Object.freeze({
  I: [0, ''], Imaj7: [0, 'maj7'], I7M: [0, 'maj7'], I7: [0, '7'], I6: [0, '6'],
  i: [0, 'm'], im: [0, 'm'], im7: [0, 'm7'], i7: [0, 'm7'],
  bII: [1, ''], bIImaj7: [1, 'maj7'], bII7: [1, '7'],
  II: [2, ''], II7: [2, '7'], ii: [2, 'm'], iim: [2, 'm'], ii7: [2, 'm7'], iim7: [2, 'm7'],
  'ii°': [2, 'dim'], iidim: [2, 'dim'], iim7b5: [2, 'm7b5'], 'iiø': [2, 'm7b5'],
  bIII: [3, ''], bIIImaj7: [3, 'maj7'], bIII7M: [3, 'maj7'], bIII7: [3, '7'],
  III: [4, ''], IIImaj7: [4, 'maj7'], III7M: [4, 'maj7'], III7: [4, '7'], iii: [4, 'm'], iiim: [4, 'm'], iii7: [4, 'm7'],
  IV: [5, ''], IVmaj7: [5, 'maj7'], IV7M: [5, 'maj7'], IV7: [5, '7'], iv: [5, 'm'], ivm: [5, 'm'], iv7: [5, 'm7'],
  V: [7, ''], V7: [7, '7'], Vsus4: [7, 'sus4'], v: [7, 'm'], vm7: [7, 'm7'],
  bVI: [8, ''], bVImaj7: [8, 'maj7'], bVI7M: [8, 'maj7'], bVI7: [8, '7'],
  VI: [9, ''], VImaj7: [9, 'maj7'], VI7M: [9, 'maj7'], VI7: [9, '7'], vi: [9, 'm'], vim: [9, 'm'], vi7: [9, 'm7'],
  bVII: [10, ''], bVII7: [10, '7'],
  VII: [11, ''], VII7: [11, '7'], 'vii°': [11, 'dim'], viidim: [11, 'dim'], viim7b5: [11, 'm7b5'], 'viiø': [11, 'm7b5'],
});

const ROMANOS_MENOR_OVERRIDES = Object.freeze({
  III: [3, ''], IIImaj7: [3, 'maj7'], III7M: [3, 'maj7'],
  VI: [8, ''], VImaj7: [8, 'maj7'], VI7M: [8, 'maj7'],
  VII: [10, ''], VII7: [10, '7'],
});

function resolverGrauRomano(token, tonicaPc, modoTom) {
  const limpo = token.trim();
  const par = (modoTom === 'menor' && ROMANOS_MENOR_OVERRIDES[limpo]) || ROMANOS[limpo] || ROMANOS_MENOR_OVERRIDES[limpo];
  if (!par) return null;
  const [st, suf] = par;
  const grafia = grafiaDaTonica(tonicaPc, modoTom);
  const raiz = nomeNota(notaDePc(mod12(tonicaPc + st), grafia), { tipo: 'letras', ascii: true });
  return interpretarCifra(`${raiz}${suf}`, { alema: false });
}

function separarTokensProgressao(bruto) {
  const tokens = [];
  let atual = '';
  let paren = 0;
  const empurrar = () => {
    const t = atual.trim();
    if (t) tokens.push(t);
    atual = '';
  };
  for (let i = 0; i < bruto.length; i++) {
    const c = bruto[i];
    if (c === '(') { paren++; atual += c; continue; }
    if (c === ')') { if (paren > 0) paren--; atual += c; continue; }
    if (paren > 0) { atual += c; continue; }
    if (/\s/.test(c) || c === '|' || c === ';' || c === ',' || c === '→' || c === '–' || c === '—') {
      empurrar();
      continue;
    }
    if (c === '-' && bruto[i + 1] === '>') {
      empurrar();
      i++;
      continue;
    }
    if (c === '-') {
      // Separa "C-G", "F#m7(b5)-B7", "I-V-vi-IV", mas preserva cifras jazz "D- G7", "C-7", "Cm7-5"
      const prox = bruto[i + 1] ?? '';
      if (!atual.trim()) continue;
      if (/[A-Za-z]/.test(prox)) {
        empurrar();
        continue;
      }
    }
    atual += c;
  }
  empurrar();
  return tokens;
}

/**
 * Divide e interpreta uma progressão digitada ("C - G - Am - F", "Dm7 | G7 | Cmaj7", "C G Am F", ou graus romanos "I - V - vi - IV").
 * @param {string} texto
 * @param {{ alema?: boolean, max?: number, tonicaPc?: number, modoTom?: 'maior'|'menor' }} [opcoes]
 * @returns {{ ok: true, itens: Array<{ entrada: string, acorde: object, cifra: string }>, truncada: boolean } | { ok: false, codigo: string, trecho?: string, erro?: ErroCifra }}
 */
export function lerProgressao(texto, { alema = false, max = MAX_ACORDES_PROGRESSAO, tonicaPc = 0, modoTom } = {}) {
  const bruto = String(texto ?? '').trim();
  if (!bruto) return { ok: false, codigo: 'vazia' };

  const tokensBrutos = separarTokensProgressao(bruto);
  if (!tokensBrutos.length) return { ok: false, codigo: 'vazia' };

  const truncada = tokensBrutos.length > max;
  const fatia = tokensBrutos.slice(0, max);

  // Verifica se todos os tokens são graus romanos (ex.: I V vi IV)
  const todosRomanos = fatia.every((tk) => Object.hasOwn(ROMANOS, tk) || Object.hasOwn(ROMANOS_MENOR_OVERRIDES, tk));
  // Só infere modo menor quando modoTom não foi fixado e há tônica menor explícita (i / im / im7 / i7) — não confunde "ii - V - I - VI" com tom menor
  const temTonicaMenor = fatia.some((tk) => /^i(?:m|m7|7)?$/.test(tk));
  const modoInferido = modoTom ?? (todosRomanos && temTonicaMenor ? 'menor' : 'maior');

  const itens = [];
  for (const tk of fatia) {
    if (todosRomanos) {
      const ac = resolverGrauRomano(tk, tonicaPc, modoInferido);
      if (ac) {
        itens.push({ entrada: tk, grauEntrada: tk, acorde: ac, cifra: nomeDoAcorde(ac, { ascii: true }) });
        continue;
      }
    }
    try {
      const ac = interpretarCifra(tk, { alema });
      itens.push({ entrada: tk, grauEntrada: null, acorde: ac, cifra: nomeDoAcorde(ac, { ascii: true }) });
    } catch (e) {
      return { ok: false, codigo: 'cifra_invalida', trecho: tk, erro: e instanceof ErroCifra ? e : null };
    }
  }

  return { ok: true, itens, truncada };
}

function centroDaMao(pos) {
  let soma = 0;
  let qtd = 0;
  let min = Infinity;
  for (const f of pos.casas) {
    if (f > 0) {
      soma += f;
      qtd++;
      if (f < min) min = f;
    }
  }
  return {
    temPresa: qtd > 0,
    centro: qtd > 0 ? soma / qtd : 1,
    minCasa: qtd > 0 ? min : 0,
    qtdPresas: qtd,
  };
}

function ehDeslizeDeForma(posA, posB) {
  const n = posA.casas.length;
  if (n !== posB.casas.length) return null;
  let delta = null;
  let presas = 0;
  for (let i = 0; i < n; i++) {
    const a = posA.casas[i];
    const b = posB.casas[i];
    if (a === -1 || b === -1) {
      if (a !== b) return null;
      continue;
    }
    if (a === 0 || b === 0) return null;
    const d = b - a;
    if (d === 0) return null;
    if (delta === null) delta = d;
    else if (d !== delta) return null;
    presas++;
  }
  return presas >= 3 && delta !== null ? delta : null;
}

/**
 * Calcula o custo biomecânico e os detalhes ergonômicos da transição `posA -> posB`.
 * @param {object} posA  posição de gerarPosicoes
 * @param {object} posB  posição de gerarPosicoes
 * @param {{ escalaMm?: number, capo?: number }} [opcoes]
 */
export function custoTransicao(posA, posB, { escalaMm = 650, capo = 0 } = {}) {
  const n = Math.min(posA.casas.length, posB.casas.length);
  const mesmaPosicao = n === posB.casas.length && posA.casas.every((f, i) => f === posB.casas[i]);
  if (mesmaPosicao) {
    return {
      custo: 0,
      nivel: 'facil',
      mesmaPosicao: true,
      deslizeCasas: 0,
      saltoCasas: 0,
      saltoMm: 0,
      ancoras: [],
      guias: [],
      notasComuns: 0,
      entraPestana: false,
    };
  }

  const cA = centroDaMao(posA);
  const cB = centroDaMao(posB);
  const saltoCasas = cA.temPresa && cB.temPresa ? Math.abs(cB.centro - cA.centro) : (cB.temPresa ? Math.max(0, cB.centro - 2) : 0);
  const mmA = cA.temPresa ? distanciaDaCasa(capo + cA.centro, escalaMm) : distanciaDaCasa(capo + 1, escalaMm);
  const mmB = cB.temPresa ? distanciaDaCasa(capo + cB.centro, escalaMm) : distanciaDaCasa(capo + 1, escalaMm);
  const saltoMm = (cA.temPresa || cB.temPresa) ? Math.round(Math.abs(mmB - mmA) * 10) / 10 : 0;

  const ancoras = [];
  const guias = [];
  let notasComuns = 0;
  const dedosAncorados = new Set();

  for (let i = 0; i < n; i++) {
    const fA = posA.casas[i];
    const fB = posB.casas[i];
    const dA = posA.dedos?.[i] ?? 0;
    const dB = posB.dedos?.[i] ?? 0;
    const cordaHumana = n - i; // 1 = mais aguda, n = mais grave

    if (fA > 0 && fA === fB) {
      if (dA > 0 && dA === dB) {
        ancoras.push({ ordem: i, corda: cordaHumana, casa: fA, dedo: dA });
        dedosAncorados.add(dB);
      } else {
        notasComuns++;
      }
    } else if (fA > 0 && fB > 0 && dA > 0 && dA === dB && Math.abs(fB - fA) <= 4) {
      guias.push({ ordem: i, corda: cordaHumana, deCasa: fA, paraCasa: fB, dedo: dA });
    }
  }

  // Dedos distintos usados em posB que não estavam ancorados
  const dedosAtivosB = new Set((posB.dedos ?? []).filter((d) => d > 0));
  let dedosNovos = 0;
  for (const d of dedosAtivosB) if (!dedosAncorados.has(d)) dedosNovos++;

  const deslize = ehDeslizeDeForma(posA, posB);
  const temPestanaA = (posA.pestanas?.length ?? 0) > 0;
  const temPestanaB = (posB.pestanas?.length ?? 0) > 0;
  const entraPestana = !temPestanaA && temPestanaB;

  let custo = 0;
  // 1. Deslocamento ao longo do braço
  custo += 0.65 * saltoCasas + (saltoCasas > 3 ? 0.35 * ((saltoCasas - 3) ** 1.35) : 0);
  // 2. Reconfiguração de dedos
  if (deslize !== null && Math.abs(deslize) <= 4) {
    custo += 0.55; // mesma fôrma deslizando pelo braço
  } else {
    custo += 0.45 * dedosNovos;
    if (entraPestana) custo += 0.9;
    else if (temPestanaA && temPestanaB) custo += 0.35;
  }
  // 3. Bônus biomecânicos (dedos-pivô, notas presas em comum e dedos-guia)
  const dedosPivoUnicos = new Set(ancoras.map((a) => a.dedo)).size;
  custo -= Math.min(2.4, 1.05 * dedosPivoUnicos);
  custo -= Math.min(0.9, 0.4 * notasComuns);
  const dedosGuiaUnicos = new Set(guias.map((g) => g.dedo)).size;
  if (deslize === null) custo -= Math.min(0.8, 0.35 * dedosGuiaUnicos);

  custo = Math.max(0, Math.round(custo * 1000) / 1000);
  const nivel = custo <= 1.85 ? 'facil' : custo <= 4.2 ? 'moderada' : 'salto';

  return {
    custo,
    nivel,
    mesmaPosicao: false,
    deslizeCasas: deslize ?? 0,
    saltoCasas: Math.round(saltoCasas * 10) / 10,
    saltoMm,
    ancoras,
    guias,
    notasComuns,
    entraPestana,
  };
}

/**
 * Otimiza globalmente os diagramas de uma progressão (programação dinâmica / Viterbi),
 * equilibrando conforto individual de cada acorde e facilidade nas transições.
 *
 * @param {object} afinacao  de afinacao.js
 * @param {Array<{ acorde: object, entrada?: string, grauEntrada?: string|null } | object>} listaAcordes
 * @param {{
 *   modo?: 'equilibrado'|'conforto'|'transicao',
 *   casas?: number,
 *   capo?: number,
 *   candidatosPorAcorde?: number,
 *   ciclico?: boolean,
 *   escolhasFixas?: Record<number, number>
 * }} [opcoes]
 */
export function otimizarProgressao(afinacao, listaAcordes, opcoes = {}) {
  const modo = MODOS_OTIMIZACAO.includes(opcoes.modo) ? opcoes.modo : 'equilibrado';
  const pesos = PESOS_MODO[modo];
  const casas = opcoes.casas ?? 15;
  const capo = Math.max(0, Math.min(opcoes.capo ?? 0, casas));
  const K = Math.max(1, Math.min(20, opcoes.candidatosPorAcorde ?? 14));
  const ciclico = opcoes.ciclico !== false;
  const escolhasFixas = opcoes.escolhasFixas ?? {};

  const entradas = (Array.isArray(listaAcordes) ? listaAcordes : []).slice(0, MAX_ACORDES_PROGRESSAO).map((item) => {
    const acorde = item?.acorde ?? item;
    return {
      acorde,
      entrada: item?.entrada ?? nomeDoAcorde(acorde, { ascii: true }),
      grauEntrada: item?.grauEntrada ?? null,
    };
  });

  if (!entradas.length) {
    return {
      modo,
      passos: [],
      transicoes: [],
      transicaoLoop: null,
      resumo: { custoConfortoMedio: 0, custoTransicaoMedio: 0, totalPestanas: 0, totalAncoras: 0, saltoMaximoCasas: 0 },
      harmonia: null,
      capoSugerido: null,
    };
  }

  // 1. Gera candidatos diversificados por região do braço para cada acorde da sequência
  const candidatos = entradas.map((ent, idx) => {
    const r = gerarPosicoes(afinacao, ent.acorde, { casas, capo, max: K, porRegiao: 5, guardar: Math.max(20, K + 4) });
    const lista = r.posicoes.slice(0, K);
    const fixo = escolhasFixas[idx];
    return {
      ...ent,
      geracao: r,
      lista,
      fixo: Number.isInteger(fixo) && fixo >= 0 && fixo < lista.length ? fixo : null,
    };
  });

  const N = candidatos.length;
  // Se algum acorde não tiver nenhuma posição possível na afinação/alcance, os demais ainda são otimizados em blocos
  const indicesEscolhidos = new Array(N).fill(0);

  const temTodos = candidatos.every((c) => c.lista.length > 0);
  if (N === 1) {
    indicesEscolhidos[0] = candidatos[0].fixo ?? 0;
  } else if (!temTodos) {
    candidatos.forEach((c, i) => { indicesEscolhidos[i] = c.fixo ?? 0; });
  } else {
    // Pré-computa matrizes de transição entre passos adjacentes (e loop N-1 -> 0 quando cíclico)
    const transMat = [];
    for (let t = 0; t < N - 1; t++) {
      const A = candidatos[t].lista;
      const B = candidatos[t + 1].lista;
      const mat = A.map((pA) => B.map((pB) => custoTransicao(pA, pB, { escalaMm: afinacao.escalaMm, capo }).custo));
      transMat.push(mat);
    }
    const usarLoop = ciclico && N >= 2;
    const loopMat = usarLoop
      ? candidatos[N - 1].lista.map((pU) => candidatos[0].lista.map((p0) => custoTransicao(pU, p0, { escalaMm: afinacao.escalaMm, capo }).custo))
      : null;

    const iniciosPossiveis = candidatos[0].fixo !== null
      ? [candidatos[0].fixo]
      : candidatos[0].lista.map((_, k) => k);

    let melhorGlobal = Infinity;
    let melhorCaminho = null;

    for (const k0 of iniciosPossiveis) {
      let dpAnt = new Array(candidatos[0].lista.length).fill(Infinity);
      dpAnt[k0] = pesos.conforto * candidatos[0].lista[k0].custo;
      const back = [];

      for (let t = 1; t < N; t++) {
        const listaT = candidatos[t].lista;
        const fixoT = candidatos[t].fixo;
        const dpNovo = new Array(listaT.length).fill(Infinity);
        const ptr = new Array(listaT.length).fill(0);

        const ks = fixoT !== null ? [fixoT] : listaT.map((_, k) => k);
        for (const k of ks) {
          const cPos = pesos.conforto * listaT[k].custo;
          let melhor = Infinity;
          let melhorJ = 0;
          for (let j = 0; j < dpAnt.length; j++) {
            if (!Number.isFinite(dpAnt[j])) continue;
            const val = dpAnt[j] + cPos + pesos.transicao * transMat[t - 1][j][k];
            if (val < melhor) {
              melhor = val;
              melhorJ = j;
            }
          }
          dpNovo[k] = melhor;
          ptr[k] = melhorJ;
        }
        back.push(ptr);
        dpAnt = dpNovo;
      }

      for (let kFim = 0; kFim < dpAnt.length; kFim++) {
        if (!Number.isFinite(dpAnt[kFim])) continue;
        // Peso suave (0.5x) no retorno ao primeiro acorde para favorecer loops musicais naturais sem distorcer o início
        const extraLoop = loopMat ? 0.5 * pesos.transicao * loopMat[kFim][k0] : 0;
        const total = dpAnt[kFim] + extraLoop;
        if (total < melhorGlobal) {
          melhorGlobal = total;
          const cam = new Array(N);
          cam[N - 1] = kFim;
          for (let t = N - 1; t >= 1; t--) cam[t - 1] = back[t - 1][cam[t]];
          melhorCaminho = cam;
        }
      }
    }

    if (melhorCaminho) {
      for (let t = 0; t < N; t++) indicesEscolhidos[t] = melhorCaminho[t];
    }
  }

  const harmonia = analisarHarmonia(entradas.map((e) => ({ acorde: e.acorde })));
  const capoSugerido = capo === 0 ? sugerirCapotraste(entradas.map((e) => ({ acorde: e.acorde })), afinacao, { casas }) : null;

  const passos = candidatos.map((c, idx) => {
    const kEscolhido = c.lista.length ? indicesEscolhidos[idx] : -1;
    const posicao = kEscolhido >= 0 ? c.lista[kEscolhido] : null;
    const infoHarm = harmonia?.acordes?.[idx] ?? null;
    return {
      indice: idx,
      entrada: c.entrada,
      acorde: c.acorde,
      cifra: nomeDoAcorde(c.acorde, { ascii: true }),
      grau: c.grauEntrada || infoHarm?.grau || null,
      funcao: infoHarm?.funcao || null,
      foraDoTom: infoHarm?.fora === true,
      posicao,
      indiceCandidato: kEscolhido,
      candidatos: c.lista,
      fixado: c.fixo !== null,
      omitidos: c.geracao.omitidos,
      baixoRelaxado: c.geracao.baixoRelaxado,
    };
  });

  const transicoes = [];
  for (let t = 0; t < N - 1; t++) {
    const pA = passos[t].posicao;
    const pB = passos[t + 1].posicao;
    transicoes.push(pA && pB ? custoTransicao(pA, pB, { escalaMm: afinacao.escalaMm, capo }) : null);
  }
  const transicaoLoop = ciclico && N >= 2 && passos[N - 1].posicao && passos[0].posicao
    ? custoTransicao(passos[N - 1].posicao, passos[0].posicao, { escalaMm: afinacao.escalaMm, capo })
    : null;

  const posValidas = passos.map((p) => p.posicao).filter(Boolean);
  const transValidas = transicoes.filter(Boolean);
  const custoConfortoMedio = posValidas.length
    ? Math.round((posValidas.reduce((s, p) => s + p.custo, 0) / posValidas.length) * 100) / 100
    : 0;
  const custoTransicaoMedio = transValidas.length
    ? Math.round((transValidas.reduce((s, tr) => s + tr.custo, 0) / transValidas.length) * 100) / 100
    : 0;
  const totalPestanas = posValidas.filter((p) => (p.pestanas?.length ?? 0) > 0).length;
  const totalAncoras = transValidas.reduce((s, tr) => s + new Set(tr.ancoras.map((a) => a.dedo)).size, 0);
  const saltoMaximoCasas = transValidas.reduce((m, tr) => Math.max(m, tr.saltoCasas), 0);

  return {
    modo,
    passos,
    transicoes,
    transicaoLoop,
    resumo: {
      custoConfortoMedio,
      custoTransicaoMedio,
      totalPestanas,
      totalAncoras,
      saltoMaximoCasas: Math.round(saltoMaximoCasas * 10) / 10,
    },
    harmonia,
    capoSugerido,
  };
}
