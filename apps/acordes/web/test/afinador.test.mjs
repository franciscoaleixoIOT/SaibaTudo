// Testes do núcleo de afinação por microfone (YIN via FFT, cents, correspondência de corda e estabilizador).
import test from 'node:test';
import assert from 'node:assert/strict';
import { predefinicao } from '../src/acordes/js/nucleo/afinacao.js';
import { frequenciaDeMidi } from '../src/acordes/js/nucleo/notas.js';
import { analisarNota, cordaMaisProxima, criarEstabilizador, detectarFrequencia } from '../src/acordes/js/nucleo/audio/afinador.js';

/** Sintetiza um sinal de corda dedilhada com harmônicos (1º, 2º, 3º e 4º). */
function sinalCorda(hz, taxa = 48000, n = 4096, amplitude = 0.5) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / taxa;
    const env = Math.exp(-t * 1.5);
    out[i] = amplitude * env * (
      1.0 * Math.sin(2 * Math.PI * hz * t)
      + 0.45 * Math.sin(2 * Math.PI * hz * 2 * t + 0.4)
      + 0.25 * Math.sin(2 * Math.PI * hz * 3 * t + 1.1)
      + 0.12 * Math.sin(2 * Math.PI * hz * 4 * t + 2.0)
    );
  }
  return out;
}

test('YIN detecta com precisão < 2 cents todas as cordas de baixo 5, violão, ukulele e bandolim', () => {
  const casos = [
    ['B0 (baixo 5)', 30.8677, 48000, 4096],
    ['E1 (baixo 4)', 41.2034, 48000, 4096],
    ['E2 (violão 6ª)', 82.4069, 48000, 4096],
    ['A2 (violão 5ª)', 110.0, 48000, 4096],
    ['D3 (violão 4ª)', 146.8324, 44100, 4096],
    ['G3 (violão 3ª)', 195.9977, 44100, 4096],
    ['B3 (violão 2ª)', 246.9417, 44100, 4096],
    ['E4 (violão 1ª)', 329.6276, 48000, 4096],
    ['G4 (ukulele)', 391.9954, 48000, 4096],
    ['A4 (lá 440)', 440.0, 48000, 4096],
    ['E5 (bandolim)', 659.2551, 48000, 4096]
  ];
  for (const [nome, hz, taxa, n] of casos) {
    const r = detectarFrequencia(sinalCorda(hz, taxa, n), taxa);
    assert.ok(r, `${nome}: deveria detectar frequência`);
    const erroCents = Math.abs(1200 * Math.log2(r.hz / hz));
    assert.ok(erroCents < 2.0, `${nome}: esperado ${hz} Hz, obteve ${r.hz.toFixed(2)} Hz (erro ${erroCents.toFixed(2)} cents)`);
    assert.ok(r.confianca > 0.85, `${nome}: confiança baixa (${r.confianca})`);
  }
});

test('YIN rejeita silêncio e ruído branco aleatório', () => {
  assert.equal(detectarFrequencia(new Float32Array(4096), 48000), null);
  const baixo = new Float32Array(4096).fill(0.001);
  assert.equal(detectarFrequencia(baixo, 48000), null);

  // ruído pseudoaleatório determinístico (LCG)
  const ruido = new Float32Array(4096);
  let seed = 1234567;
  for (let i = 0; i < ruido.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    ruido[i] = ((seed / 0xffffffff) * 2 - 1) * 0.4;
  }
  assert.equal(detectarFrequencia(ruido, 48000), null);
});

test('analisarNota respeita A4 = 440 e A4 = 432 Hz', () => {
  const a440 = analisarNota(440, 440);
  assert.equal(a440.midi, 69);
  assert.equal(a440.cents, 0);

  const a432 = analisarNota(432, 432);
  assert.equal(a432.midi, 69);
  assert.equal(a432.cents, 0);

  const a432Em440 = analisarNota(432, 440);
  assert.equal(a432Em440.midi, 69);
  assert.ok(a432Em440.cents < -25 && a432Em440.cents > -40);
});

test('cordaMaisProxima indica apertar, afinado e afrouxar no violão e trava corda manual', () => {
  const violao = predefinicao('violao');
  const freqA2 = frequenciaDeMidi(45); // 110 Hz (5ª corda, índice 1)

  const afinada = cordaMaisProxima(freqA2, violao);
  assert.equal(afinada.numeroCorda, 5);
  assert.equal(afinada.estado, 'afinado');
  assert.equal(afinada.cents, 0);

  const grave = cordaMaisProxima(freqA2 * 2 ** (-18 / 1200), violao);
  assert.equal(grave.numeroCorda, 5);
  assert.equal(grave.estado, 'apertar');
  assert.equal(grave.cents, -18);

  const aguda = cordaMaisProxima(freqA2 * 2 ** (22 / 1200), violao);
  assert.equal(aguda.numeroCorda, 5);
  assert.equal(aguda.estado, 'afrouxar');
  assert.equal(aguda.cents, 22);

  // Travada na 6ª corda (E2 = 82.4 Hz, índice 0) mesmo tocando A2 (110 Hz)
  const travada = cordaMaisProxima(freqA2, violao, { indiceFixo: 0 });
  assert.equal(travada.numeroCorda, 6);
  assert.equal(travada.estado, 'afrouxar');
  assert.equal(travada.centsMedidor, 50);
});

test('cordaMaisProxima suporta afinação reentrante (ukulele) e cordas duplas oitavadas (violão 12)', () => {
  const uke = predefinicao('ukulele'); // G4 C4 E4 A4
  const g4 = cordaMaisProxima(392.0, uke);
  assert.equal(g4.numeroCorda, 4);
  assert.equal(g4.estado, 'afinado');

  const v12 = predefinicao('violao12'); // E3E2 ...
  const e3 = cordaMaisProxima(frequenciaDeMidi(52), v12);
  assert.equal(e3.numeroCorda, 6);
  assert.equal(e3.notaAlvo.midi, 52);
  assert.equal(e3.estado, 'afinado');
});

test('estabilizador rejeita salto de oitava isolado e acompanha troca real de corda', () => {
  const est = criarEstabilizador({ tamanho: 5, alfa: 0.4 });
  est.atualizar(110.0);
  est.atualizar(110.2);
  est.atualizar(109.9);
  const comSalto = est.atualizar(220.0); // glitch de 1 frame
  assert.ok(Math.abs(comSalto - 110) < 1.5, `salto isolado não deve puxar: ${comSalto}`);

  // mudança real para E2 (~82.4 Hz)
  est.atualizar(82.4);
  est.atualizar(82.4);
  const trocou = est.atualizar(82.4);
  assert.ok(Math.abs(trocou - 82.4) < 1.0, `troca real deve acompanhar: ${trocou}`);
});
