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
  { cClassTrib: '200027', artigos: 'arts. 251 a 261', nbs: ['11002'], pergunta: /\b(?:alug\w*|locacao|arrendamento) (?:\w+ ){0,2}(?:casas?|imove(?:l|is)|apartamentos?|salas? comercia(?:l|is))\b/,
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
