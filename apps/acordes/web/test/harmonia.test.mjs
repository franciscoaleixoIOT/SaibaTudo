import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretarAfinacao } from '../src/acordes/js/nucleo/afinacao.js';
import { interpretarCifra } from '../src/acordes/js/nucleo/cifra.js';
import { analisarHarmonia, campoHarmonico, classificarAcordeNoTom, sugerirCapotraste } from '../src/acordes/js/nucleo/harmonia.js';

const VIOLAO = interpretarAfinacao('E2 A2 D3 G3 B3 E4');

test('campoHarmonico e classificarAcordeNoTom: graus, funções, dominante secundário e empréstimo modal', () => {
  const campo = campoHarmonico(0, 'maior');
  assert.deepEqual(campo.map((g) => g.grau), ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
  assert.deepEqual(campo.map((g) => g.cifra), ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);

  const tomC = { tonica: 0, modo: 'maior' };
  assert.equal(classificarAcordeNoTom(interpretarCifra('Am'), tomC).grau, 'vi');
  const sec = classificarAcordeNoTom(interpretarCifra('E7'), tomC);
  assert.equal(sec.foraDoCampo, true);
  assert.equal(sec.motivo, 'dominanteSecundario');
  assert.equal(sec.grau, 'V/vi');

  const emp = classificarAcordeNoTom(interpretarCifra('Fm'), tomC);
  assert.equal(emp.foraDoCampo, true);
  assert.equal(emp.motivo, 'emprestimoModal');
});

test('analisarHarmonia: estima tom e classifica progressão I-V-vi-IV', () => {
  const h = analisarHarmonia(['G', 'D', 'Em', 'C']);
  assert.equal(h.tom?.nome, 'G');
  assert.equal(h.tom?.modo, 'maior');
  assert.deepEqual(h.acordes.map((a) => a.grau), ['I', 'V', 'vi', 'IV']);
});

test('sugerirCapotraste: recomenda capo para eliminar pestanas em Bb–F–Gm–Eb', () => {
  const sug = sugerirCapotraste(['Bb', 'F', 'Gm', 'Eb'], VIOLAO, { maxCapo: 7 });
  assert.ok(sug.base && sug.base.pestanas >= 1, `esperava pestanas na base, veio ${sug.base?.pestanas}`);
  assert.ok(sug.melhor && sug.melhor.capo === 3, `esperava capo 3 (G, D, Em, C), veio ${sug.melhor?.capo}`);
  assert.equal(sug.melhor.pestanas, 0);
  assert.ok(sug.melhor.custoMedio < sug.base.custoMedio);
});
