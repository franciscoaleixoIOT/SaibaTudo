// Lógica das telas que não depende do navegador: histórico do campo, descrição do diagrama (SVG) e texto alternativo, plano do
// som, preferências e banco guardados no aparelho.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHistorico } from '../src/acordes/js/historico.js';
import { descreverDiagrama, midisDaPosicao, posicaoDeCasas, svgDoDiagrama, textoAlternativo } from '../src/acordes/js/diagrama.js';
import { planejarRasgueado } from '../src/acordes/js/audio.js';
import { CATALOGOS, IDIOMAS, estiloDeNotas, t } from '../src/acordes/js/i18n/index.js';
import { interpretarAfinacao, predefinicao } from '../src/acordes/js/nucleo/afinacao.js';
import { interpretarCifra } from '../src/acordes/js/nucleo/cifra.js';
import { gerarPosicoes, lerCasas } from '../src/acordes/js/nucleo/posicoes.js';
import { nomeNota } from '../src/acordes/js/nucleo/notas.js';

test('histórico: ↑ volta, ↓ avança e devolve o rascunho; enviar e limpar voltam ao fim', () => {
  const h = criarHistorico(['C', 'Am7']);
  assert.equal(h.anterior('ras'), 'Am7');
  assert.equal(h.anterior(), 'C');
  assert.equal(h.anterior(), null, 'no mais antigo, não sai do lugar');
  assert.equal(h.proximo(), 'Am7');
  assert.equal(h.proximo(), 'ras', 'depois do mais novo volta o rascunho');
  assert.equal(h.proximo(), null);
  // enviar um item recuperado registra e volta ao fim (o ↑ seguinte traz o mais novo)
  h.anterior('');
  h.anterior('');
  assert.deepEqual(h.registrar('C'), ['C', 'Am7', 'C']);
  assert.equal(h.anterior(''), 'C');
  assert.equal(h.anterior(''), 'Am7');
  // o X de limpar volta ao fim: sem isso o ↑ seguinte pularia itens
  h.voltarAoFim();
  assert.equal(h.anterior(''), 'C');
  h.voltarAoFim();
  // não repete o último, ignora vazio, respeita o limite
  assert.deepEqual(h.registrar('C'), ['C', 'Am7', 'C']);
  assert.deepEqual(h.registrar('   '), ['C', 'Am7', 'C']);
  const curto = criarHistorico([]);
  for (let i = 0; i < 60; i++) curto.registrar(`X${i}`, 50);
  assert.equal(curto.tamanho, 50);
  assert.equal(curto.anterior(''), 'X59');
});

const violao = predefinicao('violao');
const formasDe = (d, classe) => d.formas.filter((f) => f.classe.split(' ').includes(classe));

test('diagrama: dó maior no violão (x32010) tem pestana do braço, três dedos, duas soltas e uma abafada', () => {
  const acorde = interpretarCifra('C');
  const pos = posicaoDeCasas(violao, lerCasas('x32010', 6), { acorde });
  const d = descreverDiagrama(pos, violao, { nomeNota: (n) => nomeNota(n, { tipo: 'letras' }) });
  assert.equal(formasDe(d, 'dg-corda').length, 6);
  assert.equal(formasDe(d, 'dg-pestana').length, 1);
  assert.equal(formasDe(d, 'dg-muda').length, 1);
  assert.equal(formasDe(d, 'dg-solta').length, 2);
  assert.equal(formasDe(d, 'dg-dedo').length, 3);
  assert.equal(formasDe(d, 'dg-barra').length, 0);
  assert.deepEqual(formasDe(d, 'dg-num').map((f) => f.texto).sort(), ['1', '2', '3']);
  assert.deepEqual(formasDe(d, 'dg-rot').map((f) => f.texto), ['C', 'E', 'G', 'C', 'E']);
  assert.equal(formasDe(d, 'dg-tonica').length, 2, 'as tônicas presas (dó na 5ª e na 2ª corda) em destaque');
  assert.equal(formasDe(d, 'dg-rot-tonica').length, 2);
  assert.ok(d.largura > 150 && d.altura > 150);
  for (const f of d.formas) for (const v of Object.values(f.attrs)) assert.ok(typeof v === 'string' || Number.isFinite(v), `${f.tag}.${f.classe}`);
  assert.deepEqual(midisDaPosicao(pos), [48, 52, 55, 60, 64]);
});

test('diagrama: fá com pestana (133211) desenha a barra; posição alta mostra a casa inicial; canhoto espelha', () => {
  const pos = posicaoDeCasas(violao, lerCasas('133211', 6), { acorde: interpretarCifra('F') });
  const d = descreverDiagrama(pos, violao, {});
  assert.equal(formasDe(d, 'dg-barra').length, 1);
  assert.equal(formasDe(d, 'dg-dedo').length, 3, 'os dedos sob a pestana não são desenhados duas vezes');
  const alta = posicaoDeCasas(violao, lerCasas('x-10-12-12-11-10', 6), { acorde: interpretarCifra('G') });
  const da = descreverDiagrama(alta, violao, { rotuloCasa: (n) => `${n}ª` });
  assert.equal(formasDe(da, 'dg-pestana').length, 0);
  assert.deepEqual(formasDe(da, 'dg-casa').map((f) => f.texto), ['10ª']);
  const dc = descreverDiagrama(pos, violao, { canhoto: true });
  const xs = (desc) => formasDe(desc, 'dg-corda').map((f) => f.attrs.x1);
  assert.deepEqual(xs(dc), xs(d).slice().reverse());
  const capo = descreverDiagrama(posicaoDeCasas(violao, lerCasas('x32010', 6), { capo: 2 }), violao, { capo: 2 });
  assert.equal(formasDe(capo, 'dg-capo').length, 1);
  const semRotulo = descreverDiagrama(pos, violao, { rotulos: 'nada' });
  assert.equal(formasDe(semRotulo, 'dg-rot').length, 0);
  assert.ok(semRotulo.altura < d.altura);
  const graus = descreverDiagrama(pos, violao, { rotulos: 'graus' });
  assert.deepEqual(formasDe(graus, 'dg-rot').map((f) => f.texto), ['1', '5', '1', '3', '5', '1']);
});

test('diagrama: qualquer número de cordas, com ordens duplas', () => {
  for (const [texto, n, cordas] of [['G4 C4 E4 A4', 4, 4], ['G3G3 D4D4 A4A4 E5E5', 4, 8], ['E3E2 A3A2 D4D3 G4G3 B3B3 E4E4', 6, 12], ['B0 E1 A1 D2 G2', 5, 5],
    ['C2 D2 E2 F2 G2 A2 B2 C3 D3 E3 F3 G3', 12, 12], ['A2', 1, 1]]) {
    const af = interpretarAfinacao(texto);
    const r = gerarPosicoes(af, interpretarCifra('C'), { max: 3 });
    const casas = r.posicoes[0]?.casas ?? af.ordens.map(() => 0);
    const d = descreverDiagrama(posicaoDeCasas(af, casas, { acorde: interpretarCifra('C') }), af, {});
    assert.equal(formasDe(d, 'dg-corda').length, cordas, texto);
    assert.equal(d.largura > 0 && d.altura > 0, true);
    assert.equal(casas.length, n);
  }
});

test('svgDoDiagrama: role img, título e classes; nada de estilo inline', () => {
  const criados = [];
  const no = (tag) => ({ tag, attrs: {}, filhos: [], textContent: '', setAttribute(k, v) { this.attrs[k] = v; }, append(...f) { this.filhos.push(...f); } });
  const doc = { createElementNS: (ns, tag) => { assert.equal(ns, 'http://www.w3.org/2000/svg'); const e = no(tag); criados.push(e); return e; } };
  const pos = posicaoDeCasas(violao, lerCasas('x32010', 6), { acorde: interpretarCifra('C') });
  const svg = svgDoDiagrama(descreverDiagrama(pos, violao, {}), 'Diagrama de C.', doc);
  assert.equal(svg.attrs.role, 'img');
  assert.equal(svg.attrs['aria-label'], 'Diagrama de C.');
  assert.equal(svg.attrs.class, 'diagrama');
  assert.match(svg.attrs.viewBox, /^0 0 \d+(\.\d+)? \d+(\.\d+)?$/);
  assert.equal(svg.filhos[0].tag, 'title');
  assert.equal(svg.filhos[0].textContent, 'Diagrama de C.');
  for (const e of criados) assert.ok(!('style' in e.attrs) && !('fill' in e.attrs) && !('stroke' in e.attrs), 'cores só pelo CSS (CSP sem estilo inline)');
});

test('texto alternativo do diagrama nos cinco idiomas: corda a corda, com dedo, casa e nota', () => {
  const acorde = interpretarCifra('F');
  const pos = posicaoDeCasas(violao, lerCasas('133211', 6), { acorde });
  for (const idioma of IDIOMAS) {
    const estilo = estiloDeNotas('auto', idioma);
    const alt = textoAlternativo(pos, { nome: 'F', t: (c, p) => t(c, p, idioma), nomeNota: (n) => nomeNota(n, estilo) });
    assert.ok(alt.startsWith(t('diagrama.alt.titulo', { nome: 'F', corpo: '' }, idioma).split('.')[0]), alt);
    assert.doesNotMatch(alt, /\{|\}|undefined|null|NaN/, alt);
    assert.equal((alt.match(/[1-6]/g) ?? []).length >= 12, true, alt);
    assert.ok(alt.includes(nomeNota(acorde.tons[0].nota, estilo)), `${idioma}: nome da tônica no texto`);
  }
  const pt = textoAlternativo(posicaoDeCasas(violao, lerCasas('x32010', 6), { acorde: interpretarCifra('C') }),
    { nome: 'C', t: (c, p) => t(c, p, 'pt-BR'), nomeNota: (n) => nomeNota(n, estiloDeNotas('auto', 'pt-BR')), capo: 2 });
  assert.equal(pt, 'Diagrama de C. capotraste na casa 2; corda 6 abafada; corda 5, casa 3, dedo 3 (Dó); corda 4, casa 2, dedo 2 (Mi); corda 3 solta (Sol); corda 2, casa 1, dedo 1 (Dó); corda 1 solta (Mi).');
  assert.ok(CATALOGOS.en.diagrama.alt.titulo.includes('{nome}'));
});

test('som: o rasgueado vai do grave ao agudo, com ganho que não satura', () => {
  const plano = planejarRasgueado([40, 45, 50, 55, 59, 64]);
  assert.equal(plano.length, 6);
  assert.ok(Math.abs(plano[1].frequencia - 110) < 1e-9, 'lá 2 = 110 Hz');
  for (let i = 1; i < plano.length; i++) assert.ok(plano[i].inicio > plano[i - 1].inicio);
  assert.ok(plano.reduce((s, n) => s + n.ganho, 0) <= 0.9 + 1e-9);
  assert.deepEqual(planejarRasgueado([NaN, 200, 5, 'x']), []);
  assert.ok(planejarRasgueado([60])[0].ganho <= 0.28);
});

test('preferências: valores inválidos voltam ao padrão; o histórico é guardado sem repetir o último', async () => {
  const dados = new Map();
  globalThis.localStorage = { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, String(v)), removeItem: (k) => dados.delete(k) };
  try {
    const prefs = await import('../src/acordes/js/prefs.js');
    const s = prefs.sanear({ tema: 'ROXO', tamanhoFonte: 1, idioma: 'xx', notacao: 'runas', escrita: 7, rotulos: null, canhoto: 'sim', afinacao: 'x'.repeat(500), afinacaoId: '<script>',
      escalaMm: 5, capo: 99, casas: 1e9, subirMax: 12, descerMax: -3, historicoCifras: ['C', 5, null, 'x'.repeat(999)], historicoAfinacoes: 'nada' });
    assert.equal(s.tema, 'SISTEMA');
    assert.equal(s.notacao, 'auto');
    assert.equal(s.escrita, 'auto');
    assert.equal(s.rotulos, 'notas');
    assert.equal(s.canhoto, false);
    assert.equal(s.afinacao, prefs.PADRAO.afinacao);
    assert.equal(s.afinacaoId, 'violao');
    assert.equal(s.escalaMm, 650);
    assert.equal(s.capo, 0);
    assert.equal(s.casas, prefs.PADRAO.casas);
    assert.equal(s.subirMax, 0, 'limite de subir inválido volta a "nunca subir"');
    assert.equal(s.descerMax, prefs.PADRAO.descerMax);
    assert.ok(s.historicoCifras.every((x) => typeof x === 'string' && x.length <= 200) && s.historicoCifras.includes('C'));
    assert.deepEqual(s.historicoAfinacoes, []);
    assert.deepEqual(prefs.sanear(null).afinacao, 'E2 A2 D3 G3 B3 E4');
    // JSON estragado no armazenamento não derruba o app
    dados.set('sta:prefs', '{nao é json');
    assert.equal(prefs.carregar().afinacaoId, 'violao');
    dados.delete('sta:prefs');
    prefs.registrarNoHistorico('historicoCifras', 'Am7');
    prefs.registrarNoHistorico('historicoCifras', 'Am7');
    prefs.registrarNoHistorico('historicoCifras', ' G ');
    assert.deepEqual(prefs.carregar().historicoCifras, ['Am7', 'G']);
    for (let i = 0; i < 70; i++) prefs.registrarNoHistorico('historicoCifras', `C${i}`);
    assert.equal(prefs.carregar().historicoCifras.length, prefs.MAX_HISTORICO);
    prefs.apagar();
    assert.equal(dados.has('sta:prefs'), false);
  } finally { delete globalThis.localStorage; }
});

test('banco no aparelho: salva, não repete, renomeia, move, exporta, importa e apaga', async () => {
  const dados = new Map();
  globalThis.localStorage = { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, String(v)), removeItem: (k) => dados.delete(k) };
  try {
    const b = await import('../src/acordes/js/banco-local.js');
    const item = (cifra, casas) => ({ nome: cifra, cifra, afinacao: 'E2 A2 D3 G3 B3 E4', afinacaoId: 'violao', escalaMm: 650, capo: 0, casas });
    const a = b.salvarNoBanco(item('C', [-1, 3, 2, 0, 1, 0]));
    assert.equal(a.repetido, false);
    assert.equal(a.gravou, true);
    assert.equal(b.salvarNoBanco(item('C', [-1, 3, 2, 0, 1, 0])).repetido, true);
    const f = b.salvarNoBanco(item('F', [1, 3, 3, 2, 1, 1]));
    assert.equal(b.lerBanco().itens.length, 2);
    assert.ok(dados.has('sta:banco'));
    b.renomearNoBanco(a.item.id, 'Dó da roda');
    b.moverNoBanco(f.item.id, -1);
    assert.deepEqual(b.lerBanco().itens.map((x) => x.nome), ['F', 'Dó da roda']);
    const arquivo = b.exportarBanco();
    assert.equal(JSON.parse(arquivo).formato, b.FORMATO);
    b.apagarDoBanco(a.item.id);
    assert.equal(b.lerBanco().itens.length, 1);
    assert.deepEqual(b.importarParaOBanco(arquivo), { novos: 1, repetidos: 1, invalidos: 0 });
    assert.throws(() => b.importarParaOBanco('{"oi":1}'), /banco:formato/);
    assert.throws(() => b.importarParaOBanco('nao é json'), /banco:json/);
    assert.equal(b.lerBanco().itens.length, 2, 'importação recusada não mexe no banco');
    // armazenamento estragado: o banco abre vazio em vez de derrubar o app
    dados.set('sta:banco', '{"itens": "x"');
    assert.ok(Array.isArray(b.lerBanco().itens));
    b.apagarBanco();
    assert.equal(dados.has('sta:banco'), false);
    assert.equal(b.lerBanco().itens.length, 0);
  } finally { delete globalThis.localStorage; }
});

test('inversão: o cartão e o texto alternativo dizem a nota do baixo quando ela não é a tônica nem o baixo pedido', async () => {
  const { baixoDaPosicao, inversaoDaPosicao } = await import('../src/acordes/js/diagrama.js');
  const { nomeDoAcorde } = await import('../src/acordes/js/nucleo/cifra.js');
  const fsm7 = interpretarCifra('F#m7');
  const inv = posicaoDeCasas(violao, lerCasas('002222', 6), { acorde: fsm7 });
  const fund = posicaoDeCasas(violao, lerCasas('202220', 6), { acorde: fsm7 });
  assert.equal(baixoDaPosicao(inv).midi, 40);
  assert.equal(inversaoDaPosicao(fund, fsm7), null, 'tônica no baixo: nada a dizer');
  const baixo = inversaoDaPosicao(inv, fsm7);
  assert.equal(nomeNota(baixo, { tipo: 'letras', ascii: true }), 'E');
  assert.equal(nomeDoAcorde({ ...fsm7, baixo }, { ascii: true }), 'F#m7/E', 'a cifra resultante');
  // cifra com baixo: o baixo pedido não é inversão; outro baixo é
  const ce = interpretarCifra('C/E');
  assert.equal(inversaoDaPosicao(posicaoDeCasas(violao, lerCasas('032010', 6), { acorde: ce }), ce), null);
  assert.equal(nomeNota(inversaoDaPosicao(posicaoDeCasas(violao, lerCasas('332010', 6), { acorde: ce }), ce), { tipo: 'letras' }), 'G');
  assert.equal(inversaoDaPosicao(posicaoDeCasas(violao, lerCasas('xxxxxx', 6), { acorde: fsm7 }), fsm7), null);
  assert.equal(inversaoDaPosicao(inv, null), null);
  // a grafia do baixo segue o acorde: em mi bemol maior com sol no baixo é Sol; em dó menor com a terça no baixo é Mi♭ (não Ré♯)
  const cm = interpretarCifra('Cm');
  assert.equal(nomeNota(inversaoDaPosicao(posicaoDeCasas(violao, lerCasas('xx1013', 6), { acorde: cm }), cm), { tipo: 'letras', ascii: true }), 'Eb');
  const esperado = { 'pt-BR': ['baixo em Mi (F#m7/E)', 'inversão, com Mi no baixo'], en: ['E in the bass (F#m7/E)', 'inversion, with E in the bass'], es: ['bajo en Mi (F#m7/E)', 'inversión, con Mi en el bajo'],
    de: ['E im Bass (F#m7/E)', 'Umkehrung mit E im Bass'], fr: ['basse en Mi (F#m7/E)', 'renversement, avec Mi à la basse'] };
  for (const idioma of IDIOMAS) {
    const estilo = estiloDeNotas('auto', idioma);
    const nome = (n) => nomeNota(n, estilo);
    assert.equal(t('diagrama.baixoEm', { nota: nome(baixo), cifra: 'F#m7/E' }, idioma), esperado[idioma][0]);
    const alt = textoAlternativo(inv, { nome: 'F#m7', t: (c, p) => t(c, p, idioma), nomeNota: nome, baixo });
    assert.ok(alt.includes(esperado[idioma][1]), alt);
    assert.ok(!textoAlternativo(fund, { nome: 'F#m7', t: (c, p) => t(c, p, idioma), nomeNota: nome, baixo: inversaoDaPosicao(fund, fsm7) }).includes(esperado[idioma][1]));
  }
});

test('montador de acordes por toque: toda combinação de tônica, qualidade e baixo gera cifra válida nos cinco idiomas', async () => {
  const { QUALIDADES_PRINCIPAIS, QUALIDADES_EXTRAS, montarCifraPorPartes } = await import('../src/acordes/js/ui/componentes.js');
  const { escritaDeCifras } = await import('../src/acordes/js/i18n/index.js');
  const todas = [...QUALIDADES_PRINCIPAIS, ...QUALIDADES_EXTRAS];
  assert.ok(QUALIDADES_PRINCIPAIS.length >= 8 && QUALIDADES_EXTRAS.length >= 8);
  for (const idioma of IDIOMAS) {
    const alema = estiloDeNotas('auto', idioma).tipo === 'alema';
    const escrita = escritaDeCifras('auto', idioma);
    for (const suf of todas) {
      for (const pc of [0, 1, 6, 10, 11]) {
        const cifra = montarCifraPorPartes(pc, suf, { grafia: 'usual', baixoPc: (pc + 4) % 12, alema, escrita, ascii: true });
        const lido = interpretarCifra(cifra, { alema });
        assert.equal(lido.tonica.pc, pc, `${idioma} ${suf} -> ${cifra}`);
        assert.equal(lido.baixo?.pc, (pc + 4) % 12, `${idioma} baixo ${cifra}`);
      }
    }
  }
  // alemão: si = H, si bemol = B; brasileira: maj7 = 7M
  assert.equal(montarCifraPorPartes(11, '7', { alema: true, escrita: 'internacional', ascii: true }), 'H7');
  assert.equal(montarCifraPorPartes(10, 'maj7', { alema: true, escrita: 'internacional', ascii: true }), 'Bmaj7');
  assert.equal(montarCifraPorPartes(0, 'maj7', { alema: false, escrita: 'brasileira', ascii: true }), 'C7M');
  assert.equal(montarCifraPorPartes(0, '', { baixoPc: 0, alema: false, escrita: 'brasileira', ascii: true }), 'C', 'baixo igual à tônica é omitido');
});
