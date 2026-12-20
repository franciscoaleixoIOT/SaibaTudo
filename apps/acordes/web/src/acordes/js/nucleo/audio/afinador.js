// Afinador cromático e por corda — núcleo puro (sem DOM, sem rede, sem dependência).
// Detecção de frequência fundamental pelo algoritmo YIN (de Cheveigné & Kawahara, 2002) acelerado por FFT (O(N log N)),
// com interpolação parabólica, mapeamento para a corda mais próxima da afinação em uso e filtro estabilizador anti-salto.
import { frequenciaDeMidi, notaDeMidi } from '../notas.js';
import { criarFFT } from './fft.js';

export const PADROES_AFINADOR = Object.freeze({
  la4: 440,
  fMin: 28,
  fMax: 1400,
  rmsMin: 0.008,
  limiarYin: 0.15,
  limiarFallback: 0.25,
  toleranciaCents: 5
});

const cacheFft = new Map();
function fftDe(n) {
  let f = cacheFft.get(n);
  if (!f) {
    f = criarFFT(n);
    cacheFft.set(n, f);
  }
  return f;
}

const proxPotencia2 = (n) => {
  let p = 2;
  while (p < n) p <<= 1;
  return p;
};

/**
 * Converte frequência em Hz para número MIDI contínuo (A4 = 69).
 */
export function midiDeFrequencia(hz, la4 = PADROES_AFINADOR.la4) {
  if (!Number.isFinite(hz) || hz <= 0 || !Number.isFinite(la4) || la4 <= 0) return null;
  return 69 + 12 * Math.log2(hz / la4);
}

/**
 * Estima a frequência fundamental (Hz) de um bloco de amostras mono usando YIN acelerado por FFT.
 * Devolve `{ hz, confianca, rms }` ou `null` quando há silêncio ou sinal sem altura definida (ruído/percussão).
 *
 * @param {Float32Array | Float64Array | number[]} amostras
 * @param {number} taxa Hz (ex.: 44100 ou 48000)
 * @param {object} [op]
 */
export function detectarFrequencia(amostras, taxa, op = {}) {
  const n = amostras?.length ?? 0;
  if (n < 256 || !Number.isFinite(taxa) || taxa < 4000) return null;
  const fMin = op.fMin ?? PADROES_AFINADOR.fMin;
  const fMax = op.fMax ?? PADROES_AFINADOR.fMax;
  const rmsMin = op.rmsMin ?? PADROES_AFINADOR.rmsMin;
  const limiar = op.limiarYin ?? PADROES_AFINADOR.limiarYin;
  const limiarFallback = op.limiarFallback ?? PADROES_AFINADOR.limiarFallback;

  // 1. Remoção de DC + cálculo de RMS
  let media = 0;
  for (let i = 0; i < n; i++) media += amostras[i];
  media /= n;

  const x = new Float64Array(n);
  let somaQuad = 0;
  for (let i = 0; i < n; i++) {
    const v = amostras[i] - media;
    x[i] = v;
    somaQuad += v * v;
  }
  const rms = Math.sqrt(somaQuad / n);
  if (!Number.isFinite(rms) || rms < rmsMin) return null;

  // 2. Janela de análise W e limites de atraso (tau)
  const w = n >> 1;
  const tauMin = Math.max(2, Math.floor(taxa / fMax));
  const tauMax = Math.min(n - w - 1, Math.ceil(taxa / fMin));
  if (tauMax <= tauMin + 2) return null;

  // 3. Correlação cruzada r(tau) = sum_{j=0}^{w-1} x[j] * x[j + tau] via FFT sem aliasing circular
  // Como j <= w - 1 e tau <= n - w, j + tau <= n - 1 < M, logo M = proxPotencia2(n) basta.
  const m = proxPotencia2(n);
  const fft = fftDe(m);
  const aRe = new Float64Array(m);
  const aIm = new Float64Array(m);
  const bRe = new Float64Array(m);
  const bIm = new Float64Array(m);
  for (let j = 0; j < w; j++) aRe[j] = x[j];
  for (let j = 0; j < n; j++) bRe[j] = x[j];

  fft.transformar(aRe, aIm);
  fft.transformar(bRe, bIm);

  // C_k = A_k * conj(B_k) -> Re(FFT(C))[tau] / M = sum_j a[j] * b[(j + tau) mod M]
  const cRe = new Float64Array(m);
  const cIm = new Float64Array(m);
  for (let k = 0; k < m; k++) {
    cRe[k] = aRe[k] * bRe[k] + aIm[k] * bIm[k];
    cIm[k] = aIm[k] * bRe[k] - aRe[k] * bIm[k];
  }
  fft.transformar(cRe, cIm);

  // Prefix sums de x^2 para energia E(tau) = sum_{j=0}^{w-1} x[j + tau]^2
  const pref = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) pref[i + 1] = pref[i] + x[i] * x[i];
  const e0 = pref[w];

  // 4. Função de diferença normalizada cumulativa (CMNDF)
  const cmndf = new Float64Array(tauMax + 2);
  cmndf[0] = 1;
  let somaAcum = 0;
  for (let tau = 1; tau <= tauMax + 1; tau++) {
    const eTau = pref[tau + w] - pref[tau];
    const rTau = cRe[tau] / m;
    const d = Math.max(0, e0 + eTau - 2 * rTau);
    somaAcum += d;
    cmndf[tau] = somaAcum > 1e-12 ? (d * tau) / somaAcum : 1;
  }

  // 5. Primeiro mínimo local abaixo do limiar (evita escolher o dobro do período / oitava abaixo)
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (cmndf[t] < limiar) {
      while (t + 1 <= tauMax && cmndf[t + 1] < cmndf[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau === -1) {
    let melhorVal = limiarFallback;
    for (let t = tauMin; t <= tauMax; t++) {
      if (cmndf[t] < melhorVal) {
        melhorVal = cmndf[t];
        tau = t;
      }
    }
  }
  if (tau === -1) return null;

  // 6. Interpolação parabólica no mínimo
  let tauRefinado = tau;
  if (tau > 1 && tau < tauMax + 1) {
    const y0 = cmndf[tau - 1];
    const y1 = cmndf[tau];
    const y2 = cmndf[tau + 1];
    const denom = 2 * (y0 - 2 * y1 + y2);
    if (Math.abs(denom) > 1e-12) {
      const delta = Math.max(-0.5, Math.min(0.5, (y0 - y2) / denom));
      tauRefinado = tau + delta;
    }
  }

  const hz = taxa / tauRefinado;
  if (!Number.isFinite(hz) || hz < fMin * 0.95 || hz > fMax * 1.05) return null;
  const confianca = Math.max(0, Math.min(1, 1 - cmndf[tau]));
  return { hz, confianca, rms };
}

/**
 * Converte frequência detectada em nota cromática mais próxima + desvio em cents (-50..+50).
 */
export function analisarNota(hz, la4 = PADROES_AFINADOR.la4) {
  const midiExato = midiDeFrequencia(hz, la4);
  if (midiExato == null) return null;
  const midi = Math.round(midiExato);
  const cents = Math.round((midiExato - midi) * 100);
  return {
    hz,
    midiExato,
    midi,
    nota: notaDeMidi(midi),
    cents: Math.max(-50, Math.min(50, cents)),
    frequenciaAlvo: frequenciaDeMidi(midi, la4)
  };
}

/**
 * Compara a frequência detectada com as cordas da afinação em uso (ou com uma corda travada via `indiceFixo`).
 * Suporta ordens com cordas duplas/oitavadas (ex.: violão 12, viola caipira, bandolim), escolhendo a nota mais próxima da ordem.
 *
 * @param {number} hz
 * @param {{ ordens: { notas: { midi: number }[] }[] }} afinacao
 * @param {{ la4?: number, indiceFixo?: number|null, toleranciaCents?: number }} [op]
 */
export function cordaMaisProxima(hz, afinacao, op = {}) {
  const la4 = op.la4 ?? PADROES_AFINADOR.la4;
  const tolerancia = op.toleranciaCents ?? PADROES_AFINADOR.toleranciaCents;
  const midiExato = midiDeFrequencia(hz, la4);
  if (midiExato == null || !afinacao?.ordens?.length) return null;

  const n = afinacao.ordens.length;
  const avaliarOrdem = (idx) => {
    const ordem = afinacao.ordens[idx];
    let melhorNota = ordem.notas[0];
    let menorDist = Infinity;
    for (const nota of ordem.notas) {
      const dist = Math.abs(midiExato - nota.midi);
      if (dist < menorDist) {
        menorDist = dist;
        melhorNota = nota;
      }
    }
    const freqAlvo = frequenciaDeMidi(melhorNota.midi, la4);
    const centsBruto = Math.round(1200 * Math.log2(hz / freqAlvo));
    return {
      indice: idx,
      numeroCorda: n - idx,
      notaAlvo: melhorNota,
      frequenciaAlvo: freqAlvo,
      distanciaSemitons: menorDist,
      cents: centsBruto,
      centsMedidor: Math.max(-50, Math.min(50, centsBruto)),
      estado: Math.abs(centsBruto) <= tolerancia ? 'afinado' : centsBruto < 0 ? 'apertar' : 'afrouxar'
    };
  };

  if (Number.isInteger(op.indiceFixo) && op.indiceFixo >= 0 && op.indiceFixo < n) {
    return avaliarOrdem(op.indiceFixo);
  }

  let melhor = null;
  for (let i = 0; i < n; i++) {
    const cand = avaliarOrdem(i);
    if (!melhor || cand.distanciaSemitons < melhor.distanciaSemitons) melhor = cand;
  }
  return melhor;
}

/**
 * Estabilizador de leituras de pitch: mediana de janela curta (rejeita saltos de oitava isolados) + suavização leve.
 */
export function criarEstabilizador({ tamanho = 5, alfa = 0.35 } = {}) {
  const janela = [];
  let suavizado = null;
  return {
    atualizar(hz) {
      if (!Number.isFinite(hz) || hz <= 0) return suavizado;
      janela.push(hz);
      if (janela.length > tamanho) janela.shift();
      const ordenada = [...janela].sort((a, b) => a - b);
      const mediana = ordenada[ordenada.length >> 1];
      if (suavizado == null || Math.abs(Math.log2(mediana / suavizado)) > 0.08) {
        // mudança real de corda/nota (> ~1 semitom): acompanha de imediato
        suavizado = mediana;
      } else {
        suavizado = suavizado + alfa * (mediana - suavizado);
      }
      return suavizado;
    },
    limpar() {
      janela.length = 0;
      suavizado = null;
    }
  };
}
