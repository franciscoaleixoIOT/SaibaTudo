// Notas, enarmonia e notação (letras, sílabas, alemã).
import test from 'node:test';
import assert from 'node:assert/strict';
import { comGrafiaDe, criarNota, frequenciaDeMidi, leiturasDeNota, lerNota, nomeNota, notaDeMidi, notaDoGrau } from '../src/acordes/js/nucleo/notas.js';

const PT = { tipo: 'silabas', silabas: ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'] };

test('oitava científica: C4 = MIDI 60, A4 = 69 = 440 Hz, E2 = 40', () => {
  assert.equal(criarNota(0, 0, 4).midi, 60);
  assert.equal(criarNota(5, 0, 4).midi, 69);
  assert.equal(criarNota(2, 0, 2).midi, 40);
  assert.equal(frequenciaDeMidi(69), 440);
  assert.ok(Math.abs(frequenciaDeMidi(40) - 82.4069) < 1e-3);
  assert.equal(criarNota(6, 1, 3).midi, 60, 'B#3 soa como C4');
  assert.equal(criarNota(0, -1, 4).midi, 59, 'Cb4 soa como B3');
});

test('leitura: letras, sílabas com e sem acento, sustenido e bemol de teclado ou tipográficos', () => {
  for (const [texto, pc] of [['C', 0], ['c', 0], ['C#', 1], ['Db', 1], ['D♭', 1], ['F♯', 6], ['Bb', 10], ['B', 11], ['H', 11], ['dó', 0], ['Do', 0], ['RÉ', 2], ['mi', 4],
    ['fá', 5], ['fa#', 6], ['sol', 7], ['Solb', 6], ['lá', 9], ['si', 11], ['Sib', 10], ['E##', 6], ['Dbb', 0]]) {
    assert.equal(lerNota(texto)?.pc, pc, texto);
  }
  assert.equal(lerNota('E2').midi, 40);
  assert.equal(lerNota('sol3').midi, 55);
  assert.equal(lerNota('X'), null);
  assert.equal(lerNota('C#x'), null);
});

test('notação alemã: B é si bemol, H é si natural, e os sufixos -is/-es valem', () => {
  const de = { alema: true };
  assert.equal(lerNota('B', de).pc, 10);
  assert.equal(lerNota('Bb', de).pc, 10, 'Bb não vira si dobrado bemol');
  assert.equal(lerNota('H', de).pc, 11);
  for (const [texto, pc] of [['Fis', 6], ['Cis', 1], ['Es', 3], ['As', 8], ['Des', 1], ['Gis', 8]]) assert.equal(lerNota(texto, de).pc, pc, texto);
  assert.equal(lerNota('B').pc, 11, 'fora do alemão, B é si natural');
  assert.equal(lerNota('Fis'), null, 'sufixos alemães só com a notação alemã');
});

test('nomes: letras, sílabas do idioma e alemã (H e B)', () => {
  const sib = criarNota(6, -1);
  const si = criarNota(6, 0);
  assert.equal(nomeNota(sib), 'B♭');
  assert.equal(nomeNota(sib, { tipo: 'letras', ascii: true }), 'Bb');
  assert.equal(nomeNota(sib, PT), 'Si♭');
  assert.equal(nomeNota(sib, { tipo: 'alema' }), 'B');
  assert.equal(nomeNota(si, { tipo: 'alema' }), 'H');
  assert.equal(nomeNota(criarNota(3, 1, 3), PT, true), 'Fá♯3');
  assert.equal(nomeNota(criarNota(0, 2)), 'C♯♯');
});

test('grafia pelo grau: a terça menor de C é E♭ (não D♯); a sétima diminuta de C é B♭♭; a terça de F♯ é A♯', () => {
  const nome = (t, grau, st) => nomeNota(notaDoGrau(t, grau, st), { tipo: 'letras', ascii: true });
  assert.equal(nome(criarNota(0, 0), 3, 3), 'Eb');
  assert.equal(nome(criarNota(0, 0), 7, 9), 'Bbb');
  assert.equal(nome(criarNota(3, 1), 3, 4), 'A#');
  assert.equal(nome(criarNota(6, -1), 5, 7), 'F');
  assert.equal(nome(criarNota(0, 0), 9, 1), 'Db', 'nona bemol');
  assert.equal(nome(criarNota(0, 0), 11, 6), 'F#', 'décima primeira aumentada');
});

test('MIDI para nota e de volta, com a grafia do acorde', () => {
  for (let m = 24; m <= 96; m++) assert.equal(notaDeMidi(m).midi, m);
  assert.equal(nomeNota(notaDeMidi(61, 'bemois'), { tipo: 'letras', ascii: true }, true), 'Db4');
  assert.equal(nomeNota(notaDeMidi(61, 'sustenidos'), { tipo: 'letras', ascii: true }, true), 'C#4');
  const mib = criarNota(2, -1);
  assert.deepEqual([comGrafiaDe(51, mib).midi, nomeNota(comGrafiaDe(51, mib), { tipo: 'letras', ascii: true }, true)], [51, 'Eb3']);
  const dob = criarNota(0, -1);
  assert.equal(comGrafiaDe(59, dob).midi, 59, 'Cb4 = B3: a oitava escrita acompanha a letra');
  assert.equal(comGrafiaDe(59, dob).oitava, 4);
});

test('leituras alternativas: "Fa" pode ser fá ou F seguido de "a" (quem chama escolhe a que faz sentido)', () => {
  const l = leiturasDeNota('Fadd9', 0);
  assert.deepEqual(l.map((x) => [x.forma, x.fim]), [['silaba', 2], ['letra', 1]]);
});
