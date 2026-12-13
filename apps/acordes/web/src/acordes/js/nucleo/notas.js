// Notas, enarmonia e notação. Núcleo puro: sem DOM, sem rede, sem texto de interface (os nomes em sílabas vêm do catálogo do idioma).
//
// Uma nota é { letra: 0..6 (C D E F G A B), acidente: -2..+2, pc: 0..11 (C = 0), oitava: inteiro | null, midi: inteiro | null }.
// Oitava científica: C4 = dó central = MIDI 60; A4 = 440 Hz = MIDI 69.
//
// Três notações de exibição: 'letras' (C D E F G A B), 'silabas' (dó ré mi…; os nomes vêm de fora) e 'alema' (H = si natural, B = si bemol).
// Na ENTRADA, sílabas valem sempre; a letra B é si natural, salvo com `alema: true`, quando B é si bemol e H é si natural. H vale sempre
// como si natural (não há outra leitura possível).

export const PC_DA_LETRA = Object.freeze([0, 2, 4, 5, 7, 9, 11]);
export const LETRAS = Object.freeze(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
/** Sílabas sem acento, na ordem das letras C..B (a comparação da entrada ignora acentos e maiúsculas). */
const SILABAS_ENTRADA = Object.freeze(['do', 're', 'mi', 'fa', 'sol', 'la', 'si']);
export const NOTACOES = Object.freeze(['letras', 'silabas', 'alema']);

export const mod12 = (n) => ((n % 12) + 12) % 12;

/** Cria uma nota a partir de letra (0..6), acidente e oitava opcional. */
export function criarNota(letra, acidente = 0, oitava = null) {
  const pc = mod12(PC_DA_LETRA[letra] + acidente);
  const midi = oitava == null ? null : 12 * (oitava + 1) + PC_DA_LETRA[letra] + acidente;
  return { letra, acidente, pc, oitava, midi };
}

/** Grafia usual de cada classe de altura (sustenidos em C♯ e F♯; bemóis em E♭, A♭ e B♭) ou toda em sustenidos/bemóis. */
const GRAFIA = {
  usual: [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]],
  sustenidos: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [5, 1], [6, 0]],
  bemois: [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [4, -1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]]
};

/** Nota de um número MIDI (ou de uma classe de altura, sem oitava), na grafia pedida. */
export function notaDeMidi(midi, grafia = 'usual') {
  const [letra, acidente] = GRAFIA[grafia][mod12(midi)];
  return criarNota(letra, acidente, Math.floor((midi - PC_DA_LETRA[letra] - acidente) / 12) - 1);
}
export function notaDePc(pc, grafia = 'usual') {
  const [letra, acidente] = GRAFIA[grafia][mod12(pc)];
  return criarNota(letra, acidente, null);
}

/** A mesma altura, com a grafia de `modelo` (para mostrar uma corda com o nome que a nota tem no acorde). */
export function comGrafiaDe(midi, modelo) {
  const base = PC_DA_LETRA[modelo.letra] + modelo.acidente;
  return criarNota(modelo.letra, modelo.acidente, Math.round((midi - base) / 12) - 1);
}

/**
 * Nota a `semitons` acima de `tonica` escrita no grau diatônico `grau` (1 = a própria letra, 3 = duas letras acima…): a terça menor de
 * C é E♭, nunca D♯. Se a grafia pedir mais de dois acidentes, cai na grafia usual.
 */
export function notaDoGrau(tonica, grau, semitons) {
  const letra = (tonica.letra + (grau - 1)) % 7;
  const alvo = mod12(tonica.pc + semitons);
  let acidente = mod12(alvo - PC_DA_LETRA[letra]);
  if (acidente > 6) acidente -= 12;
  return Math.abs(acidente) > 2 ? notaDePc(alvo) : criarNota(letra, acidente, null);
}

const SINAL = { '-2': '♭♭', '-1': '♭', 0: '', 1: '♯', 2: '♯♯' };
const SINAL_ASCII = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: '##' };

/**
 * Nome de uma nota para exibição. `estilo`: { tipo: 'letras' | 'silabas' | 'alema', silabas?: [7 nomes, de dó a si], ascii?: boolean }.
 * Alemã: si natural = H; si bemol = B (sem sinal); os demais como nas letras.
 */
export function nomeNota(nota, estilo = { tipo: 'letras' }, comOitava = false) {
  const sinais = estilo.ascii ? SINAL_ASCII : SINAL;
  let base;
  let acidente = nota.acidente;
  if (estilo.tipo === 'silabas' && estilo.silabas?.length === 7) base = estilo.silabas[nota.letra];
  else if (estilo.tipo === 'alema' && nota.letra === 6) {
    if (acidente < 0) { base = 'B'; acidente += 1; } else base = 'H';
  } else base = LETRAS[nota.letra];
  return base + sinais[acidente] + (comOitava && nota.oitava != null ? String(nota.oitava) : '');
}

const semAcento = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Troca os sinais tipográficos pelos de teclado (♯ → #, ♭ → b, 𝄪 → ##, 𝄫 → bb) e compõe os acentos (NFC). */
export const normalizarSinais = (s) => String(s ?? '').normalize('NFC').replace(/♯/g, '#').replace(/♭/g, 'b').replace(/𝄪/g, '##').replace(/𝄫/g, 'bb');

/**
 * Leituras possíveis de uma nota a partir de `i` em `s` (já sem sinais tipográficos). Devolve uma lista de { letra, acidente, fim, forma }
 * da mais específica para a mais simples; quem chama fica com a primeira cujo resto faz sentido (é assim que "Fadd9" vira F + add9 e
 * "Fa" vira fá, sem regra especial).
 *   silabas: aceitar dó, ré, mi… (padrão: sim)        minusculas: aceitar letras minúsculas como nota (padrão: sim)
 *   alema:   B = si bemol e sufixos -is/-es (Fis, Es, As)   bMinusculoEhNota: "b" minúsculo depois de nota é outra nota, não bemol
 */
export function leiturasDeNota(s, i, { silabas = true, minusculas = true, alema = false, bMinusculoEhNota = false } = {}) {
  const saida = [];
  const acidentes = (j) => {
    let k = j;
    while (s[k] === '#') k++;
    if (k > j) return { acidente: k - j, fim: k };
    if (!bMinusculoEhNota) while (s[k] === 'b') k++;
    return { acidente: -(k - j), fim: k };
  };
  if (silabas) {
    const trecho = semAcento(s.slice(i, i + 4)).toLowerCase();
    // "sol" antes de "si"; cada sílaba ocupa o mesmo número de caracteres com ou sem acento (NFC)
    for (let n = 0; n < 7; n++) {
      const sil = SILABAS_ENTRADA[n];
      if (!trecho.startsWith(sil)) continue;
      const a = acidentes(i + sil.length);
      if (Math.abs(a.acidente) <= 2) saida.push({ letra: n, acidente: a.acidente, fim: a.fim, forma: 'silaba' });
      if (a.acidente !== 0) saida.push({ letra: n, acidente: 0, fim: i + sil.length, forma: 'silaba' });
      break;
    }
  }
  const c = s[i] ?? '';
  const maiuscula = c.toUpperCase();
  const ehLetra = /^[A-H]$/.test(maiuscula) && (minusculas || c === maiuscula);
  if (ehLetra) {
    let letra = maiuscula === 'H' ? 6 : LETRAS.indexOf(maiuscula);
    let extra = 0;
    if (alema && maiuscula === 'B') extra = -1; // B alemão = si bemol
    if (alema) {
      // sufixos alemães: Cis, Des, Es, As, Fis… (só com a letra maiúscula, para não confundir com palavras)
      const resto = s.slice(i + 1, i + 5);
      const m = /^(isis|is|eses|es)/.exec(resto) ?? ((maiuscula === 'E' || maiuscula === 'A') ? /^(ses|s)/.exec(resto) : null);
      if (m && c === maiuscula && maiuscula !== 'B') {
        const ac = { isis: 2, is: 1, eses: -2, es: -1, ses: -2, s: -1 }[m[1]];
        saida.push({ letra, acidente: ac, fim: i + 1 + m[1].length, forma: 'alema' });
      }
    }
    const a = acidentes(i + 1);
    // no alemão, "Bb" é lido como si bemol (o b repete o que a letra já diz), nunca como si dobrado bemol
    const total = extra && a.acidente < 0 ? a.acidente : a.acidente + extra;
    if (Math.abs(total) <= 2) saida.push({ letra, acidente: total, fim: a.fim, forma: 'letra' });
    if (a.acidente !== 0) saida.push({ letra, acidente: extra, fim: i + 1, forma: 'letra' });
  }
  return saida;
}

/** Lê uma nota que ocupa o texto inteiro (com oitava opcional). Devolve a nota ou null. */
export function lerNota(texto, opcoes = {}) {
  const s = normalizarSinais(texto).trim();
  for (const l of leiturasDeNota(s, 0, opcoes)) {
    const m = /^(-?\d{1,2})?$/.exec(s.slice(l.fim));
    if (m) return criarNota(l.letra, l.acidente, m[1] == null ? null : Number(m[1]));
  }
  return null;
}

/** Frequência (Hz) de um número MIDI, com o lá de referência (padrão 440 Hz). */
export const frequenciaDeMidi = (midi, la4 = 440) => la4 * 2 ** ((midi - 69) / 12);
