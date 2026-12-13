// Banco de acordes do usuário: salvar, nomear, ordenar, apagar, exportar e importar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMATO, adicionar, apagar, bancoVazio, exportar, importar, mover, porAfinacao, renomear, sanearBanco, sanearItem } from '../src/acordes/js/nucleo/banco.js';

let seq = 0;
const ctx = { gerarId: () => `id-${String(++seq).padStart(4, '0')}`, agora: '2026-12-13T12:00:00.000Z' };
const VIOLAO = 'E2 A2 D3 G3 B3 E4';
const item = (cifra, casas, afinacao = VIOLAO, extra = {}) => ({ nome: cifra, cifra, afinacao, afinacaoId: afinacao === VIOLAO ? 'violao' : null, escalaMm: 650, capo: 0, casas, ...extra });

test('adicionar, sem duplicar a mesma digitação', () => {
  let b = bancoVazio();
  const r1 = adicionar(b, item('C', [-1, 3, 2, 0, 1, 0]), ctx);
  b = r1.banco;
  assert.equal(r1.repetido, false);
  assert.equal(b.itens.length, 1);
  assert.match(r1.item.id, /^id-/);
  assert.equal(r1.item.criadoEm, ctx.agora);
  const r2 = adicionar(b, item('Dó maior', [-1, 3, 2, 0, 1, 0]), ctx);
  assert.equal(r2.repetido, true);
  assert.equal(r2.banco.itens.length, 1);
  const r3 = adicionar(b, item('C', [-1, 3, 2, 0, 1, 0], VIOLAO, { capo: 2 }), ctx);
  assert.equal(r3.repetido, false, 'com capotraste é outra digitação');
});

test('renomear, mover dentro da afinação e apagar', () => {
  let b = bancoVazio();
  for (const [c, casas, af] of [['C', [-1, 3, 2, 0, 1, 0]], ['C', [0, 0, 0, 3], 'G4 C4 E4 A4'], ['G', [3, 2, 0, 0, 0, 3]], ['Am', [-1, 0, 2, 2, 1, 0]]]) b = adicionar(b, item(c, casas, af), ctx).banco;
  const [c, uk, g, am] = b.itens.map((x) => x.id);
  b = renomear(b, c, '  Dó do refrão  ');
  assert.equal(b.itens[0].nome, 'Dó do refrão');
  assert.equal(renomear(b, c, '').itens[0].nome, 'C', 'nome vazio volta à cifra');
  assert.deepEqual(porAfinacao(b).map((gr) => [gr.afinacao, gr.itens.map((x) => x.cifra)]), [[VIOLAO, ['C', 'G', 'Am']], ['G4 C4 E4 A4', ['C']]]);
  b = mover(b, am, -1);
  assert.deepEqual(porAfinacao(b)[0].itens.map((x) => x.cifra), ['C', 'Am', 'G']);
  b = mover(b, c, +1);
  assert.deepEqual(porAfinacao(b)[0].itens.map((x) => x.cifra), ['Am', 'C', 'G'], 'pula o item de outra afinação');
  assert.equal(mover(b, uk, -1), b, 'único da afinação: não se move');
  assert.equal(mover(b, 'nao-existe', 1), b);
  b = apagar(b, g);
  assert.deepEqual(b.itens.map((x) => x.cifra).sort(), ['Am', 'C', 'C']);
});

test('exportar e importar: ida e volta, sem duplicar, descartando o que é inválido', () => {
  let b = bancoVazio();
  b = adicionar(b, item('C', [-1, 3, 2, 0, 1, 0]), ctx).banco;
  b = adicionar(b, item('F', [1, 3, 3, 2, 1, 1]), ctx).banco;
  const json = exportar(b, '2026-12-13T13:00:00.000Z');
  const dados = JSON.parse(json);
  assert.deepEqual([dados.formato, dados.versao, dados.itens.length, dados.exportadoEm], [FORMATO, 1, 2, '2026-12-13T13:00:00.000Z']);
  const novo = importar(bancoVazio(), json, ctx);
  assert.deepEqual([novo.novos, novo.repetidos, novo.invalidos], [2, 0, 0]);
  assert.deepEqual(novo.banco.itens.map((x) => [x.cifra, x.casas]), b.itens.map((x) => [x.cifra, x.casas]));
  const denovo = importar(novo.banco, json, ctx);
  assert.deepEqual([denovo.novos, denovo.repetidos], [0, 2]);
  const sujo = JSON.stringify({ formato: FORMATO, versao: 1, itens: [item('G', [3, 2, 0, 0, 0, 3]), { cifra: 'X', casas: [1, 2] }, { afinacao: VIOLAO, casas: [0, 0, 0, 0, 0, 99] }, null, item('<b>', [0, 0, 0, 0, 0, 0], VIOLAO, { nome: 'a\u0000b', id: '../../x' })] });
  const r = importar(novo.banco, sujo, ctx);
  assert.deepEqual([r.novos, r.invalidos], [2, 3]);
  assert.equal(r.banco.itens.at(-1).nome, 'a b', 'caracteres de controle saem do nome');
  assert.match(r.banco.itens.at(-1).id, /^id-/, 'id inválido é trocado');
  assert.throws(() => importar(b, 'isto não é json', ctx), /banco:json/);
  assert.throws(() => importar(b, '{"formato":"outro","itens":[]}', ctx), /banco:formato/);
});

test('saneamento do que vem do armazenamento', () => {
  assert.deepEqual(sanearBanco(null), bancoVazio());
  assert.deepEqual(sanearBanco({ formato: 'x', itens: [] }), bancoVazio());
  const b = sanearBanco({ formato: FORMATO, versao: 1, itens: [{ ...item('C', [-1, 3, 2, 0, 1, 0]), id: 'abcd' }, { ...item('C', [0]), id: 'efgh' }, { ...item('G', [3, 2, 0, 0, 0, 3]), id: 'abcd' }] });
  assert.equal(b.itens.length, 1, 'casas que não batem com a afinação e id repetido saem');
  assert.equal(sanearItem({ ...item('C', [-1, 3, 2, 0, 1, 0]), afinacao: 'E2 A2; DROP TABLE' }), null);
  assert.equal(sanearItem(item('C', [0, 0, 0, 0], 'G3G3 D4D4 A4A4 E5E5')).afinacao, 'G3G3 D4D4 A4A4 E5E5', 'cordas duplas');
  assert.equal(sanearItem(item('C', [-1, 3, 2, 0, 1, 0], VIOLAO, { capo: -3, escalaMm: 5 })).capo, 0);
});
