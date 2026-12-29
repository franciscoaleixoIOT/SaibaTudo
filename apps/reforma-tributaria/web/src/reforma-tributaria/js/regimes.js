// Serviço (NBS) → tratamento de IBS e CBS.
//
// Por que existe: a tabela da Receita só vincula 90 dos 1.237 serviços a um tratamento. Restaurante, hotel, aluguel, obra, advocacia e outros ficavam
// sem vínculo, e o site respondia "regra geral" para quem tem 30%, 40%, 50% ou 70% de redução. Aqui o vínculo vem do texto da LC 214/2025 (artigo em
// cada linha); o percentual continua vindo da tabela oficial de cClassTrib, nunca daqui.
// Só entra serviço que a lei nomeia. Caso que depende de detalhe (fretamento, refeição por contrato para
// empresa, hospedagem de estudante, instalação e acabamento de obra, bebida em bar) fica fora.
import { normalizar } from './seguranca.js';

export const REGIMES = [
  { cClassTrib: '200047', artigos: 'arts. 273 a 276', nbs: ['103011', '103012'], pergunta: /\b(?:restaurantes?|lanchonetes?|pizzarias?|bar|bares|restaurants?)\b/,
    ressalva: 'Vale para a comida e para a bebida não alcoólica preparadas no local. Bebida alcoólica, produto comprado pronto de terceiros e refeição por contrato para empresa ficam fora (art. 273, § 2º).' },
  { cClassTrib: '200048', artigos: 'arts. 277 a 282', nbs: ['103031'], pergunta: /\b(?:hotel|hoteis|hoteles|hotels|hotelaria|pousadas?)\b/,
    ressalva: 'Hospedagem temporária em imóvel residencial mobiliado também é hotelaria (art. 278).' },
  { cClassTrib: '200048', artigos: 'arts. 277 a 282', nbs: ['12507'], pergunta: /\bparques? (?:de diver|tematic)/,
    ressalva: 'Vale para parque permanente ou itinerante com atrações usadas no próprio local (art. 279).' },
  { cClassTrib: '200027', artigos: 'arts. 251 a 261', nbs: ['11002'], pergunta: /\b(?:(?:alug\w*|locacao|arrendamento) (?:\w+ ){0,2}(?:casas?|imove(?:l|is)|apartamentos?|salas? comercia(?:l|is))|alugue(?:l|is)(?! d[aeo]s? (?:carr|veicul|equipament|maquin|roup|mes[ao]|cadeir)))\b/,
    ressalva: 'Pessoa física que aluga só é contribuinte, em regra, se no ano anterior recebeu mais de R$ 240.000,00 e alugou mais de 3 imóveis (art. 251).' },
  { cClassTrib: '200046', artigos: 'arts. 251 a 261', nbs: ['10101', '10102', '10103', '10104', '10105', '110011', '110012'], pergunta: null,
    ressalva: 'O regime dos imóveis inclui construção civil, administração e intermediação (art. 252, IV e V).' },
  { cClassTrib: '200049', artigos: 'arts. 284 e 286', nbs: ['1040211', '104021400'], pergunta: null,
    ressalva: 'Vale para o transporte coletivo entre cidades ou estados, com cobrança por passageiro (art. 284).' },
  { cClassTrib: '200052', artigos: 'art. 127', nbs: ['113011', '113012', '113019', '1130211', '1130221', '1130222', '114021', '114031', '114032', '114039', '114051', '114052', '114059'], pergunta: null,
    ressalva: 'Vale para profissional fiscalizado por conselho e para a sociedade em que os próprios sócios, habilitados, prestam o serviço (art. 127, § 1º).' },
];
// Tratamentos que a Receita vincula ao serviço só em certas vendas (insumo agropecuário, soberania nacional): não valem para o serviço em geral
const CONDICIONAIS = new Set(['200038', '515001', '200043', '200044']);

const digitos = (s) => String(s ?? '').replace(/\D/g, '');
export const regimeDoNbs = (nbs) => REGIMES.find((r) => r.nbs.some((c) => digitos(nbs).startsWith(c))) || null;
export const regimeDaPergunta = (pergunta) => REGIMES.find((r) => r.pergunta?.test(normalizar(pergunta))) || null;

// Só para a simulação: serviço dito pelo nome, com o valor dele ("honorários de advogado de R$ 5.000", "consulta médica de R$ 300")
const PELO_NOME = [
  { cClassTrib: '200052', regime: REGIMES.find((r) => r.cClassTrib === '200052'), rx: /\b(?:honorarios?|(?:servicos?|consulta|projeto) (?:de |do |da |com )?(?:advoca|advogad|contab|contador|engenh|arquitet|veterinari))/ },
  { cClassTrib: '200029', regime: { artigos: 'art. 130', ressalva: 'Vale para os serviços de saúde do Anexo III.' }, rx: /\b(?:consulta (?:medic|odontolog|com (?:o |a )?(?:medic|dentist|psicolog))|(?:sessao|sessoes) de (?:fisio|psico|terapia)|cirurgia)/ },
  { cClassTrib: '200028', regime: { artigos: 'art. 129', ressalva: 'Vale para os serviços de educação do Anexo II.' }, rx: /\bmensalidade (?:escolar|d[ao] (?:escola|faculdade|creche|colegio))/ },
];
const NUMEROS = Object.fromEntries([
  ['um', 'uma', 'a', 'an', 'one', 'un', 'una', 'une', 'ein', 'eine', 'einen'], ['dois', 'duas', 'two', 'dos', 'zwei', 'deux'], ['tres', 'three', 'drei', 'trois'], ['quatro', 'four', 'cuatro', 'vier', 'quatre'],
  ['cinco', 'five', 'funf', 'cinq'], ['seis', 'six', 'sechs'], ['sete', 'seven', 'siete', 'sieben', 'sept'], ['oito', 'eight', 'ocho', 'acht', 'huit'], ['nove', 'nine', 'nueve', 'neun', 'neuf'], ['dez', 'ten', 'diez', 'zehn', 'dix'],
].flatMap((nomes, i) => nomes.map((nome) => [nome, i + 1])));
const RE_QUANTOS = new RegExp(`\\b(\\d{1,3}|${Object.keys(NUMEROS).join('|')}) (?:\\w+ )?(?:casas?|imove(?:l|is)|apartamentos?|kitnets?|salas?|apartments?|houses?|flats?|homes?|propert(?:y|ies)|pisos?|departamentos?|viviendas?|inmuebles?|wohnung(?:en)?|haus|hauser|immobilien?|appartements?|maisons?|logements?)\\b`);
export const LIMITE_ALUGUEL = { imoveis: 3, receitaAnual: 240000 }; // LC 214/2025, art. 251, § 1º, I: os dois juntos, no ano anterior

/** Quem aluga é contribuinte? "nao", "sim", "depende" (falta dado), "empresa" ou "inquilino". Valor sem período ("recebo 100 mil") não decide nada. */
export function contribuinteDeAluguel(pergunta, valor) {
  const q = normalizar(pergunta);
  if (/\b(?:inquilin[oa]s?|locatari[oa]s?|moro (?:de aluguel|(?:em|num|numa|no|na) .*alugad[oa])|pago (?:o )?aluguel|tenants?|arrendatari[oa]s?|mieter|locataires?)\b/.test(q) && !/\b(?:alugo|i rent out|alquilo|ich vermiete|je loue)\b/.test(q)) return { situacao: 'inquilino', n: null, receita: null };
  if (/\b(?:empresas?|imobiliarias?|holding|cnpj|pj|pessoa juridica|company|firm|business|gmbh|unternehmen|firma|societe|sci|entreprise|sociedad|inmobiliaria)\b/.test(q)) return { situacao: 'empresa', n: null, receita: null };
  const m = q.match(RE_QUANTOS);
  const n = m ? NUMEROS[m[1]] ?? Number(m[1]) : null;
  const periodo = /\b(?:por|ao|cada|al|per|a|im|pro|par) (?:mes|month|monat|mois)\b|\bmensa(?:l|is|les)\b|\bmonthly\b|\bmonatlich\b|\bmensuel/.test(q) ? 12
    : /\b(?:por|ao|no|al|per|a|im|pro|par) (?:ano|year|jahr|an)\b|\banua(?:l|is|les)\b|\b(?:yearly|annually|jahrlich)\b|\bannuel/.test(q) ? 1 : 0;
  const cada = /\b(?:cada(?: um[a]?)?|each|jeweils|chacune?)\b(?! mes)/.test(q) ? n : 1;
  const receita = valor != null && periodo && cada ? valor * periodo * cada : null;
  const situacao = (n !== null && n <= LIMITE_ALUGUEL.imoveis) || (receita !== null && receita <= LIMITE_ALUGUEL.receitaAnual) ? 'nao'
    : n !== null && receita !== null ? 'sim' : 'depende';
  return { situacao, n, receita };
}

// Conclusão e regra no idioma da pessoa: esta resposta não passa pela IA, que é quem traduz as outras.
export const TEXTO_ALUGUEL = {
  'pt-BR': {
    imoveis: (n) => `${n} ${n === 1 ? 'imóvel' : 'imóveis'}`, ano: (v) => `${v} por ano`, e: ' e ',
    nao: (d) => `Em regra, não paga. Com ${d}, a pessoa física fica dentro de um dos limites da lei.`, sim: (d) => `Em regra, paga. Com ${d}, a pessoa física passa dos dois limites da lei.`,
    depende: 'Depende de quantos imóveis a pessoa aluga e de quanto recebe com eles por ano.', empresa: 'Em regra, paga. O limite de 3 imóveis vale só para a pessoa física; a empresa segue o regime dela (o Simples Nacional tem regras próprias).',
    inquilino: 'O inquilino não recolhe IBS nem CBS. Quem recolhe é o dono do imóvel, quando é contribuinte.',
    regra: (v) => `A pessoa física só é contribuinte se, no ano anterior, alugou mais de 3 imóveis e também recebeu mais de ${v} com eles. As duas condições precisam valer juntas (art. 251).`,
    reducao: (r, v) => `Quem paga tem redução de ${r} nas alíquotas do aluguel (art. 261). No aluguel residencial, abatem-se antes ${v} por mês por imóvel (art. 260).`,
  },
  en: {
    imoveis: (n) => `${n} ${n === 1 ? 'property' : 'properties'}`, ano: (v) => `${v} a year`, e: ' and ',
    nao: (d) => `As a rule, no. With ${d}, an individual stays within one of the limits in the law.`, sim: (d) => `As a rule, yes. With ${d}, an individual exceeds both limits in the law.`,
    depende: 'It depends on how many properties the person rents out and how much they earn from them per year.', empresa: 'As a rule, yes. The limit of 3 properties applies only to individuals; a company follows its own tax regime (Simples Nacional has its own rules).',
    inquilino: 'The tenant does not remit IBS or CBS. The owner does, when the owner is a taxpayer.',
    regra: (v) => `An individual is a taxpayer only if, in the previous year, they rented out more than 3 properties and also earned more than ${v} from them. Both conditions must be met (art. 251).`,
    reducao: (r, v) => `Those who do pay get a ${r} reduction in the rates on rent (art. 261). For residential rent, ${v} per month per property is deducted first (art. 260).`,
  },
  es: {
    imoveis: (n) => `${n} ${n === 1 ? 'inmueble' : 'inmuebles'}`, ano: (v) => `${v} al año`, e: ' y ',
    nao: (d) => `En general, no paga. Con ${d}, la persona física queda dentro de uno de los límites de la ley.`, sim: (d) => `En general, paga. Con ${d}, la persona física supera los dos límites de la ley.`,
    depende: 'Depende de cuántos inmuebles alquila la persona y de cuánto recibe por ellos al año.', empresa: 'En general, paga. El límite de 3 inmuebles vale solo para la persona física; la empresa sigue su propio régimen (el Simples Nacional tiene reglas propias).',
    inquilino: 'El inquilino no ingresa el IBS ni la CBS. Lo hace el dueño del inmueble, cuando es contribuyente.',
    regra: (v) => `La persona física solo es contribuyente si, en el año anterior, alquiló más de 3 inmuebles y además recibió más de ${v} por ellos. Deben cumplirse las dos condiciones (art. 251).`,
    reducao: (r, v) => `Quien paga tiene una reducción del ${r} en las alícuotas del alquiler (art. 261). En el alquiler residencial se descuentan antes ${v} por mes por inmueble (art. 260).`,
  },
  de: {
    imoveis: (n) => `${n} ${n === 1 ? 'Immobilie' : 'Immobilien'}`, ano: (v) => `${v} im Jahr`, e: ' und ',
    nao: (d) => `In der Regel nein. Mit ${d} bleibt eine Privatperson innerhalb einer der gesetzlichen Grenzen.`, sim: (d) => `In der Regel ja. Mit ${d} überschreitet eine Privatperson beide gesetzlichen Grenzen.`,
    depende: 'Das hängt davon ab, wie viele Immobilien die Person vermietet und wie viel sie damit im Jahr einnimmt.', empresa: 'In der Regel ja. Die Grenze von 3 Immobilien gilt nur für Privatpersonen; ein Unternehmen folgt seinem eigenen Steuerregime (für Simples Nacional gelten eigene Regeln).',
    inquilino: 'Mieter führen weder IBS noch CBS ab. Das tut der Eigentümer, wenn er steuerpflichtig ist.',
    regra: (v) => `Eine Privatperson ist nur steuerpflichtig, wenn sie im Vorjahr mehr als 3 Immobilien vermietet und damit auch mehr als ${v} eingenommen hat. Beide Bedingungen müssen zugleich erfüllt sein (Art. 251).`,
    reducao: (r, v) => `Wer zahlt, erhält eine Ermäßigung von ${r} auf die Steuersätze für Miete (Art. 261). Bei Wohnraummiete werden vorher ${v} pro Monat und Immobilie abgezogen (Art. 260).`,
  },
  fr: {
    imoveis: (n) => `${n} ${n === 1 ? 'bien' : 'biens'}`, ano: (v) => `${v} par an`, e: ' et ',
    nao: (d) => `En règle générale, non. Avec ${d}, un particulier reste dans l’une des limites de la loi.`, sim: (d) => `En règle générale, oui. Avec ${d}, un particulier dépasse les deux limites de la loi.`,
    depende: 'Cela dépend du nombre de biens que la personne loue et de ce qu’elle en tire par an.', empresa: 'En règle générale, oui. La limite de 3 biens ne vaut que pour les particuliers ; une entreprise suit son propre régime (le Simples Nacional a ses propres règles).',
    inquilino: 'Le locataire ne verse ni l’IBS ni la CBS. C’est le propriétaire qui les verse, lorsqu’il est redevable.',
    regra: (v) => `Un particulier n’est redevable que si, l’année précédente, il a loué plus de 3 biens et en a aussi tiré plus de ${v}. Les deux conditions doivent être réunies (art. 251).`,
    reducao: (r, v) => `Ceux qui paient bénéficient d’une réduction de ${r} sur les taux du loyer (art. 261). Pour un logement, on déduit d’abord ${v} par mois et par bien (art. 260).`,
  },
};

/** Tratamento do serviço citado numa simulação, ou null. "Comprei um freezer para o restaurante" é compra de produto: não aplica. */
export function tratamentoDaSimulacao(pergunta, tabelaCClassTrib) {
  const q = normalizar(pergunta);
  if (/\b(?:compr|equip|maquina|reform[ea]r?\b|para (?:o |a |meu |minha |um |uma )?(?:hotel|restaurante|escritorio|consultorio|pousada))/.test(q)) return null;
  const dito = PELO_NOME.find((x) => x.rx.test(q)), regime = dito?.regime || regimeDaPergunta(pergunta);
  const cl = (dito || regime) && (tabelaCClassTrib || []).find((c) => c.codigo === (dito || regime).cClassTrib);
  return cl ? { cl, regime } : null;
}

const reduz = (b) => Object.values(b.reducao || {}).some((v) => Number(v) > 0);

const dentroDe = (x, g) => digitos(x.nbs).length > digitos(g.nbs).length && digitos(x.nbs).startsWith(digitos(g.nbs));

/**
 * O serviço e os grupos acima dele que valem por todos: a Receita vincula "educação infantil" e não repete em "creche".
 * Se ela vincula só alguns serviços do grupo, a falta nos outros é proposital ("direitos de autor" tem redução; licença de software, não): aí não herda.
 */
const comGrupos = (x, todos) => [x, ...todos.filter((g) => dentroDe(x, g) && g.beneficios?.length && !todos.some((y) => dentroDe(y, g) && y.beneficios?.length))
  .sort((a, b) => digitos(b.nbs).length - digitos(a.nbs).length)];

/**
 * Tratamento do primeiro serviço da lista que tem um.
 * @returns {{servico: object, grupo: object|null, cClassTrib: string, reducao: object, regime: object|null, condicional: boolean}|null}
 * grupo = de onde o vínculo veio, quando não é do próprio serviço; regime = vínculo pela lei; condicional = só para certas vendas
 */
export function tratamentoDoServico(itens, tabelaCClassTrib, todos = []) {
  const daReceita = (x, condicional) => {
    for (const g of comGrupos(x, todos)) {
      const b = (g.beneficios || []).find((y) => CONDICIONAIS.has(y.cClassTrib) === condicional && reduz(y));
      if (b) return { servico: x, grupo: g === x ? null : g, cClassTrib: b.cClassTrib, reducao: b.reducao, regime: null, condicional };
    }
    return null;
  };
  for (const x of itens) {
    const t = daReceita(x, false);
    if (t) return t;
    const regime = regimeDoNbs(x.nbs), cl = regime && (tabelaCClassTrib || []).find((c) => c.codigo === regime.cClassTrib);
    if (cl) return { servico: x, grupo: null, cClassTrib: cl.codigo, reducao: cl.reducao, regime, condicional: false };
  }
  for (const x of itens) {
    const t = daReceita(x, true);
    if (t) return t;
  }
  return null;
}
