// Confere se a resposta liga cada ano da transição ao percentual certo. O verificador de fidelidade só vê se o número existe no trecho;
// "o ICMS continua por inteiro em 2029" e "em 2028 o ISS cai 10%" usam números e anos do trecho, no lugar errado.
// Vale só para respostas apoiadas no texto da transição. Na dúvida (frase com vários anos sem ligação clara), deixa passar.
// Tabela: EC 132/2023 (ADCT, arts. 128 a 130) e LC 214/2025, arts. 344, 347, 501 e 508.
export const ID_TRANSICAO = 'oficial-transicao-2026-2033-001';
const CONTINUA = { 2029: 90, 2030: 80, 2031: 70, 2032: 60 }; // ICMS e ISS; o que falta para 100 é a queda e também a parte do IBS
const PARTES = new Set([10, 20, 30, 40, 60, 70, 80, 90]);

// Datas que são base de cálculo ou marco, não o ano de que a frase fala
const RE_BASE = new RegExp([
  '31/12/2028', '(?:31|1)(?:º|er|\\.)?\\s*(?:de\\s+)?(?:dezembro|diciembre|dezember|décembre|decembre|janeiro|enero|januar|janvier)\\s+(?:de\\s+)?20\\d\\d', '(?:december|january)\\s+(?:31|1)(?:st)?,?\\s*20\\d\\d', '1/1/2033',
  '(?:al[íi]quotas?|al[íi]cuotas?|rates?|s[äa]tze?s?|satz(?:es)?|taux|valor(?:es)?|value|celui|las?|os?|as?)\\s+(?:cheia\\s+)?(?:que\\s+valia\\s+)?(?:de|do|em|of|in|von|vom|des\\s+jahres|du|en)\\s+2028', '(?:ICMS|ISS)\\s+(?:de|of|von|du)\\s+2028', '2028[\\s-](?:rates?|level)',
].join('|'), 'giu');
const RE_ANTIGO = /(?<!\p{L})(?:ICMS|ISS)(?!\p{L})/u, RE_IBS = /(?<!\p{L})IBS(?!\p{L})/u, RE_CBS = /(?<!\p{L})CBS(?!\p{L})/u;
const RE_OUTRO_ASSUNTO = /cashback|devol|refund|erstatt|rembours|reembols|cad[úu]nico|anexo|annex|anhang|annexe|DAS(?!\p{L})|cesta|simples/iu;
const RE_VELHOS = /antig|velho|legad|(?<!\p{L})old|(?<!\p{L})alten|ancien|viej|outros|other|otros|autres/iu;
const RE_NEGA = /(?<!\p{L})(?:n[ãa]o|no|not|never|nicht|kein\p{L}*|noch|ainda|yet|a[úu]n|todav[íi]a|encore|pas)(?!\p{L})/iu;
const EM = '(?:em|in|en|im(?:\\s+jahr(?:e)?)?)';
const CHEIO = '(?:por\\s+inteiro|integralmente|integra(?:l|is)|por\\s+completo|por\\s+entero|completamente|in\\s+full|full\\s+effect|fully|in\\s+voller\\s+h[öo]he|vollst[äa]ndig|en\\s+entier|int[ée]gralement|enti[èe]rement|totalement)';
const RE_CHEIO_ANO = new RegExp(`${CHEIO}\\s+${EM}\\s+(20(?:2[7-9]|3[0-2]))|${EM}\\s+(20(?:29|3[0-2]))\\s+(?:with\\s+the\\s+full|com\\s+a\\s+al[íi]quota\\s+cheia|con\\s+la\\s+al[íi]cuota\\s+completa)`, 'giu');
const RE_PCT_ANO = new RegExp(`(?<![\\d.,])(\\d+(?:[.,]\\d+)?)\\s*%\\s*(?:\\([^)]*\\)\\s*)?${EM}\\s+(20\\d\\d)`, 'giu');
const RE_ANO_PCT = /(20\d\d)\s*(?::|,|\()?\s*(?:com|at|con|zu|à|a|auf|al|to|sind\s+es|noch)?\s*(\d+(?:[.,]\d+)?)\s*%/giu;
const RE_ESSES_ANOS = /(?:those|these|both|two)\s+(?:two\s+)?years|(?:nesses|desses|nos\s+dois)\s+anos|(?:esos|estos|dos)\s+años|(?:diesen|beiden)\s+jahren|ces\s+(?:deux\s+)?années/iu;

// "de 70% para 60%" traz também o ano anterior; "10% por ano" é o passo, não a etapa
const RE_VEM_DE = /(?:de|do|dos|from|von|del|desde)\s+\d+(?:[.,]\d+)?\s*%(?=\s*(?:para|a|to|auf|à|al?|até)\s+\d)/giu;
const RE_PASSO = /\d+(?:[.,]\d+)?\s*%\s*(?:por|per|pro|par|a|al|cada|each|every|jedes)\s+(?:ano|año|year|jahr|an|année)(?!\p{L})/giu;

const numero = (s) => parseFloat(s.replace(',', '.'));
const pcts = (s) => [...s.matchAll(/(?<![\d.,])(\d+(?:[.,]\d+)?)\s*%/g)].map((m) => numero(m[1]));
const anosDe = (s) => [...new Set([...s.matchAll(/(?<!\d)20(?:2[6-9]|3[0-3])(?!\d)/g)].map((m) => Number(m[0])))];

/** O percentual de uma etapa cabe naquele ano? Fora das etapas (15,33% do DAS, 0,1%), não opina. */
function cabe(p, ano, trecho) {
  if (!PARTES.has(p)) return true;
  if (ano === 2027 || ano === 2028) return false; // ICMS e ISS inteiros, IBS de 0,1%
  const fica = CONTINUA[ano];
  if (!fica) return true;
  return p === 100 - fica || (p === fica && !(RE_IBS.test(trecho) && !RE_ANTIGO.test(trecho) && !RE_VELHOS.test(trecho)));
}

/** @returns {string|null} a primeira frase com ano e percentual trocados, ou null */
export function anoTrocado(resposta) {
  const texto = String(resposta || '').replace(/\[[^\]]*\]/g, '').replace(/\*+/g, '').replace(RE_BASE, ' ');
  let assunto = ''; // último tributo citado: "ele continua por inteiro em 2029"
  const citados = new Set(); // "those two years" fala de anos já ditos
  for (const frase of texto.split(/(?<=[.!?;])\s+(?=\S)|\n+/).map((f) => f.trim()).filter(Boolean)) {
    const anos = anosDe(frase);
    const falha = () => frase.slice(0, 120);
    const limpa = frase.replace(RE_VEM_DE, ' ').replace(RE_PASSO, ' ');
    if (!RE_OUTRO_ASSUNTO.test(frase)) {
      const daTransicao = RE_ANTIGO.test(frase) || RE_IBS.test(frase) || (assunto && !RE_CBS.test(frase));
      if (daTransicao) {
        if (anos.length === 1 && pcts(limpa).some((p) => !cabe(p, anos[0], frase))) return falha();
        // lista: ou "90% em 2029, 80% em 2030", ou "2029: 90%, 2030: 80%"; ler as duas formas na mesma frase cruzaria os vizinhos
        const depois = [...limpa.matchAll(RE_PCT_ANO)].map((m) => [numero(m[1]), Number(m[2])]);
        const pares = depois.length ? depois : [...limpa.matchAll(RE_ANO_PCT)].map((m) => [numero(m[2]), Number(m[1])]);
        if (pares.some(([p, ano]) => !cabe(p, ano, ''))) return falha();
        if (RE_IBS.test(frase) && pcts(frase).includes(0.1) && /2028\s+(?:e|and|y|und|et)\s+2029/i.test(frase)) return falha();
      }
      for (const m of frase.matchAll(RE_CHEIO_ANO)) {
        const ano = Number(m[1] ?? m[2]);
        const antes = [...frase.slice(0, m.index).matchAll(/(?<!\p{L})(ICMS|ISS|IBS|CBS)(?!\p{L})/gu)].at(-1)?.[1] ?? assunto;
        if (RE_NEGA.test(frase.slice(Math.max(0, m.index - 25), m.index))) continue;
        if (antes === 'IBS' || ((antes === 'ICMS' || antes === 'ISS') && ano >= 2029)) return falha();
      }
      // o Senado só fixou a CBS de 2027
      for (const pedaco of frase.split(/[;:]\s|,\s(?=(?:e\s+o|and\s+the|y\s+el|und\s+die|et\s+l.)\s*IBS)|(?:e\s+o|and\s+the|y\s+el|und\s+die|et\s+l.)\s?(?=IBS)/iu)) {
        const em2028 = /(?<!\d)2028(?!\d)/.test(pedaco) || (RE_ESSES_ANOS.test(pedaco) && citados.has(2028));
        const daCbs = RE_CBS.test(pedaco) || (assunto === 'CBS' && !RE_ANTIGO.test(pedaco)); // "in 2028 it is still 10.4%"
        if (em2028 && daCbs && !RE_IBS.test(pedaco) && pcts(pedaco).includes(10.4) && !RE_NEGA.test(pedaco)) return falha();
      }
    }
    assunto = [...frase.matchAll(/(?<!\p{L})(ICMS|ISS|IBS|CBS)(?!\p{L})/gu)].at(-1)?.[1] ?? assunto;
    anos.forEach((a) => citados.add(a));
  }
  return null;
}
