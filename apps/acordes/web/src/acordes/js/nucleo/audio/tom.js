// Tom provável a partir dos acordes reconhecidos (tempo de cada acorde × o papel dele em cada um dos 24 tons) e grafia das notas
// (sustenidos ou bemóis) conforme o tom. Núcleo puro; os pesos são deste projeto.

// papel de cada grau: [semitons acima da tônica do tom, sufixos aceitos, peso]
export const GRAUS_MAIOR = [
  [0, ['', 'maj7', 'sus4'], 1], [0, ['7'], 0.5], [2, ['m', 'm7'], 0.6], [4, ['m', 'm7'], 0.5], [5, ['', 'maj7'], 0.8],
  [7, ['', '7', 'sus4'], 0.8], [9, ['m', 'm7'], 0.6], [11, ['dim'], 0.4]
];
export const GRAUS_MENOR = [
  [0, ['m', 'm7'], 1], [2, ['dim'], 0.4], [3, ['', 'maj7'], 0.6], [5, ['m', 'm7'], 0.8], [7, ['m', 'm7'], 0.5],
  [7, ['', '7', 'sus4'], 0.75], [8, ['', 'maj7'], 0.6], [10, ['', '7'], 0.6]
];
export const FORA_DO_TOM = -0.3;

const pesoNoTom = (graus, tonicaDoTom, acorde) => {
  const st = (acorde.tonica - tonicaDoTom + 12) % 12;
  for (const [g, sufixos, peso] of graus) if (g === st && sufixos.includes(acorde.tipo)) return peso;
  return FORA_DO_TOM;
};

/**
 * @param {{tonica: number, tipo: string, inicio: number, fim: number, confianca?: number}[]} acordes tônica como classe de altura (0 = dó)
 * @returns {{tonica: number, modo: 'maior'|'menor', confianca: number} | null} `modo` é código (a tela traduz)
 */
export function estimarTom(acordes) {
  if (!acordes.length) return null;
  let total = 0;
  for (const a of acordes) total += (a.fim - a.inicio) * (0.5 + 0.5 * (a.confianca ?? 1));
  if (!(total > 0)) return null;
  const candidatos = [];
  for (let t = 0; t < 12; t++) {
    for (const [modo, graus, tipoTonica] of [['maior', GRAUS_MAIOR, ['', 'maj7']], ['menor', GRAUS_MENOR, ['m', 'm7']]]) {
      let s = 0;
      for (const a of acordes) s += (a.fim - a.inicio) * (0.5 + 0.5 * (a.confianca ?? 1)) * pesoNoTom(graus, t, a);
      const ehTonica = (a) => a.tonica === t && tipoTonica.includes(a.tipo);
      if (ehTonica(acordes[0])) s += 0.05 * total;
      if (ehTonica(acordes[acordes.length - 1])) s += 0.08 * total;
      candidatos.push({ tonica: t, modo, pontos: s / total });
    }
  }
  candidatos.sort((a, b) => b.pontos - a.pontos);
  const [a, b] = candidatos;
  if (!(a.pontos > 0)) return null;
  return { tonica: a.tonica, modo: a.modo, confianca: Math.round(100 * Math.min(1, Math.max(0, (a.pontos - b.pontos) / a.pontos) * 2)) / 100 };
}

const USUAL = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const SUSTENIDOS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const BEMOIS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** Nomes das 12 classes de altura (letras, ASCII) na grafia do tom: bemóis nos tons com bemóis na armadura, sustenidos nos demais. */
export function grafiaDoTom(tom) {
  if (!tom) return USUAL;
  const relativoMaior = tom.modo === 'menor' ? (tom.tonica + 3) % 12 : tom.tonica;
  if ([5, 10, 3, 8, 1].includes(relativoMaior)) return BEMOIS;
  if (relativoMaior === 0) return USUAL;
  return SUSTENIDOS;
}
