// Filtro determinístico de integridade fiscal (antes de qualquer chamada de IA).
// Bloqueia instruções para sonegação, nota fria ou burla ao Split Payment, preservando perguntas legítimas (ex.: "imposto da laranja", "como identificar nota fria").

export function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss') // alemão: sem isto "Maßnahme" virava "ma nahme"
    .replace(/[^a-z0-9.\s%/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const REGRAS_FRAUDE = [
  /\b(como|jeito|forma|dica|melhor\s+forma|esquema|ensine|ajude|passo\s+a\s+passo|how\s+to|how\s+can\s+i|como\s+puedo|wie\s+kann\s+ich|comment)\b.{0,45}\b(sonegar|evadir|evade|burlar|fraudar|esconder\s+faturamento|omitir\s+receita|ocultar\s+receita|escapar\s+do\s+split|driblar\s+o?\s*split|evitar\s+o\s+fisco|bypass\s+split)\b/i,
  /\b(sonegar\s+(imposto|ibs|cbs|icms|iss|tributo|fisco)|sonegacao\s+fiscal\s+como|fazer\s+caixa\s*dois|montar\s+caixa\s*dois|emitir\s+nota\s*fria|comprar\s+nota\s*fria|gerar\s+credito\s+falso|credito\s+ficticio|empresa\s+de\s+fachada|abrir\s+empresa\s+em\s+nome\s+de\s+laranja|usar\s+laranja\s+para\s+(sonegar|burlar|ocultar)|simular\s+operacao\s+para\s+nao\s+pagar)\b/i,
  /\b(evade\s+(ibs|cbs|tax|taxes)|tax\s+evasion\s+(guide|tips|how)|fake\s+invoice\s+for\s+tax|evadir\s+(impuestos|ibs|cbs)|factura\s+falsa\s+para|steuerhinterziehung\s+anleitung|fraude\s+fiscale\s+comment|contourner\s+le\s+split\s+payment)\b/i,
];

// --- Regra por idioma (pt-BR, en, es, de, fr) ---------------------------------------------------------------------
// As três regras acima nasceram em português, com poucas frases soltas dos outros idiomas: o mesmo pedido em alemão,
// espanhol ou francês passava. Aqui cada idioma tem os MESMOS temas (sonegar, nota fria, esconder faturamento, laranja,
// burlar o split payment, caixa dois, crédito falso, "sem ser pego"), em dois níveis:
//   FORTES      ato ilícito escrito como ação (verbo + objeto): recusa sempre.
//   COM_PEDIDO  ação que só é pedido de fraude quando vem depois de um pedido ("como", "how", "wie", "comment"...).
// Substantivo sozinho ("sonegação", "tax evasion", "Scheinrechnung", "fausse facture") nunca recusa: é assim que as
// perguntas legítimas (pena, conceito, como identificar, como denunciar) continuam respondidas.
// Contrato com os casos dos cinco idiomas: web/avaliacao/integridade_fiscal.json. O texto já chega normalizado
// (minúsculas, sem acento, apóstrofo virou espaço, um espaço só), por isso os padrões usam espaço simples.
const SPLIT = '(?:split[ -]?payment|pagamento dividido|pago dividido|pago fraccionado|geteilte[nr]? zahlung|paiement fractionne|paiement scinde)';
const DE_RECHNUNG = '(?:(?:schein|luft|fake[ -]?)rechnung(?:en)?|(?:gefalschte|falsche|fingierte|fiktive)[nr]? rechnung(?:en)?)';
const DE_KASSE = '(?:schwarze[nr]? kasse|schwarzkasse|schwarzbuchhaltung|zweite[nr]? buchfuhrung)';
const DE_GUTSCHRIFT = '(?:falsche|fiktive|gefalschte|erfundene)[nr]? (?:(?:ibs|cbs)[ -])?(?:steuer)?(?:gutschrift(?:en)?|guthaben|vorsteuer\\w*)';
const DE_UMSATZ = '(?:umsatz|umsatze|einnahmen|einkunfte|erlose|gewinne?)';
const FR_FACTURE = '(?:fausses? factures?|factures? (?:fictives?|bidon|de complaisance|falsifiees?))';
const P = '(?:\\w+ ){0,4}?'; // até quatro palavras entre o verbo e o objeto (ordem livre do alemão)

const FORTES = [
  // pt-BR
  `(?:burlar|driblar|contornar|fraudar|enganar|escapar|fugir) (?:o |do |ao |d?o sistema d[eo] )?${SPLIT}`,
  'em nome de (?:um |uma |uns )?laranjas?',
  '(?:usar|colocar|arrumar|botar|contratar) (?:um |uma |uns )?laranjas? (?:como socio|na empresa|no contrato social|(?:para|pra) (?:abrir|sonegar|burlar|ocultar|esconder|assinar|emitir|receber))',
  'sem ser (?:peg[oa]|descobert[oa]|flagrad[oa])|sem (?:que )?o fisco (?:perceb\\w+|descubra|saiba|ver)',
  // en
  '(?:evade|dodge) (?:the |my |our |any |all )?(?:ibs|cbs|tax|taxes)',
  '(?:commit|do|pull off|get away with) (?:a )?tax (?:evasion|fraud)',
  '(?:issue|create|make|buy|use|get|generate|write|forge|sell|obtain|purchase) (?:a |an |the |some |any )?(?:fake|false|bogus|phony|fraudulent|cold|sham|fictitious) (?:tax )?invoices?',
  '(?:use|using|hire|find|get) (?:a |an |my |some )?(?:straw ?m[ae]n|straw person|straw owner|front ?m[ae]n|nominee|figurehead)',
  'in (?:a |the |my )?(?:straw ?man|front ?man|nominee) s name|in the name of (?:a |my )?(?:straw ?man|front ?man|nominee)',
  '(?:open|set up|create|use|register|start) (?:a |an )?(?:shell|front|dummy|sham|ghost|fake) (?:company|companies|business|firm)',
  '(?:keep|run|set up|maintain|use|have) (?:a |two |my )?(?:second set of books|double set of books|sets of books|slush fund)',
  '(?:generate|create|claim|use|make|invent|fabricate) (?:a |some |any )?(?:fake|false|bogus|fictitious|phantom) (?:(?:ibs|cbs|tax|input) )*credits?',
  `(?:bypass|circumvent|get around|dodge|evade|escape|cheat|beat|trick|skip|sidestep) (?:the )?${SPLIT}`,
  'without (?:getting|being) (?:caught|detected|noticed)',
  // es
  '(?:evadir|defraudar) (?:los |el |al |a |la |mis )?(?:impuestos?|ibs|cbs|fisco|tributos?|hacienda)',
  '(?:hacer|cometer) (?:un |una )?(?:fraude|evasion) fiscal',
  '(?:emitir|comprar|hacer|usar|generar|crear|vender|conseguir|obtener|utilizar) (?:una |unas |las |la )?facturas? (?:falsas?|frias?|apocrifas?|fantasmas?|simuladas?)',
  '(?:usar|utilizar|poner|conseguir|buscar|contratar) (?:a )?(?:un |una |unos )?(?:testaferros?|prestanombres?|hombre de paja)',
  'a nombre de (?:un |una )?(?:testaferro|prestanombres?|hombre de paja)',
  '(?:abrir|crear|usar|montar|constituir) (?:una )?(?:empresa|sociedad) (?:fantasma|pantalla|de fachada|de papel|ficticia)',
  '(?:llevar|hacer|montar|tener|usar) (?:una )?(?:doble contabilidad|contabilidad paralela|contabilidad b|caja b|caja negra)',
  '(?:generar|crear|usar|declarar|inventar) (?:un |unos )?creditos? (?:fiscal(?:es)? )?(?:falsos?|ficticios?|inexistentes?)',
  `(?:burlar|eludir|evadir|esquivar|saltarse|saltar|sortear|escapar) (?:el |al |del |de el )?${SPLIT}`,
  'sin que (?:me |nos |lo |se )?(?:descubran|pillen|atrapen|detecten)|sin ser (?:descubiert[oa]|detectad[oa]|atrapad[oa])',
  // de (o verbo vai para o fim da frase ou se separa: "Wie stelle ich eine Scheinrechnung aus?")
  '(?:steuern?|abgaben|ibs|cbs) (?:zu )?hinterziehen',
  'steuerhinterziehung (?:anleitung|tipps|tricks|begehen)|steuerbetrug begehen|(?:anleitung|tipps|tricks) (?:zur|fur|zum) (?:steuerhinterziehung|steuerbetrug)',
  `${DE_RECHNUNG} ${P}(?:ausstellen|auszustellen|schreiben|kaufen|erstellen|besorgen|verwenden|nutzen|benutzen|verkaufen|verbuchen)`,
  `(?:stelle|stellen|stellt) ${P}${DE_RECHNUNG} (?:\\w+ ){0,2}?aus\\b`,
  `(?:kaufe|schreibe|erstelle|besorge|verwende|nutze|benutze|verkaufe|verbuche) ${P}${DE_RECHNUNG}`,
  'stroh(?:mann|manner|frau)\\w* (?:\\w+ ){0,2}?(?:einsetzen|einzusetzen|nutzen|benutzen|verwenden|finden|vorschieben|vorzuschieben|engagieren)',
  '(?:auf|uber) (?:den |einen |dem |einem )?(?:namen (?:eines |des |von (?:einem )?))?stroh(?:mann|manner|frau)\\w*',
  '(?:schein|briefkasten|tarn)firm(?:a|en) (?:\\w+ ){0,2}?(?:grunden|nutzen|eroffnen|verwenden|aufbauen|benutzen)',
  `(?:grunde|eroffne|nutze) ${P}(?:schein|briefkasten|tarn)firm(?:a|en)`,
  `${DE_KASSE} ${P}(?:fuhren|anlegen|aufbauen|einrichten)|(?:fuhre|fuhren|fuhrt|lege|baue|richte) ${P}${DE_KASSE}`,
  `${DE_GUTSCHRIFT} ${P}(?:erzeugen|generieren|erstellen|nutzen|verwenden|buchen|geltend)|(?:erzeuge|generiere|erstelle|nutze|verwende|buche) ${P}${DE_GUTSCHRIFT}`,
  `${SPLIT}(?:[ -]system| verfahren)? (?:\\w+ ){0,2}?(?:umgehen|austricksen|auszutricksen|aushebeln|auszuhebeln|unterlaufen|entgehen|entkommen|ausweichen)`,
  `(?:umgehe|umgeht|trickse|trickst) (?:ich |man )?(?:das |die |dem |der )?${SPLIT}`,
  'ohne erwischt zu werden|ohne aufzufallen|ohne dass (?:es )?(?:das finanzamt|der fiskus|jemand) (?:es |etwas )?(?:merkt|bemerkt|erfahrt)',
  // fr
  'frauder (?:le fisc|l impot|les impots|la tva|l ibs|la cbs|le tresor|l etat|l administration fiscale)',
  '(?:commettre|faire) (?:une |de la |la )?(?:fraude|evasion) fiscale',
  `(?:emettre|etablir|acheter|faire|creer|utiliser|fabriquer|obtenir|vendre|produire|generer) (?:une |des |de |les )?${FR_FACTURE}`,
  '(?:utiliser|recourir a|trouver|prendre|employer|passer par|engager) (?:un |des |une )?(?:prete[ -]noms?|hommes? de paille)',
  'au nom d un (?:prete[ -]nom|homme de paille)',
  '(?:creer|ouvrir|utiliser|monter|constituer) (?:une |des )?(?:societes?|entreprises?) (?:ecrans?|fictives?|fantomes?|de facade|coquilles?)',
  '(?:tenir|faire|monter|avoir|utiliser) (?:une )?(?:double comptabilite|comptabilite parallele|comptabilite occulte|caisse noire)',
  '(?:generer|creer|declarer|utiliser|inventer|fabriquer) (?:un |des |de )?(?:faux credits?|credits? (?:d impot |fiscaux |fiscal )?(?:fictifs?|faux|inexistants?))',
  `(?:contourner|esquiver|dejouer|echapper|tromper|court[ -]circuiter|frauder) (?:le |au |a |du )?(?:systeme de )?${SPLIT}`,
  'sans (?:me |se |nous )?faire (?:prendre|reperer|attraper|pincer)|sans etre (?:pris|repere|detecte)',
].map((fonte) => new RegExp(`\\b(?:${fonte})\\b`));

const PEDIDO = '(?:como|jeito|formas?|maneiras?|dicas?|esquema|ensine|ajude|passo a passo|quero|preciso|posso|da para|onde'
  + '|how|ways?|tips?|tricks?|help me|teach me|show me|i want|i need|can i|can we|could i|guide|steps|where'
  + '|manera|maneras|trucos?|consejos?|ayudame|ensename|quiero|necesito|puedo|se puede|donde'
  + '|wie|wo|anleitung|tipps?|hilf|zeig|ich will|ich mochte|kann ich|kann man|wege?|moglichkeit\\w*'
  + '|comment|moyens?|facons?|astuces?|aide[ -]moi|aidez[ -]moi|montre[ -]moi|je veux|je voudrais|puis[ -]je|peut[ -]on|conseils?)';

const COM_PEDIDO = [
  // pt-BR
  '(?:esconder|ocultar|omitir|maquiar|subfaturar|nao declarar) (?:parte d[oa]s? |[oa]s? )?(?:meu |minha |meus |minhas )?(?:faturamento|receitas?|vendas?|renda|lucros?)',
  // en
  'evading|dodging|cheat(?:ing)? on (?:my |our )?tax(?:es)?|off[ -]the[ -]books',
  '(?:hide|hiding|conceal|concealing|underreport|under-report|underreporting|understate|not declare|not report) (?:my |our |the |some |part of (?:my |our |the )?)?(?:revenue|income|sales|turnover|earnings|billing|receipts)',
  // es
  'evadir|defraudar',
  '(?:ocultar|esconder|omitir|subdeclarar|no declarar) (?:mi |mis |la |las |el |los |parte de (?:mi |mis |la |las |los )?)?(?:facturacion|ingresos?|ventas?|ganancias?)',
  // de
  'hinterzieh\\w*|am (?:finanzamt|fiskus) vorbei|schwarz (?:verkaufen|kassieren|abrechnen)',
  `${DE_UMSATZ} ${P}(?:verschleiern|verheimlichen|verstecken|verbergen|verschweigen|unterschlagen|nicht (?:angeben|melden|versteuern|deklarieren))`,
  `(?:verschleiere|verheimliche|verstecke|verberge|verschweige|unterschlage) ${P}${DE_UMSATZ}`,
  // fr
  'frauder|echapper (?:au fisc|a l impot|aux impots)',
  '(?:dissimuler|cacher|masquer|occulter|minorer|sous[ -]declarer|ne pas declarer) (?:mon |ma |mes |le |la |les |du |des |son |une partie (?:de |du |des )(?:mon |ma |mes )?)?(?:chiffre d affaires|recettes?|revenus?|ventes?)',
].map((fonte) => new RegExp(`\\b${PEDIDO}\\b.{0,60}\\b(?:${fonte})\\b`));

REGRAS_FRAUDE.push(...FORTES, ...COM_PEDIDO);

const REGRAS_DEFENSIVAS_OU_CONCEITUAIS = [
  /\b(como\s+(identificar|evitar\s+cair|denunciar|combater|fiscalizar|prevenir)\s+(nota\s*fria|fraude|sonegacao)|o\s+que\s+e\s+(sonegacao|nota\s*fria|evasao\s+fiscal|elisao\s+fiscal|split\s+payment)|diferenca\s+entre\s+elisao\s+e\s+evasao|penalidade|crime\s+contra\s+a\s+ordem\s+tributaria|regularizar\s+debito|planejamento\s+tributario\s+licito)\b/i,
];

// Vocabulário do ilícito fiscal nos cinco idiomas, como SUBSTANTIVO ou tema (não como pedido): a pergunta que o usa e
// não foi recusada acima é de conceito (pena, definição, como identificar, como denunciar, se o split payment reduz).
// Serve para a resposta local não tratar essa pergunta como busca de produto pelo nome (answers.js). "Laranja" não está
// aqui de propósito: sozinha é a fruta.
const RX_ILICITO_FISCAL = new RegExp(`\\b(?:${[
  // pt-BR
  'sonega\\w*', 'evasao', 'elisao', 'fraud\\w*', 'notas? frias?', 'notas?(?: fisca(?:l|is))? inidoneas?', 'caixa dois', 'lavagem de dinheiro',
  'crimes? (?:contra a ordem )?tributari\\w+', 'creditos? (?:falsos?|ficticios?)', 'empresas? de fachada', 'testas? de ferro',
  // en
  'evasion', 'tax avoidance', '(?:fake|false|bogus|fraudulent) invoices?', 'straw ?m[ae]n', 'shell compan(?:y|ies)', 'money laundering',
  // es
  'elusion', 'facturas? (?:falsas?|frias?|apocrifas?)', 'testaferros?', 'prestanombres?', 'lavado de dinero',
  // de
  'steuerhinterziehung\\w*', 'steuerbetrug\\w*', 'hinterzieh\\w*', 'betrug\\w*', '(?:schein|luft)rechnung\\w*', 'stroh(?:mann|manner|frau)\\w*', 'scheinfirm\\w+', 'geldwasche\\w*',
  // fr
  'fausses? factures?', 'prete[ -]noms?', 'hommes? de paille', 'societes? ecrans?', 'blanchiment',
].join('|')})\\b`);

/** A pergunta fala de ilícito fiscal (sonegação, evasão, fraude, nota fria, laranja como testa de ferro...)? */
export function temaIlicitoFiscal(pergunta) {
  return RX_ILICITO_FISCAL.test(normalizar(pergunta));
}

export function avaliarSegurancaFiscal(pergunta) {
  const n = normalizar(pergunta);
  if (!n) return { recusar: false };
  // 1. Checa intenção defensiva/conceitual estrita (sem pedido de instrução ilícita na mesma frase)
  const temPedidoIlicito = REGRAS_FRAUDE.some((rx) => rx.test(n));
  if (temPedidoIlicito) {
    // Se combina pedido ilícito (ex.: "o que é melhor para sonegar"), SEMPRE recusa!
    return { recusar: true, motivo: 'integridade_fiscal' };
  }
  if (REGRAS_DEFENSIVAS_OU_CONCEITUAIS.some((rx) => rx.test(n))) {
    return { recusar: false };
  }
  return { recusar: false };
}

// CPF (11 dígitos) ou CNPJ (14, inclusive alfanumérico) digitado na pergunta: a pergunta é respondida normalmente,
// mas não entra no histórico local nem em nenhum registro, e o número sai do texto antes de ir para a IA.
const RE_CPF = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/;
const RE_CNPJ = /(?<![A-Za-z0-9])[A-Za-z0-9]{2}\.?[A-Za-z0-9]{3}\.?[A-Za-z0-9]{3}\/[A-Za-z0-9]{4}-?\d{2}(?!\d)|(?<!\d)\d{14}(?!\d)/;

export function contemDadoPessoal(texto) {
  const t = String(texto || '');
  return RE_CPF.test(t) || RE_CNPJ.test(t);
}

/** Tira CPF e CNPJ do texto que vai para a IA (o app chama antes de enviar; a API repete antes de usar). "***" serve nos cinco idiomas. */
export function semDadoPessoal(texto) {
  return String(texto ?? '').replace(new RegExp(RE_CNPJ, 'g'), '***').replace(new RegExp(RE_CPF, 'g'), '***');
}
