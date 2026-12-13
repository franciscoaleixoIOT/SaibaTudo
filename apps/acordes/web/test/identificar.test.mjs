// Identificação inversa: da digitação para o nome do acorde.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PREDEFINICOES, predefinicao } from '../src/acordes/js/nucleo/afinacao.js';
import { QUALIDADES, interpretarCifra, nomeDoAcorde } from '../src/acordes/js/nucleo/cifra.js';
import { identificar, notasDaDigitacao } from '../src/acordes/js/nucleo/identificar.js';
import { gerarPosicoes, lerCasas } from '../src/acordes/js/nucleo/posicoes.js';
import { fixture } from './apoio.mjs';

const nomes = (af, casas, o) => identificar(predefinicao(af), lerCasas(casas), o).map((x) => nomeDoAcorde(x.acorde, { ascii: true }));

test('digitações conhecidas do violão', () => {
  for (const [casas, nome] of [['x32010', 'C'], ['022100', 'E'], ['xx0232', 'D'], ['320003', 'G'], ['x02210', 'Am'], ['x24432', 'Bm'], ['xx0212', 'D7'], ['x02010', 'Am7'],
    ['x32000', 'Cmaj7'], ['xx0233', 'Dsus4'], ['x32030', 'Cadd9'], ['022xxx', 'E5'], ['032010', 'C/E'], ['x3434x', 'Cm7b5']]) {
    assert.equal(nomes('violao', casas)[0], nome, casas);
  }
  assert.deepEqual(nomes('violao', 'x02010').slice(0, 2), ['Am7', 'C6/A'], 'o mesmo conjunto de notas tem dois nomes');
  assert.deepEqual(nomes('violao', 'xxxxx0'), [], 'uma nota só não é acorde');
  assert.equal(identificar(predefinicao('violao'), lerCasas('x32310'))[0].exato, false, 'C7 sem a quinta é reconhecido e marcado');
  assert.equal(nomes('violao', 'x32310')[0], 'C7');
  assert.ok(nomes('violao', 'xx0101').every((n) => /dim7/.test(n)), 'o diminuto com sétima tem quatro nomes, um por nota');
});

test('outros instrumentos, cordas duplas e capotraste', () => {
  assert.equal(nomes('ukulele', '0003')[0], 'C');
  assert.equal(nomes('ukulele', '2010')[0], 'F/C', 'no ukulele reentrante a nota mais grave do F é o dó');
  assert.equal(nomes('cavaquinho', '0000')[0], 'G/D');
  assert.equal(nomes('bandolim', '0023')[0], 'G');
  assert.equal(nomes('viola-cebolao-mi', '00000')[0], 'E/B');
  assert.equal(nomes('violao', 'x32010', { capo: 2 })[0], 'D');
});

test('o gabarito inteiro é reconhecido pelo nome', () => {
  const g = fixture('gabarito_digitacoes.json');
  for (const instrumento of ['violao', 'ukulele', 'cavaquinho', 'bandolim']) {
    for (const [cifra, formas] of Object.entries(g[instrumento])) {
      const alvo = interpretarCifra(cifra);
      for (const forma of formas) {
        const achados = identificar(predefinicao(instrumento), lerCasas(forma), { max: 12 });
        const soando = new Set(notasDaDigitacao(predefinicao(instrumento), lerCasas(forma)).map((x) => x.midi % 12));
        // forma sem a tônica (ex.: D7 do ukulele, 2020) não é reconhecida pelo nome: quem soa é outro acorde
        if (!soando.has(alvo.tonica.pc)) continue;
        assert.ok(achados.some((x) => x.acorde.pcs.join(',') === alvo.pcs.join(',') && x.acorde.tonica.pc === alvo.tonica.pc), `${instrumento} ${cifra} ${forma}: ${achados.map((x) => nomeDoAcorde(x.acorde, { ascii: true }))}`);
      }
    }
  }
});

test('ida e volta com o gerador: a primeira posição de cada qualidade é reconhecida', () => {
  let n = 0;
  for (const af of PREDEFINICOES.filter((p) => ['violao', 'ukulele', 'bandolim', 'violao7'].includes(p.id))) {
    for (const q of QUALIDADES) {
      const acorde = interpretarCifra(`D${q}`);
      const p = gerarPosicoes(af, acorde).posicoes[0];
      const achados = identificar(af, p.casas, { max: 30 });
      const soando = new Set(p.notas.flat().filter(Boolean).map((x) => x.pc));
      if (soando.size === acorde.pcs.length) assert.ok(achados.length > 0, `${af.id} D${q}`);
      for (const x of achados) assert.ok([...soando].every((pc) => x.acorde.pcs.includes(pc)), `${af.id} D${q}: nome com nota que não soa`);
      if (soando.size === acorde.pcs.length) assert.ok(achados.some((x) => x.acorde.pcs.join() === acorde.pcs.join()), `${af.id} D${q}: ${achados.map((x) => nomeDoAcorde(x.acorde, { ascii: true }))}`);
      n++;
    }
  }
  assert.equal(n, 4 * QUALIDADES.length);
});
