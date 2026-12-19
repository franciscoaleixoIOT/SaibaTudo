// Testes do motor e da interface de Progressão de Acordes (conforto individual + facilidade de transição).
import test from 'node:test';
import assert from 'node:assert/strict';
import { definirIdioma, IDIOMAS, t } from '../src/acordes/js/i18n/index.js';
import { predefinicao } from '../src/acordes/js/nucleo/afinacao.js';
import { interpretarCifra } from '../src/acordes/js/nucleo/cifra.js';
import { analisarMusica, transporMusica } from '../src/acordes/js/nucleo/musica.js';
import { gerarPosicoes, textoDasCasas } from '../src/acordes/js/nucleo/posicoes.js';
import {
  FORMULAS_PROGRESSAO,
  MODOS_OTIMIZACAO,
  cifrasDaFormula,
  custoTransicao,
  lerProgressao,
  otimizarAcordesDaMusica,
  otimizarProgressao,
} from '../src/acordes/js/nucleo/progressao.js';
import { dicaDeTransicao } from '../src/acordes/js/ui/progressao.js';
import { lerFonte } from './apoio.mjs';

const violao = predefinicao('violao');

test('lerProgressao: aceita hífens, barras, vírgulas, parênteses, baixos, alemão e graus romanos', () => {
  const p1 = lerProgressao('C - G/B - Am7 - F#m7(b5)');
  assert.equal(p1.ok, true);
  assert.deepEqual(p1.itens.map((x) => x.cifra), ['C', 'G/B', 'Am7', 'F#m7b5']);

  const p2 = lerProgressao('Dm7 | G7, Cmaj7 → Am7');
  assert.equal(p2.ok, true);
  assert.deepEqual(p2.itens.map((x) => x.cifra), ['Dm7', 'G7', 'Cmaj7', 'Am7']);

  // Graus romanos em Sol maior (pc = 7): I - V - vi - IV -> G, D, Em, C
  const pRom = lerProgressao('I - V - vi - IV', { tonicaPc: 7 });
  assert.equal(pRom.ok, true);
  assert.deepEqual(pRom.itens.map((x) => x.cifra), ['G', 'D', 'Em', 'C']);

  // Graus romanos menores em Lá menor (pc = 9): i - VII - VI - V7 -> Am, G, F, E7
  const pMin = lerProgressao('i - VII - VI - V7', { tonicaPc: 9 });
  assert.equal(pMin.ok, true);
  assert.deepEqual(pMin.itens.map((x) => x.cifra), ['Am', 'G', 'F', 'E7']);

  // Turnaround maior iniciando em grau menor (ii - V - I - VI em Dó maior -> Dm, G, C, A — não confunde com tom menor)
  const p2516 = lerProgressao('ii - V - I - VI', { tonicaPc: 0 });
  assert.equal(p2516.ok, true);
  assert.deepEqual(p2516.itens.map((x) => x.cifra), ['Dm', 'G', 'C', 'A']);

  // Graus com sétima e bVII7 em tom maior (I - IV - bVII7 e I - IV - VII7)
  const pMaj7 = lerProgressao('I - IV - bVII7 - VII7', { tonicaPc: 0 });
  assert.equal(pMaj7.ok, true);
  assert.deepEqual(pMaj7.itens.map((x) => x.cifra), ['C', 'F', 'Bb7', 'B7']);

  // Vírgulas e hífens dentro de parênteses e notação jazz de menor (D- G7(9,13) Cmaj7, Dm7(5-)-G7-Cmaj7)
  const pParen = lerProgressao('D- G7(9, 13) Cmaj7 | Dm7(5-)-G7-Cmaj7');
  assert.equal(pParen.ok, true);
  assert.deepEqual(pParen.itens.map((x) => x.cifra), ['Dm', 'G13', 'Cmaj7', 'Dm7b5', 'G7', 'Cmaj7']);

  // Notação alemã (H = Si maior, B = Si bemol)
  const pDe = lerProgressao('Em - H7 - Bmaj7', { alema: true });
  assert.equal(pDe.ok, true);
  assert.deepEqual(pDe.itens.map((x) => x.cifra), ['Em', 'B7', 'Bbmaj7']);

  // Entradas inválidas e truncamento
  assert.equal(lerProgressao('   ').ok, false);
  const inv = lerProgressao('C - Xyz99 - G');
  assert.equal(inv.ok, false);
  assert.equal(inv.trecho, 'Xyz99');

  const longa = lerProgressao(new Array(20).fill('C').join(' - '));
  assert.equal(longa.ok, true);
  assert.equal(longa.truncada, true);
  assert.equal(longa.itens.length, 16);
});

test('FORMULAS_PROGRESSAO: todas as fórmulas geram cifras válidas nas 12 tonalidades', () => {
  for (const f of FORMULAS_PROGRESSAO) {
    for (let pc = 0; pc < 12; pc++) {
      const cifras = cifrasDaFormula(f.id, pc);
      assert.equal(cifras.length, f.graus.length);
      const lida = lerProgressao(cifras.join(' - '));
      assert.equal(lida.ok, true, `${f.id} pc=${pc}: ${cifras.join(' ')}`);
    }
  }
});

test('custoTransicao: detecta dedos-pivô (C -> Am aberto), fôrma deslizante (F -> G) e penaliza salto longo', () => {
  const posC = gerarPosicoes(violao, interpretarCifra('C')).posicoes.find((p) => textoDasCasas(p.casas) === 'x32010');
  const posAmAberta = gerarPosicoes(violao, interpretarCifra('Am')).posicoes.find((p) => textoDasCasas(p.casas) === 'x02210');
  const posAmPestana5 = gerarPosicoes(violao, interpretarCifra('Am'), { max: 20, guardar: 40 }).posicoes.find((p) => p.casas[0] === 5);
  assert.ok(posC && posAmAberta && posAmPestana5);

  const trSuave = custoTransicao(posC, posAmAberta);
  const trSalto = custoTransicao(posC, posAmPestana5);

  assert.ok(trSuave.ancoras.length >= 2, 'C -> Am aberto mantém dedos-pivô');
  assert.equal(trSuave.nivel, 'facil');
  assert.ok(trSuave.custo < trSalto.custo, `esperava ${trSuave.custo} < ${trSalto.custo}`);

  // F (133211) -> G (355433): mesma fôrma deslizando +2 casas
  const posF = gerarPosicoes(violao, interpretarCifra('F')).posicoes.find((p) => textoDasCasas(p.casas) === '133211');
  const posGPestana = gerarPosicoes(violao, interpretarCifra('G'), { max: 20, guardar: 40 }).posicoes.find((p) => textoDasCasas(p.casas) === '355433');
  assert.ok(posF && posGPestana);
  const trSlide = custoTransicao(posF, posGPestana);
  assert.equal(trSlide.deslizeCasas, 2);
});

test('otimizarProgressao: programação dinâmica equilibra conforto e transição, respeita escolhas fixas e sugere capo', () => {
  const lida = lerProgressao('C - Am - Dm7 - G7');
  assert.equal(lida.ok, true);

  // Se o 1º acorde (C) for fixado numa região aguda do braço, o modo 'transicao' mantém os seguintes mais perto que 'conforto'
  const candsC = gerarPosicoes(violao, lida.itens[0].acorde, { max: 14, porRegiao: 5, guardar: 24 }).posicoes;
  const idxAlto = candsC.findIndex((p) => p.casas.some((f) => f >= 7));
  assert.ok(idxAlto >= 0, 'existe candidato de C na região alta');

  const otConforto = otimizarProgressao(violao, lida.itens, { modo: 'conforto', escolhasFixas: { 0: idxAlto } });
  const otTransicao = otimizarProgressao(violao, lida.itens, { modo: 'transicao', escolhasFixas: { 0: idxAlto } });

  assert.equal(otTransicao.passos[0].indiceCandidato, idxAlto);
  assert.equal(otTransicao.passos[0].fixado, true);
  assert.ok(
    otTransicao.resumo.custoTransicaoMedio <= otConforto.resumo.custoTransicaoMedio,
    `transicao (${otTransicao.resumo.custoTransicaoMedio}) deve ter custo de troca <= conforto (${otConforto.resumo.custoTransicaoMedio})`,
  );

  // F# - C# - D#m - B sem capo sugere capotraste para reduzir pestanas
  const lidaPestanas = lerProgressao('F# - C# - D#m - B');
  const otPestanas = otimizarProgressao(violao, lidaPestanas.itens);
  assert.ok(otPestanas.capoSugerido?.melhor?.capo > 0, 'deve sugerir capotraste para F# - C# - D#m - B');

  // Funciona também em ukulele e cavaquinho
  for (const id of ['ukulele', 'cavaquinho']) {
    const inst = predefinicao(id);
    const otInst = otimizarProgressao(inst, lida.itens);
    assert.equal(otInst.passos.length, 4);
    assert.ok(otInst.passos.every((p) => p.posicao !== null), `posições válidas em ${id}`);
  }
});

test('dicas de transição e catálogos nos 5 idiomas', () => {
  const lida = lerProgressao('C - Am - F - G');
  const ot = otimizarProgressao(violao, lida.itens);
  try {
    for (const idioma of IDIOMAS) {
      definirIdioma(idioma);
      for (const m of MODOS_OTIMIZACAO) assert.ok(t(`progressao.modos.${m}`).length > 3, `${idioma}:${m}`);
      for (const f of FORMULAS_PROGRESSAO) assert.ok(t(`progressao.formulas.${f.id}`).length > 2, `${idioma}:${f.id}`);
      for (const tr of ot.transicoes) {
        const dica = dicaDeTransicao(tr);
        assert.ok(typeof dica === 'string' && dica.length > 5 && !dica.includes('progressao.'), `${idioma}: ${dica}`);
      }
    }
  } finally {
    definirIdioma('pt-BR');
  }
});

test('otimizarAcordesDaMusica e seção Música: otimiza grafo ponderado de trocas, lida com cifra inválida e reotimiza vizinhos', () => {
  // Em sequência sem repetição, coincide com o objetivo de otimizarProgressao
  const quatro = ['C', 'G', 'Am', 'F'].map((c) => interpretarCifra(c));
  const otSeq = otimizarProgressao(violao, quatro, { candidatosPorAcorde: 12 });
  const otGrafo4 = otimizarAcordesDaMusica(violao, quatro, [0, 1, 2, 3], { candidatosPorAcorde: 12 });
  assert.deepEqual(
    otGrafo4.itens.map((x) => textoDasCasas(x.posicao.casas)),
    otSeq.passos.map((x) => textoDasCasas(x.posicao.casas)),
  );

  // Música com refrão repetido 3x + ponte + cifra ambígua recusada (C7+) no meio
  const cifraColada = [
    'Am   F   C   G',
    'Um verso inventado para testar',
    'Am   F   C   G',
    'Segundo verso inventado aqui',
    'Dm7  G7  C   C7+',
    'Ponte inventada com cifra recusada',
    'Am   F   C   G',
    'Refrão final inventado',
  ].join('\n');

  const analise = analisarMusica(cifraColada);
  const tr = transporMusica(analise, 0);
  const seqIndices = analise.linhas
    .filter((l) => l.tipo === 'acordes')
    .flatMap((l) => l.partes.filter((p) => p.tipo === 'acorde').map((p) => p.indice));

  const otMus = otimizarAcordesDaMusica(violao, tr.acordes, seqIndices, { modo: 'equilibrado' });
  assert.equal(otMus.itens.length, tr.acordes.length);

  // O acorde inválido (C7+) fica com posicao === null sem quebrar os demais
  const idxInvalido = analise.acordes.findIndex((x) => x.escrito === 'C7+');
  assert.ok(idxInvalido >= 0);
  assert.equal(otMus.itens[idxInvalido].posicao, null);
  assert.equal(otMus.itens.filter((x) => x.posicao !== null).length, tr.acordes.length - 1);

  // Am -> F aparece 3 vezes na música e é a saída principal de Am (índice 0 -> índice 1)
  assert.equal(otMus.itens[0].saidaPrincipal?.destinoIndice, 1);
  assert.equal(otMus.itens[0].saidaPrincipal?.vezes, 3);
  assert.ok(otMus.resumo.totalTrocas >= 10);

  // Fixar o 1º acorde (Am) numa forma aguda faz o modo 'transicao' aproximar os vizinhos (F, C, G)
  const idxAgudoAm = otMus.itens[0].candidatos.findIndex((p) => p.casas.some((f) => f >= 5));
  assert.ok(idxAgudoAm >= 0);
  const otMusConf = otimizarAcordesDaMusica(violao, tr.acordes, seqIndices, { modo: 'conforto', escolhasFixas: { 0: idxAgudoAm } });
  const otMusTrans = otimizarAcordesDaMusica(violao, tr.acordes, seqIndices, { modo: 'transicao', escolhasFixas: { 0: idxAgudoAm } });
  assert.equal(otMusTrans.itens[0].indiceCandidato, idxAgudoAm);
  assert.equal(otMusTrans.itens[0].fixado, true);
  assert.ok(otMusTrans.resumo.custoTransicaoMedio <= otMusConf.resumo.custoTransicaoMedio);

  // Garante que a seção Música (ui/musica.js) está conectada ao otimizador de trocas
  const fonteMusica = lerFonte('js/ui/musica.js');
  assert.ok(fonteMusica.includes('otimizarAcordesDaMusica('), 'ui/musica.js usa otimizarAcordesDaMusica');
  assert.ok(fonteMusica.includes('dicaDeTransicao('), 'ui/musica.js exibe dica biomecânica de transição');
});
