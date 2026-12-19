// Ponte entre a tela Música e o reconhecimento de acordes por áudio (nucleo/audio/): decodifica o arquivo escolhido por quem usa,
// roda a conta num Web Worker (ou na própria tela, em fatias, quando o worker não pode ser criado) e prepara os trechos para a tela.
// O arquivo nunca sai do aparelho: não há rede aqui; ele é lido na memória, analisado e descartado. Nada do áudio é guardado.
import { misturarMono } from './nucleo/audio/fft.js';
import { ErroAudio, PADROES, reconhecerAcordesAsync } from './nucleo/audio/reconhecer.js';
import { grafiaDoTom } from './nucleo/audio/tom.js';

/** Arquivo maior que isto nem é lido (a decodificação ocupa várias vezes o tamanho do arquivo na memória). */
export const MAX_ARQUIVO_MB = 150;
/** Duração máxima aceita pelo reconhecimento, em minutos (para a mensagem de erro). */
export const MAX_MINUTOS = Math.round(PADROES.duracaoMaxima / 60);
/** Taxa pedida ao decodificador: metade da memória de 44,1 kHz e sobra para a faixa analisada (até 1760 Hz). */
const TAXA_DE_DECODIFICACAO = 22050;

/**
 * Falha da análise. `codigo`: os de ErroAudio (amostras, taxa, curto, longo, cancelado), 'interno', e os daqui: 'semSuporte' (navegador
 * sem decodificador), 'grande' (arquivo), 'decodificar' (não é áudio que o navegador abra), 'nenhum' (nenhum acorde), 'trabalhador'
 * (o worker não carregou: quem chama tenta de novo com `semWorker`).
 */
export class ErroDeAnalise extends Error {
  constructor(codigo) { super(`analise:${codigo}`); this.name = 'ErroDeAnalise'; this.codigo = codigo; }
}
const CODIGOS_DO_NUCLEO = new Set(['amostras', 'taxa', 'curto', 'longo', 'cancelado', 'interno']);

/**
 * Decodifica um arquivo de áudio (File/Blob) em amostras mono. Usa o decodificador do navegador (AudioContext.decodeAudioData).
 * @returns {Promise<{amostras: Float32Array, taxa: number, duracao: number}>}
 */
export async function decodificarArquivo(arquivo, { Contexto = globalThis.AudioContext ?? globalThis.webkitAudioContext } = {}) {
  if (typeof Contexto !== 'function') throw new ErroDeAnalise('semSuporte');
  if (!arquivo || typeof arquivo.arrayBuffer !== 'function') throw new ErroDeAnalise('decodificar');
  if (arquivo.size > MAX_ARQUIVO_MB * 1024 * 1024) throw new ErroDeAnalise('grande');
  let ctx;
  try { ctx = new Contexto({ sampleRate: TAXA_DE_DECODIFICACAO }); } catch {
    try { ctx = new Contexto(); } catch { throw new ErroDeAnalise('semSuporte'); }
  }
  try {
    let buffer;
    try { buffer = await ctx.decodeAudioData(await arquivo.arrayBuffer()); } catch { throw new ErroDeAnalise('decodificar'); }
    const canais = [];
    for (let c = 0; c < buffer.numberOfChannels; c++) canais.push(buffer.getChannelData(c));
    // com um canal só, misturarMono devolve o próprio: a cópia é para poder transferir ao worker sem mexer no buffer do navegador
    const amostras = canais.length === 1 ? canais[0].slice() : misturarMono(canais);
    return { amostras, taxa: buffer.sampleRate, duracao: buffer.duration };
  } finally {
    try { await ctx.close?.(); } catch { /* já fechado */ }
  }
}

const criarWorkerPadrao = () => new Worker(new URL('./nucleo/audio/trabalhador.js', import.meta.url), { type: 'module' });

/**
 * Reconhece os acordes das amostras. Devolve { promessa, cancelar, comWorker }: a promessa dá o resultado de nucleo/audio/reconhecer.js
 * ou rejeita com ErroDeAnalise. Com worker, as amostras são transferidas (não copiadas) e deixam de valer aqui.
 * @param {Float32Array} amostras mono
 * @param {number} taxa Hz
 * @param {{opcoes?: object, aoProgresso?: (p: {etapa: string, progresso: number}) => void, criarWorker?: () => Worker, semWorker?: boolean}} [o]
 */
export function analisarAmostras(amostras, taxa, { opcoes = {}, aoProgresso = null, criarWorker = criarWorkerPadrao, semWorker = false } = {}) {
  let worker = null;
  if (!semWorker) { try { worker = criarWorker(); } catch { worker = null; } }
  if (!worker) {
    const controle = new AbortController();
    const promessa = reconhecerAcordesAsync(amostras, taxa, { ...opcoes, sinal: controle.signal, aoProgresso: (p) => aoProgresso?.(p) })
      .catch((e) => { throw new ErroDeAnalise(e instanceof ErroAudio ? e.codigo : 'interno'); });
    return { promessa, cancelar: () => controle.abort(), comWorker: false };
  }
  let cancelar = () => {};
  const promessa = new Promise((ok, falha) => {
    let aberto = true;
    const encerrar = (fn, valor) => {
      if (!aberto) return;
      aberto = false;
      try { worker.terminate(); } catch { /* já terminado */ }
      fn(valor);
    };
    cancelar = () => encerrar(falha, new ErroDeAnalise('cancelado'));
    const quebrou = (ev) => { ev?.preventDefault?.(); encerrar(falha, new ErroDeAnalise('trabalhador')); };
    worker.onerror = quebrou;
    worker.onmessageerror = quebrou;
    worker.onmessage = (ev) => {
      const m = ev?.data;
      if (!m || m.id !== 1) return;
      if (m.tipo === 'progresso') { if (aberto) aoProgresso?.({ etapa: m.etapa, progresso: m.progresso }); } else if (m.tipo === 'resultado') encerrar(ok, m.resultado);
      else if (m.tipo === 'erro') encerrar(falha, new ErroDeAnalise(CODIGOS_DO_NUCLEO.has(m.codigo) ? m.codigo : 'interno'));
    };
    try { worker.postMessage({ tipo: 'analisar', id: 1, amostras, taxa, opcoes }, [amostras.buffer]); } catch { quebrou(); }
  });
  return { promessa, cancelar: () => cancelar(), comWorker: true };
}

/**
 * Trechos para a tela, a partir do resultado do reconhecimento: [{ inicio, fim, acorde, confianca?, alternativa?, origem? }],
 * com a cifra em letras (ASCII) na grafia do tom. `inversoes`: escreve o baixo (C/E) quando a nota grave do trecho é outra nota
 * do acorde. Vizinhos com o mesmo nome são unidos.
 */
export function trechosDoResultado(resultado, { inversoes = false, detalhado = false } = {}) {
  const nomes = grafiaDoTom(resultado?.tom ?? null);
  const saida = [];
  const lista = resultado?.acordes ?? [];
  for (let i = 0; i < lista.length; i++) {
    const a = lista[i];
    const acorde = nomes[a.tonica] + a.tipo + (inversoes && a.baixo != null && a.baixo !== a.tonica ? `/${nomes[a.baixo]}` : '');
    const ultimo = saida[saida.length - 1];
    if (ultimo && ultimo.acorde === acorde && Math.abs(ultimo.fim - a.inicio) < 0.05) {
      if (ultimo.confianca != null && a.confianca != null) {
        const d1 = Math.max(0.01, ultimo.fim - ultimo.inicio);
        const d2 = Math.max(0.01, a.fim - a.inicio);
        ultimo.confianca = Math.round(100 * ((ultimo.confianca * d1 + a.confianca * d2) / (d1 + d2))) / 100;
      }
      ultimo.fim = a.fim;
      if (detalhado) ultimo.origem.push(i);
    } else {
      const item = { inicio: a.inicio, fim: a.fim, acorde };
      if (a.confianca != null) item.confianca = a.confianca;
      if (a.alternativa != null) item.alternativa = { ...a.alternativa, nome: nomes[a.alternativa.tonica] + a.alternativa.tipo };
      if (detalhado) item.origem = [i];
      saida.push(item);
    }
  }
  return saida;
}
