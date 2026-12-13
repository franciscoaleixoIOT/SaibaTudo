// Leitor de música (letra com cifra colada): linhas de acordes x letra, palavras que parecem cifra, ChordPro, tablatura, seções,
// transposição e alinhamento. As letras destes testes foram inventadas no projeto: nenhuma é de música que exista.
import test from 'node:test';
import assert from 'node:assert/strict';
import { predefinicao } from '../src/acordes/js/nucleo/afinacao.js';
import { ErroCifra, interpretarCifra, nomeDoAcorde, transporAcorde } from '../src/acordes/js/nucleo/cifra.js';
import { LIMITE_TEXTO, analisarMusica, grafiaDaTransposicao, lerAcordeDeMusica, normalizarTom, reescreverPartes, textoDaMusica, transporMusica } from '../src/acordes/js/nucleo/musica.js';
import { gerarPosicoes } from '../src/acordes/js/nucleo/posicoes.js';

const tipos = (a) => a.linhas.map((l) => l.tipo);
const cifras = (linha) => linha.partes.filter((p) => p.tipo === 'acorde').map((p) => p.texto);
const escritos = (a) => a.acordes.map((x) => x.escrito);
/** Coluna em que cada acorde começa na linha. */
const colunas = (partes) => { let c = 0; const saida = []; for (const p of partes) { if (p.tipo === 'acorde') saida.push(c); c += p.texto.length; } return saida; };

const CANCAO = [
  '[Intro] C7M  F#m7(b5)  D/F#  A7(9)',
  '',
  '[Primeira Parte]',
  'C            G/B',
  'A janela do trem abriu',
  'Am           Em',
  'E o vento levou meu boné',
  '        F          G7',
  'Em cada esquina um farol',
  '',
  '[Refrão]',
  'F  G  C  (2x)',
  'Do fundo do quintal eu vi',
  'e|---0---2---3---|',
  'B|---1h3---------|'
].join('\n');

test('acordes em cima, letra embaixo: cada linha no seu tipo, com as colunas preservadas', () => {
  const a = analisarMusica(CANCAO);
  assert.deepEqual(tipos(a), ['acordes', 'vazia', 'secao', 'acordes', 'letra', 'acordes', 'letra', 'acordes', 'letra', 'vazia', 'secao', 'acordes', 'letra', 'tab', 'tab']);
  assert.equal(textoDaMusica(a), CANCAO, 'sem transposição, o texto volta igual');
  assert.deepEqual(cifras(a.linhas[0]), ['C7M', 'F#m7(b5)', 'D/F#', 'A7(9)']);
  assert.deepEqual(a.linhas[0].partes[0], { tipo: 'rotulo', texto: '[Intro] ' });
  assert.deepEqual(colunas(a.linhas[3].partes), [0, 13]);
  assert.deepEqual(colunas(a.linhas[7].partes), [8, 19]);
  assert.deepEqual(cifras(a.linhas[11]), ['F', 'G', 'C'], '(2x) é marca de repetição, não acorde nem letra');
  assert.equal(a.linhas[2].texto, '[Primeira Parte]');
  assert.equal(a.linhas[13].texto, 'e|---0---2---3---|', 'tablatura fica como veio');
  assert.equal(a.truncado, false);
});

test('acordes únicos na ordem em que aparecem, com a contagem; escritas diferentes do mesmo acorde contam uma vez', () => {
  const a = analisarMusica(CANCAO);
  assert.deepEqual(escritos(a), ['C7M', 'F#m7(b5)', 'D/F#', 'A7(9)', 'C', 'G/B', 'Am', 'Em', 'F', 'G7', 'G']);
  assert.equal(a.acordes.find((x) => x.escrito === 'C').vezes, 2);
  assert.ok(a.acordes.every((x) => x.acorde && x.erro === null));
  for (const l of a.linhas.filter((x) => x.tipo === 'acordes')) for (const p of l.partes) if (p.tipo === 'acorde') assert.equal(a.acordes[p.indice].acorde.pcs.join(), interpretarCifra(p.texto).pcs.join());
  const b = analisarMusica('C7M   Cmaj7   Bb7M  Bbmaj7\nUm verso qualquer aqui');
  assert.deepEqual(escritos(b), ['C7M', 'Bb7M']);
  assert.deepEqual(b.acordes.map((x) => x.vezes), [2, 2]);
});

test('escritas aceitas: brasileira, internacional, baixo, tensões entre parênteses, sinais tipográficos', () => {
  const linha = 'C7M F#m7(b5) D/F# A7(9) Bb7M C° Cdim7 Cmaj7 E7(#9) G6/9 Dsus4 Eb Am7/G F♯m B♭ C#m7(11) G/B Asus2 D7(b9) Fm6 E5';
  const a = analisarMusica(`${linha}\nUma linha de letra inventada`);
  assert.equal(a.linhas[0].tipo, 'acordes');
  assert.equal(cifras(a.linhas[0]).length, linha.split(' ').length);
  assert.ok(a.acordes.every((x) => x.acorde), escritos(a).filter((_, i) => !a.acordes[i].acorde).join(' '));
});

test('palavras que parecem cifra ficam na letra (A, E, Em, Am, Do, Sol, La, Si, Sim)', () => {
  for (const letra of ['A janela do trem abriu', 'E o vento levou meu boné', 'Em cada esquina um farol', 'Am I the only kite up here', 'Do fundo do quintal eu vi', 'Sol de inverno no portão',
    'La la la, canta o bule', 'Si tu veux, on y va', 'Sim', 'Sol La Si', 'Mi casa es de papel', 'A E I O U', 'Dom de consertar relógios', 'G de gato, B de bola', 'a e', 'do re mi',
    'Eu vi um C enorme no muro', 'Ebb and flow of paper boats', 'Add more salt', 'Bem depois do meio-dia', 'Fa la la la', 'C G fica para depois, amigo meu']) {
    assert.deepEqual(tipos(analisarMusica(letra)), ['letra'], letra);
    assert.equal(analisarMusica(letra).acordes.length, 0, letra);
  }
});

test('linha só com acordes que também são palavra: em letras vale; em sílabas, só com espaçamento ou se a música usa sílabas', () => {
  assert.deepEqual(tipos(analisarMusica('Am\nUm verso')), ['acordes', 'letra']);
  assert.deepEqual(tipos(analisarMusica('A   E\nUm verso')), ['acordes', 'letra']);
  assert.deepEqual(tipos(analisarMusica('Em Am\nUm verso')), ['acordes', 'letra']);
  assert.deepEqual(tipos(analisarMusica('Sol   La   Si\nUm verso')), ['acordes', 'letra'], 'dois espaços entre os acordes');
  assert.deepEqual(tipos(analisarMusica('Sol La\nUm verso')), ['letra', 'letra']);
  const silabas = analisarMusica('Lam      Sol7\nUm verso de papel\nSol La\nOutro verso de papel\nSim\nMais um');
  assert.deepEqual(tipos(silabas), ['acordes', 'letra', 'acordes', 'letra', 'acordes', 'letra'], 'Lam e Sol7 mostram que a música está em sílabas');
  assert.deepEqual(silabas.acordes.map((x) => nomeDoAcorde(x.acorde, { ascii: true })), ['Am', 'G7', 'G', 'A', 'Bm']);
  // minúsculas nunca são cifra numa música; no campo de cifra da tela Acordes continuam valendo
  assert.equal(lerAcordeDeMusica('am'), null);
  assert.equal(interpretarCifra('am').pcs.join(), '0,4,9');
  assert.equal(lerAcordeDeMusica('Am').classe, 'fraco');
  assert.equal(lerAcordeDeMusica('Am7').classe, 'forte');
  assert.deepEqual([lerAcordeDeMusica('Sol').classe, lerAcordeDeMusica('Sol').silaba, lerAcordeDeMusica('Sol7').classe], ['fraco', true, 'forte']);
  assert.equal(lerAcordeDeMusica('Solidão'), null);
});

test('linha de acordes com anotação: rótulo com dois-pontos, barras, repetição e poucas palavras', () => {
  const a = analisarMusica('Solo: Am G F\nIntro: C | G | Am | F |\n(C  G)  x2\nDm7 G7 C repete\nN.C.  G7\nC, G, Am.');
  assert.deepEqual(tipos(a), ['acordes', 'acordes', 'acordes', 'acordes', 'acordes', 'acordes']);
  assert.deepEqual(a.linhas.map(cifras), [['Am', 'G', 'F'], ['C', 'G', 'Am', 'F'], ['C', 'G'], ['Dm7', 'G7', 'C'], ['G7'], ['C', 'G', 'Am']]);
  assert.equal(textoDaMusica(a).split('\n')[2], '(C  G)  x2', 'o que não é acorde fica onde estava');
  assert.deepEqual(tipos(analisarMusica('Am7 toca bem devagar aqui')), ['letra'], 'um acorde e várias palavras é letra');
});

test('cifra recusada pelo leitor (C7+, C2) aparece sinalizada, com o erro, sem derrubar a linha', () => {
  const a = analisarMusica('C7+    G    C2\nUm verso de exemplo');
  assert.equal(a.linhas[0].tipo, 'acordes');
  assert.deepEqual(escritos(a), ['C7+', 'G', 'C2']);
  assert.equal(a.acordes[0].acorde, null);
  assert.ok(a.acordes[0].erro instanceof ErroCifra);
  assert.equal(a.acordes[0].erro.codigo, 'ambigua');
  assert.deepEqual(a.acordes[0].erro.dados.sugestoes, ['C7M', 'C7(#5)']);
  assert.equal(a.acordes[2].erro.codigo, 'ambigua');
  assert.equal(lerAcordeDeMusica('C7+').classe, 'recusado');
  assert.equal(lerAcordeDeMusica('Calt').classe, 'recusado');
  const tr = transporMusica(a, 2);
  assert.equal(tr.acordes[0], null);
  assert.equal(nomeDoAcorde(tr.acordes[1], { ascii: true }), 'A');
});

test('ChordPro: acordes entre colchetes viram linha de acordes sobre a letra, na coluna da sílaba', () => {
  const a = analisarMusica('{title: Canção de teste}\n{soc}\n[C]Minha [G7]casa de pa[Am]pel\n{eoc}\n[F][G]\nsem cifra nenhuma aqui\n{c: Refrão}\n[Am]');
  assert.deepEqual(tipos(a), ['secao', 'acordes', 'letra', 'acordes', 'letra', 'secao', 'acordes']);
  assert.equal(a.linhas[0].texto, 'Canção de teste');
  assert.equal(a.linhas[1].texto, 'C     G7        Am');
  assert.equal(a.linhas[2].texto, 'Minha casa de papel');
  assert.deepEqual(colunas(a.linhas[1].partes), [0, 6, 16]);
  assert.equal(a.linhas[2].texto.slice(16), 'pel', 'o Am entra em "pel"');
  assert.equal(a.linhas[3].texto, 'F G');
  assert.equal(a.linhas[5].texto, 'Refrão');
  assert.deepEqual(escritos(a), ['C', 'G7', 'Am', 'F', 'G']);
  // acordes colados: a letra ganha espaço para o nome de cima caber
  const b = analisarMusica('[Cmaj7]a[Dm7]b');
  assert.equal(b.linhas[0].texto, 'Cmaj7 Dm7');
  assert.equal(b.linhas[1].texto, 'a     b');
  // colchete que não é cifra não é ChordPro
  assert.deepEqual(tipos(analisarMusica('um verso [bis] e mais um pouco')), ['letra']);
});

test('colchete sozinho na linha: seção, a não ser que seja cifra inconfundível ou a música esteja em ChordPro', () => {
  assert.deepEqual(tipos(analisarMusica('[Refrão]\n[Solo]\n[A]\n[B]\n[Tab - Intro]')), ['secao', 'secao', 'secao', 'secao', 'secao']);
  assert.deepEqual(tipos(analisarMusica('[Am7]')), ['acordes']);
  const cp = analisarMusica('[A]\n[C]Um verso [G]qualquer');
  assert.deepEqual(tipos(cp), ['acordes', 'acordes', 'letra']);
  assert.deepEqual(escritos(cp), ['A', 'C', 'G']);
  const rotulo = analisarMusica('[Refrão] [C]Um verso [G]qualquer');
  assert.deepEqual(tipos(rotulo), ['acordes', 'letra']);
  assert.equal(rotulo.linhas[0].texto, '[Refrão] C        G');
  assert.equal(rotulo.linhas[1].texto, '         Um verso qualquer');
  assert.deepEqual(tipos(analisarMusica('[Parte 2] mais um verso sem cifra')), ['letra']);
});

test('tablatura: mantida como está, com ou sem barra; traços de separação não viram acorde', () => {
  const tab = ['e|-----0-----0---|', 'B|---1-----1-----|', 'G|-0-----0-------|', 'D|---------------|', 'A|-3-------------|', 'E|---------------|', '|--3p2--0h2--5/7--|', 'E---3---0---2---', '----------------'];
  const a = analisarMusica(tab.join('\n'));
  assert.deepEqual(tipos(a), tab.map(() => 'tab'));
  assert.deepEqual(a.linhas.map((l) => l.texto), tab);
  assert.equal(a.acordes.length, 0);
  assert.deepEqual(tipos(analisarMusica('C - G - Am - F - C - G\nUm verso')), ['acordes', 'letra'], 'acordes separados por traço não são tablatura');
});

test('entrada suja: CRLF, tabulação, espaço duro, linhas vazias nas pontas, texto vazio e texto grande demais', () => {
  const a = analisarMusica('\r\n\r\nC\tG\r\nUm verso  \r\n\r\n');
  assert.deepEqual(tipos(a), ['acordes', 'letra']);
  assert.equal(a.linhas[0].texto, 'C       G', 'a tabulação vira espaços até a coluna 8');
  assert.equal(a.linhas[1].texto, 'Um verso');
  for (const vazio of ['', '   \n \n', null, undefined]) assert.deepEqual(analisarMusica(vazio), { linhas: [], acordes: [], truncado: false });
  const grande = analisarMusica('Am  G\nmais um verso de teste\n'.repeat(4000));
  assert.equal(grande.truncado, true);
  assert.ok(textoDaMusica(grande).length <= LIMITE_TEXTO);
  assert.deepEqual(escritos(grande), ['Am', 'G']);
  assert.equal(analisarMusica('x'.repeat(LIMITE_TEXTO)).truncado, false);
  // texto que não é música não derruba nem demora
  const lixo = analisarMusica('[[[]]] {{{ ((( ||| ### C#######m [C][ ]] \n'.repeat(500));
  assert.ok(Array.isArray(lixo.linhas));
});

test('notação alemã: B é si bemol e H é si, quando é a notação em uso', () => {
  const de = analisarMusica('H7   B   Es\nEin erfundener Vers', { alema: true });
  assert.deepEqual(de.acordes.map((x) => nomeDoAcorde(x.acorde, { ascii: true })), ['B7', 'Bb', 'Eb']);
  const padrao = analisarMusica('H7   B\nUm verso inventado');
  assert.deepEqual(padrao.acordes.map((x) => nomeDoAcorde(x.acorde, { ascii: true })), ['B7', 'B']);
});

test('transposição de um acorde: a estrutura fica, a tônica e o baixo andam; 0 e 12 devolvem o próprio acorde', () => {
  const nome = (c, n, g) => nomeDoAcorde(transporAcorde(interpretarCifra(c), n, g), { ascii: true });
  assert.equal(nome('C', 2), 'D');
  assert.equal(nome('Am7', 3), 'Cm7');
  assert.equal(nome('D/F#', 2), 'E/Ab');
  assert.equal(nome('D/F#', 2, 'sustenidos'), 'E/G#');
  assert.equal(nome('F#m7(b5)', -1), 'Fm7b5');
  assert.equal(nome('A7(9)', 1, 'bemois'), 'Bb9');
  assert.equal(nome('G', -1, 'sustenidos'), 'F#');
  assert.equal(nome('G', -1, 'bemois'), 'Gb');
  const c = interpretarCifra('Db7M');
  assert.equal(transporAcorde(c, 0), c);
  assert.equal(transporAcorde(c, 12), c);
  assert.equal(transporAcorde(c, -24), c);
  for (const cifra of ['C7M', 'F#m7(b5)', 'D/F#', 'A7(9)', 'Bbm6', 'E7(#9)', 'Gsus4', 'C/D']) {
    const a = interpretarCifra(cifra);
    for (let n = -11; n <= 11; n++) {
      const tr = transporAcorde(a, n);
      assert.deepEqual(tr.tons.map((x) => x.pc), a.tons.map((x) => (x.pc + n + 120) % 12), `${cifra} ${n}`);
      assert.deepEqual(tr.tons.map((x) => x.rotulo), a.tons.map((x) => x.rotulo));
      // o nome escrito é lido de volta
      assert.deepEqual(interpretarCifra(nomeDoAcorde(tr, { ascii: true })).tons.map((x) => x.pc), tr.tons.map((x) => x.pc));
      assert.deepEqual(interpretarCifra(nomeDoAcorde(tr, { escrita: 'brasileira', ascii: true })).tons.map((x) => x.pc), tr.tons.map((x) => x.pc));
    }
  }
});

test('transposição da música: sustenidos ou bemóis conforme o tom de chegada (o primeiro acorde)', () => {
  const a = analisarMusica('C     Am    F     G7    E7\nUm verso de exemplo inventado');
  const nomes = (n) => transporMusica(a, n).acordes.map((x) => nomeDoAcorde(x, { ascii: true }));
  assert.deepEqual(nomes(0), ['C', 'Am', 'F', 'G7', 'E7']);
  assert.equal(transporMusica(a, 0).acordes[0], a.acordes[0].acorde, 'sem transposição são os próprios acordes');
  assert.deepEqual(nomes(2), ['D', 'Bm', 'G', 'A7', 'F#7']);
  assert.deepEqual(nomes(4), ['E', 'C#m', 'A', 'B7', 'G#7'], 'em mi: sustenidos (G#7, não Ab7)');
  assert.deepEqual(nomes(5), ['F', 'Dm', 'Bb', 'C7', 'A7']);
  assert.deepEqual(nomes(3), ['Eb', 'Cm', 'Ab', 'Bb7', 'G7']);
  assert.deepEqual(nomes(-2), ['Bb', 'Gm', 'Eb', 'F7', 'D7']);
  assert.deepEqual(nomes(1), ['Db', 'Bbm', 'Gb', 'Ab7', 'F7'], 'em ré bemol: bemóis');
  assert.deepEqual(nomes(-1), ['B', 'G#m', 'E', 'F#7', 'D#7']);
  assert.deepEqual(nomes(12), nomes(0));
  assert.deepEqual(nomes(-10), nomes(2));
  assert.deepEqual([grafiaDaTransposicao(a, 4), grafiaDaTransposicao(a, 5), grafiaDaTransposicao(a, 0)], ['sustenidos', 'bemois', 'usual']);
  // tom menor: vale o relativo maior (mi menor = sol maior: sustenidos; ré menor = fá maior: bemóis)
  const menor = analisarMusica('Am    Dm    E7\nOutro verso inventado');
  assert.deepEqual(transporMusica(menor, 7).acordes.map((x) => nomeDoAcorde(x, { ascii: true })), ['Em', 'Am', 'B7']);
  assert.equal(transporMusica(menor, 7).grafia, 'sustenidos');
  assert.deepEqual(transporMusica(menor, 5).acordes.map((x) => nomeDoAcorde(x, { ascii: true })), ['Dm', 'Gm', 'A7']);
  assert.equal(transporMusica(menor, 5).grafia, 'bemois');
  assert.deepEqual([normalizarTom(13), normalizarTom(-12), normalizarTom(-13), normalizarTom(1.5), normalizarTom('2'), normalizarTom(11)], [1, 0, -1, 0, 0, 11]);
  assert.equal(grafiaDaTransposicao(analisarMusica('só letra aqui'), 3), 'usual');
});

test('alinhamento na transposição: cada acorde fica na sua coluna enquanto houver espaço, e nunca encosta no seguinte', () => {
  const a = analisarMusica('C        G/B      Am   F  G  C\nUm verso de exemplo inventado aqui\n[Final] C G (2x)');
  const reescrita = (n) => { const tr = transporMusica(a, n); return a.linhas.map((l) => (l.partes ? reescreverPartes(l.partes, (p) => nomeDoAcorde(tr.acordes[p.indice], { ascii: true })) : null)); };
  const original = colunas(a.linhas[0].partes);
  assert.deepEqual(original, [0, 9, 18, 23, 26, 29]);
  for (let n = -11; n <= 11; n++) {
    const linhas = reescrita(n);
    assert.deepEqual(colunas(linhas[0]), original, `transposição ${n}: ${linhas[0].map((p) => p.texto).join('')}`);
    for (const partes of [linhas[0], linhas[2]]) {
      const txt = partes.map((p) => p.texto).join('');
      partes.forEach((p, k) => { if (p.tipo === 'acorde' && partes[k + 1]) assert.match(partes[k + 1].texto, /^\s/, `${n}: ${txt}`); });
    }
    assert.equal(linhas[2][0].texto, '[Final] ', 'o rótulo não muda');
  }
  assert.equal(reescrita(1)[0].map((p) => p.texto).join(''), 'Db       Ab/C     Bbm  Gb Ab Db');
  assert.equal(reescrita(1)[2].map((p) => p.texto).join(''), '[Final] Db Ab (2x)');
  // sem espaço para o nome maior, a linha cresce (um espaço fica) e os seguintes voltam à coluna quando dá
  const apertada = analisarMusica('C G    Am\nUm verso de teste');
  const tr = transporMusica(apertada, 1);
  const partes = reescreverPartes(apertada.linhas[0].partes, (p) => nomeDoAcorde(tr.acordes[p.indice], { ascii: true }));
  assert.equal(partes.map((p) => p.texto).join(''), 'Db Ab  Bbm');
  assert.deepEqual(colunas(partes), [0, 3, 7]);
  // nome mais curto devolve as colunas
  const longa = analisarMusica('Db7M  Ab\nUm verso de teste');
  const volta = transporMusica(longa, -1);
  assert.equal(reescreverPartes(longa.linhas[0].partes, (p) => nomeDoAcorde(volta.acordes[p.indice], { escrita: 'brasileira', ascii: true })).map((p) => p.texto).join(''), 'C7M   G');
  assert.equal(textoDaMusica(apertada, (p) => p.texto.toLowerCase()), 'c g    am\nUm verso de teste');
});

test('cada acorde da música, transposto ou não, tem posição nos instrumentos do app', () => {
  const a = analisarMusica(CANCAO);
  for (const id of ['violao', 'ukulele', 'cavaquinho', 'bandolim', 'viola-cebolao-mi', 'banjo5', 'violao-dadgad']) {
    const af = predefinicao(id);
    for (const n of [0, 3, -4]) {
      for (const acorde of transporMusica(a, n).acordes) {
        const primeira = gerarPosicoes(af, acorde).posicoes[0];
        assert.ok(primeira && primeira.casas.length === af.ordens.length, `${id}: ${nomeDoAcorde(acorde, { ascii: true })}`);
      }
    }
  }
});
