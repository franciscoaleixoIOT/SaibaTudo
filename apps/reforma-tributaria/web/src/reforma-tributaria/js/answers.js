// Motor de respostas 100% ancoradas no pacote oficial assinado + recuperador híbrido para /api/ask.
// Cada resposta traz o dado principal e, em seções, o contexto tirado do MESMO pacote: o que é, base legal
// (com artigo quando o pacote tem), vigência/fase da transição no ano corrente, exemplo pelo simulador
// determinístico e observações — sempre com fonte. Nenhum número, artigo ou ano é escrito aqui à mão:
// vêm de `dados` (pacote assinado) ou de `simularOperacao` (motor). O teste web/test/completude.test.mjs confere.
import { catalogo, fmtMoeda, fmtPct, idiomaAtual } from './i18n.js';
import { parsePergunta } from './nlu.js';
import { LIMITE_ALUGUEL, TEXTO_ALUGUEL, contribuinteDeAluguel, regimeDaPergunta, regimeDoNbs, tratamentoDaSimulacao, tratamentoDoServico } from './regimes.js';
import { gerarRelacionadas, temasDaNovidade } from './relacionadas.js';
import { normalizar, temaIlicitoFiscal } from './seguranca.js';
import { CBS_REFERENCIA_FIXADA, compararTransicao, simularOperacao } from './simulador.js';
import { SO_PELO_TEMA, textosDoTema } from './temas.js';

const ROMANOS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
// Palavras que não distinguem tema nenhum na busca livre ("qual o imposto da carne na reforma?").
const VAZIAS = new Set(('qual quais como quando onde quem que para por com sem sobre uma uns umas dos das nos nas pelo pela isso esse essa este esta'
  + ' vai vou ficar fica ficam paga pagam pagar tem ter sera ser sao foi mais menos muito pouco meu minha seu sua'
  + ' imposto impostos tributo tributos tributacao tributaria reforma aliquota aliquotas taxa valor preco caro cara'
  + ' brasil lei novo nova consultar consulta the what how does and for with tax').split(' '));

function tokens(s) {
  return [...new Set(normalizar(s).split(' ').filter((w) => w.length >= 3))];
}

// ---- Busca livre de produto: o que NÃO nomeia produto ---------------------------------------------------------------
// A busca livre compara palavras da pergunta com a descrição oficial da NCM/NBS. Só entram na comparação as palavras
// que podem nomear um produto: saem as palavras funcionais dos cinco idiomas do app (artigos, preposições, pronomes,
// interrogativos, verbos de pergunta) e o vocabulário genérico de pergunta fiscal ("imposto", "tax", "Steuer",
// "alíquota", "reforma"...). Sem isto "entre", "forma" ou "esse" casavam com "misturados entre si", "sob a forma de" e
// "esses produtos" das descrições, e "Welche Steuer gilt für leite?" contava quatro termos em vez de um.
// Formas já normalizadas (minúsculas, sem acento). Não é lista de frases: nenhuma pergunta inteira está aqui.
const FUNCIONAIS = [
  // pt-BR
  'qual quais como quando onde quem que para por com sem sobre uma uns umas dos das nos nas pelo pela pelos pelas num numa'
  + ' isso isto esse essa esses essas este esta estes estas aquele aquela aquilo ele ela eles elas voce voces nosso nossa'
  + ' meu minha meus minhas seu sua seus suas dele dela mesmo mesma tambem ainda apenas somente entre ate desde contra durante'
  + ' apos antes depois quanto quanta quantos quantas cada todo toda todos todas algum alguma alguns algumas nenhum nenhuma'
  + ' outro outra outros outras qualquer quaisquer muito muita muitos muitas pouco pouca mais menos aqui agora hoje sempre'
  + ' nunca porque pois entao mas porem assim tal tais caso casos forma formas tipo tipos jeito maneira modo exemplo exemplos'
  + ' coisa coisas parte lista listas item itens produto produtos servico servicos'
  + ' ser sera serao sao foi era estar esta estao estou ter tem tenho temos tinha haver existe existem vai vou vao ficar fica'
  + ' ficam pagar paga pagam pago pagarei pagara cobrar cobra cobram cobrado cobrada incide incidem incidir custa custam custar'
  + ' funciona funcionam funcionar posso pode podem poder devo deve devem quero queria preciso precisa saber sei gostaria fazer'
  + ' faz faco feito comprar compro vender vendo vale valem usar explicar explique diga dizer falar sou somos',
  // en
  'the what which how when where who why does did will would can could should are was were been being have has had this that'
  + ' these those there here with without for from about under over into onto and but not you your our their its much many any'
  + ' some more less than then also only just still such pay pays paid paying charge charged apply applies applied work works'
  + ' mean means explain tell know want need get',
  // es
  'cual cuales como cuando donde quien que para por con sin sobre una unos unas los las del esto este esta estos estas ese esa'
  + ' eso esos esas aquel pero tambien muy mas menos mucho mucha muchos muchas poco cada todo toda todos todas algun alguna otro'
  + ' otra entre hasta desde segun soy somos eres son fue era estar estan tengo tiene tienen hay paga pagan pagar pago cuanto'
  + ' cuanta cuantos cuantas cobra cuesta funciona funcionan puedo puede quiero necesito saber hacer hace',
  // de
  'welche welcher welches welchem welchen wie was wann wer warum wieso der die das den dem des ein eine einen einem einer eines'
  + ' und oder aber nicht auch nur noch schon sehr mehr weniger viel viele fur mit ohne uber unter auf aus bei beim nach von vom'
  + ' zum zur durch gegen zwischen ist sind war wird werden wurde hat haben gibt gilt gelten kann konnen muss mussen soll will'
  + ' mochte ich mein meine wir unser sie ihr man dies diese dieser dieses hoch hohe kostet kosten zahlen zahle zahlt bezahlen',
  // fr
  'quel quelle quels quelles comment quand pourquoi qui que quoi est sont etait sera etre avoir ont avec sans pour par sur sous'
  + ' dans des les une aux cette ces cet mon mes son ses notre nos votre vos leur leurs mais aussi tres plus moins beaucoup peu'
  + ' tout tous toute toutes entre depuis chez vers combien dois doit peut peux veux faut fait faire payer paie paye coute'
  + ' fonctionne',
].join(' ');
// Vocabulário genérico de pergunta fiscal: aparece em qualquer pergunta e não distingue tema nem produto.
const FISCAIS_GENERICAS = [
  'imposto impostos tributo tributos tributacao tributaria tributario tributado tributada tributar reforma aliquota aliquotas'
  + ' taxa taxas valor valores preco precos caro cara barato barata fiscal fiscais brasil brasileira brasileiro lei leis novo'
  + ' nova consultar consulta',
  'tax taxes taxed taxation rate rates reform brazil brazilian price prices cost costs new law laws',
  'impuesto impuestos tributacion tasa tasas alicuota alicuotas precio precios brasilena brasileno ley leyes nueva nuevo',
  'steuer steuern steuersatz steuersatze besteuert besteuerung satz steuerreform brasilien brasilianische brasilianischen preis'
  + ' gesetz neue neuen',
  'taxe taxes impot impots fiscale fiscales fiscalite taux reforme bresil bresilien bresilienne prix loi nouvelle nouveau',
].join(' ');
// Nomes de tratamento tributário: distinguem TEMA (ficam na busca nos textos oficiais), mas não nomeiam produto.
const TRATAMENTOS = 'carga cobranca reducao reducoes reduzida reduzido isencao isento isenta desconto beneficio beneficios incidencia regra regras'
  + ' exempt exemption reduced reduction rule rules reduccion reducciones exencion exento exenta ermassigung ermassigt befreit befreiung'
  + ' reduction reduit reduite exonere exoneration';
// O que a pessoa pergunta sobre a reforma (começar, mudar, aumentar) e quem pergunta (motorista, professor): contam para o tema, mas não são
// produto. Sem isto "Quem criou a reforma?" virava semente genética e "Motorista de aplicativo vai pagar?", micro-ônibus.
const ACOES_E_PESSOAS = 'valer valera valendo valia comeca comecam comecar comecou termina terminam terminar terminou acaba acabam acabar acabou acontece'
  + ' acontecem acontecer aconteceu criou criar criaram criado criada mudam mudar mudara mudou mudaram mudanca mudancas prepara preparam preparar preparado'
  + ' entra entram entrar entrou afeta afetam afetar aumenta aumentam aumentar aumentou diminui diminuem diminuir sobe sobem subir desce ganha ganham'
  + ' ganhar perde perdem perder continua continuam continuar devolve devolvem devolver completo completa completamente totalmente integral integralmente'
  + ' salario salarios nota notas emitir emissao motorista motoristas taxista taxistas entregador entregadores professor professora professores'
  + ' trocar troca sistema sistemas funcionario funcionarios trabalhador trabalhadores patrao empresario empresaria empresarios comerciante comerciantes governo prefeito prefeitura'
  + ' starts start begin begins change changes increase increases employee employees worker workers driver drivers accountant accountants'
  + ' empieza empezar cambia cambian cambiar sube suben trabajador trabajadores empleado empleados conductor conductores'
  + ' beginnt andert andern steigt steigen arbeitnehmer fahrer commence commencent change changent changer augmente augmenter salarie salaries chauffeur';
/** Palavras que não distinguem tema nenhum (busca nos textos oficiais) e, com os tratamentos, as que não nomeiam produto. */
const SEM_TEMA = new Set([...VAZIAS, ...`${FUNCIONAIS} ${FISCAIS_GENERICAS}`.split(' ')]);
const NAO_PRODUTO = new Set([...SEM_TEMA, ...`${TRATAMENTOS} ${ACOES_E_PESSOAS}`.split(' ')]);
const singular = (w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w);

// Nomes curtos (3 letras) que realmente nomeiam produto na NCM oficial (sem abrir a porta para siglas ou preposições).
const PRODUTOS_3_LETRAS = new Set(['pao', 'sal', 'mel', 'ovo', 'uva', 'gas', 'ave', 'cal', 'noz']);

// Equivalentes comuns de produtos nos outros quatro idiomas do app (en, es, de, fr) → termo usado na descrição oficial
// da NCM/NBS (que existe só em português). Palavras ambíguas em outro idioma (ex.: "mais" em pt/fr) ficam de fora.
const SINONIMOS_PRODUTO = Object.freeze({
  paes: 'pao',
  bread: 'pao', pan: 'pao', brot: 'pao', pain: 'pao',
  salt: 'sal', salz: 'sal', sel: 'sal',
  honey: 'mel', miel: 'mel', honig: 'mel',
  milk: 'leite', leche: 'leite', milch: 'leite', lait: 'leite',
  meat: 'carne', beef: 'carne', fleisch: 'carne', rindfleisch: 'carne', viande: 'carne', boeuf: 'carne',
  fish: 'peixe', pescado: 'peixe', fisch: 'peixe', poisson: 'peixe',
  cheese: 'queijo', queso: 'queijo', kase: 'queijo', fromage: 'queijo',
  butter: 'manteiga', mantequilla: 'manteiga', beurre: 'manteiga',
  coffee: 'cafe', kaffee: 'cafe',
  sugar: 'acucar', azucar: 'acucar', zucker: 'acucar', sucre: 'acucar',
  rice: 'arroz', reis: 'arroz', riz: 'arroz',
  flour: 'farinha', harina: 'farinha', mehl: 'farinha', farine: 'farinha',
  wheat: 'trigo', weizen: 'trigo', ble: 'trigo',
  corn: 'milho', maize: 'milho', maiz: 'milho',
  egg: 'ovo', eggs: 'ovo', huevo: 'ovo', huevos: 'ovo', eier: 'ovo', oeuf: 'ovo', oeufs: 'ovo',
  grape: 'uva', grapes: 'uva', traube: 'uva', trauben: 'uva', raisin: 'uva', raisins: 'uva',
  oil: 'oleo', aceite: 'oleo', huile: 'oleo',
  soy: 'soja', soybean: 'soja', soybeans: 'soja',
  medicine: 'medicamento', medicines: 'medicamento', medication: 'medicamento', medications: 'medicamento',
  medikament: 'medicamento', medikamente: 'medicamento', arzneimittel: 'medicamento', medicament: 'medicamento', medicaments: 'medicamento',
  diaper: 'fralda', diapers: 'fralda', nappy: 'fralda', nappies: 'fralda',
  panal: 'fralda', panales: 'fralda', windel: 'fralda', windeln: 'fralda', couche: 'fralda', couches: 'fralda',
  tampon: 'absorvente', tampons: 'absorvente', compresa: 'absorvente', compresas: 'absorvente',
  water: 'agua', wasser: 'agua', eau: 'agua',
  fruit: 'fruta', fruits: 'fruta', obst: 'fruta',
  juice: 'suco', juices: 'suco', jugo: 'suco', jugos: 'suco', zumo: 'suco', zumos: 'suco', saft: 'suco', safte: 'suco', jus: 'suco',
  gaz: 'gas',
  iron: 'ferro', hierro: 'ferro', eisen: 'ferro', fer: 'ferro',
  book: 'livro', books: 'livro', libro: 'livro', libros: 'livro', buch: 'livro', bucher: 'livro', livre: 'livro', livres: 'livro',
  poultry: 'ave', geflugel: 'ave', volaille: 'ave',
});

/**
 * Termos da pergunta que podem nomear um produto ou serviço: palavras de 4+ letras, nomes de produto de 3 letras
 * listados em PRODUTOS_3_LETRAS (pão, sal, mel, ovo, uva, gás...) e equivalentes comuns nos outros quatro idiomas
 * (SINONIMOS_PRODUTO), sem pontuação nas pontas, sem número e fora de NAO_PRODUTO.
 */
// Nome de uso comum em duas palavras -> palavra que a NCM usa ("aparelho auditivo" casava com aparelho telefônico)
const NOMES_COMPOSTOS = [
  [/\bmotoristas? de aplicativos?\b/g, ' '], // a pessoa, não o software
  [/\balugue(?:l|is)\b(?! d[eoa]s? )/g, ' '], // o aluguel da casa; "aluguel de carro" continua sendo o serviço
  [/\bmuda\b(?! d[eoa]s? )/g, ' '], // "o que muda com a reforma?"; "muda de café" continua sendo a planta
  [/\bcontador(?:a|es|as)?\b(?! (?:de|del|para) (?!empresa|escritorio))/g, ' '], // o profissional; "contador de gás" continua sendo o medidor
  [/\b(?:cremes? dent(?:al|ais)|pastas? de dentes?|toothpaste|pasta dental|zahnpasta|dentifrice)\b/g, 'dentifricio'],
  [/\b(?:aparelhos? auditivos?|aparelhos? de surdez|hearing aids?|audifonos?|horgerate?|appareils? auditifs?)\b/g, 'audicao'],
  [/\bcarros?\b(?!-| de| forte| blindad)/g, 'automovel'],
  [/\bcarv(?:ao|oes) minera(?:l|is)\b/g, 'hulha'], // não é o carvão vegetal da tabela
];

export function termosDeProduto(pergunta) {
  const palavras = NOMES_COMPOSTOS.reduce((t, [rx, nome]) => t.replace(rx, nome), normalizar(pergunta)).split(' ').map((w) => w.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''))
    .filter((w) => w.length >= 3 && !/^[\d.,/%-]+$/.test(w));
  const saida = [];
  for (const w of palavras) {
    if (NAO_PRODUTO.has(w) || NAO_PRODUTO.has(singular(w))) continue;
    const mapeado = SINONIMOS_PRODUTO[w] ?? SINONIMOS_PRODUTO[singular(w)];
    if (mapeado) { saida.push(mapeado); continue; }
    if (w.length === 3) {
      if (PRODUTOS_3_LETRAS.has(w)) saida.push(w);
      continue;
    }
    saida.push(singular(w));
  }
  return [...new Set(saida)];
}

/**
 * O termo casa com uma PALAVRA da descrição oficial (já normalizada). Para termos de 3 letras (pão, sal, mel, ovo,
 * uva, gás...) exige a palavra exata ou plural simples (-s/-es), sem casar dentro de composto com hífen ("bananas-pão")
 * nem outras palavras ("saldo"). Para 4+ letras aceita flexão de até duas letras ("carne"→"carnes", "computador"→"computadores").
 */
const cacheDeTermos = new Map(); // a mesma expressão é testada em mais de mil descrições por pergunta
export function termoCasaDescricao(descricao, termo) {
  let rx = cacheDeTermos.get(termo);
  if (!rx) {
    const esc = termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // "mineral" → "minerais", "automóvel" → "automóveis"
    const plural = termo.endsWith('l') ? `|${esc.slice(0, -1)}is` : '';
    rx = termo.length <= 3 ? new RegExp(`(?<![a-z0-9-])${esc}(?:e?s)?(?![a-z0-9-])`) : new RegExp(`(?<![a-z0-9-])(?:${esc}[a-z0-9]{0,2}${plural})(?![a-z0-9])`);
    if (cacheDeTermos.size > 500) cacheDeTermos.clear();
    cacheDeTermos.set(termo, rx);
  }
  return rx.test(descricao);
}

/**
 * A pergunta só é busca de produto se o melhor registro encontrado cobrir pelo menos metade dos termos de produto
 * (1 de 1, 1 de 2, 2 de 3, 2 de 4...). Uma palavra solta em comum numa pergunta longa ("nota" em "Como identificar
 * nota fria de um fornecedor?") não basta; "carne de frango" (a NCM diz "carnes de aves") continua valendo.
 */
export const coberturaDeProduto = (melhor, total) => total > 0 && melhor > 0 && melhor * 2 >= total;

/**
 * Escolhe até 4 TEXTOS oficiais (dados.textos) para /api/ask: primeiro os que a resposta local usou, depois os mais
 * próximos da pergunta por palavras do título, das palavras-chave e do corpo. O chamador envia só os ids.
 * Não inclui registros das tabelas (NCM, NBS, CST, cClassTrib, anexos) nem contas do simulador: por isso consulta de
 * código, simulação, anexo e busca de produto não têm explicação por IA (motivoSemIa em nlu.js; a API também recusa).
 */
export function selecionarTrechosAsk(dados, pergunta, resposta = null) {
  const termos = tokens(`${pergunta ?? ''} ${resposta?.titulo ?? ''}`);
  const out = [];
  const vistos = new Set();

  // 0. Os trechos que a própria resposta local usou vêm primeiro (mesma evidência nas duas explicações)
  for (const id of resposta?.trechoIds || []) {
    const t = (dados.textos || []).find((x) => x.id === id);
    if (t && !vistos.has(t.id)) {
      vistos.add(t.id);
      out.push({ id: t.id, texto: `${t.titulo} (${t.referenciaLegal || t.fonte}): ${t.textoPt || t.textoOriginal}`.slice(0, 1150) });
    }
  }

  // 1. Textos oficiais (EC 132, LC 214, LC 227)
  const pontuados = (dados.textos || []).filter((t) => !SO_PELO_TEMA.has(t.id)).map((t) => {
    const tit = normalizar(t.titulo);
    const kws = (t.palavrasChave || []).map(normalizar);
    const corpo = normalizar(t.textoPt || t.textoOriginal || '');
    let pts = 0;
    for (const w of termos) {
      if (tit.includes(w) || kws.some((k) => k.includes(w))) pts += 4;
      else if (corpo.includes(w)) pts += 1;
    }
    return { t, pts };
  }).filter((x) => x.pts > 0).sort((a, b) => b.pts - a.pts);

  // 2. Se o texto do tema da pergunta não está entre esses, ele entra antes deles (temas.js: perguntas em outro idioma ou com outras palavras)
  const escolhidos = pontuados.slice(0, 3).map((x) => x.t);
  const doTema = textosDoTema(pergunta).filter((id) => !vistos.has(id) && !escolhidos.some((t) => t.id === id))
    .map((id) => (dados.textos || []).find((t) => t.id === id)).filter(Boolean);

  for (const t of [...doTema, ...escolhidos]) {
    if (vistos.has(t.id)) continue;
    vistos.add(t.id);
    out.push({ id: t.id, texto: `${t.titulo} (${t.referenciaLegal || t.fonte}): ${t.textoPt || t.textoOriginal}`.slice(0, 1150) });
  }

  // 3. No máximo 4; o servidor carrega o texto oficial pelo id, direto do pacote assinado
  return out.slice(0, 4);
}

const fmtData = (iso) => {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
};
const soDigitos = (s) => String(s || '').replace(/\D/g, '');
const simNao = (v) => (v ? 'Sim' : 'Não');
// As descrições oficiais da NCM trazem marcação (<i>…</i>) e hífens de nível: saem na exibição.
const limpo = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/^[-\s]+/, '').trim();
/** Nome do item: "- Outros" sozinho não diz nada; com o grupo vira "Óleo de soja e respectivas frações… — Outros". */
const RX_CODIGOS_DA_LEI = /\s*(?:,?\s*(?:de formato|em conformidade|classificad|enquadrad|ressalvad|relacionad|ambos|todos)|\(?\s*exceto|\sd[aoe]s?\s+(?:seguintes|c[óo]digos?|subposi|posi[çc]|cap[íi]tulo|NCM)).*$/is;
/** Como a lei chama o item do anexo, sem os códigos: "Pão comumente denominado pão francês", para a NCM 1905.90.90 ("Outros"). */
export function itemDaLei(anexos, b) {
  if (!b?.anexo || !b.itemAnexo) return '';
  const texto = (anexos || []).find((a) => a.numero === b.anexo)?.itens.find((i) => String(i.item) === b.itemAnexo)?.texto || '';
  return limpo(texto).replace(RX_CODIGOS_DA_LEI, '').replace(/[,;:.\s]+$/, '');
}
export const nomeNcm = (b) => (b?.grupo ? `${b.grupo} — ${limpo(b.descricao)}` : limpo(b?.descricao));

// Os textos de busca de cada registro são montados uma vez: são mais de mil registros por pergunta
const cacheDeBusca = new WeakMap();
function textosDeBusca(anexos, b) {
  let t = cacheDeBusca.get(b);
  if (!t) {
    const grupo = b.grupo ? b.grupo.replace(/[,(]?\s*(?:exceto|excluíd|com exclusão|mas não).*$/i, '') : '';
    const propria = normalizar(limpo(b.descricao)), nome = normalizar(`${grupo} ${limpo(b.descricao)}`).trim(), lei = normalizar(itemDaLei(anexos, b));
    t = { propria, nome, tudo: `${nome} ${lei}`, inicios: [nome, lei, propria].map((x) => x.split(' ')[0]) };
    cacheDeBusca.set(b, t);
  }
  return t;
}

/** Maior redução do registro, e a frase que a descreve (os três componentes quase sempre são iguais). */
function reducaoDe(redObj) {
  const ent = Object.entries(redObj || {}).map(([k, v]) => [k, Number(v)]).filter(([, v]) => Number.isFinite(v));
  const max = ent.length ? Math.max(...ent.map(([, v]) => v)) : 0;
  return { max, iguais: ent.every(([, v]) => v === max), partes: ent };
}
function fraseReducao(redObj, idioma) {
  const r = reducaoDe(redObj);
  if (r.max <= 0) return 'sem redução de alíquota';
  if (r.iguais) return r.max >= 100 ? `redução de ${fmtPct(r.max, idioma)} (alíquota zero de IBS e CBS)` : `redução de ${fmtPct(r.max, idioma)} nas alíquotas de IBS e CBS`;
  return `redução de ${r.partes.map(([k, v]) => `${k} ${fmtPct(v, idioma)}`).join(', ')}`;
}

/** Responde determinísticamente usando os dados oficiais do pacote assinado. */
export function responderLocal(pergunta, dados, { idioma = idiomaAtual(), hoje = new Date() } = {}) {
  const cat = catalogo(idioma);
  const p = parsePergunta(pergunta);
  const regras = dados.regras || {};
  const cronograma = regras.cronogramaTransicao || [];
  const marcos = regras.marcosLegais || [];
  const anoReal = hoje.getUTCFullYear();
  const anoHoje = Math.min(2033, Math.max(2026, anoReal));
  const refAliq = regras.aliquotaReferenciaEstimada || {};
  // A CBS não entra aqui: o simulador usa a do ano (fixada pelo Senado em 2027; estimativa editável nos anos sem resolução).
  const refs = {
    ...(Number.isFinite(refAliq.ibsPadraoPct) ? { ibsRefPct: refAliq.ibsPadraoPct } : {}),
  };
  const calculos = [];
  const trechoIds = [];

  const fonteRfb = { nome: 'Receita Federal (Base Oficial MIT — Portaria COTEC 342/2026)', url: 'https://github.com/ReceitaFederal/calculadora-rtc-regime-regular', licenca: 'MIT' };
  const fonteLc214 = { nome: 'LC nº 214/2025 (Senado Federal)', url: 'https://legis.senado.leg.br/norma/40180341', licenca: 'domínio público' };
  const fonteLc227 = { nome: 'LC nº 227/2026 (Senado Federal)', url: 'https://legis.senado.leg.br/norma/42042119', licenca: 'domínio público' };
  const fonteCamara = { nome: 'Câmara dos Deputados — Dados Abertos', url: 'https://dadosabertos.camara.leg.br/', licenca: 'domínio público' };
  const fonteSenado = { nome: 'Senado Federal — Legislação', url: 'https://www12.senado.leg.br/hpsenado', licenca: 'domínio público' };
  const fonteMarco = (m) => ({ nome: m.titulo, url: m.url, licenca: 'domínio público' });

  const texto = (id) => {
    const t = (dados.textos || []).find((x) => x.id === id);
    if (t) trechoIds.push(t.id);
    return t || null;
  };
  const marco = (id) => marcos.find((m) => m.id === id) || null;
  const fase = (ano) => cronograma.find((x) => x.ano === ano) || null;

  // ---- blocos de contexto reutilizados por todas as intenções ----
  const simular = (params) => {
    const sim = simularOperacao({ ...refs, ...params });
    calculos.push(sim);
    return sim;
  };
  const notaReferencia = () => (Number.isFinite(refAliq.cbsPadraoPct)
    ? `Cálculo do simulador determinístico com as alíquotas de referência estimadas do pacote (CBS ${fmtPct(refAliq.cbsPadraoPct, idioma)} + IBS ${fmtPct(refAliq.ibsPadraoPct, idioma)} = ${fmtPct(refAliq.totalTravaPct, idioma)}); são editáveis na aba Simulador e ainda dependem de fixação oficial. Para 2027 a CBS de referência já foi fixada em ${fmtPct(CBS_REFERENCIA_FIXADA[2027].pct, idioma)} (${CBS_REFERENCIA_FIXADA[2027].ato}).`
    : 'Cálculo do simulador determinístico com as alíquotas de referência padrão, editáveis na aba Simulador.');
  /** Exemplo numérico: uma linha por cenário, sempre calculada pelo simulador. */
  const blocoExemplo = (cenarios, { cashback = false } = {}) => {
    const itens = cenarios.map(({ rotulo, ...params }) => {
      const s = simular(params);
      let linha = `${rotulo}: ${fmtMoeda(s.base, idioma)} em ${s.ano} → CBS ${fmtMoeda(s.valorCBS, idioma)} (${fmtPct(s.cbsAliqEfetiva, idioma)}) + IBS ${fmtMoeda(s.valorIBS, idioma)} (${fmtPct(s.ibsAliqEfetiva, idioma)}) = ${fmtMoeda(s.valorCBS + s.valorIBS, idioma)}`;
      if (cashback) linha += s.cashbackTotal > 0
        ? `; devolução de ${fmtMoeda(s.cashbackTotal, idioma)} (CBS ${fmtMoeda(s.cashbackCBS, idioma)} + IBS ${fmtMoeda(s.cashbackIBS, idioma)})`
        : '; sem devolução neste ano';
      return linha;
    });
    return [
      { tipo: 'lista', secao: 'exemplo', itens },
      { tipo: 'texto', secao: 'exemplo', texto: notaReferencia() },
    ];
  };
  /** Fase da transição no ano corrente (e a seguinte), lida do cronograma do pacote. */
  const blocoVigencia = (extras = []) => {
    const itens = [...extras];
    if (anoReal < 2026 && cronograma[0]) itens.push(`A transição começa em ${cronograma[0].ano}: ${cronograma[0].resumo}`);
    else if (fase(anoHoje)) itens.push(`${anoHoje} (fase atual): ${fase(anoHoje).resumo}`);
    if (anoReal >= 2026 && fase(anoHoje + 1)) itens.push(`${anoHoje + 1} (próxima fase): ${fase(anoHoje + 1).resumo}`);
    return itens.length ? [{ tipo: 'lista', secao: 'vigencia', itens }] : [];
  };
  const blocoBaseLegal = ({ referencia = '', ids = [], extras = [] } = {}) => {
    const itens = [];
    if (referencia) itens.push(`Dispositivos: ${referencia}`);
    itens.push(...extras);
    for (const id of ids) {
      const m = marco(id);
      if (m) itens.push(`${m.titulo} (${fmtData(m.data)}): ${m.resumo}`);
    }
    return itens.length ? [{ tipo: 'lista', secao: 'baseLegal', itens }] : [];
  };
  const fontesMarcos = (ids) => ids.map(marco).filter(Boolean).map(fonteMarco);
  const fundamentacaoDe = (cl) => [...new Set((cl?.fundamentacao || []).map((f) => String(f.resumo || '').trim()).filter(Boolean))];

  const montar = ({ intent = p.intent, resolvida = true, titulo, blocos, fontes = [], entidades = {} }) => {
    const vistos = new Set();
    const fontesUnicas = fontes.filter((f) => f && f.nome && !vistos.has(f.url || f.nome) && vistos.add(f.url || f.nome));
    const base = { intent, entidades, pergunta: p.textoOriginal };
    const relacionadas = gerarRelacionadas(base, dados, { idioma, hoje });
    return {
      intent,
      resolvida,
      origem: 'LOCAL',
      idioma,
      pergunta: p.textoOriginal,
      parsed: p,
      titulo,
      blocos: blocos.filter(Boolean),
      fontes: fontesUnicas,
      entidades,
      relacionadas,
      sugestoes: relacionadas.map((b) => b.q),
      calculos,
      trechoIds: [...new Set(trechoIds)],
      dataDados: dados.manifest?.generatedAt || regras.atualizadoEm || null,
      resumoEstruturado: [titulo, ...blocos.filter(Boolean).map((b) => {
        if (b.texto) return b.texto;
        if (b.tipo === 'kv') return (b.itens || []).map((i) => `${i.rotulo}: ${i.valor}`).join('; ');
        if (b.tipo === 'lista') return [b.titulo, ...(b.itens || [])].filter(Boolean).join('\n');
        return '';
      })].filter(Boolean).join('\n'),
    };
  };

  if (p.intent === 'RECUSA_FRAUDE') {
    return montar({
      intent: 'RECUSA_FRAUDE',
      titulo: cat.recusaTitulo,
      blocos: [{ tipo: 'aviso', texto: cat.recusaTexto }],
      fontes: [{ nome: 'Política de integridade fiscal do SaibaTudo', licenca: 'MIT' }],
    });
  }

  // ---- registros de NCM (código exato, subitem filho ou posição-pai — respeitando EXCECAO_NCM_APLICAVEL) ----
  const bateNcm = (cod) => (item) => {
    const ref = soDigitos(item.ncm);
    if (!ref || !cod) return false;
    if (!(ref.startsWith(cod) || cod.startsWith(ref))) return false;
    const exs = (item.excecoes || []).map(soDigitos).filter(Boolean);
    return !exs.some((ex) => cod.startsWith(ex));
  };
  const linhaBeneficio = (b) => {
    const excTxt = b.excecoes?.length ? ` [Exceções RFB: ${b.excecoes.slice(0, 4).join(', ')}]` : '';
    const lei = itemDaLei(dados.anexos, b);
    const nomeLei = lei ? ` (item ${b.itemAnexo} do Anexo ${b.anexo}: ${lei.length > 130 ? `${lei.slice(0, 130).replace(/\s+\S*$/, '')}…` : lei})` : '';
    return `NCM ${b.ncm} — ${nomeNcm(b)}${nomeLei} | cClassTrib ${b.cClassTrib} (CST ${b.cst}): ${b.tratamento} — ${fraseReducao(b.reducao, idioma)}${b.anexo ? ` (Anexo ${b.anexo})` : ''}${excTxt}`;
  };
  /** Contexto comum a uma resposta sobre um item com benefício (consulta por código ou busca por nome). */
  const contextoBeneficio = (b) => {
    const cl = (dados.cClassTrib || []).find((x) => x.codigo === b.cClassTrib);
    const cst = (dados.csts || []).find((x) => x.codigo === b.cst);
    const red = reducaoDe(b.reducao).max;
    const fund = fundamentacaoDe(cl);
    const oQueE = [
      `cClassTrib ${b.cClassTrib}: ${cl?.descricao || b.tratamento}`,
      ...(cst ? [`CST ${cst.codigo}: ${cst.descricao}`] : []),
      ...(b.anexo ? [`Anexo ${b.anexo} da LC 214/2025: ${b.anexoDescricao || ''}`.trim()] : []),
      ...(cl ? [`Crédito para o adquirente: CBS ${simNao(cl.creditoAdquirenteCBS)} / IBS ${simNao(cl.creditoAdquirenteIBS)}`] : []),
    ];
    return {
      red,
      blocos: [
        { tipo: 'lista', secao: 'oQueE', itens: oQueE },
        ...blocoBaseLegal({ ids: ['lc-214-2025'], extras: fund.length ? [`Fundamentação do cClassTrib ${b.cClassTrib} na base da Receita Federal: ${fund.join('; ')}`] : [] }),
        ...blocoVigencia(b.inicioVigencia ? [`Tratamento vigente na base da Receita Federal desde ${fmtData(b.inicioVigencia)}${b.fimVigencia ? ` até ${fmtData(b.fimVigencia)}` : ''}.`] : []),
        ...blocoExemplo(red > 0
          ? [{ rotulo: `Com a redução de ${fmtPct(red, idioma)}`, valor: 1000, ano: 2033, reducaoPct: red }, { rotulo: 'Sem redução (regra geral)', valor: 1000, ano: 2033 }]
          : [{ rotulo: 'Regra geral', valor: 1000, ano: 2033 }]),
      ],
    };
  };

  /** O que vale para um serviço: tratamento, fundamento, vigência e exemplo. `t` nulo = nenhum tratamento próprio encontrado. */
  const contextoServico = (t, nbs) => {
    const cl = t ? (dados.cClassTrib || []).find((x) => x.codigo === t.cClassTrib) : null;
    const red = t ? reducaoDe(t.reducao).max : 0;
    const fund = fundamentacaoDe(cl);
    const integral = `em regra aplica-se a tributação integral de IBS e CBS (CST 000 / cClassTrib 000001)`;
    const tratamento = t && `cClassTrib ${t.cClassTrib} — ${cl?.descricao || ''}; ${fraseReducao(t.reducao, idioma)}`;
    const oQueE = !t ? [`Nenhum tratamento próprio está vinculado a NBS ${nbs} na base da Receita Federal: ${integral}. Confira se a operação tem regime específico na LC 214/2025.`]
      : t.condicional ? [`NBS ${t.servico.nbs} (${t.servico.descricao}): ${integral}.`, `Exceção, só para a venda que se enquadra nesta descrição: ${tratamento}.`]
        : [`Tratamento para NBS ${t.servico.nbs} (${t.servico.descricao}): ${tratamento}.`,
          t.regime ? `O vínculo com este serviço vem do texto da LC 214/2025 (${t.regime.artigos}); a redução, da tabela da Receita Federal. ${t.regime.ressalva}`
            : `${t.grupo ? `A Receita Federal vincula esse tratamento ao grupo NBS ${t.grupo.nbs} (${t.grupo.descricao}), que inclui este serviço. ` : ''}A redução vale quando a operação se enquadra na descrição do tratamento.`];
    const linhas = [{ rotulo: `Serviço com a redução de ${fmtPct(red, idioma)}`, valor: 1000, ano: 2033, reducaoPct: red }, { rotulo: 'Sem redução (regra geral)', valor: 1000, ano: 2033 }];
    return {
      red: t?.condicional ? 0 : red,
      cClassTrib: t && !t.condicional ? t.cClassTrib : null,
      blocos: [
        { tipo: 'lista', secao: 'oQueE', itens: oQueE },
        ...blocoBaseLegal({ ids: ['lc-214-2025'], extras: fund.length ? [`Fundamentação do cClassTrib ${t.cClassTrib} na base da Receita Federal: ${fund.join('; ')}`] : [] }),
        ...blocoVigencia(),
        ...blocoExemplo(red <= 0 ? [{ rotulo: 'Serviço na regra geral', valor: 1000, ano: 2033 }] : t.condicional ? linhas.reverse() : linhas),
      ],
    };
  };

  // 1. Simulação determinística
  if (p.intent === 'SIMULAR_CALCULO') {
    const ano = p.ano || anoHoje;
    const tratado = p.reducao == null && (p.regime || 'regular') === 'regular' ? tratamentoDaSimulacao(pergunta, dados.cClassTrib) : null;
    const params = { valor: p.valor ?? 1000, ano, reducaoPct: tratado ? reducaoDe(tratado.cl.reducao).max : p.reducao || 0, regime: p.regime || 'regular' };
    const sim = simular(params);
    const cheia = tratado ? simular({ ...params, reducaoPct: 0 }) : null;
    const serie = compararTransicao({ ...refs, ...params });
    calculos.push(...serie);
    return montar({
      titulo: `Simulação IBS/CBS (${sim.ano}) — ${fmtMoeda(sim.base, idioma)}`,
      blocos: [
        {
          tipo: 'kv',
          itens: [
            { rotulo: 'Base de cálculo', valor: fmtMoeda(sim.base, idioma) },
            { rotulo: 'Ano da transição', valor: String(sim.ano) },
            { rotulo: 'Regime', valor: sim.regime === 'simples' ? 'Simples Nacional (DAS)' : sim.regime === 'simples_hibrido' ? 'Simples Híbrido (LC 214 art. 41)' : 'Regime Regular' },
            { rotulo: 'Redução legal aplicada', valor: fmtPct(sim.reducaoPct, idioma) },
            { rotulo: `CBS (${fmtPct(sim.cbsAliqEfetiva, idioma)})`, valor: fmtMoeda(sim.valorCBS, idioma) },
            { rotulo: `IBS (${fmtPct(sim.ibsAliqEfetiva, idioma)})`, valor: fmtMoeda(sim.valorIBS, idioma) },
            { rotulo: `Total IBS + CBS (${fmtPct(sim.aliquotaIbsCbsEfetiva, idioma)})`, valor: fmtMoeda(sim.valorCBS + sim.valorIBS, idioma), destaque: true },
            ...(sim.das ? [{ rotulo: `${sim.regime === 'simples' ? 'DAS' : 'DAS sem CBS e IBS'} (Anexo ${sim.das.anexo}, ${sim.das.faixa}ª faixa; outros anexos e receitas na aba Simulador)`, valor: fmtMoeda(sim.regime === 'simples' ? sim.das.total : sim.das.restante, idioma) }] : []),
            { rotulo: 'Valor total com tributos (por fora)', valor: fmtMoeda(sim.totalComTributos, idioma), destaque: true },
          ],
        },
        ...(tratado ? [{ tipo: 'texto', texto: `Redução de ${fmtPct(sim.reducaoPct, idioma)} aplicada porque a pergunta cita: ${tratado.cl.descricao} (cClassTrib ${tratado.cl.codigo}; LC 214/2025, ${tratado.regime.artigos}). ${tratado.regime.ressalva} Sem a redução, IBS + CBS seriam ${fmtMoeda(cheia.valorCBS + cheia.valorIBS, idioma)}.` }] : []),
        { tipo: 'texto', texto: `${sim.notaAno} ${sim.notaRegime}` },
        {
          tipo: 'lista',
          secao: 'comparativo',
          itens: serie.map((s) => `${s.ano}: CBS ${fmtMoeda(s.valorCBS, idioma)} + IBS ${fmtMoeda(s.valorIBS, idioma)} = ${fmtMoeda(s.valorCBS + s.valorIBS, idioma)}${s.ano === sim.ano ? ' (ano simulado)' : ''}`),
        },
        ...(fase(sim.ano) ? [{ tipo: 'lista', secao: 'vigencia', itens: [`${sim.ano}${sim.ano === anoHoje ? ' (fase atual)' : ''}: ${fase(sim.ano).resumo}`, ...(sim.ano !== anoHoje && fase(anoHoje) ? [`${anoHoje} (fase atual): ${fase(anoHoje).resumo}`] : [])] }] : []),
        ...blocoBaseLegal({ ids: ['lc-214-2025', 'ec-132-2023'] }),
        ...(refAliq.nota ? [{ tipo: 'texto', secao: 'observacoes', texto: refAliq.nota }] : []),
      ],
      fontes: [fonteLc214, fonteRfb, ...fontesMarcos(['ec-132-2023'])],
      entidades: { valor: Number.isInteger(sim.base) ? sim.base : null, ano: sim.ano, reducao: sim.reducaoPct, regime: sim.regime },
    });
  }

  // 1b. Consulta por código NBS (serviços)
  if (p.intent === 'CONSULTA_NBS') {
    const cod = p.nbs;
    const itens = (dados.nbsServicos || []).filter((x) => soDigitos(x.nbs).startsWith(cod));
    if (itens.length) {
      const exato = itens.find((x) => soDigitos(x.nbs) === cod) || itens[0];
      const t = tratamentoDoServico([exato, ...itens.filter((x) => x !== exato)], dados.cClassTrib, dados.nbsServicos);
      const ctx = contextoServico(t, exato.nbs);
      return montar({
        titulo: `Consulta Oficial NBS ${cod}`,
        blocos: [
          {
            tipo: 'lista',
            titulo: `Serviços NBS encontrados (${itens.length}):`,
            itens: itens.slice(0, 10).map((n) => `NBS ${n.nbs} — ${n.descricao}${n.lc116 ? ` (LC 116: ${n.lc116})` : ''}`),
          },
          ...ctx.blocos,
        ],
        fontes: [fonteRfb, fonteLc214],
        entidades: { nbs: cod, cClassTrib: ctx.cClassTrib, reducao: ctx.red },
      });
    }
  }

  // 2. Consulta hierárquica por NCM
  if (p.intent === 'CONSULTA_NCM') {
    const cod = soDigitos(p.ncm);
    // do registro mais específico (subitem) para o mais geral (capítulo): o contexto fala do item perguntado
    const bens = (dados.ncmBeneficios || []).filter(bateNcm(cod)).sort((a, b) => soDigitos(b.ncm).length - soDigitos(a.ncm).length);
    const isMatch = (dados.impostoSeletivoNcm || []).filter(bateNcm(cod));
    if (bens.length || isMatch.length) {
      const blocos = [];
      if (bens.length) {
        blocos.push({
          tipo: 'lista',
          titulo: `Benefícios / Reduções oficiais para NCM ${cod} (${bens.length} registro(s)):`,
          itens: bens.slice(0, 8).map(linhaBeneficio),
        });
      }
      if (isMatch.length) {
        blocos.push({
          tipo: 'aviso',
          texto: `Imposto Seletivo (IS): encontrado(s) ${isMatch.length} registro(s) aplicáveis a ${cod} — ex.: NCM ${isMatch[0].ncm} (${nomeNcm(isMatch[0]) || 'produto sujeito ao IS'}).`,
        });
      }
      let red = 0;
      if (bens.length) {
        const ctx = contextoBeneficio(bens[0]);
        red = ctx.red;
        blocos.push(...ctx.blocos);
      } else {
        const tIs = texto('oficial-imposto-seletivo-001');
        if (tIs) blocos.push({ tipo: 'texto', secao: 'oQueE', texto: tIs.textoPt });
        blocos.push(
          ...blocoBaseLegal({ referencia: tIs?.referenciaLegal, ids: ['lc-214-2025'] }),
          ...blocoVigencia(isMatch[0].inicioVigencia ? [`Imposto Seletivo cadastrado para este NCM na base da Receita Federal a partir de ${fmtData(isMatch[0].inicioVigencia)}.`] : []),
          ...blocoExemplo([{ rotulo: 'IBS e CBS na regra geral (sem contar o Imposto Seletivo)', valor: 1000, ano: 2033 }]),
        );
      }
      if (bens.some((b) => b.excecoes?.length)) {
        blocos.push({ tipo: 'texto', secao: 'observacoes', texto: 'Há exceções cadastradas pela Receita Federal (subitens da NCM aos quais o benefício não se aplica): confira o código completo de 8 dígitos do produto antes de usar a redução.' });
      }
      return montar({
        titulo: `Consulta Oficial NCM ${cod}`,
        blocos,
        fontes: [fonteRfb, fonteLc214],
        entidades: { ncm: cod, cClassTrib: bens[0]?.cClassTrib || null, cst: bens[0]?.cst || null, anexo: bens[0]?.anexo || null, reducao: red, temIS: isMatch.length > 0 },
      });
    }
    return montar({
      titulo: `NCM ${cod} — Tributação Regular (sem benefício específico listado)`,
      blocos: [
        { tipo: 'texto', texto: `O código NCM ${cod} não consta nas tabelas oficiais de redução, alíquota zero ou Imposto Seletivo da base MIT da Receita Federal. Em regra, segue a tributação regular de IBS e CBS (CST 000 / cClassTrib 000001), observadas as regras do fato gerador.` },
        ...blocoBaseLegal({ ids: ['lc-214-2025'] }),
        ...blocoVigencia(),
        ...blocoExemplo([{ rotulo: 'Regra geral', valor: 1000, ano: 2033 }, { rotulo: `Regra geral em ${anoHoje}`, valor: 1000, ano: anoHoje }].slice(0, anoHoje === 2033 ? 1 : 2)),
      ],
      fontes: [fonteRfb, fonteLc214],
      entidades: { ncm: cod, cClassTrib: '000001', cst: '000', anexo: null, reducao: 0, temIS: false },
    });
  }

  // 3. Consulta cClassTrib
  if (p.intent === 'CONSULTA_CCLASSTRIB') {
    const todos = (dados.cClassTrib || []).filter((x) => x.codigo === p.cClassTrib);
    const cl = todos[0];
    if (cl) {
      const red = reducaoDe(cl.reducao).max;
      const cst = (dados.csts || []).find((x) => x.codigo === cl.cst);
      const ncms = (dados.ncmBeneficios || []).filter((b) => b.cClassTrib === cl.codigo);
      const anexo = ncms.find((b) => b.anexo)?.anexo || (cl.descricao.match(/Anexo\s+([IVX]+)/) || [])[1] || null;
      const fund = [...new Set(todos.flatMap(fundamentacaoDe))];
      return montar({
        titulo: `cClassTrib ${cl.codigo} (CST ${cl.cst})`,
        blocos: [
          {
            tipo: 'kv',
            itens: [
              { rotulo: 'Código cClassTrib', valor: cl.codigo },
              { rotulo: 'CST vinculado', valor: cl.cst },
              { rotulo: 'Descrição oficial', valor: cl.descricao },
              { rotulo: 'Redução', valor: fraseReducao(cl.reducao, idioma) },
              { rotulo: 'Crédito adquirente (CBS / IBS)', valor: `${simNao(cl.creditoAdquirenteCBS)} / ${simNao(cl.creditoAdquirenteIBS)}` },
            ],
          },
          ...(cl.memoriaCalculo ? [{ tipo: 'texto', texto: `Memória de cálculo: ${cl.memoriaCalculo}` }] : []),
          {
            tipo: 'lista',
            secao: 'oQueE',
            itens: [
              ...(cst ? [`CST ${cst.codigo}: ${cst.descricao}`] : []),
              ...todos.slice(1, 4).map((x) => `Outra situação com o mesmo código: ${x.descricao}`),
              ncms.length
                ? `${ncms.length} registro(s) de NCM usam este código na base da Receita Federal — ex.: ${ncms.slice(0, 3).map((b) => `NCM ${b.ncm} (${nomeNcm(b)})`).join('; ')}`
                : 'Nenhum NCM específico está vinculado a este código na base da Receita Federal (o enquadramento depende da operação, não do produto).',
            ],
          },
          ...blocoBaseLegal({ ids: ['lc-214-2025'], extras: fund.length ? [`Fundamentação na base da Receita Federal: ${fund.join('; ')}`] : [] }),
          ...blocoVigencia(cl.inicioVigencia ? [`Código vigente na base da Receita Federal desde ${fmtData(cl.inicioVigencia)}.`] : []),
          ...blocoExemplo(red > 0
            ? [{ rotulo: `Com a redução de ${fmtPct(red, idioma)}`, valor: 1000, ano: 2033, reducaoPct: red }, { rotulo: 'Sem redução (regra geral)', valor: 1000, ano: 2033 }]
            : [{ rotulo: 'Sem redução de alíquota', valor: 1000, ano: 2033 }]),
        ],
        fontes: [fonteRfb, fonteLc214],
        entidades: { cClassTrib: cl.codigo, cst: cl.cst, anexo, ncm: ncms[0] ? soDigitos(ncms[0].ncm) : null, reducao: red },
      });
    }
  }

  // 4. Consulta CST
  if (p.intent === 'CONSULTA_CST') {
    const todos = (dados.csts || []).filter((x) => x.codigo === p.cst);
    const cst = todos[0];
    if (cst) {
      const filhos = (dados.cClassTrib || []).filter((c) => c.cst === cst.codigo);
      const unicos = [...new Map(filhos.map((c) => [c.codigo, c])).values()];
      const reds = [...new Set(unicos.map((c) => reducaoDe(c.reducao).max))].sort((a, b) => a - b);
      return montar({
        titulo: `CST ${cst.codigo} — ${cst.descricao}`,
        blocos: [
          { tipo: 'texto', texto: `Código de Situação Tributária oficial para IBS/CBS: ${todos.map((x) => x.descricao).join(' / ')}. Possui ${unicos.length} classificações tributárias (cClassTrib) vinculadas na base da Receita Federal.` },
          ...(unicos.length ? [{ tipo: 'lista', titulo: 'Exemplos de cClassTrib vinculados:', itens: unicos.slice(0, 8).map((c) => `${c.codigo} — ${c.descricao} (${fraseReducao(c.reducao, idioma)})`) }] : []),
          {
            tipo: 'lista',
            secao: 'oQueE',
            itens: [
              'O CST (3 dígitos) indica a situação tributária da operação; o cClassTrib (6 dígitos) detalha o enquadramento legal e começa pelos mesmos 3 dígitos do CST.',
              ...todos.map((x) => `${x.descricao}: ${x.indIBSCBS ? 'situação de IBS e CBS' : 'indicador de IBS/CBS desligado na base da Receita Federal'}`),
              ...(reds.length ? [`Reduções encontradas nos cClassTrib deste CST: ${reds.map((r) => fmtPct(r, idioma)).join(', ')}`] : []),
            ],
          },
          ...blocoBaseLegal({ ids: ['lc-214-2025', 'portaria-cotec-342-2026'] }),
          ...blocoVigencia(todos.filter((x) => x.inicioVigencia).map((x) => `${x.descricao}: vigente na base da Receita Federal desde ${fmtData(x.inicioVigencia)}${x.fimVigencia ? ` até ${fmtData(x.fimVigencia)}` : ''}.`)),
        ],
        fontes: [fonteRfb, fonteLc214],
        entidades: { cst: cst.codigo, filhos: unicos.map((c) => c.codigo) },
      });
    }
  }

  // 5. Consulta Anexo (ex.: Anexo I = Cesta Básica Nacional)
  if (p.intent === 'CONSULTA_ANEXO') {
    const rom = ROMANOS[Number(p.anexo)] || String(p.anexo || 'I').toUpperCase();
    const anx = (dados.anexos || []).find((a) => String(a.numero).toUpperCase() === rom);
    if (anx) {
      const ncms = (dados.ncmBeneficios || []).filter((b) => b.anexo === anx.numero);
      const cont = new Map();
      for (const b of ncms) { const r = reducaoDe(b.reducao).max; cont.set(r, (cont.get(r) || 0) + 1); }
      const red = [...cont.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
      const ccts = [...new Set(ncms.map((b) => b.cClassTrib))];
      const t = texto(anx.numero === 'I' ? 'oficial-cesta-basica-aliquota-zero-001' : ['III', 'XIV'].includes(anx.numero) ? 'oficial-saude-medicamentos-001' : 'oficial-reducoes-60-30-regimes-001');
      const desc = anx.descricao && anx.descricao !== 'descrição' ? anx.descricao : 'LC 214/2025';
      const cl = (dados.cClassTrib || []).find((x) => x.codigo === ccts[0]);
      const fund = fundamentacaoDe(cl);
      return montar({
        titulo: `Anexo ${anx.numero} da LC 214/2025 — ${desc}`,
        blocos: [
          ...(anx.numero === 'I' && t ? [{ tipo: 'texto', texto: t.textoPt }] : []),
          {
            tipo: 'lista',
            titulo: `Itens oficiais listados no Anexo ${anx.numero} (${anx.itens.length} itens na base da Receita Federal):`,
            itens: anx.itens.slice(0, 15).map((i) => `${i.item}. ${i.texto}`),
          },
          ...(anx.itens.length > 15 ? [{ tipo: 'texto', texto: `Mostrando 15 de ${anx.itens.length} itens: a lista completa está na aba de tabelas, em "Anexos LC 214".` }] : []),
          {
            tipo: 'lista',
            secao: 'oQueE',
            itens: [
              ...(anx.numero !== 'I' && t ? [t.textoPt] : []),
              ncms.length
                ? `${ncms.length} registro(s) de NCM estão ligados ao Anexo ${anx.numero} na base da Receita Federal, com ${fraseReducao({ r: red }, idioma)} e cClassTrib ${ccts.slice(0, 4).join(', ')}.`
                : `A base da Receita Federal não liga códigos NCM diretamente ao Anexo ${anx.numero} (o enquadramento é feito pela descrição do item ou do serviço).`,
            ],
          },
          ...blocoBaseLegal({ referencia: t?.referenciaLegal, ids: ['lc-214-2025'], extras: fund.length ? [`Fundamentação do cClassTrib ${ccts[0]} na base da Receita Federal: ${fund.join('; ')}`] : [] }),
          ...blocoVigencia(),
          ...(p.categoriaInferida ? [{ tipo: 'texto', secao: 'observacoes', texto: `"${p.categoriaInferida}" não aparece com esse nome nas tabelas oficiais: a resposta trata o produto pela categoria do Anexo ${anx.numero} (frutas e produtos hortícolas). Confirme o código NCM do produto.` }] : []),
          ...(ncms.length ? blocoExemplo([{ rotulo: `Item do Anexo ${anx.numero} (redução de ${fmtPct(red, idioma)})`, valor: 1000, ano: 2033, reducaoPct: red }, { rotulo: 'Mesmo valor sem redução', valor: 1000, ano: 2033 }]) : []),
        ],
        fontes: [fonteLc214, fonteRfb],
        entidades: { anexo: anx.numero, ncm: ncms[0] ? soDigitos(ncms[0].ncm) : null, cClassTrib: ccts[0] || null, reducao: ncms.length ? red : null },
      });
    }
  }

  // 6. Cronograma de transição (2026–2033)
  if (p.intent === 'CRONOGRAMA_TRANSICAO') {
    const pedidos = (p.anos || []).filter((a) => fase(a));
    const completo = !pedidos.length || (pedidos.includes(2026) && pedidos.includes(2033));
    const filtrado = completo ? cronograma : cronograma.filter((x) => pedidos.includes(x.ano));
    const t = texto('oficial-transicao-2026-2033-001');
    const detalhar = completo ? [fase(anoHoje)].filter(Boolean) : filtrado.slice(0, 2);
    const kvFase = (x) => ({
      tipo: 'kv',
      titulo: `Parâmetros de ${x.ano} no pacote oficial`,
      itens: [
        ...(x.cbsTestePct != null ? [{ rotulo: 'CBS (alíquota-teste)', valor: fmtPct(x.cbsTestePct, idioma) }] : []),
        ...(x.ibsTestePct != null ? [{ rotulo: 'IBS (alíquota-teste)', valor: fmtPct(x.ibsTestePct, idioma) }] : []),
        { rotulo: 'ICMS e ISS remanescentes', valor: fmtPct(x.fatorIcmsIssPct, idioma) },
        { rotulo: 'IBS (parcela da alíquota cheia)', valor: fmtPct(x.fatorIbsPct, idioma) },
        { rotulo: 'PIS e Cofins extintos', valor: simNao(x.pisCofinsExtinto) },
        { rotulo: 'Imposto Seletivo em vigor', valor: simNao(x.impostoSeletivoAtivo) },
      ],
    });
    return montar({
      titulo: completo ? 'Cronograma Oficial de Transição (2026–2033)' : `Reforma Tributária em ${filtrado.map((x) => x.ano).join(' e ')}`,
      blocos: [
        {
          tipo: 'lista',
          titulo: completo ? `Fases anuais (ano atual de referência: ${anoHoje}):` : `Fase(s) oficial(is) de ${filtrado.map((x) => x.ano).join(', ')}:`,
          itens: filtrado.map((x) => `${x.ano}${x.ano === anoHoje ? ' (atual)' : ''}: ${x.resumo}`),
        },
        ...detalhar.map(kvFase),
        ...(t ? [{ tipo: 'texto', secao: 'oQueE', texto: t.textoPt }] : []),
        ...blocoBaseLegal({ referencia: t?.referenciaLegal, ids: ['ec-132-2023', 'lc-214-2025'] }),
        ...(completo || filtrado.some((x) => x.ano === anoHoje) ? [] : blocoVigencia()),
        ...blocoExemplo(detalhar.map((x) => ({ rotulo: `Operação em ${x.ano}`, valor: 1000, ano: x.ano }))),
      ],
      fontes: [fonteLc214, ...fontesMarcos(['ec-132-2023'])],
      entidades: { anos: completo ? [] : filtrado.map((x) => x.ano) },
    });
  }

  // 7. Novidades: tramitação (Câmara e Senado) e atos oficiais coletados (CG-IBS, Receita Federal, Portal NF-e)
  if (p.intent === 'NOVIDADES') {
    const itens = dados.novidades?.itens || [];
    const atos = dados.novidades?.atos || [];
    const normas = dados.novidades?.normasPrincipais || [];
    const temas = [...new Set([...itens, ...atos].slice(0, 12).flatMap(temasDaNovidade))];
    const fontesAtos = [...new Map(atos.filter((a) => a.fonteUrl).map((a) => [a.orgao, { nome: a.orgao, url: a.fonteUrl, licenca: 'fonte oficial' }])).values()];
    return montar({
      titulo: 'Acompanhamento Oficial: tramitação e atos recentes',
      blocos: [
        {
          tipo: 'lista',
          titulo: `Matérias em tramitação coletadas (${itens.length}):`,
          itens: itens.slice(0, 10).map((i) => `[${i.orgao}] ${i.identificacao}: ${i.resumo}${i.situacao ? ` — Situação: ${i.situacao}${i.dataSituacao ? ` (${fmtData(i.dataSituacao)})` : ''}` : ''}`),
        },
        ...(atos.length ? [{
          tipo: 'lista',
          titulo: `Atos e publicações oficiais recentes (${atos.length}):`,
          itens: atos.slice(0, 8).map((a) => `[${a.orgao}] ${a.titulo}${a.data ? ` (${fmtData(a.data)})` : ''}${a.resumo ? `: ${a.resumo}` : ''}`),
        }] : []),
        ...(normas.length ? [{ tipo: 'lista', secao: 'oQueE', itens: normas.map((n) => `${n.titulo}: ${n.ementa}`) }] : []),
        ...blocoBaseLegal({ ids: marcos.map((m) => m.id).slice(0, 4) }),
        ...blocoVigencia(),
        { tipo: 'texto', secao: 'observacoes', texto: `Projetos em tramitação ainda não são lei: só valem depois de aprovados e publicados.${dados.novidades?.atualizadoEm ? ` Coleta automática das fontes oficiais em ${fmtData(dados.novidades.atualizadoEm)}.` : ''}` },
      ],
      fontes: [fonteCamara, fonteSenado, ...fontesAtos],
      entidades: { temas },
    });
  }

  // 8. Temas com texto oficial próprio no pacote
  const TEMAS = {
    CASHBACK: { id: 'oficial-cashback-devolucao-001', marcos: ['lc-214-2025'] },
    SPLIT_PAYMENT: { id: 'oficial-split-payment-001', marcos: ['lc-214-2025'] },
    SIMPLES_NACIONAL: { id: 'oficial-simples-nacional-mei-001', marcos: ['lc-214-2025'] },
    IMPOSTO_SELETIVO: { id: 'oficial-imposto-seletivo-001', marcos: ['ec-132-2023', 'lc-214-2025'] },
    COMITE_GESTOR: { id: 'oficial-comite-gestor-ibs-itcmd-001', marcos: ['lc-227-2026', 'atc-14-2026'], fonte: fonteLc227 },
    ITCMD: { id: 'oficial-comite-gestor-ibs-itcmd-001', marcos: ['ec-132-2023', 'lc-227-2026'], fonte: fonteLc227, titulo: 'ITCMD Progressivo — EC 132/2023 e LC 227/2026' },
    SALDOS_CREDORES: { id: 'oficial-saldos-credores-legados-001', marcos: ['ec-132-2023', 'lc-214-2025', 'lc-227-2026'], fonte: fonteLc227 },
    NOTA_FISCAL_DFE: { id: 'oficial-dfe-cst-cclasstrib-notas-tecnicas-001', marcos: ['portaria-cotec-342-2026', 'atc-14-2026', 'lc-214-2025'] },
    IBS_CBS: { id: 'oficial-ibs-cbs-iva-dual-001', marcos: ['ec-132-2023', 'lc-214-2025', 'decreto-12955-2026'] },
    REDUCOES: { id: 'oficial-reducoes-60-30-regimes-001', marcos: ['lc-214-2025'] },
  };
  if (TEMAS[p.intent]) {
    const tema = TEMAS[p.intent];
    const mei = p.sub === 'mei';
    const t = texto(mei ? 'oficial-mei-nanoempreendedor-001' : p.sub === 'saude' ? 'oficial-saude-medicamentos-001' : tema.id) || texto(tema.id);
    if (t) {
      const principais = [{ tipo: 'texto', texto: t.textoPt }];
      const extrasVigencia = [];
      const observacoes = [];
      let exemplo = [];
      const entidades = {};
      const fontes = [tema.fonte || fonteLc214, fonteRfb, ...fontesMarcos(tema.marcos)];

      if (p.intent === 'CASHBACK' && regras.cashback) {
        const cb = regras.cashback;
        principais.push({
          tipo: 'kv',
          titulo: 'Percentuais mínimos de devolução',
          itens: (cb.percentuais || []).map((x) => ({ rotulo: x.categoria, valor: `CBS ${fmtPct(x.cbsPct, idioma)} · IBS ${fmtPct(x.ibsPct, idioma)}` })),
        });
        if (cb.elegibilidade) principais.push({ tipo: 'texto', texto: `Quem recebe: ${cb.elegibilidade}` });
        extrasVigencia.push(`A devolução da CBS começa em ${fmtData(cb.inicioCbs)} e a do IBS em ${fmtData(cb.inicioIbs)}.`);
        exemplo = blocoExemplo([
          { rotulo: 'Botijão de gás ou conta de energia (família no CadÚnico)', valor: 100, ano: 2033, cadUnico: true, categoriaCashback: 'gas' },
          { rotulo: 'Demais compras (família no CadÚnico)', valor: 100, ano: 2033, cadUnico: true, categoriaCashback: 'geral' },
          ...(anoHoje < 2033 ? [{ rotulo: `Mesma conta de energia em ${anoHoje}`, valor: 100, ano: anoHoje, cadUnico: true, categoriaCashback: 'gas' }] : []),
        ], { cashback: true });
        observacoes.push('O verificador rápido de elegibilidade (sem CPF) e o cálculo com outros valores ficam na aba Simulador.');
        tema.referencia = cb.baseLegal;
      }
      if (p.intent === 'SPLIT_PAYMENT') {
        const s = simular({ valor: 1000, ano: 2033 });
        exemplo = [
          { tipo: 'lista', secao: 'exemplo', itens: [`Venda de ${fmtMoeda(s.base, idioma)} mais tributos em ${s.ano} (total de ${fmtMoeda(s.totalComTributos, idioma)}): na liquidação, ${fmtMoeda(s.valorCBS, idioma)} seguem para a União (CBS), ${fmtMoeda(s.valorIBS, idioma)} para o Comitê Gestor (IBS) e ${fmtMoeda(s.base, idioma)} para o fornecedor.`] },
          { tipo: 'texto', secao: 'exemplo', texto: notaReferencia() },
        ];
      }
      if (mei && regras.meiValoresFixos) {
        const v = regras.meiValoresFixos;
        principais.push({
          tipo: 'kv',
          titulo: 'Impostos na guia mensal do MEI, sem o INSS (comércio e indústria · serviços)',
          itens: v.valores.map((x) => ({ rotulo: x.anos.length > 1 ? `${x.anos[0]} e ${x.anos.at(-1)}` : x.anos[0] === 2033 ? 'A partir de 2033' : `${x.anos[0]}`, valor: `${fmtMoeda(x.icms + x.cbs + x.ibs, idioma)} · ${fmtMoeda(x.iss + x.cbs + x.ibs, idioma)}` })),
        });
        observacoes.push(v.nota);
        tema.referencia = v.baseLegal;
      } else if (p.intent === 'SIMPLES_NACIONAL') {
        const atividades = dados.simplesNacional?.atividades || [];
        if (atividades.length) {
          principais.push({
            tipo: 'lista',
            titulo: `Enquadramento por atividade na calculadora oficial do Simples Nacional (${atividades.length} tipos):`,
            itens: atividades.slice(0, 9).map((a) => `${a.descricao}: Anexo ${a.anexoSemFatorR}${a.anexoComFatorR ? ` (ou Anexo ${a.anexoComFatorR}, conforme o Fator R)` : ''}`),
          });
        }
        const s = simular({ valor: 10000, ano: 2033, regime: 'simples_hibrido' });
        exemplo = [
          { tipo: 'lista', secao: 'exemplo', itens: [`Venda de ${fmtMoeda(s.base, idioma)} em ${s.ano} no regime híbrido: CBS ${fmtMoeda(s.valorCBS, idioma)} (${fmtPct(s.cbsAliqEfetiva, idioma)}) + IBS ${fmtMoeda(s.valorIBS, idioma)} (${fmtPct(s.ibsAliqEfetiva, idioma)}) cobrados por fora, com crédito integral de ${fmtMoeda(s.creditoTransferidoComprador, idioma)} para o cliente que é empresa.`] },
          { tipo: 'texto', secao: 'exemplo', texto: `${s.notaRegime} ${notaReferencia()}` },
        ];
        observacoes.push('Ficar só no DAS ou optar pelo regime híbrido depende de quem são os clientes (empresas que aproveitam crédito ou consumidor final): o app informa as regras, a decisão cabe à empresa com o seu contador.');
      }
      if (p.intent === 'IMPOSTO_SELETIVO') {
        const is = dados.impostoSeletivoNcm || [];
        if (is.length) {
          const vistos = new Set();
          const amostra = is.filter((x) => x.descricao && !vistos.has(x.descricao) && vistos.add(x.descricao)).slice(0, 6);
          principais.push({
            tipo: 'lista',
            titulo: `A base oficial MIT da Receita Federal lista ${is.length} registros de NCM mapeados para o Imposto Seletivo, por exemplo:`,
            itens: amostra.map((x) => `NCM ${x.ncm} — ${limpo(x.descricao)}`),
          });
          const inicio = is.find((x) => x.inicioVigencia)?.inicioVigencia;
          if (inicio) extrasVigencia.push(`Na base da Receita Federal, o Imposto Seletivo está cadastrado a partir de ${fmtData(inicio)}.`);
          entidades.ncm = soDigitos(is[0].ncm).slice(0, 4);
          entidades.anoInicio = Number(String(inicio || '').slice(0, 4)) || null;
        }
        const f = cronograma.find((x) => x.impostoSeletivoAtivo);
        if (f && f.ano !== anoHoje && f.ano !== anoHoje + 1) extrasVigencia.push(`${f.ano}: ${f.resumo}`);
        observacoes.push('Este app não exibe alíquota de Imposto Seletivo por produto: consulte um NCM para ver se o produto está na lista e confira a alíquota na norma vigente.');
      }
      if (p.intent === 'COMITE_GESTOR') {
        const atos = (dados.novidades?.atos || []).filter((a) => /CG-?IBS|Comitê Gestor/i.test(a.orgao || ''));
        if (atos.length) {
          principais.push({
            tipo: 'lista',
            titulo: `Atos e publicações recentes do Comitê Gestor (${atos.length} coletados do site oficial):`,
            itens: atos.slice(0, 6).map((a) => `${a.titulo}${a.data ? ` (${fmtData(a.data)})` : ''}${a.resumo ? `: ${a.resumo}` : ''}`),
          });
          fontes.push({ nome: 'Comitê Gestor do IBS (cgibs.gov.br)', url: 'https://www.cgibs.gov.br/legislacoes', licenca: 'fonte oficial' });
        }
      }
      if (p.intent === 'NOTA_FISCAL_DFE') {
        if (regras.notasTecnicasDfe?.length) {
          principais.push({
            tipo: 'lista',
            titulo: 'Principais Notas Técnicas DF-e da Reforma:',
            itens: regras.notasTecnicasDfe.map((nt) => `${nt.codigo} (${nt.documento}): ${nt.tema}${nt.atoAprovacao ? ` — ${nt.atoAprovacao}` : ''}`),
          });
        }
        const nts = (dados.novidades?.atos || []).filter((a) => /NF-e/i.test(a.orgao || ''));
        if (nts.length) {
          principais.push({
            tipo: 'lista',
            titulo: `Publicações mais recentes do Portal Nacional da NF-e (${nts.length} coletadas):`,
            itens: nts.slice(0, 6).map((a) => `${a.titulo}${a.data ? ` (${fmtData(a.data)})` : ''}${a.resumo ? `: ${a.resumo}` : ''}`),
          });
          fontes.push({ nome: 'Portal Nacional da NF-e', url: 'https://www.nfe.fazenda.gov.br/portal/', licenca: 'fonte oficial' });
        }
        const tipos = dados.dfe?.tipos || [];
        if (tipos.length) {
          principais.push({
            tipo: 'lista',
            titulo: `Documentos fiscais eletrônicos previstos na base da Receita Federal (${tipos.length}):`,
            itens: tipos.slice(0, 12).map((x) => `${x.sigla} — ${String(x.descricao).trim()}`),
          });
        }
        principais.push({ tipo: 'texto', texto: `A base oficial tem ${new Set((dados.csts || []).map((x) => x.codigo)).size} códigos CST e ${new Set((dados.cClassTrib || []).map((x) => x.codigo)).size} códigos cClassTrib; todos podem ser consultados aqui pelo número.` });
        observacoes.push('Versões e prazos das Notas Técnicas mudam com frequência: confirme sempre no portal oficial do documento fiscal antes de alterar o sistema emissor.');
      }
      if (p.intent === 'IBS_CBS') {
        if (Number.isFinite(refAliq.cbsPadraoPct)) {
          principais.push({
            tipo: 'kv',
            titulo: 'Alíquotas de referência usadas pelo simulador para a vigência plena (estimativa)',
            itens: [
              { rotulo: 'CBS (federal)', valor: fmtPct(refAliq.cbsPadraoPct, idioma) },
              { rotulo: 'IBS (estados e municípios)', valor: fmtPct(refAliq.ibsPadraoPct, idioma) },
              { rotulo: 'Total (trava)', valor: fmtPct(refAliq.totalTravaPct, idioma), destaque: true },
            ],
          });
        }
        exemplo = blocoExemplo([{ rotulo: 'Compra na vigência plena', valor: 1000, ano: 2033 }, ...(anoHoje < 2033 ? [{ rotulo: `Mesma compra em ${anoHoje}`, valor: 1000, ano: anoHoje }] : [])]);
      }
      if (p.intent === 'REDUCOES') {
        const anexos = dados.anexos || [];
        if (anexos.length) {
          principais.push({
            tipo: 'lista',
            titulo: `Anexos da LC 214/2025 na base da Receita Federal (${anexos.length}):`,
            itens: anexos.map((a) => `Anexo ${a.numero} — ${a.descricao} (${a.itens.length} itens)`),
          });
        }
        exemplo = blocoExemplo([
          { rotulo: 'Com redução de 60%', valor: 1000, ano: 2033, reducaoPct: 60 },
          { rotulo: 'Com redução de 30%', valor: 1000, ano: 2033, reducaoPct: 30 },
          { rotulo: 'Sem redução (regra geral)', valor: 1000, ano: 2033 },
        ]);
        observacoes.push('A redução vale para os itens e serviços listados na lei e nos anexos, não para o setor inteiro: consulte o NCM, o NBS ou o anexo para confirmar o enquadramento.');
      }
      if (p.intent === 'SALDOS_CREDORES') {
        for (const ano of [2027, 2033]) if (fase(ano) && ano !== anoHoje && ano !== anoHoje + 1) extrasVigencia.push(`${ano}: ${fase(ano).resumo}`);
        observacoes.push('O texto oficial fala em saldos homologados: confirme com o seu contador a situação dos créditos da empresa antes de planejar a compensação.');
      }

      return montar({
        titulo: tema.titulo || t.titulo,
        blocos: [
          ...principais,
          ...blocoBaseLegal({ referencia: tema.referencia || t.referenciaLegal, ids: tema.marcos }),
          ...blocoVigencia(extrasVigencia),
          ...exemplo,
          ...observacoes.map((o) => ({ tipo: 'texto', secao: 'observacoes', texto: o })),
        ],
        fontes,
        entidades,
      });
    }
  }

  // 8a. Quem aluga imóvel próprio: é contribuinte? (LC 214/2025, art. 251)
  if (p.intent === 'ALUGUEL_IMOVEL') {
    const t = texto('oficial-imoveis-001');
    const { situacao, n, receita } = contribuinteDeAluguel(pergunta, p.valor);
    const x = TEXTO_ALUGUEL[idioma] || TEXTO_ALUGUEL['pt-BR'];
    const dados251 = [n !== null ? x.imoveis(n) : null, receita !== null ? x.ano(fmtMoeda(receita, idioma)) : null].filter(Boolean).join(x.e);
    const red = reducaoDe((dados.cClassTrib || []).find((c) => c.codigo === '200027')?.reducao).max;
    const conclusao = typeof x[situacao] === 'function' ? x[situacao](dados251) : x[situacao];
    return montar({
      titulo: 'Aluguel de imóvel: quem paga IBS e CBS',
      blocos: [
        { tipo: 'lista', secao: 'oQueE', itens: [
          conclusao,
          x.regra(fmtMoeda(LIMITE_ALUGUEL.receitaAnual, idioma)),
          x.reducao(fmtPct(red, idioma), fmtMoeda(600, idioma)),
          ...(situacao === 'inquilino' ? [] : [x.inquilino]),
        ] },
        ...blocoBaseLegal({ referencia: t?.referenciaLegal, ids: ['lc-214-2025'] }),
        ...blocoVigencia(),
        { tipo: 'texto', secao: 'observacoes', texto: 'A regra dos 3 imóveis é só da pessoa física; empresa segue o regime dela. Os valores são corrigidos pelo IPCA, e quem passa muito do limite no próprio ano já fica sujeito naquele ano. Confirme o seu caso com um contador.' },
      ],
      fontes: [fonteLc214, fonteRfb],
      entidades: { imoveis: n, receitaAnual: receita, contribuinte: situacao },
    });
  }

  // 8b. Alíquota de referência (estimativa do pacote; a definitiva depende de ato oficial)
  if (p.intent === 'ALIQUOTA_REFERENCIA' && Number.isFinite(refAliq.cbsPadraoPct)) {
    const ests = refAliq.estimativasOficiais || [];
    const atual = fase(anoHoje);
    texto('oficial-transicao-2026-2033-001'); // ancora a explicação por IA no trecho que traz a alíquota fixada, em qualquer idioma
    return montar({
      titulo: 'Alíquota de referência do IBS e da CBS',
      blocos: [
        {
          tipo: 'kv',
          itens: [
            { rotulo: `CBS 2027 (${CBS_REFERENCIA_FIXADA[2027].ato})`, valor: fmtPct(CBS_REFERENCIA_FIXADA[2027].pct, idioma), destaque: true },
            { rotulo: 'CBS (estimativa do simulador para a vigência plena)', valor: fmtPct(refAliq.cbsPadraoPct, idioma) },
            { rotulo: 'IBS (estimativa do simulador para a vigência plena)', valor: fmtPct(refAliq.ibsPadraoPct, idioma) },
            { rotulo: 'Total (trava legal)', valor: fmtPct(refAliq.totalTravaPct, idioma), destaque: true },
            ...ests.map((e) => ({ rotulo: `${e.orgao} — ${e.tributo} ${e.competencia}`, valor: fmtPct(e.valorPct, idioma) })),
          ],
        },
        ...(refAliq.nota ? [{ tipo: 'texto', texto: refAliq.nota }] : []),
        ...blocoBaseLegal({ ids: ['ec-132-2023', 'lc-214-2025'] }),
        ...blocoVigencia(atual && atual.cbsTestePct != null ? [`Em ${anoHoje} não se aplica a alíquota de referência: vale a alíquota-teste de ${fmtPct(atual.cbsTestePct, idioma)} de CBS e ${fmtPct(atual.ibsTestePct, idioma)} de IBS.`] : []),
        ...blocoExemplo([{ rotulo: 'Operação na vigência plena', valor: 1000, ano: 2033 }, ...(anoHoje < 2033 ? [{ rotulo: `Mesma operação em ${anoHoje}`, valor: 1000, ano: anoHoje }] : [])]),
      ],
      fontes: [fonteLc214, ...fontesMarcos(['ec-132-2023']), ...ests.filter((e) => e.url).map((e) => ({ nome: e.orgao, url: e.url, licenca: 'fonte oficial' }))],
    });
  }

  // 8c. Marcos legais (leis, decretos e atos que formam a reforma)
  if (p.intent === 'MARCOS_LEGAIS' && marcos.length) {
    const numeros = (p.textoOriginal.match(/\d[\d.]*/g) || []).map(soDigitos).filter((x) => x.length >= 2 && !/^20\d\d$/.test(x));
    const pedidos = marcos.filter((m) => numeros.some((n) => (m.titulo.match(/\d[\d.]*/g) || []).map(soDigitos).includes(n)));
    const linha = (m) => `${m.titulo} (${fmtData(m.data)}): ${m.resumo}`;
    const outros = marcos.filter((m) => !pedidos.includes(m));
    const normas = dados.novidades?.normasPrincipais || [];
    return montar({
      titulo: pedidos.length === 1 ? pedidos[0].titulo : 'Marcos legais da Reforma Tributária do Consumo',
      blocos: [
        { tipo: 'lista', titulo: pedidos.length ? 'Norma consultada:' : `Normas vigentes no pacote oficial (${marcos.length}):`, itens: (pedidos.length ? pedidos : marcos).map(linha) },
        ...(pedidos.length && outros.length ? [{ tipo: 'lista', secao: 'baseLegal', itens: outros.map(linha) }] : []),
        ...(normas.length ? [{ tipo: 'lista', secao: 'oQueE', itens: normas.map((n) => `${n.titulo} — ementa oficial: ${n.ementa}`) }] : []),
        ...blocoVigencia(),
        { tipo: 'texto', secao: 'observacoes', texto: 'Os textos integrais estão nos links das fontes oficiais abaixo; o app resume, não substitui a leitura da norma.' },
      ],
      fontes: [...(pedidos.length ? pedidos : marcos).map(fonteMarco), ...(pedidos.length ? outros.map(fonteMarco) : []), fonteSenado],
    });
  }

  // 9. Busca livre: produto ou serviço pelo nome (NCM, Imposto Seletivo, NBS) e textos oficiais.
  // Fica de fora a pergunta sobre ilícito fiscal (pena, conceito, como identificar, como denunciar): é de conceito, nunca
  // de produto ("pena" casava com "farinha de pena" da NCM). E a busca só responde se o melhor registro cobrir pelo
  // menos metade dos termos de produto da pergunta (coberturaDeProduto).
  const termos = tokens(p.textoOriginal).filter((w) => !SEM_TEMA.has(w));
  const palavraBate = (alvo, w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(alvo);
  const termosProduto = temaIlicitoFiscal(p.textoOriginal) ? [] : termosDeProduto(p.textoOriginal);
  const pontuar = (desc) => termosProduto.filter((w) => termoCasaDescricao(desc, w)).length;
  // Além da descrição da NCM, a busca lê o grupo e o texto do item na lei, sem o que eles excluem ("Peixes frescos, exceto filés").
  // Empate: primeiro o item que a lei ou a NCM chama pelo termo, depois o que casa na própria descrição.
  // "óleo de soja" é o óleo (posição 1507), antes do bagaço "da extração do óleo de soja" (2304)
  const pontuados = (lista) => (termosProduto.length ? (lista || []).map((b) => {
    const t = textosDeBusca(dados.anexos, b);
    const abre = t.inicios.some((x) => termoCasaDescricao(x, termosProduto[0])) ? 1 : 0;
    return { b, pts: pontuar(t.tudo), abre, nome: pontuar(t.nome), propria: pontuar(t.propria) };
  }).filter((x) => x.pts > 0) : []);
  const ncmPts = pontuados(dados.ncmBeneficios);
  const isPts = pontuados(dados.impostoSeletivoNcm);
  const cobre = coberturaDeProduto(Math.max(0, ...ncmPts.map((x) => x.pts), ...isPts.map((x) => x.pts)), termosProduto.length);
  const ncmMatch = cobre
    ? ncmPts.sort((a, b) => b.pts - a.pts || b.abre - a.abre || b.nome - a.nome || b.propria - a.propria || soDigitos(a.b.ncm).length - soDigitos(b.b.ncm).length).map((x) => x.b)
    : [];
  const isMatch = cobre ? isPts.map((x) => x.b) : [];
  const pedeServico = /\b(?:servicos?|servicios?|services?|dienstleistung\w*)\b/.test(normalizar(pergunta));
  const posicao = (d) => { const i = d.indexOf(termosProduto[0]); return i < 0 ? 999 : i; }; // "Serviços de engenharia" antes de "construção de obras de engenharia"
  const nbsMatch = termosProduto.length && (pedeServico || !ncmMatch.length) ? (dados.nbsServicos || []).filter((x) => pontuar(normalizar(x.descricao)) === termosProduto.length)
    .map((x) => ({ x, d: normalizar(x.descricao) })).sort((a, b) => posicao(a.d) - posicao(b.d) || soDigitos(a.x.nbs).length - soDigitos(b.x.nbs).length).map((y) => y.x).slice(0, 6) : [];
  // "Hotel paga imposto?" acha na NBS a hospedagem de trabalhadores: o regime que a pergunta nomeia mostra os serviços dele
  const regimeDito = nbsMatch.length ? regimeDaPergunta(pergunta) : null;
  const doRegime = regimeDito ? (dados.nbsServicos || []).filter((x) => regimeDoNbs(x.nbs) === regimeDito).slice(0, 6) : [];
  if (doRegime.length) nbsMatch.splice(0, nbsMatch.length, ...doRegime);
  if (nbsMatch.length) ncmMatch.length = 0;

  if (ncmMatch.length || isMatch.length || nbsMatch.length) {
    const vistos = new Set();
    const unicos = ncmMatch.filter((b) => !vistos.has(`${b.ncm}|${b.cClassTrib}`) && vistos.add(`${b.ncm}|${b.cClassTrib}`)).slice(0, 6);
    const blocos = [];
    let entidades = {};
    if (unicos.length) {
      blocos.push({ tipo: 'lista', titulo: `Itens correspondentes na base oficial MIT da Receita Federal (${ncmMatch.length} registro(s)):`, itens: unicos.map(linhaBeneficio) });
    }
    if (isMatch.length) {
      blocos.push({ tipo: 'aviso', texto: `Imposto Seletivo (IS): ${isMatch.length} registro(s) com esse nome na lista da Receita Federal — ex.: NCM ${isMatch[0].ncm} (${nomeNcm(isMatch[0])}).` });
    }
    if (nbsMatch.length) {
      blocos.push({ tipo: 'lista', titulo: 'Serviços correspondentes na NBS:', itens: nbsMatch.map((n) => `NBS ${n.nbs} — ${n.descricao}`) });
    }
    if (unicos.length) {
      const ctx = contextoBeneficio(unicos[0]);
      blocos.push(...ctx.blocos);
      entidades = { ncm: soDigitos(unicos[0].ncm), cClassTrib: unicos[0].cClassTrib, cst: unicos[0].cst, anexo: unicos[0].anexo || null, reducao: ctx.red, temIS: isMatch.length > 0 };
    } else if (nbsMatch.length && !isMatch.length) {
      const t = tratamentoDoServico(nbsMatch, dados.cClassTrib, dados.nbsServicos), ctx = contextoServico(t, nbsMatch[0].nbs);
      blocos.push(...ctx.blocos);
      entidades = { ncm: null, cClassTrib: ctx.cClassTrib, cst: null, anexo: null, reducao: ctx.red, temIS: false };
    } else {
      blocos.push(...blocoBaseLegal({ ids: ['lc-214-2025'] }), ...blocoVigencia(), ...blocoExemplo([{ rotulo: 'IBS e CBS na regra geral', valor: 1000, ano: 2033 }]));
      entidades = { ncm: isMatch[0] ? soDigitos(isMatch[0].ncm) : null, cClassTrib: null, cst: null, anexo: null, reducao: 0, temIS: isMatch.length > 0 };
    }
    blocos.push({ tipo: 'texto', secao: 'observacoes', texto: 'A busca é feita pelo nome na descrição oficial da NCM/NBS; o enquadramento correto depende do código completo do produto ou serviço.' });
    return montar({
      intent: 'BUSCA_PRODUTO',
      titulo: `Resultados oficiais para "${p.textoOriginal}"`,
      blocos,
      fontes: [fonteRfb, fonteLc214],
      entidades,
    });
  }

  const textosMatch = (dados.textos || []).map((t) => {
    const alvo = normalizar(`${t.titulo} ${(t.palavrasChave || []).join(' ')} ${t.textoPt}`);
    let pts = 0;
    for (const w of termos) {
      if (palavraBate(normalizar(t.titulo), w) || (t.palavrasChave || []).some((k) => palavraBate(normalizar(k), w))) pts += 4;
      else if (palavraBate(alvo, w)) pts += 1;
    }
    return { t, pts };
  }).filter((x) => x.pts >= 4).sort((a, b) => b.pts - a.pts);

  if (textosMatch.length) {
    const escolhidos = textosMatch.slice(0, 2).map((x) => x.t);
    escolhidos.forEach((t) => trechoIds.push(t.id));
    return montar({
      intent: 'CONCEITO',
      titulo: escolhidos[0].titulo,
      blocos: [
        ...escolhidos.map((t) => ({ tipo: 'texto', texto: `${t.titulo} (${t.referenciaLegal}): ${t.textoPt}` })),
        ...blocoBaseLegal({ referencia: escolhidos[0].referenciaLegal, ids: ['lc-214-2025'] }),
        ...blocoVigencia(),
      ],
      fontes: [fonteLc214, fonteRfb],
    });
  }

  return montar({
    intent: 'DESCONHECIDA',
    resolvida: false,
    titulo: p.textoOriginal,
    blocos: [{ tipo: 'texto', texto: cat.semResultado }],
    fontes: [fonteLc214, fonteRfb],
  });
}
