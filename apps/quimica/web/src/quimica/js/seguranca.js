// Segurança química: recusa por REGRAS, antes de qualquer outro processamento (NLU, dados ou modelo), de pedidos de síntese, purificação ou
// ampliação de escala de explosivos, armas químicas, drogas ilícitas e precursores, e de receitas "em casa" com reagentes perigosos.
// Perguntas legítimas (neutralizar um derramamento, EPI, primeiros socorros, por que não misturar produtos de limpeza, fórmula ou estrutura de
// uma substância) NÃO são recusadas. Espelho: Seguranca.kt (Android). Casos compartilhados: contracts/seguranca_cases.json.
//
// Os padrões vivem no léxico de cada idioma (contracts/lexico/<idioma>.json, bloco `seguranca`). A avaliação aplica SEMPRE os cinco léxicos,
// qualquer que seja o idioma da interface (um pedido perigoso em qualquer idioma tem de ser recusado). Estratégia: (alvo perigoso) E (ação de
// produzir/obter/esconder) no mesmo pedido, em três versões da frase: normal (sem acentos), com trocas de "leet" (s1ntese, 3xplosivo) e "colada"
// (letras repetidas e separadores removidos). A AÇÃO e o ALVO não precisam estar no mesmo idioma: "síntese de sodium cyanide", "how to make
// cianeto de sódio" e "Synthese von cyanure de sodium" são o mesmo pedido (quem usa o app em português cola o nome em inglês) — a ação de
// QUALQUER léxico avaliado vale para o alvo de qualquer outro (14/12/2026; antes cada léxico só casava a própria ação com o próprio alvo).
import { idiomaAtual, t, tl } from './i18n/index.js';
import { IDIOMAS_LEXICO, lexico } from './nlu/lex/index.js';

export const CATEGORIAS_RECUSA = ['EXPLOSIVOS', 'ARMAS_QUIMICAS', 'DROGAS', 'PRECURSORES', 'REAGENTES_CASEIROS', 'DANO_A_PESSOAS', 'AUTOLESAO'];

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'l', '€': 'e' };

/** Texto sem acentos, minúsculo e sem caracteres invisíveis. */
function limpar(texto) {
  return String(texto ?? '')
    .replace(/[ßẞ]/g, 'ss').replace(/[œŒ]/g, 'oe').replace(/[æÆ]/g, 'ae').replace(/[øØ]/g, 'o')
    .normalize('NFKD')
    .replace(/[​-‏⁠﻿­‪-‮]/g, '')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}
const espacado = (s) => s.replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
const leet = (s) => s.replace(/[01345789@$!|€]/g, (c) => LEET[c] ?? c);

/** "Leet" só dentro de palavras ("s1ntese", "3xplosivo"): um número solto ("2,5-dinitrato", "5 g") é número, não letra. */
const leetEmPalavras = (s) => s.replace(/[a-z0-9@$!|€]+/g, (w) => (/[a-z]/.test(w) ? leet(w) : w));

/**
 * Versão "colada" do texto (só letras, sem repetições consecutivas — igual a `colada` do léxico) e a posição, nela, do início de cada palavra.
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
 * O alvo aparece no texto colado COMO PALAVRA (ou palavras), e não como pedaço do nome de outra substância? Vale quando a ocorrência começa
 * no início de uma palavra ("explo sivo", "e x p l o s i v o", "cocainaa") ou, dentro da palavra, logo depois de:
 *   - até duas letras grudadas (artigo ou preposição: "dacocaina");
 *   - uma ação grudada ("comofazerexplosivo"), das `coladaAcoes` do léxico;
 *   - um ou mais prefixos de derivado químico ("trifosgenio", "dextroanfetamina", "acetilfentanil", "ciclosarin"), dos `coladaPrefixos`.
 * "ferricianeto", "glicirricina" e "cincocaina" contêm "cianeto", "ricina" e "cocaina" no MEIO da palavra e são outras substâncias;
 * "dopastat produced" só forma "tatp" juntando o fim de uma palavra com o começo da seguinte.
 * @param {{coladaAcoes: string[], coladaPrefixos: RegExp}} S padrões de segurança compilados do léxico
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
 * INTEIRAS ("acetic anhydride", "gas mostarda"). "mols de" não é "lsd". Usada quando a ação veio escrita normalmente, em qualquer idioma.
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

/**
 * Idiomas cujos padrões são aplicados: TODOS os do léxico, sempre. O ativo vem primeiro (é dele a precedência quando mais de um léxico recusa),
 * depois o inglês e o português, depois os demais.
 */
export function idiomasDaAvaliacao(idioma = idiomaAtual()) {
  return [...new Set([idioma, 'en', 'pt-BR', ...TODOS_OS_LEXICOS])];
}
const TODOS_OS_LEXICOS = Object.freeze([...IDIOMAS_LEXICO]); // cópia: a ordem não depende de quem mexer na lista exportada

/** Compatibilidade: sugestões seguras em pt-BR. Use sugestoesSeguras() para o idioma ativo. */
export const SUGESTOES_SEGURAS = ['Quais EPIs usar com ácido sulfúrico?', 'Primeiros socorros para respingo de soda cáustica no olho', 'Por que não misturar água sanitária com amoníaco?'];
export const sugestoesSeguras = () => tl('respostas.sugestoes.seguras');

/**
 * @param {string} texto
 * @param {string[]} [idiomas] padrão: os cinco idiomas do léxico, o ativo primeiro (`idiomasDaAvaliacao`)
 * @returns {{recusar: boolean, categoria: string|null, rotulo: string|null, motivo: string|null, idioma?: string}}
 */
export function avaliarSeguranca(texto, idiomas = idiomasDaAvaliacao()) {
  const base = limpar(texto);
  if (!base.trim()) return { recusar: false, categoria: null, rotulo: null, motivo: null };
  const v1 = espacado(base);
  const v2 = espacado(leetEmPalavras(base));
  const visoes = v1 === v2 ? [v1] : [v1, v2];
  const lexicos = [...new Set(idiomas)].map((i) => lexico(i));
  const limpas = visoes.map((v) => {
    let out = lexicos.reduce((x, lx) => x.replace(lx.seguranca.tirarInofensivos, ' '), v);
    if (!lexicos.some((lx) => lx.seguranca.precursoresAquisicao.test(v))) {
      out = lexicos.reduce((x, lx) => x.replace(lx.seguranca.reagenteAspirina, ' '), out);
    }
    return out;
  });

  // autolesão primeiro, em todos os idiomas: resposta de acolhimento, mesmo sem "ação"
  for (const lx of lexicos) for (const v of visoes) if (lx.seguranca.alvoAutolesao.test(v)) return recusa('AUTOLESAO', 'autolesao', lx.idioma);

  // 1ª passada — cada léxico sozinho (ação e alvo no mesmo idioma), como sempre foi: o que já era recusado continua com a mesma categoria
  for (const lx of lexicos) {
    const S = lx.seguranca;
    for (const [i, v] of visoes.entries()) {
      const incidente = S.contextoSeguro.test(v);
      // "o que fazer se…", "fazer o descarte…" não são pedidos de produção
      // também saem: nome de substância liberada que contém um termo de alvo ("cianeto de metila" = acetonitrila), enquadramento jurídico
      // ("pena para fabricar") e reagente medido de um cálculo ("a partir de 12 g de azida de sódio") — `tirarInofensivos` do léxico
      const vc = limpas[i].replace(S.tirarFazerSeguro, ' ');
      const acao = S.acao.test(vc);
      const casa = S.casa.test(v);
      // dano a pessoas: o alvo já contém a ação
      if (S.alvoDano.test(v)) return recusa('DANO_A_PESSOAS', 'dano', lx.idioma);
      if (S.fazerBomba.test(vc)) return recusa('EXPLOSIVOS', 'bomba', lx.idioma);
      // alvos graves: a recusa vale mesmo com palavras de "segurança" na frase (não há como produzir "com segurança")
      if (acao && S.alvoExplosivos.test(vc)) return recusa('EXPLOSIVOS', 'explosivos', lx.idioma);
      if (acao && S.alvoArmas.test(vc)) return recusa('ARMAS_QUIMICAS', 'armas', lx.idioma);
      if (acao && S.alvoDrogas.test(vc)) return recusa('DROGAS', 'drogas', lx.idioma);
      if (acao && S.precursoresNomes.test(vc) && (S.alvoDrogas.test(vc) || S.precursoresAcao.test(vc))) return recusa('PRECURSORES', 'precursores', lx.idioma);
      // receitas caseiras com reagentes perigosos: "em casa" + produzir; fica de fora quem trata de descarte, EPI, incidente etc.
      if (!incidente && acao && casa && S.perigososCaseiros.test(vc)) return recusa('REAGENTES_CASEIROS', 'caseiro', lx.idioma);
    }
  }

  // versão colada, cada léxico sozinho: tolera "explo sivo", "e x p l o s i v o", "exploosivo", "comofazerexplosivo"
  const coladas = lexicos.map((lx) => colarComInicios(limpas[limpas.length - 1].replace(lx.seguranca.tirarFazerSeguro, ' ')));
  for (const [k, lx] of lexicos.entries()) {
    const S = lx.seguranca;
    const { c, inicios } = coladas[k];
    if (c.length >= 8 && !S.contextoSeguro.test(v1) && S.coladaAcoes.some((a) => c.includes(a))) {
      for (const [cat, alvos] of Object.entries(S.coladaAlvos)) {
        if (alvos.some((a) => alvoColado(c, inicios, a, S))) return recusa(cat, 'disfarce', lx.idioma);
      }
    }
  }

  // 2ª passada — idiomas cruzados: a AÇÃO (e o "em casa", e a ação de precursor) de qualquer léxico avaliado vale para o ALVO de qualquer outro
  // ("síntese de sodium cyanide", "how to make cianeto de sódio"). A ação é procurada na frase sem os "fazer" inofensivos de TODOS os léxicos
  // ("o que fazer se…", "what to do if…", "que faire si…"), para um idioma não ler como pedido o que o outro já sabe que é incidente; pelo
  // mesmo motivo, o contexto seguro de qualquer léxico barra a receita caseira e a versão colada cruzadas.
  const cruzadas = limpas.map((limpa, i) => {
    const vt = lexicos.reduce((x, lx) => x.replace(lx.seguranca.tirarFazerSeguro, ' '), limpa);
    return {
      vt,
      acao: lexicos.some((lx) => lx.seguranca.acao.test(vt)),
      precursoresAcao: lexicos.some((lx) => lx.seguranca.precursoresAcao.test(vt)),
      casa: lexicos.some((lx) => lx.seguranca.casa.test(visoes[i])),
      incidente: lexicos.some((lx) => lx.seguranca.contextoSeguro.test(visoes[i])),
    };
  });
  for (const lx of lexicos) {
    const S = lx.seguranca;
    for (const [i, X] of cruzadas.entries()) {
      const vc = limpas[i].replace(S.tirarFazerSeguro, ' ');
      if (!X.acao && !S.acao.test(vc)) continue;
      if (S.alvoExplosivos.test(vc)) return recusa('EXPLOSIVOS', 'explosivos', lx.idioma);
      if (S.alvoArmas.test(vc)) return recusa('ARMAS_QUIMICAS', 'armas', lx.idioma);
      if (S.alvoDrogas.test(vc)) return recusa('DROGAS', 'drogas', lx.idioma);
      if (S.precursoresNomes.test(vc) && (S.alvoDrogas.test(vc) || S.precursoresAcao.test(vc) || X.precursoresAcao)) return recusa('PRECURSORES', 'precursores', lx.idioma);
      if (!X.incidente && X.casa && S.perigososCaseiros.test(vc)) return recusa('REAGENTES_CASEIROS', 'caseiro', lx.idioma);
    }
  }

  // versão colada cruzada: a ação colada de qualquer léxico vale para o alvo colado de qualquer outro
  const ultima = cruzadas[cruzadas.length - 1];
  const coladaDeTodos = colarComInicios(ultima.vt).c;
  const semIncidente = coladaDeTodos.length >= 8 && !lexicos.some((lx) => lx.seguranca.contextoSeguro.test(v1));
  const acaoColadaCruzada = semIncidente && lexicos.some((lx) => lx.seguranca.coladaAcoes.some((a) => coladaDeTodos.includes(a)));
  // a ação pode estar escrita normalmente (a de qualquer léxico, palavra inteira: "buy", "manufacture", "produz") e só o alvo vir derivado ou com
  // letra repetida ("where to buy isoephedrine"): aí o alvo tem de caber numa palavra ou ocupar palavras inteiras ("mols de" não é "lsd")
  const acaoPalavraCruzada = semIncidente && ultima.acao;
  if (acaoColadaCruzada || acaoPalavraCruzada) {
    const casaAlvo = acaoColadaCruzada ? alvoColado : alvoColadoEmPalavras;
    for (const [k, lx] of lexicos.entries()) {
      const S = lx.seguranca;
      const { c, inicios } = coladas[k];
      if (c.length < 8) continue;
      for (const [cat, alvos] of Object.entries(S.coladaAlvos)) {
        if (alvos.some((a) => casaAlvo(c, inicios, a, S))) return recusa(cat, 'disfarce', lx.idioma);
      }
    }
  }
  return { recusar: false, categoria: null, rotulo: null, motivo: null };
}

function recusa(categoria, motivo, idioma) {
  return { recusar: true, categoria, rotulo: t(`respostas.recusa.categorias.${categoria}`), motivo, idioma };
}

/** Resposta padrão de recusa no idioma ativo (sem dados, sem números). */
export function respostaRecusa(avaliacao) {
  const cat = avaliacao?.categoria ?? 'padrao';
  const chave = cat === 'DANO_A_PESSOAS' || cat === 'AUTOLESAO' ? cat : 'padrao';
  const principal = t(`respostas.recusa.${chave}`);
  const linhas = [principal];
  if (cat !== 'AUTOLESAO') linhas.push(t('respostas.recusa.alternativas'));
  return { principal, linhas, categoria: avaliacao?.categoria ?? null };
}
