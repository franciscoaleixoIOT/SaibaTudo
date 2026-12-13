// Identificação inversa: dada uma digitação, que acorde(s) ela forma. Núcleo puro.
//
// As notas que soam viram um conjunto de classes de altura; cada uma é testada como tônica contra a lista de qualidades de cifra.js
// (as mesmas fórmulas do interpretador: o que ele lê, este módulo reconhece). Casa exata vem primeiro; depois as que só diferem pela
// quinta justa ausente (em acordes de 4 notas ou mais). Dentro de cada grupo: tônica no baixo antes de inversão, qualidade simples antes
// de rara. Inversões saem com o baixo na cifra (C/E).
import { acordeDe, QUALIDADES } from './cifra.js';
import { graveDaOrdem } from './afinacao.js';
import { criarNota, mod12, notaDePc } from './notas.js';

/** Grafia da tônica por classe de altura: bemóis usuais em acordes maiores; em menores, C♯, F♯ e G♯. */
const TONICA_MAIOR = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
const TONICA_MENOR = [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [6, -1], [6, 0]];

let tabela = null;
/** [{ sufixo, ordem, menor, sts: conjunto ordenado de semitons, semQuinta: idem sem a quinta justa | null }] */
function qualidades() {
  if (tabela) return tabela;
  const do0 = criarNota(0, 0);
  tabela = QUALIDADES.map((sufixo, ordem) => {
    const a = acordeDe(do0, sufixo);
    const sts = a.tons.map((t) => t.st).sort((x, y) => x - y);
    const quinta = a.tons.find((t) => t.papel === 'quinta' && t.opcional);
    return { sufixo, ordem, menor: a.estrutura.terca === 3 && a.estrutura.sus.size === 0, chave: sts.join(','), chaveSemQuinta: quinta ? sts.filter((s) => s !== 7).join(',') : null };
  });
  return tabela;
}

/** Notas que soam numa digitação: [{ ordem, midi }] (todas as cordas de cada ordem). */
export function notasDaDigitacao(afinacao, casas, capo = 0) {
  const saida = [];
  casas.forEach((f, i) => { if (f >= 0 && afinacao.ordens[i]) for (const n of afinacao.ordens[i].notas) saida.push({ ordem: i, midi: n.midi + capo + f }); });
  return saida;
}

/**
 * Nomes possíveis de uma digitação. Devolve [{ acorde, exato, inversao }] do mais provável para o menos (no máximo `max`).
 * `acorde` é um acorde de cifra.js (use nomeDoAcorde para escrever). Lista vazia: menos de duas notas diferentes ou nada conhecido.
 */
export function identificar(afinacao, casas, { capo = 0, max = 6 } = {}) {
  const soando = notasDaDigitacao(afinacao, casas, capo);
  const pcs = [...new Set(soando.map((n) => mod12(n.midi)))];
  if (pcs.length < 2) return [];
  const baixoPc = mod12(Math.min(...soando.map((n) => n.midi)));
  const achados = [];
  for (const tonicaPc of pcs) {
    const chave = pcs.map((pc) => mod12(pc - tonicaPc)).sort((x, y) => x - y).join(',');
    for (const q of qualidades()) {
      const exato = q.chave === chave;
      if (!exato && q.chaveSemQuinta !== chave) continue;
      const [letra, acidente] = (q.menor ? TONICA_MENOR : TONICA_MAIOR)[tonicaPc];
      const tonica = criarNota(letra, acidente);
      const inversao = baixoPc !== tonicaPc;
      const base = acordeDe(tonica, q.sufixo);
      const tomBaixo = base.tons.find((t) => t.pc === baixoPc);
      const acorde = inversao ? acordeDe(tonica, q.sufixo, tomBaixo ? tomBaixo.nota : notaDePc(baixoPc)) : base;
      achados.push({ acorde, exato, inversao, ordem: q.ordem + (exato ? 0 : 100) + (inversao ? 40 : 0) });
    }
  }
  achados.sort((a, b) => a.ordem - b.ordem);
  return achados.slice(0, max).map(({ acorde, exato, inversao }) => ({ acorde, exato, inversao }));
}

export { graveDaOrdem };
