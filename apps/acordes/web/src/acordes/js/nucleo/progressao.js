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

/**
 * Otimiza conjuntamente os diagramas dos acordes únicos de uma música inteira (letra cifrada, acervo ou áudio),
 * ponderando o conforto de cada acorde pela sua frequência na música e o custo biomecânico das trocas
 * pela quantidade real de vezes em que cada par (A -> B) ocorre ao longo da música.
 *
 * Combina sementes multi-região + propagação BFS a partir do acorde-pivô + descida coordenada de 1 nó e de pares (2-opt)
 * + certificação exata por Branch-and-Bound com poda por limites inferiores.
 *
 * @param {object} afinacao
 * @param {Array<object|null>} acordesUnicos  lista de acordes únicos transpostos (ou null para cifra inválida)
 * @param {Array<number>} [sequenciaIndices]  índices em `acordesUnicos` na ordem temporal em que aparecem na música
 * @param {{
 *   modo?: 'equilibrado'|'conforto'|'transicao',
 *   casas?: number,
 *   capo?: number,
 *   candidatosPorAcorde?: number,
 *   ciclico?: boolean,
 *   escolhasFixas?: Record<number, number>
 * }} [opcoes]
 */
export function otimizarAcordesDaMusica(afinacao, acordesUnicos, sequenciaIndices = [], opcoes = {}) {
  const modo = MODOS_OTIMIZACAO.includes(opcoes.modo) ? opcoes.modo : 'equilibrado';
  const pesos = PESOS_MODO[modo];
  const casas = opcoes.casas ?? 15;
  const capo = Math.max(0, Math.min(opcoes.capo ?? 0, casas));
  const K = Math.max(1, Math.min(16, opcoes.candidatosPorAcorde ?? 12));
  const ciclico = opcoes.ciclico !== false;
  const escolhasFixas = opcoes.escolhasFixas ?? {};

  const M = Array.isArray(acordesUnicos) ? acordesUnicos.length : 0;
  if (!M) {
    return {
      modo,
      itens: [],
      transicoesPrincipais: [],
      resumo: { custoConfortoMedio: 0, custoTransicaoMedio: 0, totalPestanas: 0, totalAncoras: 0, saltoMaximoCasas: 0, totalTrocas: 0 },
    };
  }

  const candidatos = acordesUnicos.map((acorde, idx) => {
    if (!acorde) return { acorde: null, geracao: null, lista: [], fixo: null };
    const r = gerarPosicoes(afinacao, acorde, { casas, capo, max: K, porRegiao: 5, guardar: Math.max(20, K + 4) });
    const lista = r.posicoes.slice(0, K);
    const fixo = escolhasFixas[idx];
    return {
      acorde,
      geracao: r,
      lista,
      fixo: Number.isInteger(fixo) && fixo >= 0 && fixo < lista.length ? fixo : null,
    };
  });

  const seqBase = Array.isArray(sequenciaIndices) && sequenciaIndices.length
    ? sequenciaIndices
    : acordesUnicos.map((_, i) => i);
  const ehValido = (idx) => Number.isInteger(idx) && idx >= 0 && idx < M && candidatos[idx].lista.length > 0;

  const freq = new Float64Array(M);
  // Compacta apenas repetições imediatas do mesmo acorde válido (Am -> Am -> F vira Am -> F),
  // mantendo acordes inválidos/fora da faixa como barreiras (-1) para não fabricar transições inexistentes.
  const seqCompacta = [];
  for (const idx of seqBase) {
    if (ehValido(idx)) {
      freq[idx] += 1;
      if (seqCompacta[seqCompacta.length - 1] !== idx) seqCompacta.push(idx);
    } else if (seqCompacta[seqCompacta.length - 1] !== -1) {
      seqCompacta.push(-1);
    }
  }
  for (let u = 0; u < M; u++) {
    if (candidatos[u].lista.length > 0 && freq[u] === 0) freq[u] = 1;
  }

  // Contagens reais (inteiras) de trocas A -> B na música e pesos dirigidos (incluindo retorno cíclico suave 0.5x)
  const contagemReal = new Map();
  const pesoDir = new Map();
  let totalTrocas = 0;
  for (let t = 0; t + 1 < seqCompacta.length; t++) {
    const u = seqCompacta[t];
    const v = seqCompacta[t + 1];
    if (u < 0 || v < 0 || u === v) continue;
    const ch = `${u}->${v}`;
    contagemReal.set(ch, (contagemReal.get(ch) ?? 0) + 1);
    pesoDir.set(ch, (pesoDir.get(ch) ?? 0) + 1);
    totalTrocas++;
  }
  if (ciclico && seqCompacta.length >= 2) {
    const uFim = seqCompacta[seqCompacta.length - 1];
    const uIni = seqCompacta[0];
    if (uFim >= 0 && uIni >= 0 && uFim !== uIni) {
      const chLoop = `${uFim}->${uIni}`;
      pesoDir.set(chLoop, (pesoDir.get(chLoop) ?? 0) + 0.5);
    }
  }

  // Pré-computa matrizes dirigidas apenas para pares que de fato transitam na música
  const matDir = new Map();
  const paresNaoDir = new Map();
  for (const [ch, w] of pesoDir.entries()) {
    const [uStr, vStr] = ch.split('->');
    const u = Number(uStr);
    const v = Number(vStr);
    const A = candidatos[u].lista;
    const B = candidatos[v].lista;
    matDir.set(ch, A.map((pA) => B.map((pB) => custoTransicao(pA, pB, { escalaMm: afinacao.escalaMm, capo }).custo)));
    const a = Math.min(u, v);
    const b = Math.max(u, v);
    const chPar = `${a}:${b}`;
    const par = paresNaoDir.get(chPar) ?? { u: a, v: b, pesoTotal: 0 };
    par.pesoTotal += w;
    paresNaoDir.set(chPar, par);
  }

  // Custo ponderado de nó e matrizes combinadas por aresta não-dirigida {u < v}
  const custoNo = candidatos.map((c, u) => c.lista.map((p) => pesos.conforto * freq[u] * p.custo));
  const adj = Array.from({ length: M }, () => []);
  const arestas = [];
  for (const par of paresNaoDir.values()) {
    const { u, v, pesoTotal } = par;
    const Ku = candidatos[u].lista.length;
    const Kv = candidatos[v].lista.length;
    const wUV = pesoDir.get(`${u}->${v}`) ?? 0;
    const wVU = pesoDir.get(`${v}->${u}`) ?? 0;
    const mUV = matDir.get(`${u}->${v}`) ?? null;
    const mVU = matDir.get(`${v}->${u}`) ?? null;
    const mat = Array.from({ length: Ku }, (_, ku) => {
      const linha = new Float64Array(Kv);
      for (let kv = 0; kv < Kv; kv++) {
        const c1 = mUV ? wUV * mUV[ku][kv] : 0;
        const c2 = mVU ? wVU * mVU[kv][ku] : 0;
        linha[kv] = pesos.transicao * (c1 + c2);
      }
      return linha;
    });
    const minDadoU = new Float64Array(Ku);
    const minDadoV = new Float64Array(Kv).fill(Infinity);
    let minGlobal = Infinity;
    for (let ku = 0; ku < Ku; ku++) {
      let mu = Infinity;
      for (let kv = 0; kv < Kv; kv++) {
        const val = mat[ku][kv];
        if (val < mu) mu = val;
        if (val < minDadoV[kv]) minDadoV[kv] = val;
        if (val < minGlobal) minGlobal = val;
      }
      minDadoU[ku] = mu;
    }
    const aresta = { u, v, pesoTotal, mat, minDadoU, minDadoV, minGlobal };
    arestas.push(aresta);
    adj[u].push({ viz: v, aresta, orient: 0 });
    adj[v].push({ viz: u, aresta, orient: 1 });
  }
  arestas.sort((a, b) => b.pesoTotal - a.pesoTotal);

  const grauPonderado = new Float64Array(M);
  for (const e of arestas) {
    grauPonderado[e.u] += e.pesoTotal;
    grauPonderado[e.v] += e.pesoTotal;
  }

  const indicesEscolhidos = candidatos.map((c) => (c.lista.length ? (c.fixo ?? 0) : -1));
  const validos = [];
  for (let u = 0; u < M; u++) if (candidatos[u].lista.length > 0) validos.push(u);

  if (validos.length >= 2 && arestas.length > 0) {
    const custoAresta = (itemAdj, kSelf, kViz) => (itemAdj.orient === 0 ? itemAdj.aresta.mat[kSelf][kViz] : itemAdj.aresta.mat[kViz][kSelf]);
    const energiaTotal = (esc) => {
      let s = 0;
      for (const u of validos) s += custoNo[u][esc[u]];
      for (const e of arestas) s += e.mat[esc[e.u]][esc[e.v]];
      return s;
    };

    const ordemNos = validos.slice().sort((a, b) => grauPonderado[b] - grauPonderado[a] || freq[b] - freq[a] || a - b);

    // Refinamento determinístico: descida coordenada de 1 nó + descida conjunta em blocos de aresta (2-opt)
    const refinar = (inicial) => {
      const esc = inicial.slice();
      for (let iter = 0; iter < 12; iter++) {
        let melhorou = false;
        for (const u of ordemNos) {
          if (candidatos[u].fixo !== null || candidatos[u].lista.length <= 1) continue;
          const Ku = candidatos[u].lista.length;
          let melhorK = esc[u];
          let melhorVal = Infinity;
          for (let ku = 0; ku < Ku; ku++) {
            let v = custoNo[u][ku];
            for (const lig of adj[u]) v += custoAresta(lig, ku, esc[lig.viz]);
            if (v + 1e-9 < melhorVal) {
              melhorVal = v;
              melhorK = ku;
            }
          }
          if (melhorK !== esc[u]) {
            esc[u] = melhorK;
            melhorou = true;
          }
        }
        for (const e of arestas) {
          const { u, v, mat } = e;
          const fixU = candidatos[u].fixo;
          const fixV = candidatos[v].fixo;
          if (fixU !== null && fixV !== null) continue;
          const ksU = fixU !== null ? [fixU] : candidatos[u].lista.map((_, k) => k);
          const ksV = fixV !== null ? [fixV] : candidatos[v].lista.map((_, k) => k);
          if (ksU.length <= 1 && ksV.length <= 1) continue;

          const extU = new Float64Array(candidatos[u].lista.length);
          for (const ku of ksU) {
            let s = custoNo[u][ku];
            for (const lig of adj[u]) if (lig.viz !== v) s += custoAresta(lig, ku, esc[lig.viz]);
            extU[ku] = s;
          }
          const extV = new Float64Array(candidatos[v].lista.length);
          for (const kv of ksV) {
            let s = custoNo[v][kv];
            for (const lig of adj[v]) if (lig.viz !== u) s += custoAresta(lig, kv, esc[lig.viz]);
            extV[kv] = s;
          }

          let atualVal = extU[esc[u]] + extV[esc[v]] + mat[esc[u]][esc[v]];
          let bU = esc[u];
          let bV = esc[v];
          for (const ku of ksU) {
            const baseU = extU[ku];
            const linha = mat[ku];
            for (const kv of ksV) {
              const tot = baseU + extV[kv] + linha[kv];
              if (tot + 1e-9 < atualVal) {
                atualVal = tot;
                bU = ku;
                bV = kv;
              }
            }
          }
          if (bU !== esc[u] || bV !== esc[v]) {
            esc[u] = bU;
            esc[v] = bV;
            melhorou = true;
          }
        }
        if (!melhorou) break;
      }
      return esc;
    };

    const centros = candidatos.map((c) => c.lista.map((p) => centroDaMao(p).centro));
    const sementes = [indicesEscolhidos.slice()];

    // Sementes por região do braço (mantêm a mão agrupada nas casas 1, 3, 5, 7, 9)
    for (const alvo of [1, 3, 5, 7, 9]) {
      const sem = indicesEscolhidos.slice();
      for (const u of validos) {
        if (candidatos[u].fixo !== null) continue;
        let melhorK = 0;
        let melhorScore = Infinity;
        candidatos[u].lista.forEach((p, k) => {
          const sc = 0.35 * p.custo + Math.abs(centros[u][k] - alvo);
          if (sc < melhorScore) { melhorScore = sc; melhorK = k; }
        });
        sem[u] = melhorK;
      }
      sementes.push(sem);
    }

    // Sementes propagadas por BFS a partir de cada candidato do acorde-pivô mais conectado
    const uHub = ordemNos.find((u) => candidatos[u].fixo === null && adj[u].length > 0) ?? ordemNos[0];
    if (uHub !== undefined) {
      const kHubs = candidatos[uHub].fixo !== null ? [candidatos[uHub].fixo] : candidatos[uHub].lista.map((_, k) => k);
      for (const kh of kHubs) {
        const sem = indicesEscolhidos.slice();
        const visitado = new Uint8Array(M);
        for (const u of validos) if (candidatos[u].fixo !== null) visitado[u] = 1;
        sem[uHub] = kh;
        visitado[uHub] = 1;
        const fila = [uHub];
        while (fila.length) {
          const atual = fila.shift();
          const vizs = adj[atual].slice().sort((a, b) => b.aresta.pesoTotal - a.aresta.pesoTotal);
          for (const lig of vizs) {
            const w = lig.viz;
            if (visitado[w]) continue;
            let melhorK = 0;
            let melhorC = Infinity;
            for (let kw = 0; kw < candidatos[w].lista.length; kw++) {
              let c = custoNo[w][kw];
              for (const l2 of adj[w]) if (visitado[l2.viz]) c += custoAresta(l2, kw, sem[l2.viz]);
              if (c < melhorC) { melhorC = c; melhorK = kw; }
            }
            sem[w] = melhorK;
            visitado[w] = 1;
            fila.push(w);
          }
        }
        sementes.push(sem);
      }
    }

    let melhorEscolha = indicesEscolhidos.slice();
    let melhorEnergia = Infinity;
    for (const sem of sementes) {
      const ref = refinar(sem);
      const en = energiaTotal(ref);
      if (en + 1e-9 < melhorEnergia) {
        melhorEnergia = en;
        melhorEscolha = ref;
      }
    }

    // Certificação exata por Branch-and-Bound nos acordes conectados livres (até orçamento seguro de nós)
    const livresConectados = ordemNos.filter((u) => candidatos[u].fixo === null && adj[u].length > 0 && candidatos[u].lista.length > 1);
    const fixosOuIsolados = validos.filter((u) => !livresConectados.includes(u));
    for (const u of fixosOuIsolados) {
      if (candidatos[u].fixo !== null) melhorEscolha[u] = candidatos[u].fixo;
      else if (adj[u].length === 0) melhorEscolha[u] = 0;
    }

    if (livresConectados.length >= 1 && livresConectados.length <= 14) {
      const posNaOrdem = new Int16Array(M).fill(-1);
      livresConectados.forEach((u, idx) => { posNaOrdem[u] = idx; });

      let custoFixoBase = 0;
      for (const u of fixosOuIsolados) custoFixoBase += custoNo[u][melhorEscolha[u]];
      for (const e of arestas) {
        if (posNaOrdem[e.u] < 0 && posNaOrdem[e.v] < 0) {
          custoFixoBase += e.mat[melhorEscolha[e.u]][melhorEscolha[e.v]];
        }
      }

      const minNo = new Float64Array(M);
      for (const u of livresConectados) {
        let m = Infinity;
        for (const v of custoNo[u]) if (v < m) m = v;
        minNo[u] = m;
      }

      const trabalho = melhorEscolha.slice();
      const atribuido = new Uint8Array(M);
      for (const u of fixosOuIsolados) atribuido[u] = 1;

      const ordemCand = livresConectados.map((u) =>
        candidatos[u].lista.map((_, k) => k).sort((a, b) => (a === melhorEscolha[u] ? -1 : b === melhorEscolha[u] ? 1 : custoNo[u][a] - custoNo[u][b])),
      );

      let nosVisitados = 0;
      const MAX_NOS_BB = 25000;

      const cotaInferiorRestante = (prof) => {
        let lb = 0;
        for (let r = prof; r < livresConectados.length; r++) lb += minNo[livresConectados[r]];
        for (const e of arestas) {
          const aU = atribuido[e.u] === 1;
          const aV = atribuido[e.v] === 1;
          if (aU && aV) continue;
          if (aU) lb += e.minDadoU[trabalho[e.u]];
          else if (aV) lb += e.minDadoV[trabalho[e.v]];
          else lb += e.minGlobal;
        }
        return lb;
      };

      const dfs = (prof, acumulado) => {
        if (++nosVisitados > MAX_NOS_BB) return;
        if (prof === livresConectados.length) {
          if (acumulado + 1e-9 < melhorEnergia) {
            melhorEnergia = acumulado;
            melhorEscolha = trabalho.slice();
          }
          return;
        }
        if (acumulado + cotaInferiorRestante(prof) >= melhorEnergia - 1e-9) return;

        const u = livresConectados[prof];
        atribuido[u] = 1;
        for (const ku of ordemCand[prof]) {
          trabalho[u] = ku;
          let delta = custoNo[u][ku];
          for (const lig of adj[u]) {
            if (atribuido[lig.viz] === 1) delta += custoAresta(lig, ku, trabalho[lig.viz]);
          }
          const novoAcum = acumulado + delta;
          if (novoAcum < melhorEnergia - 1e-9) dfs(prof + 1, novoAcum);
          if (nosVisitados > MAX_NOS_BB) break;
        }
        atribuido[u] = 0;
      };

      dfs(0, custoFixoBase);
    }

    for (const u of validos) indicesEscolhidos[u] = melhorEscolha[u];
  }

  // Monta transições reais ordenadas por frequência e a saída mais frequente de cada acorde
  const transicoesReais = [];
  const saidasPorOrigem = Array.from({ length: M }, () => []);
  for (const [ch, vezes] of contagemReal.entries()) {
    const [uStr, vStr] = ch.split('->');
    const u = Number(uStr);
    const v = Number(vStr);
    const pA = candidatos[u].lista[indicesEscolhidos[u]];
    const pB = candidatos[v].lista[indicesEscolhidos[v]];
    if (!pA || !pB) continue;
    const transicao = custoTransicao(pA, pB, { escalaMm: afinacao.escalaMm, capo });
    const reg = { deIndice: u, paraIndice: v, vezes, transicao };
    transicoesReais.push(reg);
    saidasPorOrigem[u].push(reg);
  }
  for (const listaS of saidasPorOrigem) {
    listaS.sort((a, b) => b.vezes - a.vezes || b.transicao.custo - a.transicao.custo || a.paraIndice - b.paraIndice);
  }
  transicoesReais.sort((a, b) => b.vezes - a.vezes || b.transicao.custo - a.transicao.custo);

  const itens = candidatos.map((c, idx) => {
    const kEsc = c.lista.length ? indicesEscolhidos[idx] : -1;
    const posicao = kEsc >= 0 ? c.lista[kEsc] : null;
    const s0 = saidasPorOrigem[idx][0] ?? null;
    return {
      indice: idx,
      acorde: c.acorde,
      posicao,
      indiceCandidato: kEsc,
      candidatos: c.lista,
      fixado: c.fixo !== null,
      saidaPrincipal: s0 ? { destinoIndice: s0.paraIndice, vezes: s0.vezes, transicao: s0.transicao } : null,
    };
  });

  let somaConf = 0;
  let pesoConf = 0;
  let totalPestanas = 0;
  for (const it of itens) {
    if (!it.posicao) continue;
    const f = freq[it.indice] || 1;
    somaConf += f * it.posicao.custo;
    pesoConf += f;
    if ((it.posicao.pestanas?.length ?? 0) > 0) totalPestanas++;
  }
  let somaTrans = 0;
  let pesoTrans = 0;
  let totalAncoras = 0;
  let saltoMaximoCasas = 0;
  for (const tr of transicoesReais) {
    somaTrans += tr.vezes * tr.transicao.custo;
    pesoTrans += tr.vezes;
    totalAncoras += new Set(tr.transicao.ancoras.map((a) => a.dedo)).size;
    if (tr.transicao.saltoCasas > saltoMaximoCasas) saltoMaximoCasas = tr.transicao.saltoCasas;
  }

  return {
    modo,
    itens,
    transicoesPrincipais: transicoesReais,
    resumo: {
      custoConfortoMedio: pesoConf ? Math.round((somaConf / pesoConf) * 100) / 100 : 0,
      custoTransicaoMedio: pesoTrans ? Math.round((somaTrans / pesoTrans) * 100) / 100 : 0,
      totalPestanas,
      totalAncoras,
      saltoMaximoCasas: Math.round(saltoMaximoCasas * 10) / 10,
      totalTrocas,
    },
  };
}
