// Regressões dos defeitos apontados na revisão adversária de 13/12/2026 (revisor externo; cada achado foi reproduzido antes de corrigir).
import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretarAfinacao, predefinicao, textoDaAfinacao } from '../src/acordes/js/nucleo/afinacao.js';
import { interpretarCifra, nomeDoAcorde } from '../src/acordes/js/nucleo/cifra.js';
import { gerarPosicoes, lerCasas, textoDasCasas } from '../src/acordes/js/nucleo/posicoes.js';
import { LIMITES, afinacoesParaAcorde } from '../src/acordes/js/nucleo/tensao.js';

const af = (s) => interpretarAfinacao(s);
const ordem = (s) => ({ notas: af(s).ordens.map((o) => o.notas[0]) });

test('tensão: o teto de subida é fixo e não pode ser trocado por opção', () => {
  const r = afinacoesParaAcorde(af('A3 A3 A3'), interpretarCifra('C'), { subirMax: 3, subirTeto: 3, descerMax: 0 });
  assert.deepEqual(r.candidatas, [], 'C4 pediria +3 semitons (+41 %)');
  assert.deepEqual(r.semSaida, [0, 1, 2]);
  assert.equal(LIMITES.subirTeto, 2);
  assert.throws(() => { LIMITES.subirTeto = 5; }, TypeError, 'os limites são congelados');
  const lixo = afinacoesParaAcorde(predefinicao('violao'), interpretarCifra('Cm'), { subirMax: 'abc', descerMax: NaN, max: -3 });
  assert.ok(lixo.candidatas.length === 1 && lixo.candidatas[0].ordens.every((o) => o.delta <= 0 && o.delta >= -LIMITES.descerMax), 'opção inválida volta ao padrão seguro');
});

test('tensão: com muitas ordens a melhor candidata não se perde (busca por soma de semitons crescente)', () => {
  const dezenove = { ordens: [af('E2 E3 E3').ordens[0], ...Array.from({ length: 17 }, () => af('E3 E3 E3').ordens[0])], escalaMm: 650 };
  const r = afinacoesParaAcorde(dezenove, interpretarCifra('C'), { max: 1 });
  assert.equal(r.truncada, false);
  assert.equal(r.candidatas[0].custo, 7, 'só a ordem grave desce para dó: 4 semitons + 3 pela quinta ausente');
  assert.deepEqual(r.candidatas[0].ordens.map((o) => o.delta), [-4, ...Array(17).fill(0)]);
  assert.ok(r.combinacoes < 5000, `combinações avaliadas: ${r.combinacoes}`);
});

test('tensão: cifra com baixo (C/G, C/D) procura esse baixo na ordem mais grave', () => {
  const r = afinacoesParaAcorde(af('E2 C3 G3'), interpretarCifra('C/G'), { subirMax: 0, descerMax: 0 });
  assert.equal(r.candidatas[0].tonicaNoBaixo, false, 'o mi no baixo não é o sol pedido');
  const g = afinacoesParaAcorde(predefinicao('violao'), interpretarCifra('C/E'), {});
  assert.equal(g.candidatas[0].tonicaNoBaixo, true, 'C/E: o mi da 6ª corda fica e conta como baixo certo');
  assert.equal(g.candidatas[0].ordens[0].notas[0].pc, 4);
  const d = afinacoesParaAcorde(predefinicao('violao'), interpretarCifra('C/D'), { max: 30 });
  assert.equal(textoDaAfinacao(d.candidatas[0]), 'D2 G2 C3 G3 G3 E4');
  for (const c of d.candidatas) c.ordens.forEach((o, i) => { if (o.notas[0].pc === 2) assert.equal(i, 0, 'o ré de fora do acorde só aparece na 6ª corda'); });
});

test('posições: ordem com duas notas diferentes conta as duas; a busca sem o baixo não reserva ordem para ele', () => {
  const afinacao = { ordens: [ordem('G2'), ordem('G3'), ordem('C4 E4')], escalaMm: 650 };
  const r = gerarPosicoes(afinacao, interpretarCifra('C'), { casas: 0 });
  assert.deepEqual(r.posicoes.map((p) => p.casas), [[0, 0, 0]]);
  assert.deepEqual(r.omitidos, []);
  const duas = gerarPosicoes({ ordens: [ordem('C3 E3'), ordem('G3')], escalaMm: 650 }, interpretarCifra('C'), { casas: 0 });
  assert.deepEqual([duas.posicoes.map((p) => p.casas), duas.omitidos], [[[0, 0]], []]);
  const semDo = gerarPosicoes(af('E3 G3 E4'), interpretarCifra('C/F#'), { casas: 0 });
  assert.deepEqual(semDo.posicoes, [], 'mi e sol não são um dó maior');
});

test('casas: instrumento de uma ordem só e casa de dois dígitos', () => {
  assert.deepEqual(lerCasas(textoDasCasas([10]), 1), [10]);
  assert.deepEqual(lerCasas('x', 1), [-1]);
  assert.deepEqual(lerCasas('10', 2), [1, 0]);
});

test('cifra: nomes que antes não voltavam (dim7 com acréscimo, quinta com acréscimo, sétima diminuta fora do diminuto)', () => {
  for (const [entrada, internacional, brasileira] of [['Cdim7(add9)', 'Cdim7(add9)', 'C°7(9)'], ['Cdim7(#5)', 'Cdim7(#5)', 'C°7(#5)'], ['C5add9', 'C5(add9)', 'C5(9)'],
    ['Cdim(add9)', 'Cdim(add9)', 'C°(9)'], ['Cdim7sus4', 'Csus4(bb7,b5)', 'Csus4(bb7,b5)']]) {
    const a = interpretarCifra(entrada);
    assert.equal(nomeDoAcorde(a, { ascii: true }), internacional);
    assert.equal(nomeDoAcorde(a, { ascii: true, escrita: 'brasileira' }), brasileira);
    for (const nome of [internacional, brasileira, nomeDoAcorde(a), nomeDoAcorde(a, { escrita: 'brasileira' })]) assert.deepEqual(interpretarCifra(nome).pcs, a.pcs, `${entrada} → ${nome}`);
  }
  assert.throws(() => interpretarCifra('Cmbb7'), /cifra/, 'bb7 solto, fora dos parênteses, não é sufixo');
  assert.equal(interpretarCifra('Cbb7').tonica.acidente, -2, 'Cbb7 é o acorde de sétima sobre dó dobrado bemol');
});
