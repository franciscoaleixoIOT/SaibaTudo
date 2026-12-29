// Tema da pergunta → texto oficial que a responde, nos cinco idiomas.
//
// Por que existe: a escolha por palavras (selecionarTrechosAsk em answers.js) compara a pergunta com textos em português. "Kann meine Familie
// Steuern zurückbekommen?" não tem nenhuma palavra em comum com o texto do cashback, e "Quem define a alíquota?" caía no texto do IVA Dual, que
// não fala do Senado. Medição de 25/12/2026: o texto certo faltava em 25 de 386 perguntas (11 de 76 em francês). Numa leva
// de 40 perguntas escritas depois da regra e testadas uma vez, as faltas caíram de 13 para 3.
// Só acrescenta um texto que ficou de fora; não tira nem reordena os que a resposta local já usou.
import { normalizar } from './seguranca.js';

// "Fala de imposto": sem isto, "onde fica a escola mais próxima?" receberia o texto das reduções para educação.
const IMPOSTO = /\b(?:impost|tribut|tax|impuest|impot|aliquot|alicuot|taux|rates?\b|satz|satze|icms|iss\b|ibs|cbs|pis\b|cofins|pag[aou]|pay|zahl|paie|paye|paient)|steuer/;
const QUEM = /\b(?:quem|who|quien(?:es)?|wer|qui|(?:qual|que) (?:orgao|entidade)|which (?:body|agency|entity)|que (?:organismo|entidad)|welche (?:stelle|behorde)|quel(?:le)? (?:organisme|entite|autorite))\b/;
const QUANDO = /\b(?:quando|when|cuando|wann|quand|anos?|years?|jahr|annees?|until|bis wann|jusqu|ultimo|last|letzte\w*|derniere?|hasta)\b/;
const DINHEIRO = /\b(?:dinheiro|money|dinero|geld|argent)\b/;
const PRECO = /\b(?:barat|billig|cheap|cher\b|chers\b|cheres?\b|caro|teur|expensiv|desconto|discount|descuento|remise|nachlass|reform)/;
const DESCONTO = /\b(?:reduc|reduz|reduct|descont|descuent|discount|remise|nachlass|ermassig|rabatt|cuts?\b)/;
const POUCA_RENDA = /\b(?:famil|household|haushalt|menages?\b|hogar|poor|pobre|arme[nrs]?\b|pauvre|carente|bedurftig|modeste|needy|necesitad|baixa renda|low.income|ganha pouco|geringverdien|geringe\w* einkommen|faibles? revenu|bajos? ingresos?|renta baja|bolsa familia|cadunico)/;
const VOLTA = /\b(?:volta|vuelt|devol|devuel|recup|recover|back\b|refund|zuruck|erstatt|rembours|rendu)/;
const UNE = /\b(?:substitu|sustitu|unific|unif|juntad|merg|combin|replac|ersetz|zusammen|fusion|remplac|reemplaz)/;

// Setores com regime específico na LC 214/2025 (arts. 172 a 310)
const SETOR = /\b(?:(?:almoc|jant|com)\w* fora\b|(?:eating|dining|eat) out\b|comer fuera|essen gehen|manger au resto|hotel|hoteis|hoteles|hotels|hotelaria|hoteleria|hospedagem|pousadas?|restaura(?:nt|cion)|bares\b|gaststatte|gastronom|combustive|combustible|gasolin|petrol\b|diesel|essence\b|fuels?\b|kraftstoff|carburant|benzin|planos? de saude|health (?:plan|insurance)|(?:plan|seguro)\w* de salud|krankenversicherung|cooperativ|genossenschaft|(?:agencias?|agency|agencies) (?:de )?(?:viage|turismo|travel)|travel agenc|reiseburo|agences? de voyage|passage(?:m|ns) de (?:onibus|trem|barco)|(?:bus|train) (?:tickets?|fares?)|billetes? de (?:autobus|tren)|busfahrkarte|billets? de (?:bus|train)|parques? (?:de diver|tematic)|theme parks?)/;
const IMOVEL = /\b(?:inquilin|locador|locatari|landlord|tenants?\b|mieter|vermiet|locataire|bailleur|proprietaire|arrendador|(?:casas?|apartamentos?|kitnets?|salas?) (?:\w+ )?alugad|rent(?:s|ing|ed)? (?:out )?(?:\w+ ){0,2}(?:apartments?|house|flat|home|propert)|(?:apartments?|house|flat|home) for rent|(?:alquil\w*|vend\w*|compr\w*) (?:\w+ ){0,2}(?:pisos?|departamentos?)\b|(?:lou|vend)\w* (?:\w+ ){0,2}(?:appartements?|maisons?|logements?)\b|(?:compr|vend|alug|buy|sell|purchas|kauf|achat|achet)\w* (?:\w+ ){0,2}(?:casas?|apartamentos?|house|home|flat|viviendas?|haus|wohnung|logement|maison|appartement)\b|imoveis|imovel|imobiliari|real estate|viviendas\b|inmueble|inmobiliari|immobili|construcao civil|\w*mieten?\b|loyers?\b|(?:my|house|home|apartment) rent|alugue(?:l|is)\b(?! d[eo]s? (?:carr|veicul|equipament|maquin))|alquiler(?:es)?\b(?! de (?:coche|auto|vehicul)))/;
const INSUMO = /\b(?:insumos? (?:agr|para (?:a )?(?:lavoura|agricultura))|(?:farm|agricultural) (?:inputs?|supplies)|landwirtschaftlich|intrants? agricoles?|fertilizante|fertili[sz]er|dunge[rm]|engrais\b)/;
const REGIME = /\b(?:regimes?\b|regimen(?:es)?\b|sonderregel|special (?:rules?|rates?|treatment)|(?:regras?|reglas?|regles?|normas?) (?:propri|especi|speci|diferen|partic)|eigene\w* regel)/;
// "vai ficar mais caro?" é sobre a reforma; "hotel barato em Natal", não
const VAI_MUDAR = /\b(?:fica[rm]?|vai|vao|will|gets?|va\b|van\b|wird|werden|vont|reform)/;
const fala = (p) => IMPOSTO.test(p) || (PRECO.test(p) && VAI_MUDAR.test(p)) || DESCONTO.test(p) || REGIME.test(p);

const TEMAS = [
  ['oficial-simples-nacional-mei-001', (p, original) => /(?:^|[^\p{L}])DAS(?=$|[^\p{L}])/u.test(original) && original !== original.toUpperCase()
    || /\b(?:simples nacional|microempres|micro ?entreprise|(?:pequenas?|small|kleine[ns]?|petites?) (?:empresas?|business(?:es)?|compan(?:y|ies)|unternehmen|firm\w*|entreprises?|negocios?))\b/.test(p)],
  ['oficial-comite-gestor-ibs-itcmd-001', (p) => /\b(?:heranc|herenc|inherit|erbschaft|erbe\b|succession|itcmd|donation tax|schenkung)/.test(p)
    || (QUEM.test(p) && /\b(?:arrecad|distribu|repart|administr|gere|gerenc|recebe|receb|collect|manag|shares?|recaud|recib|splits?\b|in charge|a cargo|zustandig|responsa|manda|verwalt|verteil|nimmt|percev|percoi|gerer|runs?\b)/.test(p)
      && /\b(?:ibs|estad|states?\b|municip|cidad|cit(?:y|ies)|bundesstaat|gemeinde|communes?|etats?\b)/.test(p))],
  ['oficial-split-payment-001', (p) => /\b(?:banc[oa]s?|bank|banque|carta?o|cards?\b|pix|tarjeta|karte|cartes?\b|maquininha)\b/.test(p) && IMPOSTO.test(p)],
  ['oficial-cashback-devolucao-001', (p) => (IMPOSTO.test(p) || DINHEIRO.test(p)) && POUCA_RENDA.test(p) && VOLTA.test(p)],
  ['oficial-imposto-seletivo-001', (p) => /\b(?:imp(?:ot|osto|uesto) selec?tif?v?o?|selective tax|selektive steuer|sin tax|imposto do pecado|impuesto al pecado|sundensteuer)\b/.test(p)
    || (IMPOSTO.test(p) && /\b(?:cigar|zigarett|taba[ck]|fumo\b|alco(?:ol|hol)|alkohol|cerveja|cerveza|beer|bier\b|biere|vinhos?\b|vinos?\b|wines?\b|wein\b|vins?\b|bebidas? (?:alco|acuca|azuca)|refrigerante|refresco|soda\b|sugary|zuckerhaltig|boissons? (?:alco|sucr))/.test(p))],
  ['oficial-saldos-credores-legados-001', (p) => /\b(?:credit|guthaben|saldo|balance|gutschrift|solde)/.test(p) && /\b(?:icms|pis|cofins)\b/.test(p)],
  ['oficial-mei-nanoempreendedor-001', (p) => /\b(?:mei|microempreendedor|nano ?empreendedor\w*|nano.?entrepreneurs?)\b/.test(p)],
  ['oficial-saude-medicamentos-001', (p) => (IMPOSTO.test(p) || PRECO.test(p) || DESCONTO.test(p))
    && /\b(?:hospita|krankenha|hopita|saude|salud\b|health|gesundheit|sante\b|medic|medec|medik|infirm|enferm|nurses?\b|pflegekr|cirurg|cirug|surger|chirurg|medizin|doctor|arzt|artze|remedio|dentist|zahnarzt|psicolog|psycholog|farmac|pharmac|apothek|vacin|vacun|vaccin|impfstoff|absorvente|tampon)/.test(p)],
  ['oficial-imoveis-001', (p) => fala(p) && IMOVEL.test(p)],
  ['oficial-regimes-especificos-001', (p) => fala(p) && SETOR.test(p)],
  ['oficial-reducoes-60-30-regimes-001', (p) => ((IMPOSTO.test(p) || DESCONTO.test(p)) && INSUMO.test(p))
    || ((IMPOSTO.test(p) || PRECO.test(p) || DESCONTO.test(p))
    && /\b(?:escola|school|escuela|schule|\w*schulen?\b|universi|ecole|educa|bildung|advogad|lawyer|abogad|anwalt|rechtsanwalt|avocat|engenheir|engineer|ingenier|ingenieur|contador|accountant|buchhalter|comptable|arquitet|architect|architekt|veterinar|tierarzt)/.test(p))],
  ['oficial-dfe-cst-cclasstrib-notas-tecnicas-001', (p) => /\b(?:(?:notas?|cupo(?:m|ns)) fisca(?:l|is)|notinhas?\b|(?:store|sales|till|shop|supermarket|grocery) (?:receipts?|bills?)|(?:ticket|recibo) de (?:la )?(?:tienda|compra|caja)|kassenbons?|kassenzettel\w*|tickets? de caisse|facturas? electronicas?|(?:electronic )?invoices?|elektronische\w* rechnung\w*|e rechnung|factures? electroniques?)\b/.test(p)],
  // ICMS e ISS só saem de cena no cronograma, e "quando" sobre qualquer imposto é o cronograma que responde
  ['oficial-transicao-2026-2033-001', (p) => /\b(?:icms|iss)\b/.test(p) || (IMPOSTO.test(p) && QUANDO.test(p))
    || (/\b(?:quem|who|quien|wer|qui|senado?|senate?|bundessenat)\b/.test(p) && /\b(?:defin|decid|fix|sets?\b|fij|legt|festleg|entscheid|determin|estabelec|establec|bestimm)/.test(p)
      && /\b(?:aliquot|alicuot|rates?\b|satz|satze|taux|tasas?\b|cbs|ibs)/.test(p))],
  ['oficial-ibs-cbs-iva-dual-001', (p) => /\b(?:iva dual|dual vat|tva duale?|duale? mehrwertsteuer)\b/.test(p) || (IMPOSTO.test(p) && UNE.test(p))
    || (IMPOSTO.test(p) && /\b(?:compras?|insumos?|purchases?|einkauf\w*|achats?)\b/.test(p) && /\b(?:credit|descont|descuent|deduct|deduz|deduc|deduir|abzieh|absetz|aprovech|aproveit|recup)/.test(p))
    || (IMPOSTO.test(p) && /\b(?:destin|consum|consom|verbrauch)/.test(p) && /\b(?:onde|donde|lugar|cidade|where|place|city|ort\b|wohin|lieu|ou va|destin)/.test(p)) || (/\b(?:pis|cofins)\b/.test(p) && !/\b(?:credit|guthaben|saldo|solde)/.test(p))],
];

// Textos que só entram pelo tema. O dos regimes específicos tem palavras comuns ("regime", "preparadas", "contribuinte"): na escolha por palavras, tomava o
// lugar de outro texto em 162 de 1.052 perguntas guardadas, quase todas sem relação com ele.
export const SO_PELO_TEMA = new Set(['oficial-regimes-especificos-001', 'oficial-imoveis-001']);

/** Ids dos textos oficiais ligados ao tema da pergunta, na ordem de TEMAS (vazio quando nenhum tema casa). */
export function textosDoTema(pergunta) {
  const original = String(pergunta ?? '');
  const p = normalizar(original);
  return TEMAS.filter(([, casa]) => casa(p, original)).map(([id]) => id);
}
