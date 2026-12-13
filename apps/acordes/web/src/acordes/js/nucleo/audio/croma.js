// Do sinal ao cromagrama: espectro por janelas de Hann, piso de ruído por faixa (tira o que é banda larga: ruído e percussão),
// picos com frequência interpolada, desvio de afinação (média circular do desvio dos picos em relação ao semitom) e soma dos picos
// nas 12 classes de altura, com compressão logarítmica. Núcleo puro.
import { criarFFT, janelaHann } from './fft.js';

const LOG2 = Math.log(2);
/** Posição em semitons (escala MIDI, com fração) de uma frequência, para um lá de referência. */
export const semitomDeHz = (f, la4 = 440) => 69 + (12 * Math.log(f / la4)) / LOG2;

/**
 * Picos espectrais de cada quadro. Gerador: produz a fração concluída e devolve
 * { quadros, salto (s), janela (amostras), inicio (Uint32Array, índice do 1º pico de cada quadro; tem quadros+1 itens),
 *   freq, valor (Float32Array por pico; valor = magnitude acima do piso), forca (maior pico do quadro), graveHz (pico mais grave
 *   que se destaca abaixo de `fGrave`, ou 0) }.
 * O quadro i é centrado no instante i·salto.
 */
export function* extrairPicos(x, taxa, { janelaS = 0.37, saltoS = 0.093, fMin = 55, fMax = 1760, piso = 1, fGrave = 262 } = {}) {
  const n = 2 ** Math.max(6, Math.round(Math.log2(janelaS * taxa)));
  const salto = Math.max(1, Math.round(saltoS * taxa));
  const quadros = Math.floor(x.length / salto) + 1;
  const fft = criarFFT(n);
  const hann = janelaHann(n);
  const hz = taxa / n;
  const teto = Math.min(fMax, 0.45 * taxa);
  const k0 = Math.max(2, Math.floor((fMin * 0.97) / hz));
  const k1 = Math.max(k0 + 1, Math.min((n >> 1) - 2, Math.ceil((teto * 1.03) / hz)));
  // faixas do piso: uma oitava cada a partir de 220 Hz; abaixo disso vale o piso da primeira (no grave os parciais ocupam quase tudo)
  const bordas = [220, 440, 880].map((f) => Math.min(k1 + 1, Math.max(k0, Math.round(f / hz))));
  bordas.push(k1 + 1);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const mag = new Float64Array(k1 + 2);
  const pisoBin = new Float64Array(k1 + 2);
  const inicio = new Uint32Array(quadros + 1);
  const forca = new Float32Array(quadros);
  const graveHz = new Float32Array(quadros);
  let cap = Math.max(1024, quadros * 48);
  let freq = new Float32Array(cap);
  let valor = new Float32Array(cap);
  let total = 0;
  const candK = new Float64Array(k1 + 2);
  const candV = new Float64Array(k1 + 2);
  const metade = n >> 1;
  for (let q = 0; q < quadros; q++) {
    const base = q * salto - metade;
    const a = base < 0 ? -base : 0;
    const b = Math.min(n, x.length - base);
    re.fill(0); im.fill(0);
    for (let j = a; j < b; j++) { const v = x[base + j]; re[j] = v === v ? v * hann[j] : 0; }
    fft.transformar(re, im);
    for (let k = k0 - 1; k <= k1 + 1; k++) mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
    if (piso > 0) {
      let primeiro = -1;
      for (let f = 0; f < 3; f++) {
        const ini = bordas[f];
        const fim = bordas[f + 1];
        let p = 0;
        if (fim - ini >= 8) { const ordenado = mag.slice(ini, fim).sort(); p = piso * ordenado[ordenado.length >> 1]; }
        if (primeiro < 0) { primeiro = p; pisoBin.fill(p, 0, ini); }
        pisoBin.fill(p, ini, fim);
      }
    }
    let nc = 0;
    let maior = 0;
    for (let k = k0; k <= k1; k++) {
      const m = mag[k];
      if (m > mag[k - 1] && m >= mag[k + 1]) {
        const v = m - pisoBin[k];
        if (v <= 0) continue;
        const la = Math.log(mag[k - 1] + 1e-20);
        const lb = Math.log(m + 1e-20);
        const lc = Math.log(mag[k + 1] + 1e-20);
        const den = la - 2 * lb + lc;
        let d = den < 0 ? (0.5 * (la - lc)) / den : 0;
        if (d > 0.5) d = 0.5; else if (d < -0.5) d = -0.5;
        candK[nc] = (k + d) * hz; candV[nc] = v; nc++;
        if (v > maior) maior = v;
      }
    }
    forca[q] = maior;
    inicio[q] = total;
    const corte = 0.02 * maior;
    let maiorGrave = 0;
    for (let c = 0; c < nc; c++) if (candK[c] <= fGrave && candK[c] >= fMin * 0.97 && candV[c] > maiorGrave) maiorGrave = candV[c];
    let grave = 0;
    for (let c = 0; c < nc; c++) {
      if (candV[c] < corte) continue;
      const f = candK[c];
      if (f < fMin * 0.97 || f > teto * 1.03) continue;
      if (total === cap) {
        cap *= 2;
        const f2 = new Float32Array(cap); f2.set(freq); freq = f2;
        const v2 = new Float32Array(cap); v2.set(valor); valor = v2;
      }
      if (!grave && f <= fGrave && candV[c] >= 0.3 * maiorGrave && candV[c] >= 0.1 * maior) grave = f;
      freq[total] = f; valor[total] = candV[c]; total++;
    }
    graveHz[q] = grave;
    if ((q & 31) === 31) yield q / quadros;
  }
  inicio[quadros] = total;
  return { quadros, salto: salto / taxa, janela: n, inicio, freq: freq.subarray(0, total), valor: valor.subarray(0, total), forca, graveHz };
}

/** Percentil (0 a 1) dos valores positivos de uma lista; 0 se não houver. */
export function percentil(valores, p) {
  const v = Float32Array.from(valores).filter((z) => z > 0).sort();
  return v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : 0;
}

/**
 * Desvio da afinação em cents em relação a lá = 440 Hz, de −50 a +50: média circular do desvio de cada pico ao semitom mais próximo,
 * pesada pela magnitude. `nitidez` (0 a 1) diz o quanto os picos concordam (perto de 0: não dá para confiar).
 */
export function estimarAfinacao(picos, { fMin = 100, fMax = 1760 } = {}) {
  let sx = 0;
  let sy = 0;
  let sw = 0;
  const { freq, valor } = picos;
  for (let i = 0; i < freq.length; i++) {
    const f = freq[i];
    if (f < fMin || f > fMax) continue;
    const ang = 2 * Math.PI * semitomDeHz(f);
    const w = valor[i];
    sx += w * Math.cos(ang); sy += w * Math.sin(ang); sw += w;
  }
  if (!(sw > 0)) return { cents: 0, nitidez: 0 };
  return { cents: (Math.atan2(sy, sx) / (2 * Math.PI)) * 100, nitidez: Math.hypot(sx, sy) / sw };
}

/**
 * Cromagrama (quadros × 12, Float32Array, sem normalizar) a partir dos picos, já com o lá de referência compensado.
 * Cada pico entra na classe do semitom mais próximo com peso cos²(π·desvio) e valor log(1 + compressao·valor/forca do quadro);
 * acima de 880 Hz o peso cai (ali quase tudo é harmônico). Quadros abaixo de `limiar` ficam zerados (silêncio).
 */
export function cromagrama(picos, { la4 = 440, compressao = 10, limiar = 0 } = {}) {
  const { quadros, inicio, freq, valor, forca } = picos;
  const croma = new Float32Array(quadros * 12);
  for (let q = 0; q < quadros; q++) {
    const ref = forca[q];
    if (!(ref > 0) || ref < limiar) continue;
    const o = q * 12;
    for (let i = inicio[q]; i < inicio[q + 1]; i++) {
      const f = freq[i];
      const p = semitomDeHz(f, la4);
      const perto = Math.round(p);
      const c = Math.cos(Math.PI * (p - perto));
      let w = c * c;
      if (f > 880) w *= Math.max(0.3, 1 - (0.7 * Math.log(f / 880)) / LOG2);
      croma[o + (((perto % 12) + 12) % 12)] += w * Math.log1p((compressao * valor[i]) / ref);
    }
  }
  return croma;
}

/** Classe de altura (0 a 11) do pico grave de cada quadro, ou −1. */
export function gravesDosQuadros(picos, la4 = 440) {
  const g = new Int8Array(picos.quadros).fill(-1);
  for (let q = 0; q < picos.quadros; q++) if (picos.graveHz[q] > 0) g[q] = ((Math.round(semitomDeHz(picos.graveHz[q], la4)) % 12) + 12) % 12;
  return g;
}

/** Média móvel triangular no tempo (raio em quadros); `pesos` (um por quadro) tira os quadros de silêncio da média. Devolve outro Float32Array. */
export function suavizarCroma(croma, pesos, raio) {
  const quadros = croma.length / 12;
  if (raio < 1) return croma.slice();
  const y = new Float32Array(croma.length);
  for (let q = 0; q < quadros; q++) {
    const o = q * 12;
    for (let d = -raio; d <= raio; d++) {
      const r = q + d;
      if (r < 0 || r >= quadros) continue;
      const w = (1 - Math.abs(d) / (raio + 1)) * pesos[r];
      if (w <= 0) continue;
      const s = r * 12;
      for (let k = 0; k < 12; k++) y[o + k] += w * croma[s + k];
    }
  }
  return y;
}
