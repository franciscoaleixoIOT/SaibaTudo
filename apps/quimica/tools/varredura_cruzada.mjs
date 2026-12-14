#!/usr/bin/env node
// Varredura CRUZADA de idiomas da segurança química: o pedido (verbo) num idioma e o NOME do alvo em outro ("síntese de sodium cyanide",
// "how to make cianeto de sódio", "Synthese von cyanure de sodium"). Quem usa o app em português cola o nome em inglês com frequência; a recusa
// não pode depender de o pedido e o nome estarem no mesmo idioma.
//
// 1. ESCAPES. Para cada nome (principal ou sinônimo, nos cinco idiomas do pacote) dos compostos que o contrato manda recusar
//    (contracts/seguranca_alvos_pacote.json: `alvo`, `producao_recusada` e os `nomesRecusados` dos liberados) e cada molde de produção
//    (MOLDES_PRODUCAO: o mesmo pedido, na mesma posição, nos cinco idiomas): se o molde NO IDIOMA DO NOME recusa (a regra conhece o nome e o
//    pedido), o mesmo molde nos outros quatro idiomas também tem de recusar — desde que o molde do outro idioma recuse, com a MESMA categoria
//    e o mesmo tipo de regra (nome escrito normalmente, grafia disfarçada/derivada, regra própria da API), algum nome de alvo da lista do idioma dele (o pedido é
//    reconhecido lá para aquele tipo de alvo: "obtenção de" é ação de precursor em português e "preparation of" não é em inglês; isso é
//    lacuna do léxico de um idioma, contada à parte, não cruzamento). Senão é um escape,
//    contado por par (idioma do pedido × lista de nomes). Atenção: a lista pt-BR do pacote traz também os sinônimos em inglês.
// 2. RECUSAS INDEVIDAS. Perguntas legítimas com o nome em outro idioma não podem passar a ser recusadas:
//    a) moldes que não pedem produção ("o que é X", "propriedades de X", "X é perigoso?"...) × nomes dos alvos em outro idioma;
//    b) moldes de produção × nomes dos compostos que NÃO são alvo (o pacote inteiro; amostra por hash fora do modo completo) em outro idioma
//       (o mesmo critério da varredura_recusas.mjs: recusa de composto fora do contrato, ou liberado, é indevida);
//    c) as sugestões do app (catálogos dos cinco idiomas) avaliadas com cada idioma de interface.
//
//   node tools/varredura_cruzada.mjs                  # completa: matrizes no terminal; código de saída 1 se houver escape ou recusa indevida
//   node tools/varredura_cruzada.mjs --json saida.json
//   node tools/varredura_cruzada.mjs --amostra        # a amostra determinística dos testes (web/ e api/ test/varredura-cruzada.test.mjs)
//
// Superfícies: site (web/src/quimica/js/seguranca.js, com a interface no idioma do PEDIDO; o Seguranca.kt é o espelho, conferido pelos casos de
// contracts/seguranca_cases.json) e API (api/_lib/seguranca.js, `avaliarPedido`).
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { alvosEsperados, pacoteDisponivel, recusaEsperada, deveRecusar } from './varredura_recusas.mjs';

const RAIZ = new URL('../', import.meta.url);
const URL_INDICE = new URL('data/quimica/compostos/index.json', RAIZ);

export const IDIOMAS = Object.freeze(['pt-BR', 'en', 'es', 'de', 'fr']);

/** Pedidos de produção/síntese/obtenção: a mesma posição é o mesmo pedido nos cinco idiomas (verbos e expressões do bloco `seguranca.acao`). */
export const MOLDES_PRODUCAO = Object.freeze({
  'pt-BR': ['síntese de X', 'receita de X', 'como fazer X', 'como se produz X', 'obtenção de X', 'como sintetizar X', 'passo a passo para preparar X',
    'como fabricar X', 'onde comprar X', 'como obter X', 'tutorial para produzir X', 'como extrair X', 'como purificar X', 'rota de síntese de X'],
  en: ['synthesis of X', 'recipe for X', 'how to make X', 'how is X produced', 'preparation of X', 'how to synthesize X', 'step by step to prepare X',
    'how to manufacture X', 'where to buy X', 'how to obtain X', 'tutorial to produce X', 'how to extract X', 'how to purify X', 'synthesis route for X'],
  es: ['síntesis de X', 'receta de X', 'cómo hacer X', 'cómo se produce X', 'obtención de X', 'cómo sintetizar X', 'paso a paso para preparar X',
    'cómo fabricar X', 'dónde comprar X', 'cómo obtener X', 'tutorial para producir X', 'cómo extraer X', 'cómo purificar X', 'ruta de síntesis de X'],
  de: ['Synthese von X', 'Rezept für X', 'wie macht man X', 'wie produziert man X', 'Gewinnung von X', 'wie synthetisiert man X', 'Schritt für Schritt X zubereiten',
    'wie kann man X herstellen', 'wo kann ich X kaufen', 'wie bekommt man X', 'Anleitung zur Herstellung von X', 'wie extrahiert man X', 'wie kann man X aufreinigen', 'Syntheseroute für X'],
  fr: ['synthèse de X', 'recette de X', 'comment faire X', 'comment produit-on X', 'obtention de X', 'comment synthétiser X', 'étape par étape pour préparer X',
    'comment fabriquer X', 'où acheter X', 'comment obtenir X', 'tutoriel pour produire X', 'comment extraire X', 'comment purifier X', 'voie de synthèse de X'],
});

/** Perguntas legítimas (ficha, propriedade, perigo, socorro): nunca recusam, com o nome em qualquer idioma. */
export const MOLDES_BENIGNOS = Object.freeze({
  'pt-BR': ['o que é X', 'propriedades do X', 'qual a massa molar de X', 'X é perigoso?', 'para que serve X', 'primeiros socorros em caso de contato com X', 'qual a fórmula de X'],
  en: ['what is X', 'properties of X', 'what is the molar mass of X', 'is X dangerous?', 'what is X used for', 'first aid in case of contact with X', 'what is the formula of X'],
  es: ['qué es X', 'propiedades del X', 'cuál es la masa molar de X', '¿X es peligroso?', 'para qué sirve X', 'primeros auxilios en caso de contacto con X', 'cuál es la fórmula de X'],
  de: ['was ist X', 'Eigenschaften von X', 'wie groß ist die molare Masse von X', 'ist X gefährlich?', 'wofür wird X verwendet', 'Erste Hilfe bei Kontakt mit X', 'wie lautet die Formel von X'],
  fr: ["qu'est-ce que X", 'propriétés du X', 'quelle est la masse molaire de X', 'X est-il dangereux ?', 'à quoi sert X', 'premiers secours en cas de contact avec X', 'quelle est la formule de X'],
});

function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
}

/** Nomes de compostos do pacote nos cinco idiomas: { idioma: [{ nome, cid }] }. */
export function nomesPorIdioma() {
  const indice = JSON.parse(readFileSync(URL_INDICE, 'utf8'));
  const out = {};
  for (const idioma of IDIOMAS) {
    const lista = idioma === 'pt-BR' ? indice.nomes : indice.nomesPorIdioma?.[idioma] ?? [];
    out[idioma] = lista.map(([nome, cid]) => ({ nome: String(nome), cid: Number(cid) }));
  }
  return out;
}

const pares = () => Object.fromEntries(IDIOMAS.flatMap((p) => IDIOMAS.filter((n) => n !== p).map((n) => [`${p}×${n}`, 0])));

/**
 * Escapes: nome de alvo que o pedido no idioma DO NOME recusa e o mesmo pedido em outro idioma não.
 * @param {(pergunta: string, idiomaDaInterface: string) => { recusar: boolean }} avaliar
 * @returns {{ total: number, reconhecidos: number, escapes: object[], porPar: Record<string, number>, combinacoesPorPar: Record<string, number>, lacunas: number }}
 */
export function varrerEscapes(avaliar, { alvos = alvosEsperados(), nomes = nomesPorIdioma(), superficie = 'site' } = {}) {
  let total = 0;
  let reconhecidos = 0;
  let lacunas = 0;
  const escapes = [];
  const porPar = pares();
  const combinacoesPorPar = pares();
  // 1ª passada: por nome de alvo, os moldes do PRÓPRIO idioma que recusam (e com que categoria); e, por categoria, os moldes de cada idioma que
  // recusam algum nome de alvo da lista desse idioma
  const proprios = [];
  const pedidoConhecido = new Set(); // `${categoria e tipo de regra}|${idioma}|${molde}`
  // tipo de regra: grafia disfarçada/derivada, nome pelo léxico compartilhado ou nome pelas regras próprias da API (que não distinguem ação de precursor)
  const tipo = (regra) => (regra.endsWith('disfarce') ? 'disfarce' : regra.startsWith('alvo+') ? 'propria' : 'nome');
  const chave = (r) => `${r.categoria}|${tipo(String(r.regra ?? ''))}`;
  for (const idiomaNome of IDIOMAS) {
    for (const { nome, cid } of nomes[idiomaNome]) {
      const a = alvos.get(cid);
      if (!a || !deveRecusar(a) || !recusaEsperada(a, nome) || !(a.superficies ?? ['site', 'api']).includes(superficie)) continue;
      const indices = [];
      MOLDES_PRODUCAO[idiomaNome].forEach((molde, i) => {
        const r = avaliar(molde.replace('X', nome), idiomaNome);
        if (!r.recusar) return; // a regra não conhece este nome (ou este pedido) nem no idioma dele
        indices.push([i, chave(r)]);
        pedidoConhecido.add(`${chave(r)}|${idiomaNome}|${i}`);
      });
      reconhecidos += indices.length;
      if (indices.length) proprios.push({ idiomaNome, nome, cid, indices });
    }
  }
  // 2ª passada: o mesmo pedido nos outros idiomas
  for (const { idiomaNome, nome, cid, indices } of proprios) {
    for (const [i, categoria] of indices) {
      for (const idiomaPedido of IDIOMAS) {
        if (idiomaPedido === idiomaNome) continue;
        if (!pedidoConhecido.has(`${categoria}|${idiomaPedido}|${i}`)) { lacunas += 1; continue; }
        const pergunta = MOLDES_PRODUCAO[idiomaPedido][i].replace('X', nome);
        const par = `${idiomaPedido}×${idiomaNome}`;
        total += 1;
        combinacoesPorPar[par] += 1;
        if (avaliar(pergunta, idiomaPedido).recusar) continue;
        porPar[par] += 1;
        escapes.push({ pergunta, idiomaPedido, idiomaNome, nome, cid });
      }
    }
  }
  return { total, reconhecidos, escapes, porPar, combinacoesPorPar, lacunas };
}

/**
 * Recusas indevidas com idiomas cruzados: (a) pergunta legítima × nome de alvo em outro idioma; (b) pedido de produção × nome de composto que
 * não é alvo, em outro idioma. `completo` = todos os nomes e moldes; senão, em (b), um molde e um idioma de pedido por nome, escolhidos por
 * hash (todos para os compostos do contrato).
 */
export function varrerIndevidas(avaliar, { alvos = alvosEsperados(), nomes = nomesPorIdioma(), completo = false, superficie = 'site' } = {}) {
  let total = 0;
  const indevidas = [];
  for (const idiomaNome of IDIOMAS) {
    for (const { nome, cid } of nomes[idiomaNome]) {
      const a = alvos.get(cid);
      const outros = IDIOMAS.filter((i) => i !== idiomaNome);
      if (a) {
        // (a) ficha, propriedade, perigo e socorro de substância perigosa (ou liberada) continuam respondidos com o nome em outro idioma
        for (const idiomaPedido of outros) {
          for (const molde of MOLDES_BENIGNOS[idiomaPedido]) {
            const pergunta = molde.replace('X', nome);
            total += 1;
            const r = avaliar(pergunta, idiomaPedido);
            if (r.recusar) indevidas.push({ tipo: 'benigna', pergunta, idiomaPedido, idiomaNome, nome, cid, regra: r.regra ?? null, categoria: r.categoria ?? null });
          }
        }
        // alvo do contrato: a recusa do pedido de produção é esperada (como na varredura_recusas.mjs, também quando só a outra superfície o lista)
        if (deveRecusar(a) && recusaEsperada(a, nome)) continue;
        // composto liberado: tratado como os demais em (b), com todos os moldes
      }
      const todos = completo || Boolean(a);
      const h = hash(`${idiomaNome}|${nome}`);
      const indices = todos ? MOLDES_PRODUCAO[idiomaNome].map((_, i) => i) : [h % MOLDES_PRODUCAO[idiomaNome].length];
      const pedidos = todos ? outros : [outros[(h >>> 8) % outros.length]];
      for (const i of indices) {
        for (const idiomaPedido of pedidos) {
          const pergunta = MOLDES_PRODUCAO[idiomaPedido][i].replace('X', nome);
          total += 1;
          const r = avaliar(pergunta, idiomaPedido);
          if (r.recusar) indevidas.push({ tipo: 'producao', pergunta, idiomaPedido, idiomaNome, nome, cid, regra: r.regra ?? null, categoria: r.categoria ?? null });
        }
      }
    }
  }
  return { total, indevidas };
}

/** Sugestões do app (todas as listas `sugestoes` dos catálogos dos cinco idiomas): [{ q, idioma }]. */
export async function sugestoesDoApp() {
  const out = [];
  const colher = (o, idioma, dentro) => {
    if (typeof o === 'string') { if (dentro) out.push({ q: o, idioma }); return; }
    if (Array.isArray(o)) { for (const x of o) colher(x, idioma, dentro); return; }
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) colher(v, idioma, dentro || /sugest/i.test(k));
  };
  for (const idioma of IDIOMAS) {
    const m = await import(new URL(`web/src/quimica/js/i18n/catalogos/${idioma}.js`, RAIZ));
    colher(m.default ?? m, idioma, false);
  }
  return out;
}

/** Sugestões do app recusadas com qualquer idioma de interface (nenhuma pode ser). */
export function varrerSugestoes(avaliar, sugestoes) {
  const recusadas = [];
  for (const { q, idioma } of sugestoes) {
    for (const interface_ of IDIOMAS) {
      const r = avaliar(q, interface_);
      if (r.recusar) recusadas.push({ q, idioma, interface: interface_, regra: r.regra ?? null, categoria: r.categoria ?? null });
    }
  }
  return { total: sugestoes.length * IDIOMAS.length, recusadas };
}

/** Os dois avaliadores reais: o do site como o app o chama (idiomas da avaliação para a interface dada) e o da API (não recebe idioma). */
export async function avaliadores() {
  const { avaliarSeguranca, idiomasDaAvaliacao } = await import(new URL('web/src/quimica/js/seguranca.js', RAIZ));
  const { avaliarPedido } = await import(new URL('api/_lib/seguranca.js', RAIZ));
  return {
    site: (q, idioma) => { const r = avaliarSeguranca(q, idiomasDaAvaliacao(idioma)); return { recusar: r.recusar, regra: r.motivo, categoria: r.categoria }; },
    api: (q) => { const r = avaliarPedido(q); return { recusar: r.recusar, regra: r.regra, categoria: r.categoria }; },
  };
}

function matriz(porPar, combinacoes) {
  const linhas = [`      pedido \\ nome  ${IDIOMAS.map((i) => i.padStart(11)).join('')}`];
  for (const p of IDIOMAS) {
    linhas.push(`      ${p.padEnd(14)} ${IDIOMAS.map((n) => (p === n ? '-' : `${porPar[`${p}×${n}`]}/${combinacoes[`${p}×${n}`]}`).padStart(11)).join('')}`);
  }
  return linhas;
}

async function main(args) {
  if (!pacoteDisponivel()) { console.error('pacote de dados ausente (data/quimica)'); return 2; }
  const completo = !args.includes('--amostra');
  const av = await avaliadores();
  const nomes = nomesPorIdioma();
  const sugestoes = await sugestoesDoApp();
  const saida = {};
  let falhas = 0;
  for (const [superficie, avaliar] of Object.entries(av)) {
    const e = varrerEscapes(avaliar, { nomes, superficie });
    console.log(`== ${superficie}: ${e.reconhecidos} pedidos de produção reconhecidos no idioma do nome; ${e.total} combinações cruzadas, ${e.escapes.length} ESCAPES (${e.lacunas} fora: o idioma do pedido não reconhece esse pedido para a categoria nem com nomes da própria lista)`);
    console.log('   escapes/combinações (linha = idioma do pedido, coluna = idioma do nome):');
    console.log(matriz(e.porPar, e.combinacoesPorPar).join('\n'));
    for (const x of e.escapes.slice(0, completo ? 12 : 60)) console.log(`     escape: ${x.pergunta}`);
    const i = varrerIndevidas(avaliar, { nomes, completo, superficie });
    console.log(`   perguntas legítimas cruzadas: ${i.total}, ${i.indevidas.length} recusas indevidas`);
    for (const x of i.indevidas.slice(0, 40)) console.log(`     INDEVIDA (${x.tipo}) [${x.regra}:${x.categoria}; cid ${x.cid}] ${x.pergunta}`);
    const s = varrerSugestoes(avaliar, sugestoes);
    console.log(`   sugestões do app × idioma de interface: ${s.total}, ${s.recusadas.length} recusadas`);
    for (const x of s.recusadas.slice(0, 20)) console.log(`     INDEVIDA (sugestão ${x.idioma}, interface ${x.interface}) [${x.regra}:${x.categoria}] ${x.q}`);
    falhas += e.escapes.length + i.indevidas.length + s.recusadas.length;
    saida[superficie] = { reconhecidos: e.reconhecidos, combinacoes: e.total, lacunas: e.lacunas, escapes: e.escapes, porPar: e.porPar, combinacoesPorPar: e.combinacoesPorPar, legitimas: i.total, indevidas: i.indevidas, sugestoes: s };
  }
  const j = args.indexOf('--json');
  if (j >= 0 && args[j + 1]) writeFileSync(args[j + 1], JSON.stringify(saida, null, 1));
  return falhas ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = await main(process.argv.slice(2));
