// Gabaritos de acordes sobre as 12 classes de altura, pontuação por cosseno e decodificação de Viterbi. Núcleo puro.
// Os gabaritos saem das fórmulas dos acordes (intervalos em semitons), com o reforço que os harmônicos de cada nota dão a outras
// classes (o 3º e o 6º harmônicos caem na quinta da nota; o 5º, na terça maior). Nada aqui é tabela de terceiros.

/** Tipos reconhecidos: sufixo na escrita internacional (o que `nucleo/cifra.js` lê) e intervalos em semitons. */
export const TIPOS = Object.freeze([
  Object.freeze({ sufixo: '', st: Object.freeze([0, 4, 7]), custo: 0 }),
  Object.freeze({ sufixo: 'm', st: Object.freeze([0, 3, 7]), custo: 0 }),
  Object.freeze({ sufixo: '7', st: Object.freeze([0, 4, 7, 10]), custo: 0.02 }),
  Object.freeze({ sufixo: 'maj7', st: Object.freeze([0, 4, 7, 11]), custo: 0.02 }),
  Object.freeze({ sufixo: 'm7', st: Object.freeze([0, 3, 7, 10]), custo: 0.02 }),
  Object.freeze({ sufixo: 'dim', st: Object.freeze([0, 3, 6]), custo: 0.03 }),
  Object.freeze({ sufixo: 'sus4', st: Object.freeze([0, 5, 7]), custo: 0.03 })
]);

export const N_ACORDES = TIPOS.length * 12;
/** Estado "sem acorde" (silêncio, ruído, percussão sozinha). */
export const SEM_ACORDE = N_ACORDES;
export const N_ESTADOS = N_ACORDES + 1;

/** Estado de um acorde: tipo × 12 + tônica. */
export const estadoDe = (tipo, tonica) => tipo * 12 + tonica;
export const tonicaDoEstado = (e) => e % 12;
export const tipoDoEstado = (e) => Math.floor(e / 12);

// quanto cada nota do acorde soma à própria classe e às dos seus harmônicos (depois da compressão logarítmica do cromagrama)
const HARMONICOS = [[0, 1], [7, 0.3], [4, 0.1]];
// a tônica pesa um pouco mais: costuma estar dobrada e no baixo
const PESO_TONICA = 1.15;

/** Matriz N_ACORDES × 12 (Float32Array) de gabaritos com norma 1. */
export function criarGabaritos() {
  const g = new Float32Array(N_ACORDES * 12);
  TIPOS.forEach((tipo, t) => {
    for (let r = 0; r < 12; r++) {
      const o = estadoDe(t, r) * 12;
      for (const st of tipo.st) for (const [h, w] of HARMONICOS) g[o + ((r + st + h) % 12)] += w * (st === 0 ? PESO_TONICA : 1);
      let n = 0;
      for (let k = 0; k < 12; k++) n += g[o + k] * g[o + k];
      n = Math.sqrt(n);
      for (let k = 0; k < 12; k++) g[o + k] /= n;
    }
  });
  return g;
}

const RAIZ12 = Math.sqrt(12);

/**
 * Pontuação de cada estado em cada quadro (quadros × N_ESTADOS): cosseno entre o croma e o gabarito, menos o custo do tipo
 * (acordes de quatro notas e os raros só ganham com vantagem clara). "Sem acorde" pontua pelo quanto o croma é plano; quadro
 * vazio (silêncio) dá 1 para "sem acorde" e 0 para o resto. `cosseno` guarda o valor sem o custo, para a confiança.
 */
export function pontuar(croma, { margemSemAcorde = 0.12 } = {}) {
  const quadros = croma.length / 12;
  const gab = criarGabaritos();
  const pontos = new Float32Array(quadros * N_ESTADOS);
  const cosseno = new Float32Array(quadros * N_ESTADOS);
  const c = new Float64Array(12);
  for (let q = 0; q < quadros; q++) {
    const o = q * 12;
    const p = q * N_ESTADOS;
    let norma = 0;
    let soma = 0;
    for (let k = 0; k < 12; k++) { const v = croma[o + k]; norma += v * v; soma += v; }
    if (!(norma > 0)) { pontos[p + SEM_ACORDE] = 1; cosseno[p + SEM_ACORDE] = 1; continue; }
    norma = Math.sqrt(norma);
    for (let k = 0; k < 12; k++) c[k] = croma[o + k] / norma;
    for (let e = 0; e < N_ACORDES; e++) {
      const g = e * 12;
      let s = 0;
      for (let k = 0; k < 12; k++) s += c[k] * gab[g + k];
      cosseno[p + e] = s;
      pontos[p + e] = s - TIPOS[(e / 12) | 0].custo;
    }
    const plano = soma / norma / RAIZ12;
    cosseno[p + SEM_ACORDE] = plano;
    pontos[p + SEM_ACORDE] = plano - margemSemAcorde;
  }
  return { pontos, cosseno };
}

/**
 * Caminho de maior pontuação total, pagando `penalidade` a cada troca de estado (matriz de transição: ficar custa 0, trocar custa o
 * mesmo para qualquer destino; por isso basta o melhor estado anterior e o próprio). Devolve o estado de cada quadro (Uint8Array).
 */
export function viterbi(pontos, nEstados, penalidade) {
  const quadros = pontos.length / nEstados;
  const caminho = new Uint8Array(quadros);
  if (!quadros) return caminho;
  const volta = new Uint8Array(quadros * nEstados);
  let antes = new Float64Array(nEstados);
  let agora = new Float64Array(nEstados);
  for (let e = 0; e < nEstados; e++) antes[e] = pontos[e];
  for (let q = 1; q < quadros; q++) {
    let melhor = 0;
    for (let e = 1; e < nEstados; e++) if (antes[e] > antes[melhor]) melhor = e;
    const troca = antes[melhor] - penalidade;
    const p = q * nEstados;
    for (let e = 0; e < nEstados; e++) {
      if (antes[e] >= troca) { agora[e] = antes[e] + pontos[p + e]; volta[p + e] = e; } else { agora[e] = troca + pontos[p + e]; volta[p + e] = melhor; }
    }
    const t = antes; antes = agora; agora = t;
  }
  let e = 0;
  for (let k = 1; k < nEstados; k++) if (antes[k] > antes[e]) e = k;
  for (let q = quadros - 1; q >= 0; q--) { caminho[q] = e; e = volta[q * nEstados + e]; }
  return caminho;
}

/** Trechos seguidos com o mesmo estado: [{ estado, de, ate }] (quadros, `ate` exclusivo). */
export function trechosDoCaminho(caminho) {
  const t = [];
  for (let q = 0; q < caminho.length; q++) {
    const u = t[t.length - 1];
    if (u && u.estado === caminho[q]) u.ate = q + 1; else t.push({ estado: caminho[q], de: q, ate: q + 1 });
  }
  return t;
}

const media = (pontos, nEstados, estado, de, ate) => { let s = 0; for (let q = de; q < ate; q++) s += pontos[q * nEstados + estado]; return s / Math.max(1, ate - de); };

/**
 * Duração mínima: cada trecho com menos de `minimo` quadros (do mais curto para o mais longo) passa para o vizinho cujo estado
 * pontua melhor naqueles quadros. Altera `caminho` e devolve os trechos finais.
 */
export function aplicarDuracaoMinima(caminho, pontos, nEstados, minimo) {
  for (let volta = 0; volta < caminho.length; volta++) {
    const t = trechosDoCaminho(caminho);
    if (t.length < 2) return t;
    let alvo = -1;
    for (let i = 0; i < t.length; i++) {
      const n = t[i].ate - t[i].de;
      if (n < minimo && (alvo < 0 || n < t[alvo].ate - t[alvo].de)) alvo = i;
    }
    if (alvo < 0) return t;
    const { de, ate } = t[alvo];
    const antes = alvo > 0 ? t[alvo - 1].estado : -1;
    const depois = alvo < t.length - 1 ? t[alvo + 1].estado : -1;
    let novo = antes;
    if (antes < 0 || (depois >= 0 && media(pontos, nEstados, depois, de, ate) > media(pontos, nEstados, antes, de, ate))) novo = depois;
    caminho.fill(novo, de, ate);
  }
  return trechosDoCaminho(caminho);
}

/**
 * Confiança (0 a 1) de um trecho: junta o quanto o croma parece o gabarito escolhido (cosseno médio) com a folga sobre o melhor
 * acorde de outra tônica. É uma medida interna, útil para ordenar e esmaecer; não é probabilidade de acerto.
 */
export function confiancaDoTrecho(cosseno, nEstados, trecho) {
  const { estado, de, ate } = trecho;
  const meu = media(cosseno, nEstados, estado, de, ate);
  let outro = 0;
  for (let e = 0; e < N_ACORDES; e++) {
    if (e % 12 === estado % 12) continue;
    const m = media(cosseno, nEstados, e, de, ate);
    if (m > outro) outro = m;
  }
  const semelhanca = Math.min(1, Math.max(0, (meu - 0.5) / 0.4));
  const folga = Math.min(1, Math.max(0, (meu - outro) / 0.08));
  return Math.round(100 * semelhanca * (0.5 + 0.5 * folga)) / 100;
}

/**
 * 2ª melhor hipótese distinta (diferente tônica ou diferente tipo) no cosseno médio do trecho, ou null se nenhuma tiver
 * semelhança mínima (> 0,4). Devolve { tonica, tipo, confianca }.
 */
export function alternativaDoTrecho(cosseno, nEstados, trecho) {
  const { estado, de, ate } = trecho;
  let melhor = -1;
  let melhorCos = 0.4;
  for (let e = 0; e < N_ACORDES; e++) {
    if (e === estado) continue;
    const m = media(cosseno, nEstados, e, de, ate);
    if (m > melhorCos) { melhorCos = m; melhor = e; }
  }
  if (melhor < 0) return null;
  const confianca = Math.round(100 * Math.min(1, Math.max(0, (melhorCos - 0.4) / 0.5))) / 100;
  return { tonica: tonicaDoEstado(melhor), tipo: TIPOS[tipoDoEstado(melhor)].sufixo, confianca };
}
