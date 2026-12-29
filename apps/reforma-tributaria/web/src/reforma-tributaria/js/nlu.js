// Classificador de intenções (NLU local) determinístico, multilíngue (pt-BR, en, es, de, fr) e sem alucinação.
// Extrai valores e códigos do texto ORIGINAL antes de normalizar para preservar %, pontuação e abreviações ("mil").
import { avaliarSegurancaFiscal, normalizar } from './seguranca.js';

const ROMANO_MAP = {
  I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10,
  XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15,
};

export function extrairValorReais(texto) {
  const s = String(texto || '');
  const mMil = s.match(/(?:r\$\s*)?(\d{1,4}(?:[.,]\d{1,2})?)\s*(mil|milh(?:ao|oes|ão|ões))\b/i);
  if (mMil) {
    const base = Number(mMil[1].replace(',', '.'));
    if (Number.isFinite(base)) {
      return /milh/i.test(mMil[2]) ? base * 1_000_000 : base * 1_000;
    }
  }
  // Milhar com vírgula ("R$ 10,000", inglês) ou com espaço ("R$ 10 000", francês): sem isto viravam R$ 10.
  const mEstr = s.match(/(?:r\$\s*|brl\s*)(\d{1,3}(?:[,\u00a0\u202f ]\d{3})+)(?:\.(\d{1,2}))?(?![\d,])/i);
  if (mEstr) {
    const v = Number(`${mEstr[1].replace(/[^\d]/g, '')}.${mEstr[2] || '0'}`);
    if (Number.isFinite(v)) return v;
  }
  const m = s.match(/(?:r\$\s*|brl\s*)(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)|(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:reais|brl)\b/i);
  if (!m) return null;
  const raw = m[1] || m[2];
  let norm = raw;
  if (raw.includes('.') && raw.includes(',')) {
    norm = raw.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(raw)) {
    norm = raw.replace(/\./g, '');
  } else if (raw.includes(',')) {
    norm = raw.replace(',', '.');
  }
  const v = Number(norm);
  return Number.isFinite(v) && v >= 0 ? v : null;
}

export function extrairEntidades(pergunta) {
  const raw = String(pergunta || '');
  const n = normalizar(raw);

  const nbsMatch = raw.match(/\bnbs\s*[:#-]?\s*(\d(?:\.\d{4}(?:\.\d{2}){0,2}|\d{2,8}))(?![\d])/i);
  const nbs = nbsMatch ? nbsMatch[1].replace(/\./g, '') : null;

  let ncm = null;
  if (!nbs) {
    // capítulo (2 dígitos) até item completo (8), inclusive subposições de 5 dígitos como 0407.2
    const ncmRot = raw.match(/\bncm\s*[:#-]?\s*(\d[\d.]{0,10}\d)(?![\d])/i);
    const ncmPont = raw.match(/\b(\d{4}\.\d{2}\.\d{2})\b/);
    if (ncmRot && /^\d{2,8}$/.test(ncmRot[1].replace(/\./g, ''))) ncm = ncmRot[1].replace(/\./g, '');
    else if (ncmPont) ncm = ncmPont[1].replace(/\./g, '');
  }

  const cctMatch = raw.match(/\bcclasstrib\s*[:#-]?\s*(\d{6})\b/i);
  const cstMatch = raw.match(/\bcst\s*[:#-]?\s*(\d{3})\b/i);
  const anos = [...new Set([...raw.matchAll(/\b(202[6-9]|203[0-3])\b/g)].map((m) => Number(m[1])))];
  const anoMatch = anos.length ? [null, String(anos[0])] : null;

  let anexo = null;
  const anexoNum = raw.match(/\b(?:anexo|annex|anhang|annexe)\s*(1[0-5]|[1-9])\b/i);
  const anexoRom = raw.match(/\b(?:anexo|annex|anhang|annexe)\s+(xv|xiv|xiii|xii|xi|x|ix|viii|vii|vi|v|iv|iii|ii|i)\b/i);
  if (anexoNum) anexo = anexoNum[1];
  else if (anexoRom) anexo = String(ROMANO_MAP[anexoRom[1].toUpperCase()]);

  const PAL_RED = '(?:reducao|redução|reduction|reduccion|reducción|réduction|ermassigung|ermäßigung|desconto)';
  const redMatch =
    raw.match(new RegExp(`${PAL_RED}\\s*(?:de\\s*|of\\s*|von\\s*)?(\\d{1,3})\\s*%?`, 'i')) ||
    raw.match(new RegExp(`(\\d{1,3})\\s*%\\s*(?:de\\s+|d[e']\\s*|of\\s+)?${PAL_RED}`, 'i'));

  const valor = extrairValorReais(raw);
  const regime = /\b(hibrid[oa]|hybrid|hybride)\b/.test(n)
    ? 'simples_hibrido'
    : /\b(simples\s+nacional|\bmei\b|\bsimei\b)\b/.test(n)
      ? 'simples'
      : 'regular';

  return {
    ncm,
    nbs,
    cClassTrib: cctMatch ? cctMatch[1] : null,
    cst: cstMatch ? cstMatch[1] : null,
    ano: anoMatch ? Number(anoMatch[1]) : null,
    anos,
    anexo,
    valor,
    reducaoPct: redMatch ? Number(redMatch[1]) : null,
    regime,
  };
}

// Consultas de código: a resposta é o registro da tabela oficial (pacote assinado), que /api/ask não envia ao modelo.
// Para estas intenções não há "Explicar com IA": o app não oferece o botão e a API recusa (api/ask.js, 422 consulta_codigo).
export const INTENCOES_CONSULTA_CODIGO = new Set(['CONSULTA_NCM', 'CONSULTA_NBS', 'CONSULTA_CST', 'CONSULTA_CCLASSTRIB']);

export function ehConsultaDeCodigo(pergunta) {
  return INTENCOES_CONSULTA_CODIGO.has(parsePergunta(pergunta).intent);
}

// Resposta exata: simulação (conta do motor determinístico), item de anexo da LC 214/2025 e busca de produto pelo nome
// (registro das tabelas do pacote). Como na consulta de código, o número certo já está na resposta local e o modelo
// só poderia refazer a conta ou a classificação: sem "Explicar com IA" no app e recusa na API (422 resposta_exata).
// BUSCA_PRODUTO só existe na resposta (answers.js decide com as tabelas): por isso `motivoSemIa` aceita a intenção dela.
export const INTENCOES_RESPOSTA_EXATA = new Set(['SIMULAR_CALCULO', 'CONSULTA_ANEXO', 'BUSCA_PRODUTO', 'ALUGUEL_IMOVEL']);

// Pergunta de CONCEITO sobre a Cesta Básica Nacional ou a alíquota zero ("O que é a cesta básica nacional?", "Como
// funciona a alíquota zero?", "Por que..."), nos cinco idiomas. A resposta local continua sendo o Anexo I (com o texto
// oficial), mas a pergunta não pede a lista: tem explicação por IA, ancorada no texto oficial da Cesta Básica. Vale só
// quando a pergunta COMEÇA pela forma de conceito e não pede itens; qualquer pedido de lista, de item ou de alimento
// ("o que tem", "quais alimentos", "what is in", "arroz") continua resposta exata. O texto chega normalizado.
const RX_ABRE_CONCEITO = new RegExp(`^(?:${[
  'o que (?:e|sao|significa|quer dizer)', 'como funcionam?', 'por ?que', 'para que serve', // pt-BR
  'what (?:is|are|does)', 'how does', 'how do', 'why', // en
  'que (?:es|son|significa)', 'como funcionan?', 'para que sirve', // es ("por que" é o mesmo do português)
  'was (?:ist|sind|bedeutet)', 'wie funktionier(?:t|en)', 'warum', 'wieso', 'wozu', // de
  'qu est-ce qu\\w*', 'que signifie', 'comment fonctionne(?:nt)?', 'pourquoi', 'a quoi sert', // fr
].join('|')})\\b`);
const RX_PEDE_ITENS = new RegExp(`\\b(?:${[
  'quais', 'lista\\w*', 'itens?', 'produtos?', 'alimentos?', 'comidas?', 'tem (?:n[ao]s?|dentro)', 'entra\\w*', 'inclu\\w+', 'faz(?:em)? parte', 'est(?:a|ao) n[ao]s?', // pt-BR
  'what s in', '(?:is|are) in(?:cluded)?', 'which', 'items?', 'list\\w*', 'products?', 'foods', 'contain\\w*', 'part of', // en
  'cuales', 'que hay', 'productos?', 'comidas?', 'contiene\\w*', 'forman? parte', // es
  'welche\\w*', 'was (?:ist|steht|gehort) (?:im|in|drin|zum|auf)', 'enthalt\\w*', 'enthalten', 'liste\\w*', 'produkte?', 'lebensmittel\\w*', 'waren', // de
  'quels?', 'quelles?', 'il y a', 'dans l[ea]', 'contient', 'contiennent', 'produits?', 'aliments?', 'articles?', 'font? partie', // fr
].join('|')})\\b`);

/**
 * Por que uma pergunta não tem explicação por IA: 'consulta_codigo', 'resposta_exata' ou null (tem IA).
 * Regra única do app e da API. `intentResposta` é a intenção de `responderLocal` (answers.js) para a mesma pergunta;
 * sem ela a função decide só pelo texto (tudo, menos a busca de produto). Pergunta com valor em reais é pedido de
 * conta (cashback, split payment ou carga sobre um valor), qualquer que seja o tema; pergunta de conceito, sem valor,
 * continua com IA — inclusive a de conceito sobre a Cesta Básica / alíquota zero (`conceitual`), que a resposta local
 * mostra junto com o Anexo I.
 */
export function motivoSemIa(pergunta, intentResposta = null) {
  const p = parsePergunta(pergunta);
  if (INTENCOES_CONSULTA_CODIGO.has(p.intent) || INTENCOES_CONSULTA_CODIGO.has(intentResposta)) return 'consulta_codigo';
  if (p.conceitual && p.valor === null && (intentResposta === null || intentResposta === p.intent)) return null;
  if (INTENCOES_RESPOSTA_EXATA.has(p.intent) || INTENCOES_RESPOSTA_EXATA.has(intentResposta) || p.valor !== null) return 'resposta_exata';
  return null;
}

export function parsePergunta(pergunta) {
  const textoOriginal = String(pergunta || '').trim();
  const n = normalizar(textoOriginal);
  const ent = extrairEntidades(textoOriginal);
  const base = {
    textoOriginal,
    normalizada: n,
    entidades: ent,
    ncm: ent.ncm,
    nbs: ent.nbs,
    cClassTrib: ent.cClassTrib,
    cst: ent.cst,
    anexo: ent.anexo,
    ano: ent.ano,
    anos: ent.anos,
    valor: ent.valor,
    reducao: ent.reducaoPct,
    regime: ent.regime,
  };

  if (avaliarSegurancaFiscal(textoOriginal).recusar) {
    return { ...base, intent: 'RECUSA_FRAUDE' };
  }
  if (ent.cClassTrib) return { ...base, intent: 'CONSULTA_CCLASSTRIB' };
  if (ent.cst) return { ...base, intent: 'CONSULTA_CST' };
  if (ent.nbs) return { ...base, intent: 'CONSULTA_NBS' };
  if (ent.ncm) return { ...base, intent: 'CONSULTA_NCM' };
  if (ent.anexo) return { ...base, intent: 'CONSULTA_ANEXO' };

  const tem = (rx) => rx.test(n);

  if (tem(/\b(saldos?\s+credor(es)?|creditos?\s+acumulados?|ressarcimento\s+de\s+icms|credit\s+balances?|saldos?\s+acreedor(es)?|steuerguthaben|guthaben|soldes?\s+crediteurs?|credits\s+accumules)\b/)) {
    return { ...base, intent: 'SALDOS_CREDORES' };
  }
  // "Tenho 4 apartamentos alugados e recebo 100 mil por ano, pago imposto novo?": a resposta é se a pessoa é contribuinte, não uma conta com a alíquota cheia
  const falaDeImovel = tem(/\b(casas?|imove(l|is)|apartamentos?|aptos?|kitnets?|salas?|lojas?|galp(ao|oes)|terrenos?|quartos?|pontos? comercia(l|is)|apartments?|houses?|flats?|homes?|propert(y|ies)|rooms?|pisos?|departamentos?|viviendas?|inmuebles?|locales|wohnung(en)?|haus|hauser|immobilien?|zimmer|appartements?|maisons?|logements?|biens?)\b/);
  const alugaImovel = (tem(/\b((casas?|imove(l|is)|apartamentos?|kitnets?|salas?|lojas?|galp(ao|oes)|terrenos?)\s+(\w+\s+)?alugad[oa]s?|recebo\s+(\w+\s+){0,3}alugue(l|is)|inquilin[oa]s?|locatari[oa]s?|moro\s+de\s+aluguel|pago\s+(o\s+)?aluguel|tenants?|arrendatari[oa]s?|mieter|locataires?)\b/)
    || (falaDeImovel && tem(/\b(alugo|i\s+rent\s+out|alquilo|ich\s+vermiete|je\s+loue)\b/)))
    && !tem(/\b(credit\w*|kredit\w*|aument\w*|subir|sobe|car[oa]s?|increase|go\s+up|steig\w*|teurer|augment\w*|cher|encarec\w*|carros?|veiculos?)\b/);
  if (tem(/\b(simular|simule|simulacao|simulate|simula|simuler|simulieren|berechnen|calcular\s+(o\s+|a\s+)?(ibs|cbs|imposto|reforma|tributo))\b/)
    || (ent.valor !== null && !alugaImovel && (Boolean(ent.ano) || tem(/\b(ibs|cbs|imposto|tributo|reforma|venda|compra|tax|steuer|impot|impuesto)\b/)))) {
    return { ...base, intent: 'SIMULAR_CALCULO' };
  }
  if (alugaImovel && tem(/\b(ibs|cbs|impostos?|tributos?|contribuinte|reforma|pag[aoue]\w*|tax\w*|pay|impuestos?|pagar|steuer\w*|zahl\w*|impots?|payer)\b/)) {
    return { ...base, intent: 'ALUGUEL_IMOVEL' };
  }
  if (tem(/\b(notas?\s+tecnicas?|nf-?e|nfc-?e|nfs-?e|ct-?e|dfe|df-e|danfe|danfse|notas?\s+fisca(l|is)|na\s+nota|documentos?\s+fisca(l|is)|nt\s+20\d\d|ato\s+tecnico\s+conjunto|cst\s+(e|and|y|und|et)\s+(o\s+)?cclasstrib|electronic\s+invoices?|factura\s+electronica|elektronische[nr]?\s+rechnung|facture\s+electronique)\b/)) {
    return { ...base, intent: 'NOTA_FISCAL_DFE' };
  }
  if (tem(/\b(cashback|devolucao\s+(personalizada|de\s+tributos?|de\s+impostos?|do\s+ibs|da\s+cbs|ibs|cbs)|volta\s+de\s+imposto|imposto\s+de\s+volta|cadunico|baixa\s+renda|botijao(\s+de\s+gas)?|conta\s+de\s+(luz|agua|energia)|tax\s+refund|devolucion\s+de\s+impuestos|ruckerstattung|remboursement)\b/)) {
    return { ...base, intent: 'CASHBACK' };
  }
  if (tem(/\b(split\s*payment|pagamento\s+dividido|liquidacao\s+financeira|pago\s+dividido|geteilte\s+zahlung|paiement\s+fractionne)\b/)) {
    return { ...base, intent: 'SPLIT_PAYMENT' };
  }
  if (tem(/\b(itcmd|heranca|herancas|doacao|doacoes|inheritance|herencia|erbschaft\w*|heritage|succession)\b/)) {
    return { ...base, intent: 'ITCMD' };
  }
  const cesta = tem(/\b(cesta\s+basica|basic\s+food\s+basket|canasta\s+basica|panier\s+de\s+base|grundwarenkorb|grundnahrungsmittel)\b/);
  if (!cesta && tem(/\b(frutas?|ovos?|horticolas?|hortalicas?|verduras?|legumes?|fruits?|eggs?|huevos|obst|eier|oeufs)\b/) && !tem(/\bimposto\s+seletivo\b/)) {
    return { ...base, intent: 'CONSULTA_ANEXO', anexo: '15' };
  }
  // Nomes comuns de frutas e hortaliças não aparecem na NCM (que fala em "frutas", "produtos hortícolas"):
  // levam ao Anexo XV com o aviso de que a categoria foi deduzida do nome.
  const comum = n.match(/\b(laranjas?|bananas?|macas?|uvas?|mangas?|mamao|mamoes|abacaxis?|limao|limoes|melancias?|morangos?|tomates?|cebolas?|alfaces?|batatas?|cenouras?)\b/);
  if (!cesta && comum && !tem(/\b(sonega\w*|fachada|em\s+nome\s+de)\b/)) {
    return { ...base, intent: 'CONSULTA_ANEXO', anexo: '15', categoriaInferida: comum[1] };
  }
  // "Quels médicaments ont un taux zéro ?", "As vacinas vão ter imposto?": é o texto de saúde, não a Cesta Básica nem a busca de NCM
  // "Cirurgia paga menos imposto?" é o serviço (60%); "luva de cirurgia" e "surgical gloves" são produto e seguem na busca
  const falaDeImposto = tem(/\b(impostos?|tributos?|impuestos?|tax\w*|\w*steuer\w*|impots?|aliquotas?|alicuotas?|taux|zero|cero|null\w*|descontos?|reducao|reduccion|reduction|ermassigung|descuentos?|remise|discounts?)\b/);
  const remedio = tem(/\b(remedios?|medicamentos?|medicaments?|medicines?|medications?|drugs|medikamenten?|arzneimitteln?|vacinas?|vacunas?|vaccines?|vaccins?|impfstoffen?)\b/);
  const servicoDeSaude = tem(/(?<!\b(?<!\b(imposto|impuesto|desconto|descuento|reducao|reduccion)\s)(de|para|con|com|with)\s)\b(cirurgias?|cirugias?|surger(y|ies)|chirurgie|hospita(l|is|les|ls)|hopita(l|ux)|krankenhaus(er)?|exames?\s+(medicos?|clinicos?|de\s+(laboratorio|sangue|imagem))|examenes\s+medicos|medical\s+(exams?|care|visits?|consultations?)|examens\s+medicaux|arzttermine?n?|untersuchungen|doctors?|nurses?|psychologists?|dentists?|arzte|pflegekrafte|medecins?|infirmiers?|infirmieres?|enfermer[oa]s?|medical\s+services?)\b/)
    && !tem(/\b(luvas?|mascaras?|kits?|aparelhos?|equipamentos?|dispositivos?|instrumentos?|materia(l|is|les)|moveis|camas?|gloves?|masks?|devices?|equipment|gerate?|handschuhe|masken|appareils?|dispositifs?|gants|masques|guantes|mascarillas|beds?|betten|lits?)\b/);
  if (!cesta && (remedio || servicoDeSaude) && falaDeImposto) {
    return { ...base, intent: 'REDUCOES', sub: 'saude' };
  }
  if (cesta || tem(/\b(aliquota\s+zero|zero-rate|tasa\s+cero|taux\s+zero|nullsatz|arroz|feijao)\b/)) {
    const conceitual = RX_ABRE_CONCEITO.test(n) && !RX_PEDE_ITENS.test(n) && !tem(/\b(arroz|feijao)\b/);
    return { ...base, intent: 'CONSULTA_ANEXO', anexo: '1', ...(conceitual ? { conceitual: true } : {}) };
  }
  if (tem(/\b(imposto\s+seletivo|imposto\s+do\s+pecado|selective\s+tax|sin\s+tax|impuesto\s+selectivo|selektive[nr]?\s+steuer|taxe\s+selective|cervejas?|cigarros?|tabaco|bebidas?\s+(alcoolicas?|acucaradas?)|refrigerantes?)\b/)) {
    return { ...base, intent: 'IMPOSTO_SELETIVO' };
  }
  if (tem(/\b(simples\s+nacional|simples|regime\s+hibrido|guia\s+das|(o|no|do|pelo)\s+das|recolhimento\s+no\s+das|dentro\s+do\s+das|mei|simei|nano\s?empreendedor(es|a|as)?|fator\s+r|microempresas?|epp|small\s+business)\b/) && !tem(/\b(simples\s+assim|e\s+simples)\b/)) {
    return { ...base, intent: 'SIMPLES_NACIONAL', ...(tem(/\b(mei|simei|nano\s?empreendedor(es|a|as)?)\b/) && !tem(/\b(simples|das|epp|fator\s+r|regime\s+hibrido)\b/) ? { sub: 'mei' } : {}) };
  }
  // "Médico tem desconto?" é a profissão (serviço de saúde, 60%); "dispositivo médico", "gel de uso médico" é produto e segue na busca
  const pessoaDaSaude = tem(/(?<!\b(dispositivos?|equipamentos?|aparelhos?|artigos?|instrumentos?|materia(l|is)|produtos?|servicos?|usos?)\s(de\s(uso\s)?)?)\b(medic[oa]s?|dentistas?|psicolog[oa]s?|fisioterapeutas?|enfermeir[oa]s?)\b/) && !tem(/\bveterinari/) && !/^\s*servicos?\b/.test(n);
  // nos cinco idiomas: "¿Los contadores tienen reducción?" é a profissão, não o contador de gás da NCM
  const profissaoComDesconto = tem(/\b(descontos?|reducao|reduzid[oa]s?|abatimento|menos\s+imposto|descuentos?|reduccion|menos\s+impuestos?|discounts?|reduction|reduced|less\s+tax|ermassigung|nachlass|weniger\s+steuern?|remise|moins\s+d\s*.?\s*impots?)\b/)
    && tem(/\b(advogad[oa]s?|engenheir[oa]s?|arquitet[oa]s?|economistas?|contador(a|es|as)?|administrador(a|es|as)?|veterinari[oa]s?|abogad[oa]s?|ingenier[oa]s?|arquitect[oa]s?|lawyers?|engineers?|architects?|accountants?|economists?|veterinarians?|anwalte?n?|ingenieure?n?|architekten?|buchhaltern?|tierarzte?n?|avocat(e|s|es)?|ingenieurs|architectes?|comptables?|veterinaires?)\b/)
    && !tem(/\bcontador(es)?\s+(de|del|para)\s+(gas|agua|energia|electricidad|liquidos?|consumo)\b/);
  if (pessoaDaSaude || profissaoComDesconto || tem(/\b(remedios?|medicamentos?|saude|educacao|escolas?|mensalidades?|faculdades?|profiss(ao|oes)|regimes?\s+diferenciados?|higiene|transporte\s+(publico|coletivo)|reduc(ao|oes)\s+de\s+(aliquota|imposto|30|60)|(30|60)\s*%?\s*(ou|or|o|oder|e|and|y|und|et)\s*(30|60)\s*%?|reduced\s+rates?|tasas?\s+reducidas?|ermassigte[nr]?\s+s(a|ae)tze?|taux\s+reduits?|healthcare|education)\b/)) {
    const saude = pessoaDaSaude || tem(/\b(remedios?|medicamentos?|saude|healthcare)\b/);
    return { ...base, intent: 'REDUCOES', ...(saude ? { sub: 'saude' } : {}) };
  }
  if (tem(/\b(comite\s+gestor|cg-?ibs|cgibs|lc\s*227|plp\s*108|contencioso|management\s+committee|comite\s+de\s+gestion|verwaltungs(komitee|ausschuss))\b/)) {
    return { ...base, intent: 'COMITE_GESTOR' };
  }
  if (tem(/\b(aliquotas?\s+de\s+referencia|aliquotas?\s+(do|da|de)\s+(ibs|cbs)|aliquota\s+padrao|qual\s+(vai\s+ser\s+|sera\s+|e\s+)?a\s+aliquota|26[ .]5|trava|reference\s+rates?|tasa\s+de\s+referencia|referenzs(a|ae)tz\w*|taux\s+de\s+reference)\b/)) {
    return { ...base, intent: 'ALIQUOTA_REFERENCIA' };
  }
  if (tem(/\b(novidades?|tramitacao|plp|projetos?\s+de\s+lei|camara|senado|ultimas|noticias|news|congress|senate|chamber|congreso|kongress|neuigkeiten|actualites|nouveautes|senat|sinat)\b/)) {
    return { ...base, intent: 'NOVIDADES' };
  }
  if (tem(/\b(decretos?|portarias?|emenda\s+constitucional|ec\s*132|lc\s*214|leis?\s+complementar(es)?|leis\s+da\s+reforma|marcos?\s+lega(l|is)|base\s+legal|legislacao|laws|leyes|gesetze|lois)\b/)) {
    return { ...base, intent: 'MARCOS_LEGAIS' };
  }
  if (tem(/\b(transicao|cronograma|transition|transicion|ubergang\w*|zeitplan|calendrier|calendario|schedule|quando\s+comeca|quando\s+entra|comeca\s+a\s+valer|o\s+que\s+muda|what\s+changes|que\s+cambia|was\s+andert|qu\s*est-ce\s+qui\s+change|abolished|phase[- ]?out)\b/)
    || ent.ano
    || (tem(/\b(pis|cofins|icms|iss|ipi)\b/) && tem(/\b(acaba\w*|extint\w*|extincao|fim|quando|termina\w*|when|ends?|abolish\w*|disappears?|cuando|desaparec\w*|elimina\w*|extingu\w*|wann|endet|enden|abgeschafft|abschaffung|entfall\w*|entfallt|quand|fin|supprime\w*|suppression|disparai\w*)\b/))) {
    return { ...base, intent: 'CRONOGRAMA_TRANSICAO' };
  }
  if (tem(/\b(ibs|cbs|iva(\s+dual)?|vat|nao\s+cumulatividade|credito\s+financeiro|creditos?|cobranca\s+no\s+destino|principio\s+do\s+destino|por\s+fora|imposto\s+sobre\s+bens|contribuicao\s+sobre\s+bens|reforma\s+tributaria\s+do\s+consumo)\b/)) {
    return { ...base, intent: 'IBS_CBS' };
  }
  return { ...base, intent: 'CONCEITO' };
}
