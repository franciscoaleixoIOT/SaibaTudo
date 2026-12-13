// Peças do núcleo de áudio: FFT, decimação, picos e afinação, gabaritos, Viterbi, duração mínima, tom.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarFFT, decimar, fatorDeDecimacao, janelaHann, misturarMono } from '../src/acordes/js/nucleo/audio/fft.js';
import { cromagrama, estimarAfinacao, extrairPicos, semitomDeHz } from '../src/acordes/js/nucleo/audio/croma.js';
import { N_ACORDES, N_ESTADOS, SEM_ACORDE, TIPOS, aplicarDuracaoMinima, criarGabaritos, estadoDe, pontuar, trechosDoCaminho, viterbi } from '../src/acordes/js/nucleo/audio/gabaritos.js';
import { estimarTom, grafiaDoTom } from '../src/acordes/js/nucleo/audio/tom.js';
import { interpretarCifra } from '../src/acordes/js/nucleo/cifra.js';
import { criarRng } from './audio-sintese.mjs';

const esgotar = (gerador) => { let r = gerador.next(); while (!r.done) r = gerador.next(); return r.value; };
const seno = (f, taxa, n, amp = 1) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * f * i) / taxa));

test('FFT: igual à transformada direta, impulso plano, Parseval; recusa tamanho que não é potência de 2', () => {
  const n = 64;
  const rng = criarRng(7);
  const x = Float64Array.from({ length: n }, () => rng() - 0.5);
  const re = Float64Array.from(x);
  const im = new Float64Array(n);
  criarFFT(n).transformar(re, im);
  for (const k of [0, 1, 5, 17, 31, 32, 63]) {
    let a = 0;
    let b = 0;
    for (let i = 0; i < n; i++) { a += x[i] * Math.cos((2 * Math.PI * k * i) / n); b -= x[i] * Math.sin((2 * Math.PI * k * i) / n); }
    assert.ok(Math.abs(re[k] - a) < 1e-9 && Math.abs(im[k] - b) < 1e-9, `bin ${k}`);
  }
  let et = 0;
  let ef = 0;
  for (let i = 0; i < n; i++) { et += x[i] * x[i]; ef += re[i] * re[i] + im[i] * im[i]; }
  assert.ok(Math.abs(et - ef / n) < 1e-9, 'Parseval');
  const r2 = new Float64Array(8);
  const i2 = new Float64Array(8);
  r2[0] = 1;
  criarFFT(8).transformar(r2, i2);
  assert.ok(r2.every((v) => Math.abs(v - 1) < 1e-12) && i2.every((v) => Math.abs(v) < 1e-12), 'impulso');
  for (const ruim of [0, 1, 3, 100, 4.5]) assert.throws(() => criarFFT(ruim), RangeError);
  const w = janelaHann(8);
  assert.equal(w[0], 0);
  assert.ok(Math.abs(w[4] - 1) < 1e-12);
});

test('decimação: fator inteiro, tom dentro da faixa passa, tom acima da nova Nyquist some', () => {
  assert.deepEqual([44100, 48000, 22050, 11025, 16000, 8000, 96000].map((t) => fatorDeDecimacao(t)), [4, 4, 2, 1, 1, 1, 9]);
  const rms = (v) => Math.sqrt(v.reduce((s, z) => s + z * z, 0) / v.length);
  const dentro = esgotar(decimar(seno(1000, 44100, 44100), 44100));
  assert.equal(dentro.taxa, 11025);
  assert.equal(dentro.amostras.length, 11025);
  assert.ok(Math.abs(rms(dentro.amostras.subarray(100, 10900)) - Math.SQRT1_2) < 0.01, 'tom de 1 kHz conserva a amplitude');
  const fora = esgotar(decimar(seno(8000, 44100, 44100), 44100));
  assert.ok(rms(fora.amostras.subarray(100, 10900)) < 0.01, 'tom de 8 kHz não vira outro tom (aliasing)');
  const igual = seno(440, 11025, 2000);
  assert.equal(esgotar(decimar(igual, 11025)).amostras, igual, 'fator 1 devolve a própria entrada');
  assert.deepEqual([...misturarMono([Float32Array.of(1, 0, 1), Float32Array.of(0, 1, 1)])], [0.5, 0.5, 1]);
});

test('picos: frequência interpolada com erro de poucos cents e afinação estimada de uma nota desafinada', () => {
  const taxa = 11025;
  for (const [f, cents] of [[440, 0], [440 * 2 ** (27 / 1200), 27], [220 * 2 ** (-35 / 1200), -35], [110 * 2 ** (12 / 1200), 12]]) {
    const picos = esgotar(extrairPicos(seno(f, taxa, taxa * 2, 0.5), taxa));
    const q = Math.floor(picos.quadros / 2);
    const lidas = [...picos.freq.subarray(picos.inicio[q], picos.inicio[q + 1])];
    assert.equal(lidas.length, 1, 'um pico só');
    assert.ok(Math.abs(1200 * Math.log2(lidas[0] / f)) < 3, `${f.toFixed(1)} Hz lido como ${lidas[0].toFixed(2)}`);
    const a = estimarAfinacao(picos, { fMin: 55 });
    assert.ok(Math.abs(a.cents - cents) < 3, `desvio ${cents}: ${a.cents.toFixed(1)}`);
    assert.ok(a.nitidez > 0.9);
    const croma = cromagrama(picos, { la4: 440 * 2 ** (a.cents / 1200) });
    const linha = [...croma.subarray(q * 12, q * 12 + 12)];
    assert.equal(linha.indexOf(Math.max(...linha)), 9, 'a nota cai em lá');
    assert.equal(linha.filter((v) => v > 0).length, 1);
  }
  assert.equal(Math.round(semitomDeHz(261.63)), 60);
});

test('gabaritos: norma 1, um por acorde, o mais parecido com o croma exato do acorde é o próprio', () => {
  const g = criarGabaritos();
  assert.equal(g.length, N_ACORDES * 12);
  assert.equal(N_ACORDES, 84);
  for (let e = 0; e < N_ACORDES; e++) {
    let n = 0;
    for (let k = 0; k < 12; k++) n += g[e * 12 + k] ** 2;
    assert.ok(Math.abs(n - 1) < 1e-5);
  }
  TIPOS.forEach((tipo, t) => {
    for (let r = 0; r < 12; r++) {
      const croma = new Float32Array(12);
      for (const st of tipo.st) croma[(r + st) % 12] = 1;
      const { pontos } = pontuar(croma);
      let melhor = 0;
      for (let e = 1; e < N_ESTADOS; e++) if (pontos[e] > pontos[melhor]) melhor = e;
      assert.equal(melhor, estadoDe(t, r), `${r}${tipo.sufixo}`);
    }
  });
  const plano = pontuar(new Float32Array(12).fill(1)).pontos;
  assert.equal(plano.indexOf(Math.max(...plano)), SEM_ACORDE, 'croma plano (ruído) é "sem acorde"');
  const vazio = pontuar(new Float32Array(12)).pontos;
  assert.equal(vazio.indexOf(Math.max(...vazio)), SEM_ACORDE, 'croma vazio (silêncio) é "sem acorde"');
});

test('os sufixos dos tipos são cifras que o interpretador lê, com as mesmas notas', () => {
  for (const tipo of TIPOS) {
    const a = interpretarCifra(`C${tipo.sufixo}`);
    assert.deepEqual(a.pcs, [...tipo.st].sort((x, y) => x - y), tipo.sufixo);
  }
});

test('Viterbi: a penalidade de troca tira o quadro solto e mantém a troca de verdade; duração mínima absorve trecho curto', () => {
  const S = 3;
  const seq = [0, 0, 0, 0, 1, 0, 0, 0, 2, 2, 2, 2, 2, 2];
  const pontos = new Float32Array(seq.length * S);
  seq.forEach((e, q) => { for (let k = 0; k < S; k++) pontos[q * S + k] = k === e ? 0.9 : 0.6; });
  assert.deepEqual([...viterbi(pontos, S, 0.35)], [0, 0, 0, 0, 0, 0, 0, 0, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual([...viterbi(pontos, S, 0)], seq, 'sem penalidade segue o melhor de cada quadro');
  assert.deepEqual(trechosDoCaminho(Uint8Array.from(seq)).map((t) => [t.estado, t.de, t.ate]), [[0, 0, 4], [1, 4, 5], [0, 5, 8], [2, 8, 14]]);
  const caminho = Uint8Array.from([0, 0, 0, 0, 1, 1, 2, 2, 2, 2, 2]);
  const p2 = new Float32Array(caminho.length * S);
  caminho.forEach((e, q) => { p2[q * S + e] = 0.9; });
  p2[4 * S + 2] = 0.5; p2[5 * S + 2] = 0.5; // nos quadros do trecho curto, o estado 2 pontua mais que o 0
  assert.deepEqual(aplicarDuracaoMinima(caminho, p2, S, 3).map((t) => [t.estado, t.de, t.ate]), [[0, 0, 4], [2, 4, 11]]);
  assert.deepEqual([...viterbi(new Float32Array(0), S, 1)], []);
});

test('tom: progressões conhecidas, relativo menor quando a música repousa nele, grafia de sustenidos e bemóis', () => {
  const PC = { C: 0, 'C#': 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
  const lista = (cifras) => cifras.map((c, i) => { const m = /^([A-G][#b]?)(.*)$/.exec(c); return { tonica: PC[m[1]], tipo: m[2], inicio: i * 2, fim: i * 2 + 2, confianca: 1 }; });
  const tom = (cifras) => { const t = estimarTom(lista(cifras)); return t && `${grafiaDoTom(t)[t.tonica]}${t.modo === 'menor' ? 'm' : ''}`; };
  assert.equal(tom(['C', 'G', 'Am', 'F']), 'C');
  assert.equal(tom(['G', 'D', 'Em', 'C', 'G']), 'G');
  assert.equal(tom(['Am', 'Dm', 'E7', 'Am']), 'Am');
  assert.equal(tom(['Am', 'F', 'C', 'G', 'Am']), 'Am');
  assert.equal(tom(['Dm7', 'G7', 'Cmaj7']), 'C');
  assert.equal(tom(['Eb', 'Bb', 'Cm', 'Ab', 'Eb']), 'Eb');
  assert.equal(tom(['F#m', 'D', 'A', 'E', 'F#m']), 'F#m');
  assert.equal(estimarTom([]), null);
  assert.equal(grafiaDoTom({ tonica: 5, modo: 'maior' })[10], 'Bb');
  assert.equal(grafiaDoTom({ tonica: 4, modo: 'maior' })[3], 'D#');
  assert.equal(grafiaDoTom({ tonica: 7, modo: 'menor' })[3], 'Eb', 'sol menor tem bemóis');
  assert.equal(grafiaDoTom(null)[6], 'F#');
});
