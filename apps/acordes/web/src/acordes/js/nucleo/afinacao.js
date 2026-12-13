// Afinações: predefinições e interpretador de texto livre. Núcleo puro (sem DOM, sem texto de interface).
//
// Uma afinação é { ordens: [{ notas: [nota…], soSolta?: true }], escalaMm, id?: string, presumida?: boolean }. Uma ORDEM é o que um dedo
// prende de uma vez: uma corda, ou duas/três cordas juntas (bandolim, viola caipira, violão de 12). As ordens vão da esquerda do diagrama
// para a direita: no violão, da 6ª corda (mi grave) à 1ª. `soSolta` marca a corda curta do banjo (só toca solta).
//
// Texto aceito:
//   "E2 A2 D3 G3 B3 E4"      notas com oitava, separadas por espaço, vírgula, ponto e vírgula, barra vertical ou hífen
//   "DGBD", "EADGBE", "gCEA" um bloco só: cada nota é uma corda. Em bloco todo minúsculo ("eadgbe") o b é sempre a nota si.
//   "sol dó mi lá"           sílabas (com ou sem acento)
//   "G3G3 D4D4 A4A4 E5E5"    com mais de um bloco, cada bloco é uma ordem (cordas duplas: "E3E2", "GG")
// Sem oitava, a afinação é comparada com as predefinições (mesmas notas na mesma ordem); se não bater, as oitavas são presumidas em
// ordem crescente a partir da região grave e o resultado vem marcado com `presumida: true`.
import { criarNota, leiturasDeNota, nomeNota, normalizarSinais } from './notas.js';

export class ErroAfinacao extends Error {
  /** @param {'vazia'|'nota'|'oitavas'|'ordem'|'limite'|'faixa'} codigo */
  constructor(codigo, dados = {}) { super(`afinacao:${codigo}`); this.name = 'ErroAfinacao'; this.codigo = codigo; this.dados = dados; }
}

export const MAX_ORDENS = 18;
export const MAX_CORDAS_POR_ORDEM = 3;

/** Predefinições: [id, instrumento, texto, escala em mm, opções]. Os nomes exibidos vêm do catálogo (afinacoes.<id>). */
const TABELA = [
  ['violao', 'violao', 'E2 A2 D3 G3 B3 E4', 650],
  ['violao-meio-tom', 'violao', 'Eb2 Ab2 Db3 Gb3 Bb3 Eb4', 650],
  ['violao-drop-d', 'violao', 'D2 A2 D3 G3 B3 E4', 650],
  ['violao-dadgad', 'violao', 'D2 A2 D3 G3 A3 D4', 650],
  ['violao-sol-aberto', 'violao', 'D2 G2 D3 G3 B3 D4', 650],
  ['violao-re-aberto', 'violao', 'D2 A2 D3 F#3 A3 D4', 650],
  ['violao-mi-aberto', 'violao', 'E2 B2 E3 G#3 B3 E4', 650],
  ['violao7', 'violao7', 'C2 E2 A2 D3 G3 B3 E4', 650],
  ['violao7-si', 'violao7', 'B1 E2 A2 D3 G3 B3 E4', 650],
  ['violao12', 'violao12', 'E3E2 A3A2 D4D3 G4G3 B3B3 E4E4', 650],
  ['baixo4', 'baixo', 'E1 A1 D2 G2', 864],
  ['baixo5', 'baixo', 'B0 E1 A1 D2 G2', 864],
  ['ukulele', 'ukulele', 'G4 C4 E4 A4', 350],
  ['ukulele-tenor', 'ukulele', 'G4 C4 E4 A4', 430],
  ['ukulele-sol-grave', 'ukulele', 'G3 C4 E4 A4', 430],
  ['ukulele-baritono', 'ukulele', 'D3 G3 B3 E4', 510],
  ['cavaquinho', 'cavaquinho', 'D4 G4 B4 D5', 340],
  ['cavaquinho-dgbe', 'cavaquinho', 'D4 G4 B4 E5', 340],
  ['bandolim', 'bandolim', 'G3G3 D4D4 A4A4 E5E5', 350],
  ['viola-cebolao-re', 'viola', 'A3A2 D4D3 F#4F#3 A3A3 D4D4', 580],
  ['viola-cebolao-mi', 'viola', 'B3B2 E4E3 G#4G#3 B3B3 E4E4', 580],
  ['viola-rio-abaixo', 'viola', 'G3G2 D4D3 G4G3 B3B3 D4D4', 580],
  ['banjo5', 'banjo', 'G4 D3 G3 B3 D4', 670, { soSolta: [0] }],
  ['banjo-tenor', 'banjo', 'C3 G3 D4 A4', 585]
];

export const ESCALA_PADRAO_MM = 650;

/** Menor altura (MIDI) de uma ordem. */
export const graveDaOrdem = (ordem) => Math.min(...ordem.notas.map((n) => n.midi));

/** Texto canônico de uma afinação (ASCII, com oitavas): serve de chave do banco e de valor do campo. */
export function textoDaAfinacao(afinacao, estilo = { tipo: 'letras', ascii: true }, comOitava = true) {
  return afinacao.ordens.map((o) => o.notas.map((n) => nomeNota(n, estilo, comOitava)).join('')).join(' ');
}

/** As alturas não crescem da esquerda para a direita (ukulele com sol agudo, banjo de 5, viola caipira). */
export function ehReentrante(afinacao) {
  const g = afinacao.ordens.map(graveDaOrdem);
  return g.some((m, i) => i > 0 && m < g[i - 1]);
}

function lerBloco(bloco, opcoes) {
  // tenta ler o bloco inteiro como uma sequência de notas; devolve [{letra, acidente, oitava}] ou null
  const tentar = (pos, acc, op) => {
    if (pos === bloco.length) return acc;
    for (const l of leiturasDeNota(bloco, pos, op)) {
      const m = /^\d/.exec(bloco.slice(l.fim));
      const fim = m ? l.fim + 1 : l.fim;
      const r = tentar(fim, [...acc, { letra: l.letra, acidente: l.acidente, oitava: m ? Number(m[0]) : null }], op);
      if (r) return r;
    }
    return null;
  };
  return tentar(0, [], opcoes);
}

/**
 * Interpreta o texto de uma afinação. `alema: true` lê B como si bemol e H como si natural.
 * @returns {{ ordens: {notas: object[], soSolta?: boolean}[], escalaMm: number, id: string|null, presumida: boolean }}
 */
export function interpretarAfinacao(texto, { alema = false, escalaMm = null } = {}) {
  const s = normalizarSinais(texto).replace(/[()[\]]/g, ' ').trim();
  if (!s) throw new ErroAfinacao('vazia');
  const blocos = s.split(/[\s,;|\-–—]+/).filter(Boolean);
  let ordens;
  if (blocos.length === 1) {
    const b = blocos[0];
    const semMaiuscula = b === b.toLowerCase();
    // bloco único: letras primeiro (cada nota = uma corda); só se não der, sílabas ("soldomila")
    const notas = lerBloco(b, { silabas: false, alema, bMinusculoEhNota: semMaiuscula && b.length > 2 })
      ?? lerBloco(b, { silabas: true, alema });
    if (!notas) throw new ErroAfinacao('nota', { trecho: b });
    ordens = notas.map((n) => [n]);
  } else {
    ordens = blocos.map((b) => {
      const notas = lerBloco(b, { silabas: true, alema });
      if (!notas) throw new ErroAfinacao('nota', { trecho: b });
      if (notas.length > MAX_CORDAS_POR_ORDEM) throw new ErroAfinacao('ordem', { trecho: b });
      return notas;
    });
  }
  if (ordens.length > MAX_ORDENS) throw new ErroAfinacao('limite', { max: MAX_ORDENS });
  const todas = ordens.flat();
  const comOitava = todas.filter((n) => n.oitava != null).length;
  if (comOitava !== 0 && comOitava !== todas.length) throw new ErroAfinacao('oitavas');
  let presumida = false;
  let id = null;
  let extra = {};
  if (comOitava === 0) {
    const igual = PREDEFINICOES.find((p) => p.ordens.length === ordens.length
      && p.ordens.every((o, i) => o.notas.length === ordens[i].length && o.notas.every((n, j) => n.pc === criarNota(ordens[i][j].letra, ordens[i][j].acidente).pc)));
    // cordas duplas escritas como simples ("GDAE" no bandolim) não casam: quem escreve assim quer cordas simples
    if (igual) {
      id = igual.id;
      ordens = ordens.map((o, i) => o.map((n, j) => ({ ...n, oitava: igual.ordens[i].notas[j].oitava })));
      extra = { escalaMm: igual.escalaMm, soSolta: igual.ordens.map((o) => o.soSolta === true) };
    } else {
      presumida = true;
      // crescente a partir da região grave: 5 ordens ou mais começam entre C2 e B2; até 4, entre C3 e B3
      let piso = ordens.length >= 5 ? 36 : 48;
      ordens = ordens.map((o) => {
        const r = o.map((n) => {
          const base = criarNota(n.letra, n.acidente, 0).midi;
          return { ...n, oitava: Math.ceil((piso - base) / 12) };
        });
        piso = Math.min(...r.map((n) => criarNota(n.letra, n.acidente, n.oitava).midi));
        return r;
      });
    }
  }
  const resultado = {
    ordens: ordens.map((o, i) => ({ notas: o.map((n) => criarNota(n.letra, n.acidente, n.oitava)), ...(extra.soSolta?.[i] ? { soSolta: true } : {}) })),
    escalaMm: escalaMm ?? extra.escalaMm ?? ESCALA_PADRAO_MM, id, presumida
  };
  for (const o of resultado.ordens) for (const n of o.notas) if (n.midi < 12 || n.midi > 108) throw new ErroAfinacao('faixa', { trecho: nomeNota(n, { tipo: 'letras', ascii: true }, true) });
  if (!id) {
    const chave = textoDaAfinacao(resultado);
    id = PREDEFINICOES.find((p) => textoDaAfinacao(p) === chave && (escalaMm == null || p.escalaMm === escalaMm))?.id ?? null;
    if (id) {
      const p = PREDEFINICOES.find((x) => x.id === id);
      if (escalaMm == null) resultado.escalaMm = p.escalaMm;
      resultado.ordens.forEach((o, i) => { if (p.ordens[i].soSolta) o.soSolta = true; });
    }
    resultado.id = id;
  }
  return resultado;
}

function montar([id, instrumento, texto, escalaMm, op = {}]) {
  const ordens = texto.split(' ').map((b, i) => ({
    notas: [...b.matchAll(/([A-G])([#b]*)(\d)/g)].map((m) => criarNota('CDEFGAB'.indexOf(m[1]), m[2].startsWith('#') ? m[2].length : -m[2].length, Number(m[3]))),
    ...(op.soSolta?.includes(i) ? { soSolta: true } : {})
  }));
  return Object.freeze({ id, instrumento, ordens, escalaMm, presumida: false });
}

export const PREDEFINICOES = Object.freeze(TABELA.map(montar));
export const INSTRUMENTOS = Object.freeze([...new Set(TABELA.map((t) => t[1]))]);
export const predefinicao = (id) => PREDEFINICOES.find((p) => p.id === id) ?? null;
