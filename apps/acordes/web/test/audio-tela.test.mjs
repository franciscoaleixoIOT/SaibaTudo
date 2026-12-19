// Áudio na tela Música: a ponte entre a tela e o reconhecimento (decodificar, worker, queda para a própria tela, cancelar, erros),
// a "música" montada com os trechos e as garantias de que o arquivo não sai do aparelho nem é guardado. Som sintetizado aqui.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lerFonte } from './apoio.mjs';
import { progressao, sintetizar } from './audio-sintese.mjs';
import { ErroDeAnalise, MAX_ARQUIVO_MB, MAX_MINUTOS, analisarAmostras, decodificarArquivo, trechosDoResultado } from '../src/acordes/js/audio-analise.js';
import { CATALOGOS, IDIOMAS, t } from '../src/acordes/js/i18n/index.js';
import { PADROES } from '../src/acordes/js/nucleo/audio/reconhecer.js';
import { tratarMensagem } from '../src/acordes/js/nucleo/audio/trabalhador.js';
import { analiseDeTrechos, formatarTempo, reescreverPartes, textoDaMusica, transporMusica } from '../src/acordes/js/nucleo/musica.js';
import { nomeDoAcorde } from '../src/acordes/js/nucleo/cifra.js';

const semComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const TAXA = 11025;
const som = (cifras, dur = 1.5) => sintetizar({ taxa: TAXA, duracao: cifras.length * dur, eventos: progressao(cifras, { dur }) });
const codigoDe = async (promessa) => { try { await promessa; return null; } catch (e) { return e instanceof ErroDeAnalise ? e.codigo : `outro:${e}`; } };

/** Worker de mentira que roda o trabalhador de verdade (tratarMensagem) e registra o que recebeu. */
function workerFalso() {
  const w = { terminado: false, transferidos: null, mensagens: [], onmessage: null, onerror: null,
    postMessage(m, transferir) {
      w.transferidos = transferir;
      w.mensagens.push(m);
      tratarMensagem(m, (resposta) => { if (!w.terminado) w.onmessage?.({ data: resposta }); });
    },
    terminate() { w.terminado = true; } };
  return w;
}

test('tempo em m:ss e música montada com os trechos do áudio: mesma forma da música colada, com início e fim em cada acorde', () => {
  assert.deepEqual([0, 5.9, 1.95, 65.4, 600, -3, NaN].map(formatarTempo), ['0:00', '0:06', '0:02', '1:05', '10:00', '0:00', '0:00']);
  const trechos = [{ inicio: 0, fim: 2, acorde: 'C' }, { inicio: 2, fim: 4, acorde: 'Am' }, { inicio: 4, fim: 6, acorde: 'F#m7' }, { inicio: 61, fim: 63, acorde: 'C' }, { inicio: 63, fim: 65, acorde: 'Bb/D' }];
  const a = analiseDeTrechos(trechos, { porLinha: 2, largura: 8 });
  assert.equal(a.gerada, true);
  assert.deepEqual(a.linhas.map((l) => l.tipo), ['acordes', 'acordes', 'acordes']);
  assert.deepEqual(a.linhas.map((l) => l.texto), ['0:00 C       0:02 Am', '0:04 F#m7    1:01 C', '1:03 Bb/D']);
  assert.equal(textoDaMusica(a), '0:00 C       0:02 Am\n0:04 F#m7    1:01 C\n1:03 Bb/D');
  assert.deepEqual(a.acordes.map((x) => [x.escrito, x.vezes]), [['C', 2], ['Am', 1], ['F#m7', 1], ['Bb/D', 1]], 'acorde repetido conta uma vez só na lista');
  assert.ok(a.acordes.every((x) => x.acorde && !x.erro));
  const cifras = a.linhas.flatMap((l) => l.partes.filter((p) => p.tipo === 'acorde'));
  assert.deepEqual(cifras.map((p) => [p.inicio, p.fim, p.indice]), [[0, 2, 0], [2, 4, 1], [4, 6, 2], [61, 63, 0], [63, 65, 3]]);
  // transposição pelo mesmo caminho da música colada: a hora continua no lugar e o tempo vai junto com o acorde
  const tr = transporMusica(a, 2);
  const linha = reescreverPartes(a.linhas[1].partes, (p) => nomeDoAcorde(tr.acordes[p.indice], { ascii: true }));
  assert.equal(linha.map((p) => p.texto).join(''), '0:04 G#m7    1:01 D');
  assert.deepEqual(linha.filter((p) => p.tipo === 'acorde').map((p) => p.inicio), [4, 61]);
  // entradas estranhas não quebram
  assert.deepEqual(analiseDeTrechos(null).linhas, []);
  assert.deepEqual(analiseDeTrechos([{ inicio: 0, fim: 1, acorde: '' }, { inicio: 1, fim: 2 }]).acordes, []);
  const ruim = analiseDeTrechos([{ inicio: 0, fim: 1, acorde: 'Xyz' }]);
  assert.equal(ruim.acordes[0].acorde, null);
  assert.ok(ruim.acordes[0].erro);
});

test('trechos do resultado: grafia do tom, inversões só quando pedidas, vizinhos iguais unidos', () => {
  const resultado = { tom: { tonica: 5, modo: 'maior' }, acordes: [
    { inicio: 0, fim: 2, tonica: 5, tipo: '', baixo: 5 },
    { inicio: 2, fim: 4, tonica: 5, tipo: '', baixo: 9 },
    { inicio: 4, fim: 6, tonica: 10, tipo: 'maj7', baixo: null },
    { inicio: 7, fim: 9, tonica: 10, tipo: 'maj7', baixo: null },
    { inicio: 9, fim: 11, tonica: 2, tipo: 'm7', baixo: 2 }] };
  assert.deepEqual(trechosDoResultado(resultado), [{ inicio: 0, fim: 4, acorde: 'F' }, { inicio: 4, fim: 6, acorde: 'Bbmaj7' }, { inicio: 7, fim: 9, acorde: 'Bbmaj7' }, { inicio: 9, fim: 11, acorde: 'Dm7' }],
    'fá maior escreve si bemol; o silêncio entre dois trechos iguais não é engolido');
  assert.deepEqual(trechosDoResultado(resultado, { inversoes: true }).slice(0, 2), [{ inicio: 0, fim: 2, acorde: 'F' }, { inicio: 2, fim: 4, acorde: 'F/A' }]);
  assert.deepEqual(trechosDoResultado({ tom: { tonica: 9, modo: 'maior' }, acordes: [{ inicio: 0, fim: 1, tonica: 1, tipo: 'm', baixo: null }] }), [{ inicio: 0, fim: 1, acorde: 'C#m' }]);
  assert.deepEqual(trechosDoResultado(null), []);
  // todo nome que sai daqui é lido pelo leitor de cifras do app
  const nomes = [];
  for (let k = 0; k < 12; k++) for (const tipo of ['', 'm', '7', 'maj7', 'm7', 'dim', 'sus4']) nomes.push({ inicio: nomes.length, fim: nomes.length + 1, tonica: k, tipo, baixo: (k + 7) % 12 });
  for (const tom of [null, { tonica: 3, modo: 'maior' }, { tonica: 4, modo: 'menor' }]) {
    const a = analiseDeTrechos(trechosDoResultado({ tom, acordes: nomes }, { inversoes: true }));
    assert.equal(a.acordes.length, 84);
    assert.deepEqual(a.acordes.filter((x) => !x.acorde).map((x) => x.escrito), []);
  }
});

test('com worker: as amostras são transferidas, o progresso chega e o resultado traz os acordes do som sintetizado', async () => {
  const amostras = som(['C', 'G', 'Am', 'F']);
  const buffer = amostras.buffer;
  let worker = null;
  const progresso = [];
  const exec = analisarAmostras(amostras, TAXA, { criarWorker: () => (worker = workerFalso()), aoProgresso: (p) => progresso.push(p) });
  assert.equal(exec.comWorker, true);
  assert.deepEqual(worker.transferidos, [buffer], 'o buffer vai como transferível (sem cópia)');
  assert.equal(worker.mensagens[0].tipo, 'analisar');
  const r = await exec.promessa;
  assert.deepEqual(trechosDoResultado(r).map((x) => x.acorde), ['C', 'G', 'Am', 'F']);
  assert.equal(worker.terminado, true, 'o worker é encerrado ao terminar');
  assert.ok(progresso.length > 0 && progresso.every((p) => ['decimar', 'espectro', 'acordes'].includes(p.etapa) && p.progresso >= 0 && p.progresso <= 1));
  assert.deepEqual(progresso.map((p) => p.progresso), progresso.map((p) => p.progresso).sort((a, b) => a - b), 'o progresso só cresce');
});

test('cancelar encerra o worker na hora; worker que quebra ou erro do núcleo viram código para a tela', async () => {
  let worker = null;
  const exec = analisarAmostras(som(['C', 'G']), TAXA, { criarWorker: () => (worker = workerFalso()) });
  exec.cancelar();
  assert.equal(await codigoDe(exec.promessa), 'cancelado');
  assert.equal(worker.terminado, true);
  exec.cancelar(); // de novo não faz nada

  // o arquivo do worker não carregou (offline sem cache, navegador sem worker de módulo): a tela tenta sem worker
  const quebrado = { postMessage() {}, terminate() { this.terminado = true; } };
  const e2 = analisarAmostras(som(['C']), TAXA, { criarWorker: () => quebrado });
  let evitou = false;
  quebrado.onerror({ preventDefault: () => { evitou = true; } });
  assert.equal(await codigoDe(e2.promessa), 'trabalhador');
  assert.ok(evitou && quebrado.terminado);

  // postMessage que lança (amostras que não podem ser transferidas)
  const recusa = { postMessage() { throw new Error('não transfere'); }, terminate() {} };
  assert.equal(await codigoDe(analisarAmostras(som(['C']), TAXA, { criarWorker: () => recusa }).promessa), 'trabalhador');

  // códigos do núcleo passam; código desconhecido vira "interno"
  assert.equal(await codigoDe(analisarAmostras(new Float32Array(100), TAXA, { criarWorker: workerFalso }).promessa), 'curto');
  assert.equal(await codigoDe(analisarAmostras(som(['C']), 10, { criarWorker: workerFalso }).promessa), 'taxa');
  const estranho = { postMessage() { this.onmessage({ data: { tipo: 'erro', id: 1, codigo: '<b>oi</b>' } }); }, terminate() {} };
  assert.equal(await codigoDe(analisarAmostras(som(['C']), TAXA, { criarWorker: () => estranho }).promessa), 'interno');
  // resposta de outro pedido é ignorada
  const outro = { postMessage() { this.onmessage({ data: { tipo: 'resultado', id: 7, resultado: {} } }); this.onmessage({ data: { tipo: 'erro', id: 1, codigo: 'longo' } }); }, terminate() {} };
  assert.equal(await codigoDe(analisarAmostras(som(['C']), TAXA, { criarWorker: () => outro }).promessa), 'longo');
});

test('sem worker (não pôde ser criado, ou a tela pediu): a conta roda na própria tela, em fatias, e pode ser cancelada', async () => {
  const progresso = [];
  const exec = analisarAmostras(som(['D', 'A', 'Bm', 'G']), TAXA, { criarWorker: () => { throw new Error('sem worker'); }, aoProgresso: (p) => progresso.push(p), opcoes: { fatiaMs: 0 } });
  assert.equal(exec.comWorker, false);
  const r = await exec.promessa;
  assert.deepEqual(trechosDoResultado(r).map((x) => x.acorde), ['D', 'A', 'Bm', 'G']);
  assert.ok(progresso.length > 3);

  let criou = false;
  const e2 = analisarAmostras(som(['C', 'G']), TAXA, { semWorker: true, criarWorker: () => { criou = true; return workerFalso(); }, opcoes: { fatiaMs: 0 } });
  assert.equal(criou, false);
  e2.cancelar();
  assert.equal(await codigoDe(e2.promessa), 'cancelado');
  assert.equal(await codigoDe(analisarAmostras(new Float32Array(10), TAXA, { semWorker: true }).promessa), 'curto');
  assert.equal(await codigoDe(analisarAmostras([1, 2, 3], TAXA, { semWorker: true }).promessa), 'amostras');
});

test('decodificar: mistura os canais, fecha o contexto e traduz as falhas em códigos', async () => {
  const fechados = [];
  const contexto = (buffer, { falha = false } = {}) => class {
    constructor(o) { this.opcoes = o; }
    async decodeAudioData(dados) { if (falha) throw new Error('formato'); assert.ok(dados instanceof ArrayBuffer); return buffer; }
    async close() { fechados.push(this.opcoes); }
  };
  const arquivo = (bytes = 8, extra = {}) => ({ size: bytes, arrayBuffer: async () => new ArrayBuffer(bytes), ...extra });
  const esq = Float32Array.of(1, 0, 1, 0);
  const dir = Float32Array.of(0, 1, 1, 0);
  const estereo = { numberOfChannels: 2, sampleRate: 22050, duration: 4 / 22050, getChannelData: (c) => (c ? dir : esq) };
  const r = await decodificarArquivo(arquivo(), { Contexto: contexto(estereo) });
  assert.deepEqual([[...r.amostras], r.taxa], [[0.5, 0.5, 1, 0], 22050]);
  assert.equal(fechados.length, 1);
  assert.equal(fechados[0].sampleRate, 22050, 'pede ao navegador uma taxa menor: menos memória');
  // um canal: cópia (o que vai ser transferido ao worker não é o buffer do navegador)
  const mono = { numberOfChannels: 1, sampleRate: 44100, duration: 1, getChannelData: () => esq };
  const m = await decodificarArquivo(arquivo(), { Contexto: contexto(mono) });
  assert.deepEqual([...m.amostras], [...esq]);
  assert.notEqual(m.amostras, esq);
  assert.notEqual(m.amostras.buffer, esq.buffer);

  assert.equal(await codigoDe(decodificarArquivo(arquivo(), { Contexto: contexto(null, { falha: true }) })), 'decodificar');
  assert.equal(fechados.length, 3, 'o contexto é fechado também quando a decodificação falha');
  assert.equal(await codigoDe(decodificarArquivo(arquivo(), { Contexto: null })), 'semSuporte');
  assert.equal(await codigoDe(decodificarArquivo(null, { Contexto: contexto(mono) })), 'decodificar');
  assert.equal(await codigoDe(decodificarArquivo(arquivo(8, { size: MAX_ARQUIVO_MB * 1024 * 1024 + 1 }), { Contexto: contexto(mono) })), 'grande');
  // navegador que não aceita a taxa pedida: tenta sem opção
  let tentativas = 0;
  const Exigente = class extends contexto(mono) { constructor(o) { tentativas++; if (o) throw new Error('taxa'); super(o); } };
  assert.deepEqual([...(await decodificarArquivo(arquivo(), { Contexto: Exigente })).amostras], [...esq]);
  assert.equal(tentativas, 2);
  assert.equal(MAX_MINUTOS, PADROES.duracaoMaxima / 60);
});

test('o arquivo de áudio não sai do aparelho nem é guardado; a tela usa worker de módulo do próprio site', () => {
  const ponte = semComentarios(lerFonte('js/audio-analise.js'));
  // na tela, 'audio/*' parece começo de comentário: tira-se só o comentário de linha
  const tela = lerFonte('js/ui/musica.js').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  for (const [nome, fonte] of [['audio-analise.js', ponte], ['ui/musica.js', tela]]) {
    assert.doesNotMatch(fonte, /\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|importScripts/, `${nome}: sem rede`);
    assert.doesNotMatch(fonte, /getUserMedia|MediaRecorder|mediaDevices/, `${nome}: sem microfone`);
    assert.doesNotMatch(fonte, /indexedDB|caches\.open|FileReader|showSaveFilePicker/, `${nome}: o arquivo não é guardado`);
  }
  assert.doesNotMatch(ponte, /localStorage|sessionStorage|document\.|\bt\(/, 'a ponte não guarda nada, não mexe na página e não tem texto');
  assert.match(ponte, /new Worker\(new URL\('\.\/nucleo\/audio\/trabalhador\.js', import\.meta\.url\), \{ type: 'module' \}\)/);
  assert.match(ponte, /\[amostras\.buffer\]/);
  // o que a tela grava em sta:musica são só nome, texto, transposição, obra do acervo e o resultado estimado do áudio (nunca o arquivo nem url blob:)
  assert.match(tela, /gravarMusica\(\{ nome: campoNome\.value, texto: campo\.value, tom: tomDoTexto, acervo: obraDoTexto, audio \}\)/);
  assert.equal(tela.match(/gravarMusica\(/g).length, 1);
  // o endereço blob: do player é revogado ao limpar, ao trocar de música e ao sair da tela
  assert.equal(tela.match(/createObjectURL\(/g).length, 1);
  assert.match(tela, /URL\.revokeObjectURL\(au\.url\)/);
  assert.match(tela, /pendente = \(\) => \{ tarefa\?\.cancelar\(\); soltarAudio\(\); \}/);
  assert.match(tela, /type: 'file', accept: 'audio\/\*'/);
  // os núcleos de áudio continuam puros
  for (const f of ['fft', 'croma', 'gabaritos', 'tom', 'reconhecer']) {
    assert.doesNotMatch(semComentarios(lerFonte(`js/nucleo/audio/${f}.js`)), /document\.|localStorage|\bfetch\s*\(|AudioContext|i18n/, `nucleo/audio/${f}.js`);
  }
});

test('textos do áudio nos cinco idiomas: etapas, erros de cada código, aviso com os tipos reconhecidos e privacidade', async () => {
  const { chaveDoErroDeAudio } = await import('../src/acordes/js/ui/musica.js');
  const codigos = ['amostras', 'interno', 'taxa', 'curto', 'longo', 'cancelado', 'decodificar', 'semSuporte', 'grande', 'nenhum', 'trabalhador', '<x>', null];
  assert.deepEqual(codigos.map(chaveDoErroDeAudio), ['interno', 'interno', 'taxa', 'curto', 'longo', 'cancelado', 'decodificar', 'semSuporte', 'grande', 'nenhum', 'interno', 'interno', 'interno']);
  for (const idioma of IDIOMAS) {
    const audio = CATALOGOS[idioma].musica.audio;
    assert.deepEqual(Object.keys(audio.etapas), ['ler', 'decimar', 'espectro', 'acordes'], idioma);
    for (const codigo of codigos) {
      const texto = t(`musica.audio.erros.${chaveDoErroDeAudio(codigo)}`, { min: MAX_MINUTOS, mb: MAX_ARQUIVO_MB }, idioma);
      assert.ok(texto.length > 10 && !/[{}]|musica\.audio/.test(texto), `${idioma} ${codigo}: ${texto}`);
    }
    assert.match(t('musica.audio.erros.longo', { min: 25, mb: 1 }, idioma), /25/);
    assert.match(t('musica.audio.erros.grande', { min: 1, mb: 150 }, idioma), /150/);
    for (const tipo of ['7', 'maj7', 'm7', 'dim', 'sus4']) assert.ok(audio.aviso.includes(tipo), `${idioma}: o aviso diz que reconhece ${tipo}`);
    assert.match(t('musica.audio.afinacaoValor', { hz: '442', cents: '+8' }, idioma), /= 442 Hz \(\+8 /);
    assert.equal(t('musica.audio.arquivo', { nome: '<b>a.mp3</b>' }, idioma).includes('<b>a.mp3</b>'), true, 'o nome do arquivo é texto');
    assert.equal(CATALOGOS[idioma].sobre.limites.itens.length, 5, `${idioma}: a tela Sobre diz que os acordes do áudio são estimativa`);
  }
  assert.match(CATALOGOS['pt-BR'].config.privacidadeTexto, /arquivo de áudio.*não é guardado nem enviado/);
  assert.match(CATALOGOS['pt-BR'].sobre.privacidade.texto, /arquivo de áudio.*não é guardado nem enviado/);
});

test('persistência do resultado do áudio em sta:musica: guarda só os acordes estimados, limpa e saneia entradas inválidas', async () => {
  const dados = new Map();
  globalThis.localStorage = { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, String(v)), removeItem: (k) => dados.delete(k) };
  try {
    const ml = await import('../src/acordes/js/musica-local.js');
    const resultado = {
      tom: { tonica: 0, modo: 'maior', nome: 'C' },
      afinacao: { hz: 441.2, cents: 4.7 },
      acordes: [{ inicio: 0, fim: 2.5, tonica: 0, tipo: '', baixo: 4 }, { inicio: 2.5, fim: 5, tonica: 9, tipo: 'm', baixo: null }]
    };
    assert.equal(ml.gravarMusica({ nome: '', texto: '', tom: 0, acervo: '', audio: { nome: 'ensaio.mp3', tom: 2, inversoes: true, resultado, url: 'blob:ignorado' } }), true);
    const lida = ml.lerMusica();
    assert.equal(lida.audio.nome, 'ensaio.mp3');
    assert.equal(lida.audio.tom, 2);
    assert.equal(lida.audio.inversoes, true);
    assert.equal('url' in lida.audio, false, 'endereço blob: nunca é persistido');
    assert.equal(lida.audio.resultado.acordes.length, 2);
    assert.equal(ml.sanearMusica({ audio: { nome: 'x', resultado: { acordes: [{ inicio: 'ruim' }] } } }).audio, null);
    ml.apagarMusica();
    assert.equal(ml.lerMusica().audio, null);
    assert.equal(dados.has('sta:musica'), false);
  } finally { delete globalThis.localStorage; }
});
