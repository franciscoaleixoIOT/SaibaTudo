// Verificador de FIDELIDADE do texto gerado (/api/ask): o modelo explica, os dados respondem. A resposta é REJEITADA quando:
//   (a) traz um número que não está na pergunta, no contexto do gráfico nem nos trechos enviados. Conta como número:
//       - 2 ou mais dígitos, ou decimal (numerosDe);
//       - um dígito só, mas em contexto claro de DADO: rótulo de eixo ("d7", "dimensão 7") ou percentual ("7%") (digitosEmContexto);
//       - numeral POR EXTENSO que carrega um dado: decimal ("zero vírgula oitenta e sete"), fração ("noventa e sete centésimos"),
//         percentual ("oitenta e sete por cento"), inteiro a partir de 13 ("noventa e sete") e rótulo ("dimensão sete") (numerosPorExtenso);
//   (b) não traz o rodapé do idioma ("texto gerado por IA…"), que o prompt exige; a frase do rodapé é descontada e TODO o resto (antes e depois) é verificado;
//   (c) está na escrita errada: zh pedido sem caracteres Han (ou com o corpo claramente num idioma latino), outro idioma com 5+ caracteres Han,
//       ou 5+ letras de uma escrita que nenhum dos seis idiomas usa (cirílico, árabe, kana, hangul…);
//   (d) tem o corpo claramente em OUTRO idioma latino (ex.: pedido em pt-BR, corpo em inglês, rodapé certo): motivo "idioma";
//   (e) contém dado pessoal aparente (e-mail, telefone, documento, URL…);
//   (f) passa de MAX_RESPOSTA caracteres;
//   (g) cita nome próprio que não está na pergunta, no contexto nem nos trechos (nomeSemFonte): modelo pequeno inventa autores e empresas.
// Falha segura: reprovou ⇒ o cliente continua exibindo a resposta montada localmente, sem o texto gerado. Nada é "corrigido".
//
// CRITÉRIOS DAS TRÊS REGRAS DE 10/12/2026 (cada uma é conservadora de propósito: um falso positivo esconde um texto legítimo, e um
// verificador que reprova prosa comum deixa o explicador inútil). Medição sobre os exemplos legítimos: docs/OPERACAO.md §4.
//   1. Por extenso. Cardinais de 0 a LIMITE_PROSA (12) passam sozinhos: é como a prosa conta palavras, eixos, seções e vizinhos ("duas
//      palavras", "três eixos", "the two words"), e nenhum dado do app é um inteiro pequeno solto (cossenos, coordenadas, produtos escalares
//      e % de variância são decimais; os eixos vão de d0 a d49 e são cobertos pelo rótulo). Quantificadores vagos ("milhares", "bilhões de
//      palavras", "hundreds") não são numerais e passam. Todo o resto por extenso precisa estar nas fontes, em algarismos ou por extenso.
//   2. Dígito único. Só em rótulo de dimensão ou percentual. "3 eixos", "3D", "1 frase", "cosseno 1" e "T = 1" NÃO entram: são contagens e
//      constantes de prosa, e o app se chama "gráfico 3D". O valor precisa aparecer isolado nas fontes ("d7", "(4)", "7").
//   3. Idioma do corpo. Conta palavras funcionais EXCLUSIVAS de cada idioma latino (listas sem interseção, sem palavras do GloVe como
//      "man" ou "car"), fora as palavras que o próprio CONTEXTO traz (quem explora "the, of, and" recebe uma resposta cheia delas).
//      Só reprova com MIN_FUNCIONAIS (5) acertos de outro idioma E pelo menos FATOR_IDIOMA (3) vezes os do idioma pedido mais um.
//      Texto curto, lista de palavras em inglês ou citação de uma frase estrangeira passam.
import { temDadoPessoal } from './dadopessoal.js';

export const MAX_RESPOSTA = 3000;
/** Maior cardinal por extenso que passa sem fonte (prosa corrente). */
export const LIMITE_PROSA = 12;
/** Acertos mínimos de palavras funcionais de OUTRO idioma para reprovar, e a razão sobre os do idioma pedido. */
export const MIN_FUNCIONAIS = 5;
export const FATOR_IDIOMA = 3;

/** Trecho obrigatório no fim da resposta, por idioma (o mesmo dicionário de backend/hf_space_llms/ask_core.py). */
export const RODAPES = {
  'pt-BR': 'texto gerado por IA',
  en: 'AI-generated text',
  es: 'texto generado por IA',
  de: 'KI-generierter Text',
  fr: 'texte généré par IA',
  zh: 'AI生成的文本'
};

const HAN = /[一-鿿]/g;
// escritas que nenhum dos seis idiomas usa: cirílico, hebraico, árabe, devanágari, tailandês, kana, hangul (grego fica de fora: Σ, π e θ são notação)
const OUTRAS_ESCRITAS = /[Ѐ-ӿ֐-׿؀-ۿऀ-ॿ฀-๿぀-ヿ가-힯]/g;
const chave = (v) => Number(v.toPrecision(10)).toString();

/** Texto sem o que parece número mas não é um dado: citações [id], endereços e marcadores de lista. */
function semRuido(texto) {
  return String(texto)
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/(?:https?:\/\/|www\.)\S+/gi, ' ')
    .replace(/^\s*\d{1,3}[.)]\s+/gm, ' ');
}

/** Conjunto de chaves numéricas de um texto: números de 2+ dígitos ou decimais, em TODAS as leituras possíveis ("1.000" vale 1 e 1000). */
export function numerosDe(texto) {
  const saida = new Set();
  for (const m of semRuido(texto).matchAll(/[+−-]?\d[\d.,]*/g)) {
    const bruto = m[0].replace(/^[+−-]/, '').replace(/[.,]$/, '');
    const digitos = bruto.replace(/\D/g, '');
    if (!/[.,]/.test(bruto) && digitos.length < 2) continue;
    const leituras = new Set();
    const seps = bruto.match(/[.,]/g) ?? [];
    if (!seps.length) leituras.add(Number(bruto));
    else if (seps.length === 1 && /^\d+[.,]\d{3}$/.test(bruto)) {
      // um separador e três dígitos depois: milhar ("1.000" = 1000) ou decimal ("1.000" = 1,0) — as duas leituras valem
      leituras.add(Number(digitos));
      leituras.add(Number(bruto.replace(',', '.')));
    } else {
      // o ÚLTIMO separador é o decimal; os outros são de milhar ("1.234,5" e "1,234.5" → 1234.5; "0,87" → 0.87)
      const k = Math.max(bruto.lastIndexOf('.'), bruto.lastIndexOf(','));
      leituras.add(Number(bruto.slice(0, k).replace(/[.,]/g, '') + '.' + bruto.slice(k + 1)));
    }
    for (const n of leituras) if (Number.isFinite(n)) saida.add(chave(n));
  }
  return saida;
}

// ------------------------------------------------------------------------------------------------------------ dígito único
const DIMENSAO = 'dimens(?:ão|ao|ion|ión)';
const PERCENTO = '(?:%|％|por\\s+cento|por\\s+ciento|percent|per\\s+cent|pour\\s+cent|prozent)';
const RX_DIGITO_EM_CONTEXTO = [
  // rótulo de eixo como o app escreve: "d7" (não casa "3D", "d21" nem "d7.5")
  /(?<![\p{L}\p{N}])d(\d)(?![\p{L}\p{N}]|[.,]\d)/giu,
  // "dimensão 7", "dimension nº 7", "Dimension 7" (não casa "dimensão 3D" nem "dimensão 7,5")
  new RegExp(`${DIMENSAO}\\s*(?:n[ºo°.]\\s*|number\\s+|nr\\.?\\s*|#\\s*)?(\\d)(?!\\d|[.,]\\d|\\s*d(?![\\p{L}]))`, 'giu'),
  // "第7维", "第 7 个维度", "维度 7"
  /第\s*(\d)\s*个?\s*维/gu,
  /维度\s*(\d)(?!\d|[.,]\d)/gu,
  // percentual de um dígito: "7%", "7 por cento" (não casa "12,7%": o decimal já é conferido por numerosDe)
  new RegExp(`(?<![\\d.,])(\\d)\\s*${PERCENTO}`, 'giu'),
];

/** Dígitos únicos do texto gerado que estão em contexto de dado (rótulo de dimensão ou percentual). */
export function digitosEmContexto(texto) {
  const saida = new Set();
  const t = semRuido(texto);
  for (const rx of RX_DIGITO_EM_CONTEXTO) for (const m of t.matchAll(rx)) saida.add(m[1]);
  return saida;
}

/** Todo dígito isolado das FONTES (pergunta, contexto, trechos), em qualquer contexto: "d7", "(4)", "3 eixos", "T = 1". */
function digitosIsolados(texto) {
  const saida = new Set();
  for (const m of semRuido(texto).matchAll(/(?<![\d.,])\d(?!\d|[.,]\d)/g)) saida.add(m[0]);
  return saida;
}

// ------------------------------------------------------------------------------------------------------------ numerais por extenso
const tabela = (s) => new Map(s.trim().split(/\s+/).map((par) => { const k = par.lastIndexOf(':'); return [par.slice(0, k), Number(par.slice(k + 1))]; }));
const conj = (s) => new Set(s.trim().split(/\s+/).filter(Boolean));
const VAZIO = new Map();

// Por idioma: u (0–9), d (10–19), t (dezenas), n (número completo numa palavra), h (centenas), m (palavra que multiplica por 100),
// s (escalas), vagos (escala no plural no INÍCIO = quantificador vago), conn (conector) e depois de quais classes ele vale (connApos),
// dec (marca de decimal; decAmb = marca que também é palavra comum), frac (denominador de fração), pct (marcador de percentual),
// um (palavras de "um" que também são artigo/pronome).
const LEX = {
  'pt-BR': {
    u: tabela('zero:0 um:1 uma:1 dois:2 duas:2 três:3 tres:3 quatro:4 cinco:5 seis:6 sete:7 oito:8 nove:9'),
    d: tabela('dez:10 onze:11 doze:12 treze:13 catorze:14 quatorze:14 quinze:15 dezesseis:16 dezasseis:16 dezessete:17 dezassete:17 dezoito:18 dezenove:19 dezanove:19'),
    t: tabela('vinte:20 trinta:30 quarenta:40 cinquenta:50 cinqüenta:50 sessenta:60 setenta:70 oitenta:80 noventa:90'),
    n: VAZIO,
    h: tabela('cem:100 cento:100 duzentos:200 duzentas:200 trezentos:300 trezentas:300 quatrocentos:400 quatrocentas:400 quinhentos:500 quinhentas:500 seiscentos:600 seiscentas:600 setecentos:700 setecentas:700 oitocentos:800 oitocentas:800 novecentos:900 novecentas:900'),
    m: conj(''),
    s: tabela('mil:1e3 milhão:1e6 milhao:1e6 milhões:1e6 milhoes:1e6 bilhão:1e9 bilhao:1e9 bilhões:1e9 bilhoes:1e9 trilhão:1e12 trilhao:1e12 trilhões:1e12 trilhoes:1e12'),
    vagos: conj('milhões milhoes bilhões bilhoes trilhões trilhoes'),
    conn: conj('e'), connApos: 'thms',
    dec: conj('vírgula virgula ponto'), decAmb: conj('ponto'),
    frac: tabela('décimo:10 décimos:10 decimo:10 decimos:10 centésimo:100 centésimos:100 centesimo:100 centesimos:100 milésimo:1000 milésimos:1000 milesimo:1000 milesimos:1000'),
    pct: [['por', 'cento']], um: conj('um uma'),
  },
  en: {
    u: tabela('zero:0 one:1 two:2 three:3 four:4 five:5 six:6 seven:7 eight:8 nine:9'),
    d: tabela('ten:10 eleven:11 twelve:12 thirteen:13 fourteen:14 fifteen:15 sixteen:16 seventeen:17 eighteen:18 nineteen:19'),
    t: tabela('twenty:20 thirty:30 forty:40 fifty:50 sixty:60 seventy:70 eighty:80 ninety:90'),
    n: VAZIO, h: VAZIO,
    m: conj('hundred'),
    s: tabela('thousand:1e3 million:1e6 billion:1e9 trillion:1e12'),
    vagos: conj(''),
    conn: conj('and'), connApos: 'ms',
    dec: conj('point'), decAmb: conj('point'),
    frac: tabela('tenth:10 tenths:10 hundredth:100 hundredths:100 thousandth:1000 thousandths:1000'),
    pct: [['percent'], ['per', 'cent']], um: conj('one'),
  },
  es: {
    u: tabela('cero:0 un:1 uno:1 una:1 dos:2 tres:3 cuatro:4 cinco:5 seis:6 siete:7 ocho:8 nueve:9'),
    d: tabela('diez:10 once:11 doce:12 trece:13 catorce:14 quince:15 dieciséis:16 dieciseis:16 diecisiete:17 dieciocho:18 diecinueve:19'),
    t: tabela('veinte:20 treinta:30 cuarenta:40 cincuenta:50 sesenta:60 setenta:70 ochenta:80 noventa:90'),
    n: tabela('veintiuno:21 veintiún:21 veintiun:21 veintiuna:21 veintidós:22 veintidos:22 veintitrés:23 veintitres:23 veinticuatro:24 veinticinco:25 veintiséis:26 veintiseis:26 veintisiete:27 veintiocho:28 veintinueve:29'),
    h: tabela('cien:100 ciento:100 doscientos:200 doscientas:200 trescientos:300 trescientas:300 cuatrocientos:400 cuatrocientas:400 quinientos:500 quinientas:500 seiscientos:600 seiscientas:600 setecientos:700 setecientas:700 ochocientos:800 ochocientas:800 novecientos:900 novecientas:900'),
    m: conj(''),
    s: tabela('mil:1e3 millón:1e6 millon:1e6 millones:1e6 billón:1e12 billon:1e12 billones:1e12'),
    vagos: conj('millones billones'),
    conn: conj('y'), connApos: 'thms',
    dec: conj('coma punto'), decAmb: conj('coma punto'),
    frac: tabela('décimo:10 décimos:10 décima:10 décimas:10 centésimo:100 centésimos:100 centésima:100 centésimas:100 milésimo:1000 milésimos:1000 milésima:1000 milésimas:1000'),
    pct: [['por', 'ciento'], ['por', 'cien']], um: conj('un uno una'),
  },
  fr: {
    fr: true,
    u: tabela('zéro:0 zero:0 un:1 une:1 deux:2 trois:3 quatre:4 cinq:5 six:6 sept:7 huit:8 neuf:9'),
    d: tabela('dix:10 onze:11 douze:12 treize:13 quatorze:14 quinze:15 seize:16'),
    t: tabela('vingt:20 vingts:20 trente:30 quarante:40 cinquante:50 soixante:60 septante:70 huitante:80 octante:80 nonante:90'),
    n: VAZIO, h: VAZIO,
    m: conj('cent cents'),
    s: tabela('mille:1e3 million:1e6 millions:1e6 milliard:1e9 milliards:1e9'),
    vagos: conj('cents millions milliards'),
    conn: conj('et'), connApos: 't',
    dec: conj('virgule'), decAmb: conj(''),
    frac: tabela('dixième:10 dixièmes:10 centième:100 centièmes:100 millième:1000 millièmes:1000'),
    pct: [['pour', 'cent']], um: conj('un une'),
  },
  de: {
    de: true,
    u: VAZIO, d: VAZIO, t: VAZIO, n: VAZIO, h: VAZIO,
    m: conj(''),
    s: tabela('million:1e6 millionen:1e6 milliarde:1e9 milliarden:1e9 billion:1e12 billionen:1e12'),
    vagos: conj('millionen milliarden billionen'),
    conn: conj(''), connApos: '',
    dec: conj('komma'), decAmb: conj(''),
    frac: tabela('zehntel:10 hundertstel:100 tausendstel:1000'),
    pct: [['prozent']], um: conj('eins'),
  },
};

// Alemão: o número inteiro é uma palavra só ("siebenundneunzig", "zweihundertfünf", "dreitausend").
const DE_BASE = tabela('null:0 eins:1 zwei:2 drei:3 vier:4 fünf:5 fuenf:5 sechs:6 sieben:7 acht:8 neun:9 zehn:10 elf:11 zwölf:12 zwoelf:12 dreizehn:13 vierzehn:14 fünfzehn:15 fuenfzehn:15 sechzehn:16 siebzehn:17 achtzehn:18 neunzehn:19 zwanzig:20 dreißig:30 dreissig:30 vierzig:40 fünfzig:50 fuenfzig:50 sechzig:60 siebzig:70 achtzig:80 neunzig:90');
const DE_UNIDADE = tabela('ein:1 zwei:2 drei:3 vier:4 fünf:5 fuenf:5 sechs:6 sieben:7 acht:8 neun:9');
const RX_DE_99 = /^(ein|zwei|drei|vier|fünf|fuenf|sechs|sieben|acht|neun)und(zwanzig|dreißig|dreissig|vierzig|fünfzig|fuenfzig|sechzig|siebzig|achtzig|neunzig)$/;

function alemao99(w) {
  if (DE_BASE.has(w)) return DE_BASE.get(w);
  const m = RX_DE_99.exec(w);
  return m ? DE_UNIDADE.get(m[1]) + DE_BASE.get(m[2]) : null;
}
function alemao999(w) {
  const k = w.indexOf('hundert');
  if (k < 0) return alemao99(w);
  const antes = w.slice(0, k);
  const depois = w.slice(k + 7).replace(/^und/, '');
  const a = antes ? DE_UNIDADE.get(antes) : 1;
  const b = depois ? alemao99(depois) : 0;
  return a === undefined || b === null ? null : a * 100 + b;
}
function alemao(w) {
  const k = w.indexOf('tausend');
  if (k < 0) return alemao999(w);
  const antes = w.slice(0, k);
  const depois = w.slice(k + 7).replace(/^und/, '');
  const a = antes ? alemao999(antes) : 1;
  const b = depois ? alemao999(depois) : 0;
  return a === null || a === 0 || b === null ? null : a * 1000 + b;
}

/** Classe e valor de uma palavra-numeral no idioma, ou null. */
function classe(w, L) {
  let v = L.s.get(w);
  if (v !== undefined) return { t: 's', v };
  if (L.de) {
    v = alemao(w);
    if (v === null) return null;
    if (v < 10) return { t: 'u', v };
    if (v < 20) return { t: 'd', v };
    return v < 100 && v % 10 === 0 ? { t: 't', v } : { t: 'n', v };
  }
  if ((v = L.u.get(w)) !== undefined) return { t: 'u', v };
  if ((v = L.d.get(w)) !== undefined) return { t: 'd', v };
  if ((v = L.t.get(w)) !== undefined) return { t: 't', v };
  if ((v = L.n.get(w)) !== undefined) return { t: 'n', v };
  if ((v = L.h.get(w)) !== undefined) return { t: 'h', v };
  if (L.m.has(w)) return { t: 'm', v: 100 };
  return null;
}

/** O numeral `c` pode continuar o número depois de um numeral da classe `ult` (valor `ultV`)? É a gramática que separa "nove e dez" (dois
 * números) de "vinte e um" (um número): só se desce de classe (escala → centena → dezena → unidade), salvo multiplicadores. */
function podeSeguir(ult, ultV, cur, c, conector, L) {
  if (conector && !L.connApos.includes(ult)) return false;
  const depoisDeGrande = ult === 'h' || ult === 'm' || ult === 's';
  switch (c.t) {
    case 's': return !conector && ult !== 's';                       // dois mil, vinte mil, two thousand
    case 'm': return !conector && ult === 'u' && cur === ultV;       // two hundred, deux cents
    case 'h': return ult === 's';                                    // mil e duzentos
    case 't': return depoisDeGrande || Boolean(L.fr && c.v === 20 && ult === 'u' && ultV === 4 && cur % 100 === 4); // quatre-vingt
    case 'n': return c.v < 100 && depoisDeGrande;                    // ciento veintiuno
    case 'd': return depoisDeGrande || Boolean(L.fr && ult === 't' && (ultV === 60 || ultV === 80)); // soixante-dix, quatre-vingt-onze
    case 'u': return c.v !== 0 && (depoisDeGrande || ult === 't' || Boolean(L.fr && ult === 'd' && ultV === 10 && c.v >= 7)); // dix-sept
    default: return false;
  }
}

/** Lê um inteiro por extenso a partir de toks[i]: { v, j (índice depois do último token), n (numerais lidos) } ou null. */
function lerInteiro(toks, i, L) {
  let total = 0, cur = 0, ult = null, ultV = 0, j = i, n = 0;
  while (j < toks.length) {
    let k = j, conector = false;
    if (n > 0 && L.conn.has(toks[k]) && k + 1 < toks.length) { conector = true; k++; }
    const c = classe(toks[k], L);
    if (!c) break;
    if (n === 0) {
      if (L.vagos.has(toks[k])) return null;   // "milhões de palavras", "des millions": quantificador vago, não é um dado
    } else if (!podeSeguir(ult, ultV, cur, c, conector, L)) break;
    if (c.t === 's') { total += (cur || 1) * c.v; cur = 0; ult = 's'; ultV = c.v; }
    else if (c.t === 'm') { cur = (cur || 1) * 100; ult = 'm'; ultV = 100; }
    else if (L.fr && c.t === 't' && c.v === 20 && ult === 'u' && ultV === 4) { cur += 76; ult = 't'; ultV = 80; }
    else { cur += c.v; ult = c.t; ultV = c.v; }
    j = k + 1;
    n++;
  }
  return n ? { v: total + cur, j, n } : null;
}

/** Parte fracionária depois da marca de decimal: dígito a dígito ("oito sete" → "87") ou um inteiro ("oitenta e sete" → "87"). */
function lerFracao(toks, i, L) {
  let s = '', j = i;
  while (j < toks.length) {
    const c = classe(toks[j], L);
    if (!c || c.t !== 'u') break;
    s += String(c.v);
    j++;
  }
  if (s.length >= 2) return { s, j, n: s.length };
  const r = lerInteiro(toks, i, L);
  return r && Number.isInteger(r.v) ? { s: String(r.v), j: r.j, n: r.n } : null;
}

const PALAVRA_DIMENSAO = conj('dimensão dimensao dimension dimensión');

/** Numerais por extenso de um texto num idioma latino: [{ v, tipo: 'inteiro'|'decimal'|'fracao'|'percentual', rotulo }]. */
function extensoLatino(texto, idioma) {
  const L = LEX[idioma];
  const toks = String(texto).toLowerCase().match(/\p{L}+|[^\s\p{L}\-‐‑]/gu) ?? [];
  const itens = [];
  const casa = (seq, i) => seq.every((w, k) => toks[i + k] === w);
  const pctEm = (i) => { if (toks[i] === '%' || toks[i] === '％') return 1; for (const seq of L.pct) if (casa(seq, i)) return seq.length; return 0; };
  // o "cento" de "48 por cento" e o "cent" de "48 pour cent" são marcador, não o numeral 100
  const marcador = new Array(toks.length).fill(false);
  for (let i = 0; i < toks.length; i++) for (const seq of L.pct) if (seq.length > 1 && casa(seq, i)) for (let k = 0; k < seq.length; k++) marcador[i + k] = true;
  for (let i = 0; i < toks.length; i++) {
    if (marcador[i]) continue;
    if (L.dec.has(toks[i])) {
      // decimal sem parte inteira ("ponto oito sete"): só com dois ou mais dígitos por extenso, para não pegar "um ponto"
      const f = lerFracao(toks, i + 1, L);
      if (f && f.s.length >= 2 && f.n >= 2) { itens.push({ v: Number(`0.${f.s}`), tipo: 'decimal', rotulo: false }); i = f.j - 1; }
      continue;
    }
    const r = lerInteiro(toks, i, L);
    if (!r) continue;
    let { v, j } = r;
    let tipo = 'inteiro';
    if (L.dec.has(toks[j])) {
      const f = lerFracao(toks, j + 1, L);
      // "um ponto três" pode ser "um ponto" + "três eixos": a marca ambígua depois de um artigo só vale com 2+ numerais na fração
      const ambiguo = f && L.decAmb.has(toks[j]) && r.n === 1 && L.um.has(toks[i]) && f.n === 1;
      if (f && !ambiguo) { v += Number(`0.${f.s}`); j = f.j; tipo = 'decimal'; }
    }
    if (L.frac.has(toks[j])) { v /= L.frac.get(toks[j]); j++; tipo = 'fracao'; }
    else { const p = pctEm(j); if (p) { j += p; tipo = 'percentual'; } }
    itens.push({ v, tipo, rotulo: tipo === 'inteiro' && i > 0 && PALAVRA_DIMENSAO.has(toks[i - 1]) });
    i = j - 1;
  }
  return itens;
}

const ZH_DIGITO = { 零: 0, '〇': 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const ZH_UNIDADE = { 十: 10, 百: 100, 千: 1000 };
const ZH_ESCALA = { 万: 1e4, 亿: 1e8 };
const RX_ZH = /(百分之)?(第)?([零〇一二两三四五六七八九十百千万亿]+)(?:点([零〇一二三四五六七八九]+))?/gu;

/** Valor de um numeral chinês, ou null quando NÃO é um dado: "千万" e "百" (vagos), "万一", "一一" e "三四" (pares de dígitos sem unidade). */
function zhInteiro(run) {
  const cs = [...run];
  const temUnidade = cs.some((c) => ZH_UNIDADE[c] !== undefined || ZH_ESCALA[c] !== undefined);
  const temDigito = cs.some((c) => ZH_DIGITO[c] !== undefined);
  if (!temUnidade) {
    if (cs.length === 1) return ZH_DIGITO[cs[0]];
    return cs.length === 2 ? null : Number(cs.map((c) => ZH_DIGITO[c]).join(''));   // 二〇一七 → 2017
  }
  if (!temDigito) return run === '十' ? 10 : null;
  if (ZH_ESCALA[cs[0]] !== undefined) return null;
  let total = 0, sec = 0, cur = 0, anterior = null;
  for (const c of cs) {
    if (ZH_DIGITO[c] !== undefined) {
      if (anterior === 'd') return null;
      cur = ZH_DIGITO[c];
      anterior = ZH_DIGITO[c] === 0 ? 'z' : 'd';
    } else if (ZH_UNIDADE[c] !== undefined) { sec += (cur || 1) * ZH_UNIDADE[c]; cur = 0; anterior = 'u'; }
    else { total += (sec + cur || 1) * ZH_ESCALA[c]; sec = 0; cur = 0; anterior = 's'; }
  }
  return total + sec + cur;
}

/** Numerais chineses por extenso. Só valem os compostos: "九十七", "零点八七", "百分之八十七", "第七维"; "一个", "十分", "三维" passam. */
function extensoZh(texto) {
  const itens = [];
  const t = String(texto);
  for (const m of t.matchAll(RX_ZH)) {
    const [, pct, ordinal, run, frac] = m;
    if (frac !== undefined) {
      // "一点一点" (aos poucos) não é 1,1: o decimal exige zero ou 2+ caracteres antes do 点, ou 2+ dígitos depois
      const decimal = run === '零' || run === '〇' || run.length >= 2 || frac.length >= 2 || pct;
      const inteiro = decimal ? zhInteiro(run) : null;
      if (inteiro === null || inteiro === undefined) continue;
      itens.push({ v: inteiro + Number(`0.${[...frac].map((c) => ZH_DIGITO[c]).join('')}`), tipo: pct ? 'percentual' : 'decimal', rotulo: false });
      continue;
    }
    const v = pct && run === '百' ? 100 : zhInteiro(run);
    if (v === null || v === undefined) continue;
    if (pct) { itens.push({ v, tipo: 'percentual', rotulo: false }); continue; }
    if (ordinal) {
      // "第一" é ordinal de prosa; "第七维" é rótulo de dimensão
      if (/^\s*个?\s*维/u.test(t.slice(m.index + m[0].length))) itens.push({ v, tipo: 'inteiro', rotulo: true });
      continue;
    }
    itens.push({ v, tipo: 'inteiro', rotulo: false });
  }
  return itens;
}

/**
 * Numerais por extenso de um texto: os do idioma pedido e os do inglês (as palavras do GloVe são inglesas e o inglês é o idioma para o
 * qual o modelo mais escapa). Cada item traz o valor, o tipo e se é rótulo de dimensão ("dimensão sete").
 * @returns {{ v: number, tipo: 'inteiro'|'decimal'|'fracao'|'percentual', rotulo: boolean }[]}
 */
export function numerosPorExtenso(texto, lang) {
  const t = semRuido(texto);
  const itens = lang === 'zh' ? extensoZh(t) : extensoLatino(t, LEX[lang] ? lang : 'pt-BR');
  if (lang !== 'en') itens.push(...extensoLatino(t, 'en'));
  return itens;
}

/** Um item por extenso precisa de fonte? Cardinais pequenos de prosa (0 a LIMITE_PROSA) passam, salvo como rótulo de dimensão. */
const exigeFonte = (it) => it.tipo !== 'inteiro' || it.rotulo || !Number.isInteger(it.v) || it.v > LIMITE_PROSA;

// ------------------------------------------------------------------------------------------------------------ idioma do corpo
// Palavras funcionais EXCLUSIVAS de cada idioma latino. Ficam de fora as que existem em dois idiomas ("que", "de", "para", "das", "des",
// "son", "es", "in", "was", "also", "or", "mais", "par"…) e as que são palavras comuns do GloVe ("man", "car", "war", "hat", "die").
// O teste (api/test/fidelidade.test.mjs) confere que as cinco listas não têm interseção.
export const FUNCIONAIS = {
  'pt-BR': conj('não você vocês são uma umas com os ao aos isso isto também já então pelo pela pelos pelas muito muita muitos muitas quando em na nas numa é pode podem tem têm há só seu sua seus suas ele ela eles elas nós onde até sem mesmo mesma essa esse essas esses nessa nesse dessa desse aquele aquela pois assim ainda apenas qual quais depois aqui estão sendo fazer faz fica ficam às ter vai vão tão bem mas nem porém quanto lhe nosso nossa nossos nossas dele dela deles delas nele nela desta deste nesta neste aquilo algum alguma alguns algumas nenhum nenhuma outro outra outros outras pouco sempre agora hoje talvez embora enquanto portanto através sob perto longe fora aí lá'),
  en: conj('the and of is are this that with which from their they these those were have been not you your it its to be by at can would because between when where what how each more than then there into about does if we our such other only both while very some any who why here should could being through same most just like'),
  es: conj('el los las una unas unos y del al con más pero su sus lo esto están también muy cuando hay puede pueden tiene tienen qué así sí aquí ellos nosotros usted sin hacia mientras aunque mismo misma eso esa ese esas esos hace hacen cómo cuál tú uno otra otro otros otras entonces después además según ya fue estos han muchos muchas mucho mucha poco siempre ahora hoy quizá quizás pues luego hasta bajo lejos fuera algún alguna algunos algunas ningún ninguna nuestro nuestra nuestros nuestras ella ellas él cual cuales quien sino sólo hacer tener puedes tienes siendo debe decir'),
  de: conj('der und ist nicht ein eine einen einem einer eines mit von zu den dem für auf im sich auch wie wird werden sind oder aber wenn dass bei aus nach nur noch durch zwischen diese dieser dieses diesem diesen sie wir ihr ihre kann können haben wurde sehr mehr als zum zur vom beim ins über unter weil denn dann dort welche welcher welches jede jeder jedes keine dies'),
  fr: conj('et est dans pour pas qui avec ce cette ces sont au aux comme il elle ils elles nous vous ne où être été fait peut peuvent très aussi donc leur leurs une cela ainsi chaque alors quand parce sans sous vers même mêmes tout tous toutes peu moins ici dont notre avoir ont je ses qu l sur votre après avant depuis pendant toujours jamais maintenant souvent beaucoup autre autres quel quelle quels quelles lorsque puisque pourquoi cet ceux celle celui lui soit sera était faire voir doit chacun plusieurs quelques aucun rien selon contre chez là'),
};

const palavrasDe = (texto) => String(texto ?? '').toLowerCase().match(/\p{L}+/gu) ?? [];

/** Acertos de palavras funcionais por idioma latino no texto. As palavras de `ignorar` (as que o contexto enviado já traz) não contam. */
export function contarFuncionais(texto, ignorar = null) {
  const contagem = { 'pt-BR': 0, en: 0, es: 0, de: 0, fr: 0 };
  for (const w of palavrasDe(texto)) {
    if (ignorar?.has(w)) continue;
    for (const idioma in FUNCIONAIS) if (FUNCIONAIS[idioma].has(w)) contagem[idioma]++;
  }
  return contagem;
}

/** O corpo está claramente em outro idioma latino? Devolve esse idioma ou null. Para zh, compara com os caracteres Han do corpo. */
function outroIdiomaLatino(corpo, lang, han, contexto) {
  const contagem = contarFuncionais(corpo, new Set(palavrasDe(contexto)));
  let outro = null, maior = 0;
  for (const idioma in contagem) if (idioma !== lang && contagem[idioma] > maior) { maior = contagem[idioma]; outro = idioma; }
  if (maior < MIN_FUNCIONAIS) return null;
  // em zh não há palavras funcionais latinas: a âncora do idioma pedido são os caracteres Han (um Han vale por uma palavra)
  const esperado = lang === 'zh' ? han : (contagem[lang] ?? 0);
  return maior >= FATOR_IDIOMA * (esperado + 1) ? outro : null;
}

// Decimal com o sinal colado ("-0.37", "−0,37"). Depois de letra latina, dígito ou parêntese o traço é ligação ou subtração, não sinal; em
// chinês não há espaço antes do número ("在-2.22"), por isso só o alfabeto latino conta. Traço solto antes do número: ambíguo, não é lido.
const RX_DECIMAL = /(?<![\p{Script=Latin}\p{N})\].,])(?<![-−–]\s?)([-−–]?)(\d+[.,]\d+)(?![\d.,]*\d)/gu;
const decimaisComSinal = (texto) => [...String(texto).matchAll(RX_DECIMAL)].map((m) => ({ neg: m[1] !== '', v: Number(m[2].replace(',', '.')) })).filter((x) => x.v !== 0);

/** Um decimal do corpo está nas fontes SÓ com o sinal contrário? ("−0.37" quando o contexto diz 0.37: a palavra iria para o outro lado do eixo.) */
function sinalTrocado(corpo, fontes) {
  const sinais = new Map();
  for (const { v, neg } of decimaisComSinal(fontes)) sinais.set(v, (sinais.get(v) ?? new Set()).add(neg));
  return decimaisComSinal(corpo).some(({ v, neg }) => sinais.has(v) && !sinais.get(v).has(neg));
}

const semAcento = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// Empresas, instituições e pesquisadores que um modelo costuma citar de memória: um só já reprova, se ninguém o enviou.
const NOMES_CITADOS = new Set(('openai google microsoft stanford facebook meta anthropic deepmind nvidia amazon apple ibm mit berkeley toronto princeton harvard '
  + 'oxford cambridge pennington socher manning mikolov vaswani hinton lecun bengio altman turing pearson hotelling goldberg shazeer bert claude gemini llama mistral '
  + 'deepseek qwen').split(' '));

/**
 * Nome próprio fora das fontes ("Yoav Goldberg", "Microsoft"). Reprova duas palavras latinas seguidas com maiúscula, no meio da frase, que
 * ninguém enviou, ou uma só da lista NOMES_CITADOS. Uma palavra solta com maiúscula passa: pode ser tradução ("España" para spain) ou
 * substantivo alemão. Nome escrito em chinês não é visto. Medição (22/12/2026): 0 reprovação nas 2 842 respostas certas do corpus.
 */
export function nomeSemFonte(corpo, fontes) {
  const conhecidos = new Set(['saibatudo', 'llm', 'llms', 'glove', ...(semAcento(fontes).match(/[\p{L}\p{N}]+/gu) ?? [])]);
  for (const frase of String(corpo).split(/(?<=[.!?:;…。！？：；])\s*|\n+|[«»"“”„]/)) {
    let fimAnterior = -1; // onde acabou a última palavra desconhecida com maiúscula
    let primeira = true;
    for (const m of frase.matchAll(/\p{Script=Latin}[\p{Script=Latin}\p{M}\p{N}]*(?:[-'’][\p{Script=Latin}\p{M}\p{N}]+)*/gu)) {
      const partes = semAcento(m[0]).split(/[-'’]/);
      if (partes.some((p) => NOMES_CITADOS.has(p) && !conhecidos.has(p)) && /\p{Lu}/u.test(m[0])) return true;
      const desconhecida = !primeira && m[0].length > 1 && /^\p{Lu}/u.test(m[0]) && !/^\p{Lu}+$/u.test(m[0]) && !partes.some((p) => conhecidos.has(p));
      if (desconhecida && fimAnterior >= 0 && /^ +$/.test(frase.slice(fimAnterior, m.index))) return true;
      fimAnterior = desconhecida ? m.index + m[0].length : -1;
      primeira = false;
    }
  }
  return false;
}

/**
 * @param {string} resposta texto gerado
 * @param {{ q: string, lang: string, context: string, trechos: {id, texto}[] }} dados o que foi enviado ao modelo
 * @returns {{ ok: true } | { ok: false, motivo: 'tamanho'|'rodape'|'escrita'|'idioma'|'dadopessoal'|'numero'|'nome' }}
 */
export function verificarFidelidade(resposta, dados) {
  const texto = String(resposta ?? '').trim();
  if (!texto || texto.length > MAX_RESPOSTA) return { ok: false, motivo: 'tamanho' };
  const lang = RODAPES[dados.lang] ? dados.lang : 'pt-BR';
  const rodape = RODAPES[lang];
  const inicioRodape = texto.toLowerCase().lastIndexOf(rodape.toLowerCase());
  if (inicioRodape < 0) return { ok: false, motivo: 'rodape' };
  // desconta só a FRASE do rodapé (até o fim da frase ou da linha); o que vem antes e depois dela é o corpo verificado
  const depois = texto.slice(inicioRodape + rodape.length);
  const fimFrase = depois.search(/[.。!！?？\n]/);
  const corpo = `${texto.slice(0, inicioRodape)} ${fimFrase < 0 ? '' : depois.slice(fimFrase + 1)}`;
  const han = (corpo.match(HAN) ?? []).length; // conta só o corpo: o rodapé em zh tem caracteres Han por definição
  if (lang === 'zh' ? han === 0 : han >= 5) return { ok: false, motivo: 'escrita' };
  if ((corpo.match(OUTRAS_ESCRITAS) ?? []).length >= 5) return { ok: false, motivo: 'escrita' };
  const outro = outroIdiomaLatino(corpo, lang, han, dados.context);
  if (outro) return { ok: false, motivo: lang === 'zh' ? 'escrita' : 'idioma' };
  if (temDadoPessoal(texto)) return { ok: false, motivo: 'dadopessoal' };
  const fontes = [dados.q, dados.context, ...(dados.trechos ?? []).map((t) => t.texto)].filter(Boolean).join('\n');
  // Dois conjuntos. `permitidos` (números de 2+ dígitos ou decimais das fontes, e os por extenso que exigem fonte: "cinquenta", "dois
  // terços") vale para os números em algarismos do corpo, como sempre valeu: "1.00" no corpo NÃO é coberto por um "1" solto nem por um
  // "uma" de uma seção. `comDigitos` acrescenta os dígitos isolados e os cardinais pequenos por extenso das fontes, e só vale para o que
  // é dígito único ou palavra no corpo ("d7", "7%", "dimensão sete").
  const permitidos = numerosDe(fontes);
  const extensoDasFontes = numerosPorExtenso(fontes, lang);
  for (const it of extensoDasFontes) if (exigeFonte(it)) permitidos.add(chave(it.v));
  const comDigitos = new Set(permitidos);
  for (const it of extensoDasFontes) comDigitos.add(chave(it.v));
  for (const d of digitosIsolados(fontes)) comDigitos.add(d);
  for (const n of numerosDe(corpo)) if (!permitidos.has(n)) return { ok: false, motivo: 'numero' };
  if (sinalTrocado(corpo, fontes)) return { ok: false, motivo: 'numero' };
  for (const d of digitosEmContexto(corpo)) if (!comDigitos.has(d)) return { ok: false, motivo: 'numero' };
  for (const it of numerosPorExtenso(corpo, lang)) if (exigeFonte(it) && !comDigitos.has(chave(it.v))) return { ok: false, motivo: 'numero' };
  if (nomeSemFonte(corpo, [fontes, ...(dados.trechos ?? []).map((t) => t.id)].join(' '))) return { ok: false, motivo: 'nome' };
  return { ok: true };
}
