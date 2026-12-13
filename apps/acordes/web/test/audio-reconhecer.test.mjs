// Reconhecimento de acordes de ponta a ponta, com áudio sintetizado aqui mesmo (senoides com harmônicos e decaimento, ruído,
// batidas). Sintético confere a conta, não a qualidade em gravação de verdade: timbre real, voz, bateria, reverberação e mixagem
// não estão aqui.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ETAPAS, ErroAudio, PADROES, etapasDoReconhecimento, reconhecerAcordes, reconhecerAcordesAsync } from '../src/acordes/js/nucleo/audio/reconhecer.js';
import { tratarMensagem } from '../src/acordes/js/nucleo/audio/trabalhador.js';
import { interpretarCifra } from '../src/acordes/js/nucleo/cifra.js';
import { INTERVALOS, TIMBRES, lerCifraSimples, nomes, progressao, sintetizar } from './audio-sintese.mjs';

const TOL = 0.2; // tolerância das fronteiras, em segundos
const cents = (c) => 440 * 2 ** (c / 1200);
const codigo = (f) => { try { f(); } catch (e) { return e instanceof ErroAudio ? e.codigo : `outro:${e.message}`; } return null; };

/** Confere nomes e fronteiras de uma progressão em que cada acorde dura `dur`. */
function conferir(r, cifras, dur, rotulo = '') {
  assert.deepEqual(nomes(r), cifras, rotulo);
  r.acordes.forEach((a, i) => {
    assert.ok(Math.abs(a.inicio - i * dur) <= TOL, `${rotulo} início de ${a.acorde}: ${a.inicio}`);
    assert.ok(Math.abs(a.fim - (i + 1) * dur) <= TOL, `${rotulo} fim de ${a.acorde}: ${a.fim}`);
    assert.ok(a.confianca >= 0 && a.confianca <= 1);
  });
}

test('C–G–Am–F a 44,1 kHz: sequência, tempos, tom e afinação', () => {
  const cifras = ['C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F'];
  const x = sintetizar({ taxa: 44100, duracao: 16, eventos: progressao(cifras), ruido: 0.01 });
  const r = reconhecerAcordes(x, 44100);
  conferir(r, cifras, 2);
  assert.deepEqual([r.tom.nome, r.tom.tonica, r.tom.modo], ['C', 0, 'maior']);
  assert.ok(Math.abs(r.afinacao.cents) < 5, `afinação ${r.afinacao.cents}`);
  assert.equal(r.taxaAnalise, 11025);
  assert.equal(r.janela, 4096);
  assert.equal(r.duracao, 16);
  assert.deepEqual(r.acordes[2], { ...r.acordes[2], acorde: 'Am', tonica: 9, tipo: 'm', baixo: 9 });
  for (const a of r.acordes) assert.ok(a.confianca > 0.7, `${a.acorde} ${a.confianca}`);
});

test('gravação desafinada em +25, −30 e +45 cents: mesma sequência e o desvio é medido', () => {
  const cifras = ['C', 'G', 'Am', 'F', 'Dm', 'G', 'C'];
  for (const c of [25, -30, 45]) {
    const x = sintetizar({ duracao: 14, eventos: progressao(cifras), la4: cents(c), ruido: 0.01, timbre: TIMBRES.brilhante });
    const r = reconhecerAcordes(x, 22050);
    conferir(r, cifras, 2, `${c} cents`);
    assert.ok(Math.abs(r.afinacao.cents - c) < 6, `pedido ${c}, medido ${r.afinacao.cents}`);
    assert.ok(Math.abs(r.afinacao.hz - cents(c)) < 2);
    assert.equal(r.tom.nome, 'C');
  }
  // com o lá informado, a estimativa não é usada
  const x = sintetizar({ duracao: 4, eventos: progressao(['C', 'G']), la4: cents(25) });
  assert.equal(reconhecerAcordes(x, 22050, { la4: 446.4 }).afinacao.hz, 446.4);
});

test('acordes com sétima, diminuto e sus4 numa progressão; os nomes são cifras que o app lê', () => {
  const cifras = ['Dm7', 'G7', 'Cmaj7', 'Am7', 'E7', 'A7', 'Bdim', 'Dsus4'];
  for (const [forma, timbre] of [['violao', 'corda'], ['piano', 'brilhante']]) {
    const x = sintetizar({ duracao: 16, eventos: progressao(cifras, { forma }), ruido: 0.01, timbre: TIMBRES[timbre] });
    const r = reconhecerAcordes(x, 22050);
    conferir(r, cifras, 2, forma);
    for (const a of r.acordes) {
      const lido = interpretarCifra(a.acorde, { silabas: false });
      assert.equal(lido.tonica.pc, a.tonica);
      assert.deepEqual(lido.pcs, INTERVALOS[a.tipo].map((st) => (a.tonica + st) % 12).sort((p, q) => p - q));
    }
  }
});

test('tom com bemóis e com sustenidos: a grafia dos acordes acompanha', () => {
  const bemois = ['Eb', 'Bb', 'Cm', 'Ab', 'Eb'];
  const r1 = reconhecerAcordes(sintetizar({ duracao: 10, eventos: progressao(bemois) }), 22050);
  assert.deepEqual(nomes(r1), bemois);
  assert.equal(r1.tom.nome, 'Eb');
  const sustenidos = ['E', 'B', 'C#m', 'A', 'G#m', 'F#m', 'B', 'E'];
  const r2 = reconhecerAcordes(sintetizar({ duracao: 16, eventos: progressao(sustenidos) }), 22050);
  assert.deepEqual(nomes(r2), sustenidos);
  assert.equal(r2.tom.nome, 'E');
  const menor = ['Am', 'Dm', 'E7', 'Am'];
  assert.equal(reconhecerAcordes(sintetizar({ duracao: 8, eventos: progressao(menor) }), 22050).tom.nome, 'Am');
});

test('ruído forte e batidas a cada meio segundo não mudam a sequência; arpejo e trocas rápidas também saem', () => {
  const cifras = ['C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F'];
  const batidas = Array.from({ length: 32 }, (_, i) => ({ t: i * 0.5, amp: 0.6 }));
  const x = sintetizar({ duracao: 16, eventos: progressao(cifras), ruido: 0.15, batidas, la4: cents(-20) });
  conferir(reconhecerAcordes(x, 22050), cifras, 2, 'ruidoso');
  const arpejo = sintetizar({ duracao: 16, eventos: progressao(cifras, { arpejo: 0.15 }), ruido: 0.01 });
  assert.deepEqual(nomes(reconhecerAcordes(arpejo, 22050)), cifras, 'arpejo');
  const rapidas = ['C', 'G', 'Am', 'F', 'D', 'A', 'Bm', 'G'];
  const r = reconhecerAcordes(sintetizar({ duracao: 4.8, eventos: progressao(rapidas, { dur: 0.6 }) }), 22050);
  conferir(r, rapidas, 0.6, 'rápidas');
});

test('silêncio, ruído e batidas sozinhas não viram acorde; pausa entre acordes fica como intervalo', () => {
  assert.deepEqual(reconhecerAcordes(new Float32Array(22050 * 4), 22050), { acordes: [], tom: null, afinacao: { cents: 0, hz: 440, nitidez: 0 }, duracao: 4, taxaAnalise: 11025, janela: 4096, salto: 0.09297, quadros: 44 });
  assert.deepEqual(nomes(reconhecerAcordes(sintetizar({ duracao: 6, eventos: [], ruido: 0.3 }), 22050)), []);
  const batidas = Array.from({ length: 12 }, (_, i) => ({ t: i * 0.5 }));
  assert.deepEqual(nomes(reconhecerAcordes(sintetizar({ duracao: 6, eventos: [], batidas }), 22050)), []);
  const x = sintetizar({ duracao: 12, eventos: progressao(['C', 'G', 'Am'], { dur: 2, pausa: 1.5, inicio: 1 }), ruido: 0.002, timbre: TIMBRES.orgao });
  const r = reconhecerAcordes(x, 22050);
  assert.deepEqual(nomes(r), ['C', 'G', 'Am']);
  r.acordes.forEach((a, i) => {
    assert.ok(Math.abs(a.inicio - (1 + i * 3.5)) <= 0.3 && Math.abs(a.fim - (3 + i * 3.5)) <= 0.3, `${a.acorde} ${a.inicio}–${a.fim}`);
    if (i) assert.ok(a.inicio - r.acordes[i - 1].fim > 0.8, 'a pausa aparece');
  });
});

test('outras taxas de amostragem (8, 16, 48 e 96 kHz) dão a mesma sequência', () => {
  const cifras = ['C', 'G', 'Am', 'F'];
  for (const [taxa, analise] of [[8000, 8000], [16000, 16000], [48000, 12000], [96000, 10666.7]]) {
    const r = reconhecerAcordes(sintetizar({ taxa, duracao: 8, eventos: progressao(cifras) }), taxa);
    conferir(r, cifras, 2, `${taxa} Hz`);
    assert.equal(r.taxaAnalise, analise);
  }
});

test('inversões (opção): C/E, D/F#, Am/C, G/B e C/G saem com o baixo; acorde em posição fundamental fica sem barra', () => {
  const eventos = [[40, 48, 52, 55, 60], [43, 50, 55, 59, 62], [42, 50, 57, 62, 66], [48, 57, 60, 64, 69], [47, 55, 62, 67, 71], [43, 48, 52, 55, 60, 64]]
    .map((notas, i) => ({ inicio: i * 2, dur: 2, notas }));
  for (const timbre of ['corda', 'suave', 'brilhante']) {
    const x = sintetizar({ duracao: 12, eventos, timbre: TIMBRES[timbre], ruido: 0.01 });
    assert.deepEqual(nomes(reconhecerAcordes(x, 22050, { inversoes: true })), ['C/E', 'G', 'D/F#', 'Am/C', 'G/B', 'C/G'], timbre);
    const sem = reconhecerAcordes(x, 22050);
    assert.deepEqual(nomes(sem), ['C', 'G', 'D', 'Am', 'G', 'C'], 'por padrão não escreve a barra');
    assert.deepEqual(sem.acordes.map((a) => a.baixo), [4, 7, 6, 0, 11, 7], 'mas informa o baixo');
  }
  for (const a of reconhecerAcordes(sintetizar({ duracao: 12, eventos }), 22050, { inversoes: true }).acordes) assert.equal(interpretarCifra(a.acorde).baixo?.pc ?? a.tonica, a.baixo);
  const fundamental = ['C', 'G', 'Am', 'F', 'Dm7', 'G7', 'Cmaj7', 'E7'];
  for (const forma of ['violao', 'piano']) {
    const x = sintetizar({ duracao: 16, eventos: progressao(fundamental, { forma }), ruido: 0.01 });
    assert.deepEqual(nomes(reconhecerAcordes(x, 22050, { inversoes: true })), fundamental, forma);
  }
});

test('taxa de acerto por tipo de acorde: 12 tônicas × 7 tipos em 8 condições sintéticas', (t) => {
  const NOTAS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const ordem = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
  const batidas = Array.from({ length: 36 }, (_, i) => ({ t: i * 0.5, amp: 0.5 }));
  const condicoes = [
    ['violao', 'corda', {}], ['violao', 'brilhante', {}], ['violao', 'suave', {}], ['piano', 'corda', {}], ['piano', 'orgao', {}],
    ['fechado', 'brilhante', {}], ['fechado', 'orgao', {}], ['violao', 'corda', { ruido: 0.05, la4: cents(-30), batidas }]
  ];
  const certos = {};
  const erros = [];
  let total = 0;
  for (const tipo of Object.keys(INTERVALOS)) {
    certos[tipo] = 0;
    condicoes.forEach(([forma, timbre, extra], c) => {
      const cifras = ordem.map((r) => NOTAS[r] + tipo);
      const x = sintetizar({ duracao: 18, eventos: progressao(cifras, { dur: 1.5, forma }), timbre: TIMBRES[timbre], semente: 11 + c, ...extra });
      const r = reconhecerAcordes(x, 22050);
      cifras.forEach((cifra, i) => {
        const meio = i * 1.5 + 0.75;
        const a = r.acordes.find((s) => s.inicio <= meio && s.fim > meio);
        const esperado = lerCifraSimples(cifra);
        total++;
        if (a && a.tonica === esperado.tonica && a.tipo === esperado.tipo) certos[tipo]++; else erros.push(`${cifra}→${a ? a.acorde : '∅'} (${forma}, ${timbre})`);
      });
    });
  }
  const porTipo = 12 * condicoes.length;
  const linhas = Object.entries(certos).map(([tipo, n]) => `${tipo || 'maior'} ${n}/${porTipo}`);
  t.diagnostic(`acerto por tipo (sintético): ${linhas.join(' · ')} · total ${total - erros.length}/${total}`);
  if (erros.length) t.diagnostic(`erros: ${erros.join(', ')}`);
  for (const [tipo, n] of Object.entries(certos)) assert.ok(n / porTipo >= 0.9, `${tipo || 'maior'}: ${n}/${porTipo}`);
  assert.ok((total - erros.length) / total >= 0.95);
});

test('progresso crescente por etapas; cancelamento no modo direto e no assíncrono', async () => {
  const x = sintetizar({ taxa: 44100, duracao: 20, eventos: progressao(['C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G']) });
  const passos = [];
  const direto = reconhecerAcordes(x, 44100, { aoProgresso: (p) => passos.push(p) });
  assert.ok(passos.length > 10);
  assert.deepEqual([...new Set(passos.map((p) => p.etapa))], [...ETAPAS]);
  passos.forEach((p, i) => assert.ok(p.progresso >= 0 && p.progresso <= 1 && (i === 0 || p.progresso >= passos[i - 1].progresso)));
  assert.equal(passos.at(-1).progresso, 1);

  let chamadas = 0;
  assert.equal(codigo(() => reconhecerAcordes(x, 44100, { cancelado: () => ++chamadas > 5 })), 'cancelado');
  assert.equal(chamadas, 6, 'para no primeiro passo depois do pedido');

  const vistos = [];
  const pelaFila = await reconhecerAcordesAsync(x, 44100, { fatiaMs: 0, aoProgresso: (p) => vistos.push(p.progresso) });
  assert.deepEqual(pelaFila, direto, 'o modo assíncrono dá o mesmo resultado');
  assert.ok(vistos.length > 10);

  const controle = new AbortController();
  let avisos = 0;
  const promessa = reconhecerAcordesAsync(x, 44100, { fatiaMs: 0, sinal: controle.signal, aoProgresso: () => { if (++avisos === 3) controle.abort(); } });
  await assert.rejects(promessa, (e) => e instanceof ErroAudio && e.codigo === 'cancelado');
  assert.equal(avisos, 3, 'depois de abortar não há mais avisos');
  const jaAbortado = new AbortController();
  jaAbortado.abort();
  await assert.rejects(reconhecerAcordesAsync(x, 44100, { sinal: jaAbortado.signal }), (e) => e.codigo === 'cancelado');

  const ger = etapasDoReconhecimento(x, 44100);
  assert.deepEqual(ger.next().value, { etapa: 'decimar', progresso: 0 });
  assert.equal(ger.return().done, true, 'quem itera pode largar o gerador no meio');
});

test('worker: mensagens de análise, progresso, resultado, erro e cancelamento', async () => {
  const x = sintetizar({ duracao: 8, eventos: progressao(['C', 'G', 'Am', 'F']) });
  const respostas = [];
  await tratarMensagem({ tipo: 'analisar', id: 7, amostras: x, taxa: 22050, opcoes: { fatiaMs: 0, inversoes: true } }, (m) => respostas.push(m));
  const fim = respostas.at(-1);
  assert.deepEqual([fim.tipo, fim.id, nomes(fim.resultado)], ['resultado', 7, ['C', 'G', 'Am', 'F']]);
  assert.ok(respostas.length > 3 && respostas.slice(0, -1).every((m) => m.tipo === 'progresso' && m.id === 7 && ETAPAS.includes(m.etapa)));
  assert.doesNotThrow(() => structuredClone(fim), 'o resultado passa por postMessage');

  const ruins = [];
  await tratarMensagem({ tipo: 'analisar', id: 8, amostras: [1, 2, 3], taxa: 22050 }, (m) => ruins.push(m));
  await tratarMensagem({ tipo: 'analisar', id: 9, amostras: x, taxa: 10 }, (m) => ruins.push(m));
  assert.deepEqual(ruins, [{ tipo: 'erro', id: 8, codigo: 'amostras' }, { tipo: 'erro', id: 9, codigo: 'taxa' }]);

  const cancelado = [];
  const andamento = tratarMensagem({ tipo: 'analisar', id: 10, amostras: x, taxa: 22050, opcoes: { fatiaMs: 0 } }, (m) => {
    cancelado.push(m);
    if (cancelado.length === 2) tratarMensagem({ tipo: 'cancelar' }, () => {});
  });
  await andamento;
  assert.deepEqual(cancelado.at(-1), { tipo: 'erro', id: 10, codigo: 'cancelado' });
  await tratarMensagem(null, () => assert.fail());
  await tratarMensagem({ tipo: 'outra' }, () => assert.fail());
});

test('entradas recusadas com código: amostras, taxa, curto, longo', () => {
  const x = new Float32Array(22050);
  assert.equal(codigo(() => reconhecerAcordes([0, 1], 22050)), 'amostras');
  assert.equal(codigo(() => reconhecerAcordes(null, 22050)), 'amostras');
  assert.equal(codigo(() => reconhecerAcordes(x, 0)), 'taxa');
  assert.equal(codigo(() => reconhecerAcordes(x, NaN)), 'taxa');
  assert.equal(codigo(() => reconhecerAcordes(x.subarray(0, 5000), 22050)), 'curto');
  assert.equal(codigo(() => reconhecerAcordes(x, 22050, { duracaoMaxima: 0.6 })), 'longo');
  assert.equal(PADROES.inversoes, false);
  // amostras inválidas (NaN) no meio não derrubam a análise
  const sujo = sintetizar({ duracao: 8, eventos: progressao(['C', 'G', 'Am', 'F']) });
  sujo[30000] = NaN;
  assert.deepEqual(nomes(reconhecerAcordes(sujo, 22050)), ['C', 'G', 'Am', 'F']);
});

test('desempenho: 4 minutos a 44,1 kHz', (t) => {
  const cifras = ['C', 'G', 'Am', 'F', 'Dm7', 'G7', 'Cmaj7', 'Am7', 'F', 'G', 'Em', 'Am', 'Dm', 'G7', 'C'];
  const bloco = sintetizar({ taxa: 44100, duracao: 30, eventos: progressao(cifras), ruido: 0.01 });
  const x = new Float32Array(44100 * 240);
  for (let i = 0; i < 8; i++) x.set(bloco, i * bloco.length);
  reconhecerAcordes(x.subarray(0, 44100 * 10), 44100); // aquece o JIT
  const t0 = performance.now();
  const r = reconhecerAcordes(x, 44100);
  const ms = performance.now() - t0;
  t.diagnostic(`4 min a 44,1 kHz: ${Math.round(ms)} ms, ${r.quadros} quadros, ${r.acordes.length} trechos`);
  assert.ok(ms < 15000, `${Math.round(ms)} ms`);
  assert.equal(r.duracao, 240);
  // cada volta do bloco tem os 15 acordes; o C do fim emenda com o C do começo da volta seguinte
  assert.deepEqual(nomes(r).slice(0, 15), cifras);
  assert.equal(r.acordes.length, 8 * 14 + 1);
  assert.equal(r.tom.nome, 'C');
});
