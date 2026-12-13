// FFT radix-2 própria (Cooley-Tukey iterativa, no lugar), janela de Hann e decimação com filtro passa-baixas. Núcleo puro:
// sem DOM, sem rede, sem dependência. Escrito no projeto a partir das definições (nenhum código de terceiros).

/**
 * Prepara uma FFT de tamanho `n` (potência de 2). As tabelas são calculadas uma vez.
 * @param {number} n
 * @returns {{n: number, transformar: (re: Float64Array, im: Float64Array) => void}} `transformar` troca re/im pelo espectro
 */
export function criarFFT(n) {
  if (!Number.isInteger(n) || n < 2 || (n & (n - 1)) !== 0) throw new RangeError('fft:tamanho');
  const bits = Math.round(Math.log2(n));
  const inverso = new Uint32Array(n);
  for (let i = 1; i < n; i++) inverso[i] = (inverso[i >> 1] >> 1) | ((i & 1) << (bits - 1));
  const meio = n >> 1;
  const cos = new Float64Array(meio);
  const sen = new Float64Array(meio);
  for (let i = 0; i < meio; i++) { const a = (-2 * Math.PI * i) / n; cos[i] = Math.cos(a); sen[i] = Math.sin(a); }
  function transformar(re, im) {
    for (let i = 0; i < n; i++) {
      const j = inverso[i];
      if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let tam = 2; tam <= n; tam <<= 1) {
      const m = tam >> 1;
      const passo = n / tam;
      for (let ini = 0; ini < n; ini += tam) {
        for (let k = 0, w = 0; k < m; k++, w += passo) {
          const a = ini + k;
          const b = a + m;
          const wr = cos[w];
          const wi = sen[w];
          const xr = re[b] * wr - im[b] * wi;
          const xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
  }
  return { n, transformar };
}

/** Janela de Hann periódica de tamanho `n`. */
export function janelaHann(n) {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  return w;
}

/** Média dos canais (AudioBuffer.getChannelData de cada um) num só Float32Array. Com um canal, devolve o próprio. */
export function misturarMono(canais) {
  if (!Array.isArray(canais) || !canais.length) return new Float32Array(0);
  if (canais.length === 1) return canais[0];
  const n = Math.min(...canais.map((c) => c.length));
  const y = new Float32Array(n);
  for (const c of canais) for (let i = 0; i < n; i++) y[i] += c[i];
  const g = 1 / canais.length;
  for (let i = 0; i < n; i++) y[i] *= g;
  return y;
}

/** Fator inteiro de decimação que leva `taxa` para perto de `alvo` (nunca abaixo de 1). */
export const fatorDeDecimacao = (taxa, alvo = 11025) => Math.max(1, Math.round(taxa / alvo));

/**
 * Decima por um fator inteiro, com passa-baixas FIR (sinc com janela de Hann, corte em 0,45 da nova taxa).
 * Gerador: produz a fração concluída (0 a 1) de tempos em tempos e devolve { amostras, taxa }.
 */
export function* decimar(x, taxa, alvo = 11025) {
  const fator = fatorDeDecimacao(taxa, alvo);
  if (fator === 1) return { amostras: x, taxa };
  const meio = 8 * fator;
  const taps = 2 * meio + 1;
  const fc = 0.45 / fator;
  const h = new Float64Array(taps);
  let soma = 0;
  for (let i = 0; i < taps; i++) {
    const t = i - meio;
    const sinc = t === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * t) / (Math.PI * t);
    h[i] = sinc * (0.5 + 0.5 * Math.cos((Math.PI * t) / (meio + 1)));
    soma += h[i];
  }
  for (let i = 0; i < taps; i++) h[i] /= soma;
  const total = x.length;
  const n = Math.floor(total / fator);
  const y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = i * fator;
    const a = c - meio < 0 ? 0 : c - meio;
    const b = c + meio >= total ? total - 1 : c + meio;
    let s = 0;
    for (let j = a, k = a - c + meio; j <= b; j++, k++) s += x[j] * h[k];
    y[i] = s === s ? s : 0;
    if ((i & 0xffff) === 0xffff) yield i / n;
  }
  return { amostras: y, taxa: taxa / fator };
}
