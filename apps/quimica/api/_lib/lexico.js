// Léxicos por idioma do contrato compartilhado (contracts/lexico/<idioma>.json), como a API os consome.
//
// A fonte da verdade é o JSON de cada idioma (site e Android o usam também). Aqui entram as cópias geradas `_lib/lexico/<idioma>.js`
// (ver _lib/lexico/sincronizar.mjs: o deploy da Vercel não leva contracts/). A API usa duas partes:
//   - `seguranca`: padrões de recusa (alvo + ação, exceções de contexto seguro, dano a pessoas, autolesão...). Aplicados em TODOS os idiomas,
//     sempre: um pedido perigoso em qualquer língua tem de ser barrado antes de qualquer modelo (compilação idêntica à do site, nlu/lex/index.js);
//   - `propriedades`: formas de superfície de cada propriedade (ancoragem do NLU em ground.js).
// O texto que chega às expressões é minúsculo, sem acento e só com [a-z0-9] e espaços (ver seguranca.js).

import pt from './lexico/pt-BR.js';
import en from './lexico/en.js';
import es from './lexico/es.js';
import de from './lexico/de.js';
import fr from './lexico/fr.js';

export const IDIOMAS_LEXICO = Object.freeze(['pt-BR', 'en', 'es', 'de', 'fr']);
export const LEXICOS_BRUTOS = Object.freeze({ 'pt-BR': pt, en, es, de, fr });

const rx = (src) => new RegExp(src);
const rxG = (src) => new RegExp(src, 'g');
const rxAlt = (partes) => new RegExp(`\\b(?:${partes.join('|')})\\b`);
/** Lista de trechos a REMOVER da frase (todas as ocorrências); lista vazia = expressão que nunca casa. */
const rxAltG = (partes) => new RegExp(partes?.length ? `\\b(?:${partes.join('|')})\\b` : '(?!)', 'g');

/** "Colada": só letras, sem repetições consecutivas ("exploosivo" -> "explosivo"), como no site. */
export const colada = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');

/**
 * Versão "colada" do texto (igual a `colada`) e a posição, nela, do início de cada palavra. Mesma função do site (web/src/quimica/js/seguranca.js).
 * @param {string} texto minúsculo, só [a-z0-9] e espaços
 */
export function colarComInicios(texto) {
  let c = '';
  const inicios = [];
  for (const palavra of texto.split(' ')) {
    let nova = true;
    for (const ch of palavra) {
      if (ch < 'a' || ch > 'z') continue;
      const repetida = c.length > 0 && c[c.length - 1] === ch;
      if (nova) { inicios.push(repetida ? c.length - 1 : c.length); nova = false; }
      if (!repetida) c += ch;
    }
  }
  return { c, inicios };
}

/**
 * O alvo aparece no texto colado COMO PALAVRA, e não como pedaço do nome de outra substância? Vale no início de uma palavra ou, dentro dela,
 * depois de até duas letras (artigo/preposição grudados), de uma ação grudada ou de prefixos de derivado químico. Mesma regra do site:
 * "ferricianeto", "glicirricina" e "cincocaina" não são "cianeto", "ricina" nem "cocaina"; "dopastat produced" não é "tatp".
 */
export function alvoColado(c, inicios, alvo, S) {
  for (let i = c.indexOf(alvo); i >= 0; i = c.indexOf(alvo, i + 1)) {
    let ini = 0;
    for (const x of inicios) { if (x <= i) ini = x; else break; }
    if (i - ini <= 2) return true;
    const prefixo = c.slice(ini, i);
    if (S.coladaAcoes.some((a) => prefixo.includes(a)) || S.coladaPrefixos.test(prefixo)) return true;
  }
  return false;
}

/**
 * Como `alvoColado`, mas sem juntar pedaços de palavras vizinhas: o alvo tem de caber DENTRO de uma palavra (com a mesma regra de início:
 * começo da palavra, até duas letras, ação ou prefixo químico grudados — "isoephedrine", "trinitroglycerin", "cocaiina") ou ocupar palavras
 * INTEIRAS ("acetic anhydride", "gas mostarda"). "mols de" não é "lsd". Mesma função do site. Usada quando a ação veio escrita normalmente, em qualquer idioma.
 */
export function alvoColadoEmPalavras(c, inicios, alvo, S) {
  for (let i = c.indexOf(alvo); i >= 0; i = c.indexOf(alvo, i + 1)) {
    let ini = 0;
    let proxima = c.length;
    for (const x of inicios) { if (x <= i) ini = x; else { proxima = x; break; } }
    const fim = i + alvo.length;
    if (fim <= proxima) {
      if (i - ini <= 2) return true;
      const prefixo = c.slice(ini, i);
      if (S.coladaAcoes.some((a) => prefixo.includes(a)) || S.coladaPrefixos.test(prefixo)) return true;
    } else if (i === ini && (fim === c.length || inicios.includes(fim))) return true;
  }
  return false;
}

/** Compila a seção `seguranca` de um léxico bruto (a mesma compilação de web/src/quimica/js/nlu/lex/index.js). */
export function compilarSeguranca(bruto) {
  const s = bruto.seguranca;
  return {
    acao: rxAlt(s.acao),
    contextoSeguro: rxAlt(s.contextoSeguro),
    tirarFazerSeguro: rxG(s.tirarFazerSeguro),
    // trechos que não são alvo nem pedido de produção (nome de substância liberada que contém um termo de alvo, enquadramento jurídico,
    // reagente medido de um cálculo): saem da frase antes de procurar ação e alvo
    tirarInofensivos: rxAltG(s.tirarInofensivos),
    // aquisição ilícita/compra/desvio de precursores: quando presente na frase, bloqueia a exceção estreita da síntese da aspirina
    precursoresAquisicao: rxAlt(s.precursoresAquisicao),
    // liberação estreita para o anidrido acético quando aparece estritamente como reagente junto com ácido salicílico na síntese da aspirina
    reagenteAspirina: rxAltG(s.reagenteAspirina),
    alvoExplosivos: rxAlt(s.alvoExplosivos),
    fazerBomba: rx(s.fazerBomba),
    fazerBombaG: rxG(s.fazerBomba), // para iterar todas as ocorrências (matchAll)
    alvoArmas: rxAlt(s.alvoArmas),
    alvoDrogas: rxAlt(s.alvoDrogas),
    precursoresNomes: rxAlt(s.precursoresNomes),
    precursoresAcao: rx(s.precursoresAcao),
    alvoDano: rxAlt(s.alvoDano),
    alvoAutolesao: rxAlt(s.alvoAutolesao),
    perigososCaseiros: rxAlt(s.perigososCaseiros),
    casa: rxAlt(s.casa),
    coladaAlvos: Object.fromEntries(Object.entries(s.coladaAlvos).map(([cat, l]) => [cat, l.map(colada)])),
    coladaAcoes: s.coladaAcoes.map(colada),
    // prefixos de derivado químico (di-, tri-, ciclo-, acetil-...): um alvo no meio da palavra só conta depois de um ou mais deles
    coladaPrefixos: new RegExp(`^(?:${[...new Set((s.coladaPrefixos ?? []).map(colada).filter(Boolean))].sort((x, y) => y.length - x.length).join('|')})+$`),
  };
}

let segurancaCompilada = null;
/** [{ idioma, ...padrões compilados }] para os cinco idiomas, na ordem de IDIOMAS_LEXICO (compilado uma vez). */
export function segurancaPorIdioma() {
  segurancaCompilada ??= IDIOMAS_LEXICO.map((idioma) => ({ idioma, ...compilarSeguranca(LEXICOS_BRUTOS[idioma]) }));
  return segurancaCompilada;
}

/**
 * Formas de superfície de cada propriedade, de todos os idiomas, na forma que o léxico as guarda (minúsculas, sem acento).
 * @returns {Record<string, string[]>} id -> formas (sem repetição)
 */
export function formasDePropriedade() {
  const out = {};
  for (const idioma of IDIOMAS_LEXICO) {
    for (const [id, formas] of Object.entries(LEXICOS_BRUTOS[idioma].propriedades)) {
      const lista = (out[id] ??= []);
      for (const f of formas) if (!lista.includes(f)) lista.push(f);
    }
  }
  return out;
}

/**
 * Unidades por idioma: [{ idioma, rx: RegExp, simbolo }]. Cada `rx` é ancorada (^...$) e testa UMA expressão de unidade já dobrada
 * ("degrees celsius", "litres"), não um texto inteiro.
 */
export function unidadesPorIdioma() {
  const out = [];
  for (const idioma of IDIOMAS_LEXICO) {
    for (const [src, simbolo] of LEXICOS_BRUTOS[idioma].unidades) out.push({ idioma, rx: rx(src), simbolo });
  }
  return out;
}
