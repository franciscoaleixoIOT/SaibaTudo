// Interpretador de cifras: escrita brasileira e internacional, erros com código, e a volta (estrutura → nome → mesmas notas).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ErroCifra, QUALIDADES, acordeDe, interpretarCifra, nomeDoAcorde } from '../src/acordes/js/nucleo/cifra.js';
import { criarNota } from '../src/acordes/js/nucleo/notas.js';
import { fixture } from './apoio.mjs';

const pcs = (c, o) => interpretarCifra(c, o).pcs.join(' ');
const graus = (c) => interpretarCifra(c).tons.map((t) => t.rotulo).join(' ');
const erro = (c, o) => { try { interpretarCifra(c, o); } catch (e) { if (e instanceof ErroCifra) return e; throw e; } return null; };

test('tríades, sextas, sétimas, nonas, 11 e 13: graus de cada acorde', () => {
  for (const [cifra, esperado] of [
    ['C', '1 3 5'], ['Cm', '1 b3 5'], ['C5', '1 5'], ['Cdim', '1 b3 b5'], ['C°', '1 b3 b5'], ['Caug', '1 3 #5'], ['C+', '1 3 #5'],
    ['Csus2', '1 2 5'], ['Csus4', '1 4 5'], ['Csus', '1 4 5'], ['C4', '1 4 5'], ['C6', '1 3 5 6'], ['Cm6', '1 b3 5 6'], ['C6/9', '1 3 5 6 9'], ['C69', '1 3 5 6 9'],
    ['C7', '1 3 5 b7'], ['Cmaj7', '1 3 5 7'], ['C7M', '1 3 5 7'], ['CM7', '1 3 5 7'], ['CΔ', '1 3 5 7'], ['Cm7', '1 b3 5 b7'], ['Cm(maj7)', '1 b3 5 7'], ['Cm7M', '1 b3 5 7'],
    ['C°7', '1 b3 b5 bb7'], ['Cdim7', '1 b3 b5 bb7'], ['Cø', '1 b3 b5 b7'], ['Cm7b5', '1 b3 b5 b7'], ['Cm7(b5)', '1 b3 b5 b7'], ['Cm7(5-)', '1 b3 b5 b7'],
    ['C9', '1 3 5 b7 9'], ['Cm9', '1 b3 5 b7 9'], ['Cmaj9', '1 3 5 7 9'], ['C7M(9)', '1 3 5 7 9'], ['C11', '1 3 5 b7 9 11'], ['C13', '1 3 5 b7 9 13'],
    ['Cadd9', '1 3 5 9'], ['C(9)', '1 3 5 9'], ['Cm(add9)', '1 b3 5 9'], ['C7(9)', '1 3 5 b7 9'], ['C7/9', '1 3 5 b7 9'], ['C7sus4', '1 4 5 b7'], ['C7(4)', '1 4 5 b7'], ['C4/7', '1 4 5 b7'],
    ['C7(b9)', '1 3 5 b7 b9'], ['C7(#9)', '1 3 5 b7 #9'], ['C7(9-)', '1 3 5 b7 b9'], ['C7(9+)', '1 3 5 b7 #9'], ['C7(#11)', '1 3 5 b7 #11'], ['C7(b13)', '1 3 5 b7 b13'], ['C7(13-)', '1 3 5 b7 b13'],
    ['C7b5', '1 3 b5 b7'], ['C7#5', '1 3 #5 b7'], ['C7(5+)', '1 3 #5 b7'], ['C+7', '1 3 #5 b7'], ['C7(b9,#11)', '1 3 5 b7 b9 #11'], ['C7(b5,#5)', '1 3 b5 #5 b7'],
    ['C-7', '1 b3 5 b7'], ['C-9', '1 b3 5 b7 9'], ['Cmin7', '1 b3 5 b7'], ['Cmaj', '1 3 5'], ['Comit3', '1 5'], ['Cno5', '1 3'], ['C5+', '1 3 #5'], ['C5-', '1 3 b5'], ['C-5', '1 3 b5']
  ]) assert.equal(graus(cifra), esperado, cifra);
});

test('tônicas: letras, acidentes, sílabas, minúsculas; a grafia das notas segue o grau', () => {
  assert.equal(pcs('F#m7'), '1 4 6 9');
  assert.equal(pcs('Bb'), '2 5 10');
  assert.equal(pcs('Sib'), '2 5 10');
  assert.equal(pcs('Solm7'), pcs('Gm7'));
  assert.equal(pcs('Lam'), pcs('Am'));
  assert.equal(pcs('Dó'), pcs('C'));
  assert.equal(pcs('Fa'), pcs('F'), 'Fa é fá');
  assert.equal(pcs('Fadd9'), '0 5 7 9', 'F + add9, apesar do prefixo "Fa"');
  assert.equal(pcs('Faug'), '1 5 9');
  assert.equal(pcs('am7'), pcs('Am7'));
  assert.equal(pcs('bb'), pcs('Bb'));
  assert.equal(pcs('H7'), pcs('B7'), 'H vale sempre como si natural');
  const nomes = (c) => interpretarCifra(c).tons.map((t) => 'CDEFGAB'[t.nota.letra] + (t.nota.acidente < 0 ? 'b'.repeat(-t.nota.acidente) : '#'.repeat(t.nota.acidente))).join(' ');
  assert.equal(nomes('Cm7'), 'C Eb G Bb');
  assert.equal(nomes('F#'), 'F# A# C#');
  assert.equal(nomes('Dbmaj7'), 'Db F Ab C');
  assert.equal(nomes('C°7'), 'C Eb Gb Bbb');
  assert.equal(nomes('E7(#9)'), 'E G# B D F##');
});

test('notação alemã: B = si bemol, H = si; Es e As; Esus4 continua sendo E', () => {
  const de = { alema: true };
  assert.equal(pcs('B', de), pcs('Bb'));
  assert.equal(pcs('H', de), pcs('B'));
  assert.equal(pcs('Hm7', de), pcs('Bm7'));
  assert.equal(pcs('Es', de), pcs('Eb'));
  assert.equal(pcs('As7', de), pcs('Ab7'));
  assert.equal(pcs('Esus4', de), pcs('Esus4'));
  assert.equal(pcs('Asus4', de), pcs('Asus4'));
  assert.equal(pcs('C/B', de), pcs('C'));
  assert.equal(interpretarCifra('C/B', de).baixo.pc, 10);
  assert.equal(interpretarCifra('C/H', de).baixo.pc, 11);
  assert.equal(nomeDoAcorde(interpretarCifra('Bb7'), { alema: true }), 'B7');
  assert.equal(nomeDoAcorde(interpretarCifra('Bm'), { alema: true }), 'Hm');
});

test('baixo: C/E é baixo; C6/9 e C7/9 são extensões; baixo fora do acorde entra só como baixo', () => {
  const ce = interpretarCifra('C/E');
  assert.equal(ce.baixo.pc, 4);
  assert.equal(ce.pcs.join(' '), '0 4 7');
  assert.equal(interpretarCifra('C6/9').baixo, null);
  assert.equal(interpretarCifra('C7/9/E').baixo.pc, 4);
  assert.equal(interpretarCifra('F#m7/C#').baixo.pc, 1);
  assert.equal(interpretarCifra('C/Mi').baixo.pc, 4);
  const cd = interpretarCifra('C/D');
  assert.equal(cd.pcs.join(' '), '0 4 7', 'o baixo fora do acorde não entra nas notas do acorde');
  assert.deepEqual(cd.tons.filter((t) => t.papel === 'baixo').map((t) => t.pc), [2]);
});

test('ambiguidade é recusada com sugestão: C7+ e C2', () => {
  const a = erro('C7+');
  assert.equal(a.codigo, 'ambigua');
  assert.deepEqual(a.dados.sugestoes, ['C7M', 'C7(#5)']);
  assert.deepEqual(erro('Sol2').dados.sugestoes, ['Solsus2', 'Soladd9']);
  assert.equal(pcs('C7+5'), pcs('C7#5'), 'C7+5 não é ambígua');
  assert.equal(pcs('C7+9'), pcs('C7#9'));
});

test('erros com código: vazia, tônica, sufixo, baixo, não suportado', () => {
  assert.equal(erro('').codigo, 'vazia');
  assert.equal(erro('   ').codigo, 'vazia');
  assert.equal(erro('7').codigo, 'tonica');
  assert.equal(erro('#C').codigo, 'tonica');
  assert.equal(erro('Xm').codigo, 'tonica');
  assert.equal(erro('Cxyz').codigo, 'sufixo');
  assert.equal(erro('Cxyz').dados.trecho, 'xyz');
  assert.equal(erro('Co').codigo, 'sufixo', 'o "o" de teclado não é diminuto');
  assert.equal(erro('C/').codigo, 'baixo');
  assert.equal(erro('C/E9').codigo, 'baixo');
  assert.equal(erro('C7alt').codigo, 'naoSuportado');
  for (const c of ['C7(9', 'C7(9))', 'C7()', 'C7(hello)', 'Csus3', 'C15', 'Cadd7', 'Cno9', 'C//E', 'C/E/G', 'C9+', 'Cm5', 'C(,9)']) assert.ok(erro(c), `tinha de recusar ${c}`);
});

test('casos do revisor externo: 70 cifras com tônica, notas e baixo; inválidas recusadas', () => {
  const f = fixture('cifras_externas.json');
  assert.equal(f.validos.length, 70);
  for (const c of f.validos) {
    const a = interpretarCifra(c.cifra);
    assert.deepEqual([a.tonica.pc, a.pcs, a.baixo?.pc ?? null], [c.tonica, c.pcs, c.baixo], JSON.stringify(c.cifra));
  }
  assert.equal(f.invalidos.length, 22);
  for (const c of f.invalidos) assert.ok(erro(c), `tinha de recusar ${JSON.stringify(c)}`);
});

test('fórmulas conferidas de forma independente (31 sufixos, semitons a partir da tônica)', () => {
  const tabela = { '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], dim: [0, 3, 6], aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], '6/9': [0, 2, 4, 7, 9],
    7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 'm(maj7)': [0, 3, 7, 11], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], '7sus4': [0, 5, 7, 10], '7#5': [0, 4, 8, 10],
    '7b5': [0, 4, 6, 10], 9: [0, 2, 4, 7, 10], m9: [0, 2, 3, 7, 10], maj9: [0, 2, 4, 7, 11], add9: [0, 2, 4, 7], 11: [0, 2, 4, 5, 7, 10], m11: [0, 2, 3, 5, 7, 10], 13: [0, 2, 4, 7, 9, 10],
    '7b9': [0, 1, 4, 7, 10], '7#9': [0, 3, 4, 7, 10], '7#11': [0, 4, 6, 7, 10], '7b13': [0, 4, 7, 8, 10], 'maj7#11': [0, 4, 6, 7, 11] };
  for (const [sufixo, sts] of Object.entries(tabela)) assert.deepEqual(interpretarCifra(`C${sufixo}`).pcs, sts, `C${sufixo}`);
  // transposição: as mesmas fórmulas em todas as tônicas
  for (let t = 0; t < 12; t++) {
    const nota = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'][t];
    assert.deepEqual(interpretarCifra(`${nota}m7`).pcs, [0, 3, 7, 10].map((s) => (s + t) % 12).sort((a, b) => a - b), `${nota}m7`);
  }
});

test('ida e volta: o nome escrito nas duas escritas é lido de volta com as mesmas notas', () => {
  const entradas = [...QUALIDADES.map((q) => `C${q}`), 'Eb7(b9,#11)', 'F#m7b5/A', 'Bbmaj7(#5)', 'G13', 'Am(maj9)', 'D7(b5,#5)', 'E5', 'C(no5)', 'Ab6/9', 'Dm11', 'C7M(9)/E', 'B°7', 'Gsus2sus4'];
  for (const entrada of entradas) {
    const a = interpretarCifra(entrada);
    for (const escrita of ['internacional', 'brasileira']) {
      for (const ascii of [true, false]) {
        const nome = nomeDoAcorde(a, { escrita, ascii });
        const b = interpretarCifra(nome);
        assert.deepEqual([b.pcs, b.baixo?.pc ?? null], [a.pcs, a.baixo?.pc ?? null], `${entrada} → ${nome} (${escrita})`);
      }
    }
  }
  assert.equal(nomeDoAcorde(interpretarCifra('C7M')), 'Cmaj7');
  assert.equal(nomeDoAcorde(interpretarCifra('Cmaj7'), { escrita: 'brasileira' }), 'C7M');
  assert.equal(nomeDoAcorde(interpretarCifra('Cm7(b5)')), 'Cm7♭5');
  assert.equal(nomeDoAcorde(interpretarCifra('Cm7b5'), { escrita: 'brasileira' }), 'Cm7(♭5)');
  assert.equal(nomeDoAcorde(interpretarCifra('Sibm7/Fa')), 'B♭m7/F');
  assert.equal(nomeDoAcorde(interpretarCifra('C(9)')), 'Cadd9');
  assert.equal(nomeDoAcorde(interpretarCifra('Cadd9'), { escrita: 'brasileira' }), 'C(9)');
  assert.equal(nomeDoAcorde(interpretarCifra('C9'), { escrita: 'brasileira' }), 'C7(9)');
  assert.equal(nomeDoAcorde(interpretarCifra('Cdim'), { escrita: 'brasileira' }), 'C°');
});

test('importância das notas: a quinta justa e a nona implícita são opcionais em acordes de 4 notas ou mais', () => {
  const op = (c) => interpretarCifra(c).tons.filter((t) => t.opcional).map((t) => t.rotulo).join(' ');
  assert.equal(op('C'), '');
  assert.equal(op('C7'), '5');
  assert.equal(op('C13'), '5 9');
  assert.equal(op('C9'), '5', 'a nona escrita na cifra é exigida');
  assert.equal(op('Cm7b5'), '', 'quinta alterada é exigida');
  assert.equal(op('C11'), '3 5 9', 'no 11 dominante a terça é opcional');
  const ordem = (c) => interpretarCifra(c).tons.slice().sort((a, b) => a.prioridade - b.prioridade).map((t) => t.rotulo).join(' ');
  assert.equal(ordem('C7'), '3 b7 1 5', 'terça e sétima antes da tônica; a quinta sai primeiro');
  assert.equal(acordeDe(criarNota(0, 0), 'm7').pcs.join(' '), '0 3 7 10');
});
