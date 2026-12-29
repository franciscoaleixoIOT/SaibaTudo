// Verificador server-side de fidelidade da resposta da IA (espelho rigoroso do Eleições 2026 e Química).
// Garante: (1) nenhum percentual, ano ou artigo inventado fora das fontes oficiais carregadas no servidor,
// (2) nenhuma citação [id] inventada, (3) recusa de qualquer conteúdo de fraude/sonegação fiscal,
// (4) resposta no idioma pedido (quando `idioma` é informado; conferência conservadora em idioma.js).
import { avaliarSegurancaFiscal } from '../../web/src/reforma-tributaria/js/seguranca.js';
import { conferirIdioma } from './idioma.js';
import { orgaoSemFonte } from './orgaos.js';
import { sentidoErrado } from './sentido.js';
import { ID_TRANSICAO, anoTrocado } from './transicao.js';

const RE_PCT = /(?<![a-z0-9])([+-]?\d+(?:[.,]\d+)?)\s*(?:%|por\s+cento|percent\b)/gi;
const RE_MOEDA = /(?:R\$|BRL)\s*(\d{1,3}(?:[.\s]\d{3})+(?:,\d{1,2})?|\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!(?:[.,]\d|\d))/gi;
// "26,77% do total de R$ 11.057,00": percentual ligado a um valor. Os dois números existem na fonte, mas a conta só vale com a base certa.
const RE_PCT_DE_VALOR = new RegExp(
  `(\\d+(?:[.,]\\d+)?)\\s*%\\**\\s*(?:de|do|da|dos|del|of|on|sobre|sur|du|des|der|von|vom|auf|d[’'])(?![\\p{L}])[^\\d%\\n.;]{0,60}?(${RE_MOEDA.source})`, 'giu');
// "20% da CBS para famílias com renda de até R$ 810", "50% do limite de R$ 3,6 milhões": o valor é um limite, não a base da conta.
const RE_LIMITE = /(?<!\p{L})(?:at[ée]|limites?|acima|abaixo|para|up\s+to|limits?|above|below|under|over|for|hasta|l[íi]mites?|encima|bis|grenzen?|über|unter|für|jusqu|plafonds?|au-del[àa]|pour)(?!\p{L})/iu;
const RE_ESCALA = /^\**\s*(?:mil\b|milh|mi\b|bilh|thousand|million|billion|millon|millón|tausend|mio|milliarde|mille)/iu;
// "um ponto percentual", "0,1 p.p.", "one percentage point": a fonte diz 0,1 e a IA às vezes escreve "um ponto", dez vezes mais.
const RE_PONTOS = /(?<![\p{L}\d.,])(\d+(?:[.,]\d+)?|um|one|un|einen|einem|ein)[\s-]*(?:pontos?\s+percentua(?:l|is)|p\.\s?p\.|percentage[\s-]points?|puntos?\s+porcentual(?:es)?|prozentpunkte?n?|points?\s+de\s+pourcentage)(?!\p{L})/giu;
const RE_ANO = /\b(20\d{2})\b/g;
// Código NCM do capítulo 20 (posições 2001 a 2009: preparações de hortícolas e frutas, sucos) tem a forma de um ano.
// Sai do texto antes de procurar anos, na fonte e na resposta: "NCM 2009.11.00" não é o ano 2009 (a resposta fiel era
// rejeitada) e "NCM 2008" na fonte não autoriza "desde 2008" na resposta. Só 2001-2009: não existe posição 2010+,
// então nenhum ano da transição (2026-2033) deixa de ser conferido. "NT 2025.002" e "01.01.2009" continuam anos.
const NCM_CAP20 = '200[1-9](?:\\.\\d{1,2}){0,2}(?!\\.?\\d)';
const RE_NCM_ROTULADO = new RegExp(
  `\\b(?:ncms?|nbm|sh|hs|(?:sub)?posi[cç][aã]o|(?:sub)?posi[cç][oõ]es|(?:sub)?headings?|(?:sub)?partidas?|(?:sous-)?positions?|(?:unter)?positionen)\\b`
  + `(?:\\s*(?:n[ºo]\\.?\\s*)?:?\\s*(?:(?:,|;|/|-|–|e|a|ou|and|or|to|y|o|und|oder|bis|et|au)\\s+)?${NCM_CAP20})+`,
  'gi',
);
const RE_NCM_PONTUADO = /(?<![\d.])200[1-9]\.\d{2}(?:\.\d{2})?(?!\.?\d)/g;
const RE_COLCHETES = /\[([^\]]+)\]/g;
const RE_ID_TOKEN = /[a-z0-9][a-z0-9._-]{2,60}/gi;
const RE_ART = /\b(?:arts?\.?|artigos?)\s*(\d+[a-z-]*)\b/gi;
// "arts. 12 e 126–146, 149": a lista inteira. Só para a FONTE (o que ela cita está nela); a resposta segue conferida número a número.
const RE_ART_LISTA = /\b(?:arts?\.?|artigos?)\s*(\d+(?:\s*(?:,|e|a|–|-)\s*\d+)+)/gi;
const RE_ART_RANGE = /\b(?:arts?\.?|artigos?)\s*(\d+)\s*(?:a|e|–|-)\s*(\d+)\b/gi;

function extrairSet(texto, rx) {
  const set = new Set();
  for (const m of String(texto || '').matchAll(rx)) {
    set.add(m[1].replace(',', '.').toLowerCase());
  }
  return set;
}

// Percentuais comparados como NÚMERO (0,90% == 0,9%), incluindo "por cento"/"percent" por extenso.
function extrairPct(texto) {
  const set = new Set();
  for (const m of String(texto || '').matchAll(RE_PCT)) {
    const v = parseFloat(m[1].replace(',', '.'));
    if (Number.isFinite(v)) set.add(Math.round(v * 1000) / 1000);
  }
  return set;
}

function extrairPontos(texto) {
  return new Set([...String(texto || '').matchAll(RE_PONTOS)].map((m) => (/^\d/.test(m[1]) ? parseFloat(m[1].replace(',', '.')) : 1)));
}

function parseNumeroMonetario(bruto) {
  const s = String(bruto || '').replace(/\s+/g, '');
  if (!s) return NaN;
  if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(s)) return parseFloat(s.replace(/\./g, '').replace(',', '.'));
  if (/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(s)) return parseFloat(s.replace(/,/g, ''));
  if (/^\d+,\d{1,2}$/.test(s)) return parseFloat(s.replace(',', '.'));
  if (/^\d{1,3}(?:\.\d{3})+$/.test(s)) return parseFloat(s.replace(/\./g, ''));
  if (/^\d{1,3}(?:,\d{3})+$/.test(s)) return parseFloat(s.replace(/,/g, ''));
  return parseFloat(s.replace(',', '.'));
}

function extrairMoedas(texto) {
  const vals = [];
  for (const m of String(texto || '').matchAll(RE_MOEDA)) {
    const v = parseNumeroMonetario(m[1]);
    if (Number.isFinite(v)) vals.push(Math.round(v * 100) / 100);
  }
  return vals;
}

function extrairAnos(texto) {
  return extrairSet(String(texto || '').replace(RE_NCM_ROTULADO, ' ').replace(RE_NCM_PONTUADO, ' '), RE_ANO);
}

function extrairArtigos(texto) {
  const s = String(texto || '');
  const set = extrairSet(s, RE_ART);
  for (const m of s.matchAll(RE_ART_RANGE)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > 0 && b >= a && b - a <= 40) {
      for (let k = a; k <= b; k++) set.add(String(k));
    }
  }
  return set;
}

/**
 * Resposta longa cortada no limite de tamanho: tira a frase pela metade e o título que ficou sem conteúdo. Resposta curta não muda.
 * Item de lista que acaba em algarismo só está inteiro se for valor com centavos ou ano: "R$ 4" pode ser o começo de "R$ 4.173,75".
 */
export function semFraseCortada(resposta) {
  const texto = String(resposta || '').trim();
  if (texto.length < 600) return texto; // o limite é de 750 tokens, e cada algarismo gasta um: resposta cheia de valores acaba perto de 1000 letras
  const linhas = texto.split('\n');
  const ultima = linhas.at(-1).trim();
  const item = /^(?:[-•*]|\d+[.)])\s/.test(ultima);
  const negritoAberto = (ultima.match(/\*\*/g) || []).length % 2 === 1;
  const abreviada = /(?:^|[\s(])(?:arts?|incs?|al|p|n|nº|§)\.?$/i.test(ultima); // "…LC 214/2025, arts." parou no meio da citação
  if (!negritoAberto && !abreviada && (/[.!?…)\]"»%*]$/.test(ultima) || (item && /(?:R\$ ?[\d.]+,\d{2}|\b20\d{2})$/.test(ultima)))) return texto;
  const inteira = ultima.match(/^.*(?<!\b(?:arts?|incs?|al|p|n))[.!?\]](?=\s)/i)?.[0] ?? '';
  linhas[linhas.length - 1] = (inteira.match(/\*\*/g) || []).length % 2 === 0 ? inteira : '';
  while (linhas.length > 1 && /^(?:\*\*[^*]+\*\*:?|.*:|#+ .*)?$/.test(linhas.at(-1).trim())) linhas.pop();
  return linhas.join('\n').trim();
}

/**
 * Com UM trecho só, toda citação aponta para ele: o modelo às vezes troca o nome da fonte ("oficial-calcular-tributos-2033" no lugar de
 * "calculo-simulador-oficial"), e a resposta certa era recusada. Troca o nome errado pelo certo e não mexe em mais nada: valores,
 * percentuais, anos e artigos continuam conferidos contra esse trecho. Com dois ou mais, nome errado segue recusado.
 */
export function citarFonteUnica(resposta, trechos = []) {
  const id = trechos.length === 1 ? String(trechos[0]?.id || '') : '';
  if (!id) return resposta;
  return String(resposta).replace(RE_COLCHETES, (todo, dentro) => {
    const nomes = [...dentro.matchAll(RE_ID_TOKEN)].map((t) => t[0]).filter((t) => /[-._]/.test(t));
    const soNomes = dentro.split(/[\s,;]+/).filter(Boolean).every((t) => /[-._]/.test(t)); // frase entre colchetes não é citação
    return nomes.length && soNomes && nomes.some((n) => n.toLowerCase() !== id.toLowerCase()) ? `[${id}]` : todo;
  });
}

/** Quantas letras trocar, pôr ou tirar para ir de `a` a `b`; passou de `max`, devolve max + 1. */
function distancia(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let linha = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const nova = [i];
    for (let j = 1; j <= b.length; j++) nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] !== b[j - 1]));
    linha = nova;
  }
  return Math.min(linha[b.length], max + 1);
}

/**
 * Com vários trechos, conserta só erro de digitação no nome da fonte ("oficial-simples-national-mei-001"): até duas letras de diferença, os mesmos
 * algarismos e um único trecho enviado parecido. Nome de outra fonte, número diferente ou empate continuam recusados pelo verificador.
 */
export function corrigirNomeDaFonte(resposta, trechos = []) {
  const ids = trechos.map((t) => String(t?.id || '').toLowerCase()).filter(Boolean);
  const algarismos = (s) => s.replace(/\D/g, '');
  return String(resposta).replace(RE_COLCHETES, (todo) => todo.replace(RE_ID_TOKEN, (nome) => {
    const n = nome.toLowerCase();
    if (n.length < 12 || !/[-._]/.test(n) || ids.includes(n)) return nome;
    const perto = ids.filter((id) => algarismos(id) === algarismos(n) && distancia(n, id, 2) <= 2);
    return perto.length === 1 ? perto[0] : nome;
  }));
}

/**
 * Primeiro "P% de R$ X" de uma simulação cujo resultado não é um valor da fonte (a folga é o arredondamento do próprio percentual), ou null.
 * Só vale com a conta do simulador entre os trechos: nos textos da lei, percentual e valor na mesma frase costumam ser regra e limite.
 */
function contaErrada(resposta, fonte) {
  const valores = extrairMoedas(fonte);
  for (const m of resposta.matchAll(RE_PCT_DE_VALOR)) {
    if (RE_LIMITE.test(m[0]) || RE_ESCALA.test(resposta.slice(m.index + m[0].length))) continue;
    const base = parseNumeroMonetario(m[3]);
    const folga = base * 0.5 * 10 ** -((m[1].split(/[.,]/)[1] ?? '').length + 2) + 0.02;
    const resultado = (parseFloat(m[1].replace(',', '.')) / 100) * base;
    if (Number.isFinite(base) && !valores.some((v) => Math.abs(v - resultado) <= folga)) return m[0].slice(0, 120);
  }
  return null;
}

export function verificarFidelidade({ pergunta = '', contexto = '', trechos = [], resposta = '', idioma = '' }) {
  const r = String(resposta || '').trim();
  if (!r || r.length < 12) return { ok: false, motivo: 'resposta_vazia' };
  if (avaliarSegurancaFiscal(pergunta).recusar || avaliarSegurancaFiscal(r).recusar) {
    return { ok: false, motivo: 'seguranca_fiscal' };
  }

  // Evidência ancorada SOMENTE no contexto oficial + trechos oficiais (NUNCA confia em números trazidos só pela pergunta!)
  const corpusFonte = [contexto, ...trechos.map((t) => `${t.id || ''} ${t.texto || ''}`)].join('\n');
  const idsValidos = new Set(trechos.map((t) => String(t.id || '').toLowerCase()).filter(Boolean));
  // Defesa em profundidade: sem trechos oficiais não há evidência — nenhuma resposta é aceita.
  if (idsValidos.size === 0) return { ok: false, motivo: 'evidencia_ausente' };

  const pctsFonte = extrairPct(corpusFonte);
  for (const p of extrairPct(r)) {
    if (!pctsFonte.has(p)) return { ok: false, motivo: 'percentual_sem_fonte', detalhe: `${p}%` };
  }

  // Só confere quando a fonte fala em pontos percentuais: aí o tamanho tem de ser o dela.
  const pontosFonte = extrairPontos(corpusFonte);
  if (pontosFonte.size) for (const p of extrairPontos(r)) {
    if (!pontosFonte.has(p)) return { ok: false, motivo: 'percentual_sem_fonte', detalhe: `${p} p.p.` };
  }

  // Ano posterior à transição que a própria pessoa citou ("e em 2035?") pode voltar na resposta; percentual para ele continua exigindo fonte
  const anosFonte = new Set([...extrairAnos(corpusFonte), ...[...extrairAnos(pergunta)].filter((a) => Number(a) > 2033)]);
  for (const a of extrairAnos(r)) {
    if (!anosFonte.has(a)) return { ok: false, motivo: 'ano_sem_fonte', detalhe: a };
  }

  const artsFonte = extrairArtigos(corpusFonte);
  for (const m of corpusFonte.matchAll(RE_ART_LISTA)) {
    for (const n of m[1].matchAll(/\d+/g)) artsFonte.add(n[0]);
    for (const f of m[1].matchAll(/(\d+)\s*(?:a|–|-)\s*(\d+)/g)) if (f[2] - f[1] <= 40) for (let k = Number(f[1]); k <= Number(f[2]); k++) artsFonte.add(String(k));
  }
  for (const art of extrairArtigos(r)) {
    if (!artsFonte.has(art)) return { ok: false, motivo: 'artigo_sem_fonte', detalhe: `art. ${art}` };
  }

  const moedasResp = extrairMoedas(r);
  if (moedasResp.length) {
    const moedasFonte = extrairMoedas(corpusFonte);
    for (const v of moedasResp) {
      if (!moedasFonte.some((f) => Math.abs(f - v) <= 0.02)) {
        return { ok: false, motivo: 'valor_sem_fonte', detalhe: `R$ ${v.toFixed(2)}` };
      }
    }
  }

  const conta = idsValidos.has('calculo-simulador-oficial') ? contaErrada(r, corpusFonte) : null;
  if (conta) return { ok: false, motivo: 'conta_errada', detalhe: conta };

  // As simulações têm percentuais próprios por ano; lá quem confere é a conta acima.
  const troca = idsValidos.has(ID_TRANSICAO) && !idsValidos.has('calculo-simulador-oficial') ? anoTrocado(r) : null;
  if (troca) return { ok: false, motivo: 'ano_trocado', detalhe: troca };

  const sentido = sentidoErrado({ pergunta, resposta: r });
  if (sentido) return { ok: false, motivo: 'sentido_errado', detalhe: sentido };

  // A pergunta conta aqui: quem pergunta do CARF pode ouvir "os textos não falam do CARF".
  const orgao = orgaoSemFonte(r, `${corpusFonte}\n${pergunta}`);
  if (orgao) return { ok: false, motivo: 'orgao_sem_fonte', detalhe: orgao };

  // Valida TODO conteúdo entre colchetes (lista de ids, prefixos): cada token com formato de id
  // oficial (contém separador - . _) precisa existir nos trechos. [CBS]/[1] não são citações e passam.
  const citacoes = [];
  for (const m of r.matchAll(RE_COLCHETES)) {
    for (const t of m[1].matchAll(RE_ID_TOKEN)) {
      const tok = t[0];
      if (!/[-._]/.test(tok)) continue;
      const id = tok.toLowerCase();
      if (!idsValidos.has(id)) {
        return { ok: false, motivo: 'citacao_inventada', detalhe: id };
      }
      citacoes.push(tok);
    }
  }

  // Idioma: a resposta tem de estar no idioma pedido. Só rejeita com prova forte (na dúvida, aceita); sem `idioma`
  // (chamadas antigas) ou com idioma fora dos cinco, não confere.
  if (idioma) {
    // "O **pai** neufant est la personne…": artigo português abrindo resposta em francês, inglês ou alemão é sinal de texto quebrado
    if (['en', 'de', 'fr'].includes(idioma) && /^[\s*]*O\s+\**\p{Ll}/u.test(r)) return { ok: false, motivo: 'idioma_errado', detalhe: `pt-BR em vez de ${idioma}` };
    const lingua = conferirIdioma(r, idioma);
    if (!lingua.ok) return { ok: false, motivo: 'idioma_errado', detalhe: `${lingua.detectado} em vez de ${idioma}` };
  }

  return { ok: true, fontes: [...new Set(citacoes)] };
}
