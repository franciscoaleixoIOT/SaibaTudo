// Gerador de posições: gabaritos (acordes abertos conhecidos), invariantes de toda posição devolvida e o modelo de conforto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PREDEFINICOES, interpretarAfinacao, predefinicao } from '../src/acordes/js/nucleo/afinacao.js';
import { QUALIDADES, interpretarCifra } from '../src/acordes/js/nucleo/cifra.js';
import { mod12 } from '../src/acordes/js/nucleo/notas.js';
import { PADROES, digitar, distanciaDaCasa, gerarPosicoes, lerCasas, textoDasCasas } from '../src/acordes/js/nucleo/posicoes.js';
import { fixture } from './apoio.mjs';

const afinacaoDe = (af) => (typeof af === 'string' ? (predefinicao(af) ?? interpretarAfinacao(af)) : af);
const gerar = (af, cifra, o) => gerarPosicoes(afinacaoDe(af), interpretarCifra(cifra), o);
const textos = (r) => r.posicoes.map((p) => textoDasCasas(p.casas));
/** Lugar (1 = primeira) de `forma` em `lista`: igual, ou a mesma forma com mais cordas soando onde a forma abafa. */
const lugar = (lista, forma) => lista.findIndex((t) => t === forma || (t.length === forma.length && [...forma].every((c, i) => c === t[i] || c === 'x'))) + 1;

test('gabarito: acordes abertos conhecidos de violão, ukulele, cavaquinho e bandolim aparecem entre as primeiras posições', () => {
  const g = fixture('gabarito_digitacoes.json');
  const lugares = [];
  for (const instrumento of ['violao', 'ukulele', 'cavaquinho', 'bandolim']) {
    for (const [cifra, formas] of Object.entries(g[instrumento])) {
      const lista = textos(gerar(instrumento, cifra, { guardar: 40 }));
      const melhor = Math.min(...formas.map((f) => lugar(lista, f) || 999));
      lugares.push({ instrumento, cifra, melhor });
      assert.ok(melhor <= 16, `${instrumento} ${cifra}: ${formas} ficou em ${melhor}º (primeiras: ${lista.slice(0, 5)})`);
    }
  }
  assert.equal(lugares.length, 71);
  const ate = (n) => lugares.filter((l) => l.melhor <= n).length;
  assert.ok(ate(1) >= 49, `em 1º lugar: ${ate(1)}`);
  assert.ok(ate(3) >= 65, `até o 3º: ${ate(3)}`);
  assert.ok(ate(8) >= 70, `até o 8º: ${ate(8)}`);
  // os acordes abertos de sempre são a PRIMEIRA posição
  for (const [cifra, forma] of [['C', 'x32010'], ['D', 'xx0232'], ['E', '022100'], ['G', '320003'], ['A', 'x02220'], ['Am', 'x02210'], ['Em', '022000'], ['Dm', 'xx0231'], ['G7', '320001'], ['B7', 'x21202']]) {
    assert.equal(textos(gerar('violao', cifra))[0], forma, cifra);
  }
  for (const [cifra, forma] of [['C', '0003'], ['F', '2010'], ['G', '0232'], ['Am', '2000'], ['A', '2100'], ['Bb', '3211']]) assert.equal(textos(gerar('ukulele', cifra))[0], forma, `ukulele ${cifra}`);
  assert.equal(textos(gerar('cavaquinho', 'G'))[0], '0000');
  assert.equal(textos(gerar('bandolim', 'G'))[0], '0023');
  assert.ok(textos(gerar('bandolim', 'D')).slice(0, 2).includes('2002'));
});

test('invariantes: toda posição devolvida só tem notas do acorde, tem as exigidas, cabe em 4 dedos e na abertura', () => {
  const afinacoes = ['violao', 'ukulele', 'cavaquinho', 'bandolim', 'viola-cebolao-mi', 'banjo5', 'baixo5', 'violao7', 'violao12', 'violao-dadgad'].map(predefinicao);
  const cifras = ['C', 'F#m', 'Bb7', 'Ebmaj7', 'Am7', 'D9', 'G13', 'Bm7b5', 'E7(#9)', 'Asus4', 'C6/9', 'F°7', 'Dadd9', 'G5', 'C/E', 'Abm(maj7)'];
  let n = 0;
  for (const af of afinacoes) {
    for (const cifra of cifras) {
      const acorde = interpretarCifra(cifra);
      const r = gerarPosicoes(af, acorde);
      const pcsDoAcorde = new Set(acorde.tons.map((t) => t.pc));
      const exigidos = acorde.tons.filter((t) => r.exigidos.includes(t.rotulo)).map((t) => t.pc);
      for (const p of r.posicoes) {
        n++;
        const id = `${af.id} ${cifra} ${textoDasCasas(p.casas)}`;
        assert.equal(p.casas.length, af.ordens.length, id);
        const soando = [];
        p.casas.forEach((f, i) => { if (f >= 0) for (const nota of af.ordens[i].notas) soando.push(nota.midi + f); });
        for (const m of soando) assert.ok(pcsDoAcorde.has(mod12(m)), `${id}: nota fora do acorde`);
        for (const pc of exigidos) assert.ok(soando.some((m) => mod12(m) === pc), `${id}: falta nota exigida`);
        if (acorde.baixo && !r.baixoRelaxado) assert.equal(mod12(Math.min(...soando)), acorde.baixo.pc, `${id}: baixo`);
        assert.equal(p.baixoPc, mod12(Math.min(...soando)), id);
        assert.ok(p.nDedos <= 4 && Math.max(...p.dedos) <= 4, `${id}: dedos`);
        const presas = p.casas.filter((f) => f > 0);
        if (presas.length) {
          const mm = distanciaDaCasa(Math.max(...presas), af.escalaMm) - distanciaDaCasa(Math.min(...presas), af.escalaMm);
          assert.ok(mm <= PADROES.aberturaMm + 1e-9 && Math.max(...presas) - Math.min(...presas) <= 5, `${id}: abertura ${mm.toFixed(0)} mm`);
          assert.ok(Math.max(...presas) <= PADROES.casas, id);
        }
        p.casas.forEach((f, i) => { if (af.ordens[i].soSolta) assert.ok(f <= 0, `${id}: corda curta presa`); assert.equal(p.dedos[i] > 0, f > 0, `${id}: dedo sem casa`); });
        p.notas.forEach((lista, i) => { if (p.casas[i] < 0) assert.equal(lista, null); else lista.forEach((x, j) => assert.equal(x.midi, af.ordens[i].notas[j].midi + p.casas[i])); });
      }
      for (let i = 1; i < r.posicoes.length; i++) assert.notEqual(textoDasCasas(r.posicoes[i].casas), textoDasCasas(r.posicoes[i - 1].casas));
    }
  }
  assert.ok(n > 3000, `posições conferidas: ${n}`);
});

test('toda qualidade conhecida tem posição em todas as predefinições (ou diz o que omitiu)', () => {
  for (const af of PREDEFINICOES) {
    for (const q of QUALIDADES) {
      const r = gerar(af, `E${q}`);
      assert.ok(r.posicoes.length > 0, `${af.id} E${q}: sem posição`);
      const acorde = interpretarCifra(`E${q}`);
      if (acorde.tons.filter((t) => !t.opcional).length <= af.ordens.length) assert.deepEqual(r.omitidos, [], `${af.id} E${q}`);
    }
  }
});

test('menos ordens que notas: a quinta sai primeiro, depois a tônica; o resultado avisa', () => {
  const c9 = gerar('ukulele', 'C9');
  assert.deepEqual(c9.omitidos, [], '5 notas, 4 exigidas (a quinta é opcional): cabe em 4 cordas');
  assert.deepEqual(c9.exigidos.slice().sort(), ['1', '3', '9', 'b7']);
  const tres = gerar('D3 A3 D4', 'Cmaj9');
  assert.deepEqual(tres.omitidos, ['1'], 'com 3 cordas, Cmaj9 fica sem a tônica: terça, sétima e nona');
  assert.ok(tres.posicoes.length > 0);
  const c13 = gerar('cavaquinho', 'C13');
  assert.deepEqual(c13.exigidos.slice().sort(), ['1', '13', '3', 'b7']);
  assert.ok(c13.posicoes[0].faltam.includes('5'));
});

test('baixo pedido (C/E) é a nota mais grave que soa, inclusive em afinação reentrante e com baixo fora do acorde', () => {
  const ce = gerar('violao', 'C/E');
  assert.equal(textos(ce)[0], '032010');
  assert.ok(ce.posicoes.every((p) => p.baixoPc === 4));
  const uk = gerar('ukulele', 'C/E');
  assert.ok(uk.posicoes.length > 0 && uk.posicoes.every((p) => p.baixoPc === 4), 'no ukulele o dó da 3ª corda não pode soar abaixo do mi');
  const cb = gerar('baixo5', 'C/B');
  assert.ok(cb.posicoes.length > 0 && cb.posicoes.every((p) => p.baixoPc === 11));
  assert.equal(gerar('violao', 'C').posicoes[0].baixoPc, 0, 'sem baixo na cifra, a primeira posição tem a tônica no baixo');
});

test('capotraste: as casas contam a partir dele e o acorde é o que soa', () => {
  const r = gerar('violao', 'D', { capo: 2 });
  assert.equal(textos(r)[0], 'x32010', 'com capotraste na 2ª casa, a forma de C soa D');
  const fs = gerar('violao', 'D/F#', { capo: 2 });
  assert.equal(fs.posicoes[0].casas[0], 0, 'a 6ª corda solta com o capotraste soa F#');
  assert.ok(gerar('violao', 'C', { capo: 3, casas: 12 }).posicoes.every((p) => Math.max(...p.casas) <= 9), 'não passa do fim do braço');
});

test('modelo de conforto: escala curta alcança mais casas; pestana, dedos e abertura entram no custo', () => {
  assert.ok(Math.abs(distanciaDaCasa(12, 650) - 325) < 1e-9, 'a 12ª casa fica no meio da corda');
  const mm = (a, b, L) => distanciaDaCasa(b, L) - distanciaDaCasa(a, L);
  assert.ok(mm(1, 5, 650) > PADROES.aberturaMm && mm(1, 4, 650) < PADROES.aberturaMm, 'violão: da 1ª à 4ª cabe, da 1ª à 5ª não');
  assert.ok(mm(7, 12, 650) < PADROES.aberturaMm, 'violão: da 7ª à 12ª cabe');
  assert.ok(mm(1, 6, 350) < PADROES.aberturaMm, 'ukulele: da 1ª à 6ª cabe');
  const violao = gerar('violao', 'C', { guardar: 60 });
  assert.ok(!violao.posicoes.some((p) => { const f = p.casas.filter((x) => x > 0); return f.length && Math.min(...f) === 1 && Math.max(...f) >= 5; }));
  // pestana: F com pestana usa 4 dedos, um deles deitado na 1ª casa
  const f = gerar('violao', 'F').posicoes.find((p) => textoDasCasas(p.casas) === '133211');
  assert.ok(f, 'F com pestana aparece');
  assert.deepEqual(f.dedos, [1, 3, 4, 2, 1, 1]);
  assert.deepEqual(f.pestanas, [{ casa: 1, de: 0, ate: 5, dedo: 1, meia: false }]);
  assert.ok(f.partes.pestana > 0 && f.partes.dedos >= 4);
  for (const r of [violao, gerar('ukulele', 'Bb7'), gerar('bandolim', 'Em7')]) {
    r.posicoes.slice(0, 12).forEach((p) => assert.ok(Math.abs(Object.values(p.partes).reduce((a, b) => a + b, 0) - p.custo) < 1e-3, 'as partes somam o custo'));
  }
  const c = gerar('violao', 'C', { max: 12, porRegiao: 99 });
  for (let i = 1; i < 12; i++) assert.ok(c.posicoes[i].custo >= c.posicoes[i - 1].custo, 'ordem de custo');
  assert.ok(gerar('ukulele', 'G7', { guardar: 60 }).posicoes.every((p) => !/[0-9]x+[0-9]/.test(textoDasCasas(p.casas))), 'em 4 ordens não há corda abafada no meio');
  const ukF = gerar('ukulele', 'F').posicoes[0];
  assert.equal(textoDasCasas(ukF.casas), '2010');
  assert.ok((ukF.partes.baixo ?? 0) < 1, 'F do ukulele tem dó no baixo e ainda é a primeira: a inversão pesa pouco em afinação reentrante');
  // região: no máximo 5 posições da mesma região de 4 casas na primeira leva
  const regioes = new Map();
  for (const p of gerar('violao', 'Em').posicoes.slice(0, 12)) {
    const presas = p.casas.filter((x) => x > 0);
    const reg = presas.length ? Math.floor((Math.min(...presas) - 1) / 4) : 0;
    regioes.set(reg, (regioes.get(reg) ?? 0) + 1);
  }
  assert.ok([...regioes.values()].every((q) => q <= 5) && regioes.size >= 3, 'a primeira leva cobre o braço');
});

test('digitar: dedos, pestana do indicador e limite de 4 dedos', () => {
  assert.deepEqual(digitar([-1, 3, 2, 0, 1, 0]).dedos, [0, 3, 2, 0, 1, 0]);
  assert.deepEqual(digitar([3, 2, 0, 0, 0, 3]).dedos, [2, 1, 0, 0, 0, 3]);
  assert.equal(digitar([0, 2, 2, 1, 0, 0]).pestana, false);
  const bm = digitar([-1, 2, 4, 4, 3, 2]);
  assert.deepEqual([bm.dedos, bm.pestana, bm.nDedos], [[0, 1, 3, 4, 2, 1], true, 4]);
  assert.equal(digitar([-1, 2, 0, 4, 3, 2]).pestana, false, 'corda solta debaixo do indicador: sem pestana');
  assert.equal(digitar([1, 3, 5, 2, 4, 6]), null, 'seis notas em seis casas não cabem em 4 dedos');
  const meia = digitar([-1, 1, 3, 3, 3, 1]);
  assert.deepEqual([meia.pestana, meia.nDedos], [true, 4]);
  assert.equal(digitar([0, 0, 0, 0]).nDedos, 0);
});

test('casas como texto: ida e volta, com casa de dois dígitos', () => {
  assert.equal(textoDasCasas([-1, 3, 2, 0, 1, 0]), 'x32010');
  assert.equal(textoDasCasas([-1, 10, 12, 12, 11, 10]), 'x-10-12-12-11-10');
  assert.deepEqual(lerCasas('x32010'), [-1, 3, 2, 0, 1, 0]);
  assert.deepEqual(lerCasas('X 3 2 0 1 0'), [-1, 3, 2, 0, 1, 0]);
  assert.deepEqual(lerCasas('x-10-12-12-11-10'), [-1, 10, 12, 12, 11, 10]);
  assert.equal(lerCasas('x32010', 4), null);
  assert.equal(lerCasas('abc'), null);
  assert.equal(lerCasas(''), null);
});

test('rapidez e muitas cordas: de 4 a 12 ordens; até 8 a busca é completa; 12 cordas simples avisam quando é cortada', () => {
  const casos = [['ukulele', 'Cmaj7'], ['violao', 'C13'], ['violao7', 'F#m7b5'], ['B1 E2 A2 D3 G3 B3 E4 A4', 'Cmaj7'], ['viola-cebolao-re', 'A7'], ['violao12', 'Ebmaj9'],
    ['E1 A1 D2 G2 C3 F3 A#3 D#4 G#4 C#5', 'Cmaj7'], ['E2 E3 A2 A3 D3 D4 G3 G4 B3 B3 E4 E4', 'C9'], ['C2 G2 C3 G3 C4 E4 G4 C5 E5 G5 C6 E6', 'Cmaj7']];
  for (const [af, cifra] of casos) {
    const t0 = performance.now();
    const r = gerar(af, cifra);
    const ms = performance.now() - t0;
    assert.ok(r.posicoes.length > 0, `${af} ${cifra}: sem posição`);
    assert.ok(r.nos <= PADROES.limiteNos + 16 * 20000, `${af}: ${r.nos} nós`);
    assert.ok(ms < 3000, `${af} ${cifra}: ${ms.toFixed(0)} ms`);
    if (afinacaoDe(af).ordens.length <= 8) assert.equal(r.truncada, false, `${af} ${cifra}: até 8 ordens a busca é completa`);
  }
  assert.equal(gerar('C2 G2 C3 G3 C4 E4 G4 C5 E5 G5 C6 E6', 'C').truncada, true);
});

test('cenários adversários do revisor externo: nenhum quebra as regras', () => {
  const f = fixture('cifras_externas.json');
  assert.equal(f.gerador.length, 20);
  for (const c of f.gerador) {
    const m = /capotraste na casa (\d+)/.exec(c.afinacao);
    const capo = m ? Number(m[1]) : 0;
    const texto = c.afinacao.replace(/\(.*\)/, '').trim();
    const af = interpretarAfinacao(texto);
    const acorde = interpretarCifra(c.cifra);
    const r = gerarPosicoes(af, acorde, { capo });
    assert.ok(r.posicoes.length > 0, `${texto} ${c.cifra}`);
    const pcsDoAcorde = new Set(acorde.tons.map((t) => t.pc));
    for (const p of r.posicoes) {
      const soando = [];
      p.casas.forEach((fr, i) => { if (fr >= 0) for (const nota of af.ordens[i].notas) soando.push(nota.midi + fr + capo); });
      assert.ok(soando.every((x) => pcsDoAcorde.has(mod12(x))), `${texto} ${c.cifra} ${textoDasCasas(p.casas)}`);
      if (acorde.baixo && !r.baixoRelaxado) assert.equal(mod12(Math.min(...soando)), acorde.baixo.pc, `${texto} ${c.cifra} ${textoDasCasas(p.casas)}: baixo`);
    }
  }
});

test('inversões: em afinação não reentrante, posição com outra nota no baixo não fica entre as cinco primeiras quando há tônica no baixo', () => {
  const violao = predefinicao('violao');
  const baixos = (cifra) => { const ac = interpretarCifra(cifra); return gerarPosicoes(violao, ac).posicoes.map((p) => p.baixoPc === ac.tonica.pc); };
  // fá sustenido menor com sétima: 002222 (mi no baixo) existe, mas vem depois das posições com fá sustenido no baixo
  const fsm7 = gerarPosicoes(violao, interpretarCifra('F#m7'), { guardar: 60 }).posicoes.map((p) => textoDasCasas(p.casas));
  assert.deepEqual(fsm7.slice(0, 2), ['202220', '204220']);
  assert.ok(fsm7.indexOf('002222') >= 12, `002222 em ${fsm7.indexOf('002222') + 1}º`);
  for (const cifra of ['F#m7', 'C', 'G', 'D', 'A', 'E', 'Am', 'Em', 'Dm', 'C7', 'G7', 'A7', 'E7', 'D7', 'Cmaj7', 'C6', 'Bm7', 'F']) {
    assert.deepEqual(baixos(cifra).slice(0, 5), [true, true, true, true, true], `${cifra}: inversão entre as cinco primeiras`);
  }
  // varredura: 12 tônicas × 14 tipos. Só conta como falha a inversão no top 5 quando havia cinco posições com a tônica no baixo
  let comInversao = 0;
  for (const r of ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) {
    for (const s of ['', 'm', '7', 'm7', 'maj7', 'm7b5', 'dim7', 'sus4', '6', 'm6', '9', 'add9', '7#9', 'aug']) {
      const b = baixos(r + s);
      if (b.slice(0, 5).includes(false) && b.filter(Boolean).length >= 5) comInversao++;
    }
  }
  assert.ok(comInversao <= 2, `${comInversao} acordes de 168 com inversão entre as cinco primeiras`);
  // acordes simétricos (dim7, aug): qualquer nota pode ser a tônica, e a cifra com baixo continua mandando
  const ce = gerarPosicoes(violao, interpretarCifra('C/E')).posicoes;
  assert.ok(ce.length > 0 && ce.every((p) => p.baixoPc === 4), 'C/E: mi no baixo em todas');
  // no ukulele (reentrante) a inversão continua pesando pouco: o dó maior de sempre (0003) é a primeira
  assert.equal(textoDasCasas(gerarPosicoes(predefinicao('ukulele'), interpretarCifra('C')).posicoes[0].casas), '0003');
});
