import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretarAfinacao } from '../src/acordes/js/nucleo/afinacao.js';
import { interpretarCifra } from '../src/acordes/js/nucleo/cifra.js';
import { compararCandidatos, explicarAcorde, explicarPosicao } from '../src/acordes/js/nucleo/didatica.js';
import { identificar } from '../src/acordes/js/nucleo/identificar.js';
import { gerarPosicoes } from '../src/acordes/js/nucleo/posicoes.js';

const VIOLAO = interpretarAfinacao('E2 A2 D3 G3 B3 E4');

test('explicarAcorde: identifica intervalos, terça, trítono, 5ª omitível e baixo invertido', () => {
  const g7 = explicarAcorde(interpretarCifra('G7'));
  assert.equal(g7.terca, 'maior');
  assert.equal(g7.temTritono, true);
  assert.equal(g7.tritono.length, 2);
  assert.equal(g7.quintaOmitivel, true);

  const cm = explicarAcorde(interpretarCifra('Cm'));
  assert.equal(cm.terca, 'menor');
  assert.equal(cm.temTritono, false);

  const ce = explicarAcorde(interpretarCifra('C/E'));
  assert.equal(ce.baixoInvertido?.noAcorde, true);
  assert.equal(ce.baixoInvertido?.grau, '3');

  const dsus4 = explicarAcorde(interpretarCifra('Dsus4'));
  assert.equal(dsus4.terca, 'sus4');
});

test('explicarPosicao: expõe dedos, pestana, abertura em mm, cordas soltas e baixo', () => {
  const acF = interpretarCifra('F');
  const posF = gerarPosicoes(VIOLAO, acF, { max: 1, guardar: 1 }).posicoes[0];
  const eF = explicarPosicao(posF, acF);
  assert.ok(eF.pestana && eF.pestana.casa >= 1);
  assert.ok(eF.aberturaMm > 0);
  assert.equal(eF.baixo.tipo, 'tonica');

  const acC = interpretarCifra('C');
  const posC = gerarPosicoes(VIOLAO, acC, { max: 1, guardar: 1 }).posicoes[0];
  const eC = explicarPosicao(posC, acC);
  assert.equal(eC.pestana, null);
  assert.ok(eC.cordasSoltas >= 2);
});

test('compararCandidatos: detecta mesmas notas em inversão (Am7 vs C6)', () => {
  const cands = identificar(VIOLAO, [-1, 0, 2, 0, 1, 0], { max: 6 });
  const comp = compararCandidatos(cands);
  assert.equal(comp.multiplos, true);
  assert.equal(comp.mesmasNotas, true);
});
