// Interpretador de afinações e predefinições.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ErroAfinacao, INSTRUMENTOS, PREDEFINICOES, ehReentrante, interpretarAfinacao, predefinicao, textoDaAfinacao } from '../src/acordes/js/nucleo/afinacao.js';

const midis = (a) => a.ordens.map((o) => o.notas.map((n) => n.midi));
const codigo = (f) => { try { f(); } catch (e) { return e instanceof ErroAfinacao ? e.codigo : `outro:${e.message}`; } return null; };

test('com oitavas: qualquer número de cordas, com espaço, vírgula ou hífen', () => {
  assert.deepEqual(midis(interpretarAfinacao('E2 A2 D3 G3 B3 E4')).flat(), [40, 45, 50, 55, 59, 64]);
  assert.deepEqual(midis(interpretarAfinacao('E2, A2, D3, G3, B3, E4')).flat(), [40, 45, 50, 55, 59, 64]);
  assert.deepEqual(midis(interpretarAfinacao('E2-A2-D3-G3-B3-E4')).flat(), [40, 45, 50, 55, 59, 64]);
  assert.deepEqual(midis(interpretarAfinacao('E2A2D3G3B3E4')).flat(), [40, 45, 50, 55, 59, 64], 'bloco único: cada nota é uma corda');
  assert.equal(interpretarAfinacao('C2 G2 C3 G3 C4 E4 G4 C5 E5 G5 C6 E6').ordens.length, 12);
  assert.equal(interpretarAfinacao('D3 A3 D4').ordens.length, 3);
  assert.deepEqual(midis(interpretarAfinacao('Eb2 Ab2 Db3 Gb3 Bb3 Eb4')).flat(), [39, 44, 49, 54, 58, 63]);
  assert.deepEqual(midis(interpretarAfinacao('E♭2 A♭2 D♭3 G♭3 B♭3 E♭4')).flat(), [39, 44, 49, 54, 58, 63]);
});

test('sem oitava: reconhece as predefinições (violão, cavaquinho, ukulele reentrante, baixo)', () => {
  const v = interpretarAfinacao('EADGBE');
  assert.equal(v.id, 'violao');
  assert.equal(v.presumida, false);
  assert.deepEqual(midis(v).flat(), [40, 45, 50, 55, 59, 64]);
  assert.equal(interpretarAfinacao('eadgbe').id, 'violao', 'em bloco todo minúsculo, o b é a nota si');
  const c = interpretarAfinacao('DGBD');
  assert.deepEqual([c.id, c.escalaMm, midis(c).flat()], ['cavaquinho', 340, [62, 67, 71, 74]]);
  const u = interpretarAfinacao('sol dó mi lá');
  assert.deepEqual([u.id, midis(u).flat()], ['ukulele', [67, 60, 64, 69]]);
  assert.equal(interpretarAfinacao('gCEA').id, 'ukulele');
  assert.equal(interpretarAfinacao('G C E A').id, 'ukulele');
  assert.equal(interpretarAfinacao('DADGAD').id, 'violao-dadgad');
  assert.equal(interpretarAfinacao('D G B E').id, 'ukulele-baritono', 'sem oitava, DGBE serve a dois instrumentos: vale o primeiro da tabela (a interface mostra qual)');
  assert.equal(interpretarAfinacao('D4 G4 B4 E5').id, 'cavaquinho-dgbe');
  assert.equal(interpretarAfinacao('E A D G').id, 'baixo4');
});

test('sem oitava e desconhecida: oitavas presumidas em ordem crescente, com aviso', () => {
  const a = interpretarAfinacao('C G D A');
  assert.equal(a.id, 'banjo-tenor', 'C3 G3 D4 A4 é o banjo tenor');
  const b = interpretarAfinacao('F A C F A C');
  assert.equal(b.presumida, true);
  assert.equal(b.id, null);
  assert.deepEqual(midis(b).flat(), [41, 45, 48, 53, 57, 60]);
  const g = interpretarAfinacao('GDAE');
  assert.deepEqual(midis(g).flat(), [55, 62, 69, 76], 'cordas simples: não é o bandolim de cordas duplas');
  assert.equal(g.presumida, true);
  assert.deepEqual(midis(interpretarAfinacao('D A A')).flat(), [50, 57, 57], 'nota repetida fica em uníssono');
});

test('ordens (cordas duplas): com mais de um bloco, cada bloco é uma ordem', () => {
  const b = interpretarAfinacao('G3G3 D4D4 A4A4 E5E5');
  assert.equal(b.id, 'bandolim');
  assert.deepEqual(midis(b), [[55, 55], [62, 62], [69, 69], [76, 76]]);
  assert.deepEqual(midis(interpretarAfinacao('GG DD AA EE')), [[55, 55], [62, 62], [69, 69], [76, 76]]);
  assert.deepEqual(midis(interpretarAfinacao('sol sol, ré ré')), [[55], [55], [62], [62]].slice(0, 4), 'sílabas separadas são cordas simples');
  const v = interpretarAfinacao('B3B2 E4E3 G#4G#3 B3B3 E4E4');
  assert.equal(v.id, 'viola-cebolao-mi');
  assert.equal(v.ordens.length, 5);
  assert.equal(codigo(() => interpretarAfinacao('EADG BE')), 'ordem', 'bloco com 4 notas não é uma ordem');
});

test('erros têm código para a mensagem da interface', () => {
  assert.equal(codigo(() => interpretarAfinacao('')), 'vazia');
  assert.equal(codigo(() => interpretarAfinacao('E2 A2 X3')), 'nota');
  assert.equal(codigo(() => interpretarAfinacao('E2 A D3')), 'oitavas');
  assert.equal(codigo(() => interpretarAfinacao('C0 C0 C0 C0 C0 C0 C0 C0 C0 C0 C0 C0 C0 C0 C0 C0 C0 C0 C0')), 'limite');
});

test('notação alemã na afinação: H é si, B é si bemol', () => {
  assert.deepEqual(midis(interpretarAfinacao('E2 A2 D3 G3 H3 E4', { alema: true })).flat(), [40, 45, 50, 55, 59, 64]);
  assert.deepEqual(midis(interpretarAfinacao('E2 A2 D3 G3 B3 E4', { alema: true })).flat(), [40, 45, 50, 55, 58, 64]);
  assert.equal(interpretarAfinacao('EADGHE', { alema: true }).id, 'violao');
});

test('predefinições: todas as pedidas, com escala, e o texto canônico volta à mesma afinação', () => {
  const ids = PREDEFINICOES.map((p) => p.id);
  for (const id of ['violao', 'violao7', 'baixo4', 'baixo5', 'ukulele', 'ukulele-tenor', 'ukulele-baritono', 'cavaquinho', 'cavaquinho-dgbe', 'bandolim', 'viola-cebolao-re',
    'viola-cebolao-mi', 'viola-rio-abaixo', 'banjo5', 'violao-drop-d', 'violao-dadgad', 'violao-sol-aberto', 'violao-re-aberto']) assert.ok(ids.includes(id), id);
  assert.equal(new Set(ids).size, ids.length);
  for (const p of PREDEFINICOES) {
    assert.ok(p.escalaMm >= 300 && p.escalaMm <= 900, p.id);
    assert.ok(INSTRUMENTOS.includes(p.instrumento));
    const volta = interpretarAfinacao(textoDaAfinacao(p), { escalaMm: p.escalaMm });
    assert.deepEqual(midis(volta), midis(p), p.id);
    assert.equal(textoDaAfinacao(volta), textoDaAfinacao(p));
  }
  assert.equal(textoDaAfinacao(predefinicao('violao')), 'E2 A2 D3 G3 B3 E4');
  assert.equal(textoDaAfinacao(predefinicao('bandolim')), 'G3G3 D4D4 A4A4 E5E5');
});

test('reentrante: ukulele com sol agudo e banjo de 5 sim; violão, cavaquinho e ukulele com sol grave não', () => {
  assert.equal(ehReentrante(predefinicao('ukulele')), true);
  assert.equal(ehReentrante(predefinicao('banjo5')), true);
  assert.equal(ehReentrante(predefinicao('violao')), false);
  assert.equal(ehReentrante(predefinicao('cavaquinho')), false);
  assert.equal(ehReentrante(predefinicao('ukulele-sol-grave')), false);
  assert.equal(predefinicao('banjo5').ordens[0].soSolta, true, 'a corda curta do banjo só toca solta');
  assert.equal(interpretarAfinacao('G4 D3 G3 B3 D4').ordens[0].soSolta, true);
});
