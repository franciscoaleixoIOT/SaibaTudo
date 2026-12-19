// Reconhecimento de acordes a partir de áudio, por processamento de sinal clássico, no aparelho: decimação para ~11 kHz, espectro
// por janelas de Hann (FFT própria), picos acima do piso de ruído, desvio de afinação, cromagrama com compressão logarítmica,
// gabaritos de acordes (cosseno), Viterbi com penalidade de troca, duração mínima, tom provável. Sem modelo treinado, sem rede.
//
// Núcleo puro: recebe amostras mono (Float32Array) e a taxa; quem decodifica o arquivo (AudioContext.decodeAudioData) é a tela.
// Devolve códigos e dados; nenhum texto para a pessoa. Três jeitos de chamar:
//   etapasDoReconhecimento(...)   gerador: produz { etapa, progresso } e devolve o resultado (quem itera decide quando parar)
//   reconhecerAcordes(...)        de uma vez, com aoProgresso e cancelado() opcionais
//   reconhecerAcordesAsync(...)   cede a vez ao laço de eventos a cada fatia (para Web Worker ou tela), com AbortSignal
//
// O que isto NÃO é: transcrição. É uma estimativa por trechos, boa em gravações com harmonia clara (voz e violão, piano, banda
// com base definida) e fraca com muita percussão, distorção, afinação que muda no meio, ou acordes fora dos sete tipos abaixo.
import { cromagrama, estimarAfinacao, extrairPicos, gravesDosQuadros, percentil, suavizarCroma } from './croma.js';
import { decimar } from './fft.js';
import { N_ACORDES, N_ESTADOS, SEM_ACORDE, TIPOS, alternativaDoTrecho, aplicarDuracaoMinima, confiancaDoTrecho, pontuar, tipoDoEstado, tonicaDoEstado, viterbi } from './gabaritos.js';
import { estimarTom, grafiaDoTom } from './tom.js';

export class ErroAudio extends Error {
  /** @param {'amostras'|'taxa'|'curto'|'longo'|'cancelado'} codigo */
  constructor(codigo, dados = {}) { super(`audio:${codigo}`); this.name = 'ErroAudio'; this.codigo = codigo; this.dados = dados; }
}

/** Opções e seus padrões. Tempos em segundos, frequências em Hz. */
export const PADROES = Object.freeze({
  taxaAlvo: 11025, // a entrada é decimada por um fator inteiro para perto disto
  janelaS: 0.37, // janela de análise (vira a potência de 2 mais próxima em amostras)
  saltoS: 0.093, // passo entre janelas
  fMin: 55, // faixa do cromagrama
  fMax: 1760,
  piso: 1, // múltiplo da mediana de cada oitava descontado do espectro (0 desliga a supressão de ruído e percussão)
  compressao: 10, // log(1 + compressao · magnitude relativa)
  suavizarS: 0.28, // raio da média móvel do croma no tempo
  la4: null, // lá de referência em Hz; null = estimar da gravação
  penalidadeTroca: 0.35, // custo de trocar de acorde no Viterbi (em unidades de cosseno)
  duracaoMinima: 0.4, // trecho mais curto que isto é absorvido por um vizinho
  silencio: 0.03, // quadro com força abaixo desta fração do nível típico é silêncio
  inversoes: false, // true: escreve C/E quando o grave do trecho é outra nota do acorde (só com folga)
  duracaoMaxima: 1500 // acima disto: ErroAudio('longo')
});

/** Etapas na ordem em que acontecem, com a fatia do progresso de cada uma. */
export const ETAPAS = Object.freeze(['decimar', 'espectro', 'acordes']);
const FATIA = { decimar: [0, 0.22], espectro: [0.22, 0.97], acordes: [0.97, 1] };

const arred = (x, casas = 3) => { const m = 10 ** casas; return Math.round(x * m) / m; };

function conferirEntrada(amostras, taxa, o) {
  if (!(amostras instanceof Float32Array) && !(amostras instanceof Float64Array)) throw new ErroAudio('amostras');
  if (!Number.isFinite(taxa) || taxa < 4000 || taxa > 768000) throw new ErroAudio('taxa');
  const duracao = amostras.length / taxa;
  if (duracao < 0.5) throw new ErroAudio('curto', { duracao });
  if (duracao > o.duracaoMaxima) throw new ErroAudio('longo', { duracao, maximo: o.duracaoMaxima });
  return duracao;
}

/** Nota grave que domina um trecho (classe de altura), ou −1: precisa aparecer em 70% dos quadros do trecho. */
function graveDoTrecho(graves, de, ate) {
  const votos = new Array(12).fill(0);
  for (let q = de; q < ate; q++) if (graves[q] >= 0) votos[graves[q]]++;
  let melhor = 0;
  for (let k = 1; k < 12; k++) if (votos[k] > votos[melhor]) melhor = k;
  return ate - de >= 4 && votos[melhor] >= 0.7 * (ate - de) ? melhor : -1;
}

/**
 * Gerador do reconhecimento. Produz { etapa, progresso } (progresso de 0 a 1, crescente) e devolve o resultado:
 * {
 *   acordes: [{ inicio, fim, acorde, confianca, tonica, tipo, baixo }],  // tempos em s; acorde na escrita internacional ASCII
 *                                                                        // ("F#m7", "Bb", "C/E"); tonica e baixo são classes de
 *                                                                        // altura (0 = dó; baixo null se não deu para dizer);
 *                                                                        // tipo é o sufixo ('', 'm', '7', 'maj7', 'm7', 'dim', 'sus4')
 *   tom: { tonica, modo: 'maior'|'menor', nome, confianca } | null,      // nome como cifra: "C", "Am", "Bb"
 *   afinacao: { cents, hz, nitidez },                                    // desvio do lá = 440 (−50 a +50 cents) e o lá usado
 *   duracao, taxaAnalise, janela, salto, quadros                         // do que foi analisado (s, Hz, amostras, s, n)
 * }
 * Trechos sem acorde (silêncio, ruído) não entram na lista: ficam como intervalo entre um `fim` e o próximo `inicio`.
 * @param {Float32Array} amostras mono
 * @param {number} taxa Hz
 * @param {Partial<typeof PADROES>} [opcoes]
 */
export function* etapasDoReconhecimento(amostras, taxa, opcoes = {}) {
  const o = { ...PADROES };
  for (const k of Object.keys(PADROES)) if (opcoes[k] !== undefined) o[k] = opcoes[k];
  const duracao = conferirEntrada(amostras, taxa, o);
  const passo = (etapa, f) => ({ etapa, progresso: FATIA[etapa][0] + (FATIA[etapa][1] - FATIA[etapa][0]) * Math.min(1, Math.max(0, f)) });

  yield passo('decimar', 0);
  const dec = decimar(amostras, taxa, o.taxaAlvo);
  let r = dec.next();
  while (!r.done) { yield passo('decimar', r.value); r = dec.next(); }
  const { amostras: x, taxa: taxaAnalise } = r.value;

  yield passo('espectro', 0);
  const ger = extrairPicos(x, taxaAnalise, o);
  r = ger.next();
  while (!r.done) { yield passo('espectro', r.value); r = ger.next(); }
  const picos = r.value;

  yield passo('acordes', 0);
  const estimada = estimarAfinacao(picos);
  const la4 = Number.isFinite(o.la4) && o.la4 > 0 ? o.la4 : 440 * 2 ** (estimada.cents / 1200);
  const afinacao = { cents: arred(1200 * Math.log2(la4 / 440), 1), hz: arred(la4, 2), nitidez: arred(estimada.nitidez, 2) };
  const base = { duracao: arred(duracao), taxaAnalise: arred(taxaAnalise, 1), janela: picos.janela, salto: arred(picos.salto, 5), quadros: picos.quadros };
  const nivel = percentil(picos.forca, 0.95);
  if (!(nivel > 0)) return { acordes: [], tom: null, afinacao: { cents: 0, hz: 440, nitidez: 0 }, ...base };

  const pesos = new Float32Array(picos.quadros);
  for (let q = 0; q < picos.quadros; q++) pesos[q] = picos.forca[q] < o.silencio * nivel ? 0 : 1;
  const bruto = cromagrama(picos, { la4, compressao: o.compressao, limiar: o.silencio * nivel });
  const croma = suavizarCroma(bruto, pesos, Math.round(o.suavizarS / picos.salto));
  // silêncio continua silêncio depois da média móvel
  for (let q = 0; q < picos.quadros; q++) if (pesos[q] === 0) croma.fill(0, q * 12, q * 12 + 12);
  const { pontos, cosseno } = pontuar(croma);
  yield passo('acordes', 0.5);
  const caminho = viterbi(pontos, N_ESTADOS, o.penalidadeTroca);
  const trechos = aplicarDuracaoMinima(caminho, pontos, N_ESTADOS, Math.max(1, Math.round(o.duracaoMinima / picos.salto)));
  const graves = gravesDosQuadros(picos, la4);

  const lista = [];
  for (const t of trechos) {
    if (t.estado === SEM_ACORDE || t.estado >= N_ACORDES) continue;
    const tonica = tonicaDoEstado(t.estado);
    const tipo = TIPOS[tipoDoEstado(t.estado)];
    const grave = graveDoTrecho(graves, t.de, t.ate);
    const noAcorde = grave >= 0 && tipo.st.some((st) => (tonica + st) % 12 === grave);
    const alt = alternativaDoTrecho(cosseno, N_ESTADOS, t);
    lista.push({
      inicio: arred(Math.max(0, (t.de - 0.5) * picos.salto)), fim: arred(Math.min(duracao, (t.ate - 0.5) * picos.salto)),
      acorde: '', confianca: confiancaDoTrecho(cosseno, N_ESTADOS, t), tonica, tipo: tipo.sufixo, baixo: noAcorde ? grave : null,
      alternativa: alt
    });
  }
  const tomBruto = estimarTom(lista);
  const nomes = grafiaDoTom(tomBruto);
  for (const a of lista) {
    a.acorde = nomes[a.tonica] + a.tipo + (o.inversoes && a.baixo != null && a.baixo !== a.tonica ? `/${nomes[a.baixo]}` : '');
    if (a.alternativa) a.alternativa = { ...a.alternativa, nome: nomes[a.alternativa.tonica] + a.alternativa.tipo };
  }
  const tom = tomBruto ? { ...tomBruto, nome: nomes[tomBruto.tonica] + (tomBruto.modo === 'menor' ? 'm' : '') } : null;
  yield passo('acordes', 1);
  return { acordes: lista, tom, afinacao, ...base };
}

/**
 * Reconhece de uma vez (bloqueia até terminar). `aoProgresso({ etapa, progresso })` é chamado no caminho; se `cancelado()` devolver
 * true, lança ErroAudio('cancelado').
 * @param {Float32Array} amostras
 * @param {number} taxa
 * @param {Partial<typeof PADROES> & { aoProgresso?: (p: {etapa: string, progresso: number}) => void, cancelado?: () => boolean }} [opcoes]
 */
export function reconhecerAcordes(amostras, taxa, opcoes = {}) {
  const { aoProgresso, cancelado } = opcoes;
  const ger = etapasDoReconhecimento(amostras, taxa, opcoes);
  for (;;) {
    const r = ger.next();
    if (r.done) return r.value;
    if (cancelado?.()) throw new ErroAudio('cancelado');
    aoProgresso?.(r.value);
  }
}

const cederAVez = () => new Promise((ok) => { setTimeout(ok, 0); });
const agora = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * O mesmo, cedendo a vez ao laço de eventos a cada `fatiaMs` (mensagens de cancelamento chegam; a tela não trava).
 * `sinal` (AbortSignal) abortado → rejeita com ErroAudio('cancelado').
 * @param {Float32Array} amostras
 * @param {number} taxa
 * @param {Partial<typeof PADROES> & { aoProgresso?: (p: {etapa: string, progresso: number}) => void, sinal?: AbortSignal, fatiaMs?: number }} [opcoes]
 */
export async function reconhecerAcordesAsync(amostras, taxa, opcoes = {}) {
  const { aoProgresso, sinal, fatiaMs = 30 } = opcoes;
  if (sinal?.aborted) throw new ErroAudio('cancelado');
  const ger = etapasDoReconhecimento(amostras, taxa, opcoes);
  let marca = agora();
  for (;;) {
    const r = ger.next();
    if (r.done) return r.value;
    if (agora() - marca >= fatiaMs || r.value.progresso === 1) {
      aoProgresso?.(r.value);
      await cederAVez();
      if (sinal?.aborted) throw new ErroAudio('cancelado');
      marca = agora();
    }
  }
}
