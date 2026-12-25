// Conferência determinística do idioma da resposta da IA (pt-BR, en, es, de, fr), por palavras funcionais.
// Usada pelo verificador (fidelidade.js): resposta escrita em idioma diferente do pedido é rejeitada (`idioma_errado`).
//
// Compara o idioma pedido com cada um dos outros quatro, par a par. Num par, só conta a palavra funcional que existe
// num idioma e não no outro: "que", "para", "se" não distinguem português de espanhol, mas distinguem os dois do alemão.
//
// É conservadora de propósito — na dúvida, ACEITA:
//  - nomes oficiais em português dentro de uma resposta em outro idioma não são prova: sai o que está entre colchetes,
//    parênteses e aspas; não conta a palavra de ligação entre duas maiúsculas ("Bens e Serviços", "IBS y CBS", "Waren
//    und Dienstleistungen"), a palavra colada a um número ("de 16 de janeiro de 2025", "art. 9º da LC") nem as
//    preposições de nome próprio (NEUTRAS: "Lei Complementar ... de ...", "alíquota de referência");
//  - siglas, numerais romanos, códigos, números, endereços e letras soltas ("a)", "e.g.") não são de idioma nenhum;
//  - palavra do outro idioma que também é palavra comum do idioma pedido não conta (HOMOGRAFAS: en "sin tax",
//    fr "au sein de", "bonne foi", "dans le but de", pt "se for", "in natura", de "Mais", es "apenas");
//  - só rejeita com prova forte: pelo menos MIN_PONTOS palavras exclusivas do OUTRO idioma, no máximo MAX_PEDIDO do
//    idioma pedido, RAZAO vezes mais de um que do outro e pelo menos DENSIDADE das palavras da resposta. Resposta
//    curta, ou feita quase só de códigos e nomes de leis, nunca chega a isso.
// Idioma fora dos cinco (ou não informado) não é conferido.

const lista = (s) => new Set(s.split(/\s+/).filter(Boolean));

const PALAVRAS = {
  'pt-BR': lista(`os as em no na nos nas com por para que se não nao é são sao um uma uns umas ao aos à às pelo pela pelos
    pelas como mais mas ou também tambem já até seu sua seus suas isso isto esse essa esses essas este esta estes estas
    aquele aquela tem têm há pode podem deve devem quando qual quais muito muita apenas ainda então sem sob sobre entre
    após num numa nem só ele ela eles elas dessa desse desta deste disso nessa nesse nesta neste você vocês ser será
    serão está estão foi foram outro outra outros outras mesmo mesma pois assim aqui depois onde cada desde contra
    durante conforme segundo porque sim me te lhe nós eu meu minha todo toda todos todas`),
  en: lista(`the of and is are to in on at with that this which from by be it as or not was were has have had been its
    their they these those there when what how who can may must should would will if than then only into under between
    during after before about each any does do you your we our us such more most other both while where because
    through until an also all no so but for he she his her them am me`),
  es: lista(`y el la los las lo un una unos unas en con por para que se no es son al su sus más pero también tambien
    está están estan hay muy qué cuando según segun puede pueden fue ha han hasta donde ese esa eso este esta esto estos
    estas esos ellos ella él usted tiene tienen debe deben será serán otro otros otra otras así asi aún entonces
    mientras cómo cual cuál cuáles después además ademas como sobre entre desde cada sin ya ni si sí porque durante
    contra conforme todo toda todos todas le les me te nos os yo mi tu ser`),
  de: lista(`der die und ist sind nicht mit von zu zur zum für fuer auf bei aus nach eine einer einem einen eines ein wird
    werden wurde kann können koennen muss müssen muessen oder auch sich als wenn dass durch über ueber unter zwischen ab
    sie er wir ihre diese dieser dieses nur noch aber wie im vom beim hat haben keine kein jedoch sowie gilt gelten
    beträgt dem den vor ohne gegen während seit in an es was um also am man war will ich so bis ja uns`),
  fr: lista(`le la les un une et est sont dans pour par sur avec au aux ce cette ces qui que ne pas il elle ils elles nous
    vous sa son ses leur leurs être été ont peut peuvent doit doivent sera seront comme depuis ainsi donc aussi cela où
    dont selon chaque lorsque afin très tous toutes en ou mais on plus se si à y je mon ma mes nos notre votre entre
    sans car ni tu me te`),
};

// Preposições que vivem dentro de nomes próprios e termos oficiais: nunca são prova de idioma.
const NEUTRAS = lista('de do da dos das del du des');

// Palavras funcionais de outro idioma que também são palavras comuns (não funcionais) deste: não provam nada contra ele.
const HOMOGRAFAS = {
  'pt-BR': lista('for par dem si so ja in tu sera plus son'),
  en: lista('sin man die hat den par pour son mas um y war car ma plus sans com num ha dont sob'),
  es: lista('den sur par mas has he as une mes in pode segundo aqui apenas plus sera can bis'),
  de: lista('not mais elle na plus all most her au ne je tu qual los las'),
  fr: lista('sein foi mas onde or as are if an us but do os eu sua conforme pois las con su sus ha mi es sobre bis'),
};

export const IDIOMAS_CONFERIDOS = Object.keys(PALAVRAS);

const MIN_PONTOS = 5; // palavras exclusivas do outro idioma
const MAX_PEDIDO = 2; // com mais do que isto no idioma pedido, a resposta é dele (ou mista): aceita
const RAZAO = 4; // vezes as do idioma pedido
const DENSIDADE = 0.06; // parte das palavras da resposta
// Resposta curta (duas frases) não chega a 5 palavras de prova: bastam 3, se não houver nenhuma do idioma pedido e forem boa parte do texto
const MIN_PONTOS_CURTA = 3;
const DENSIDADE_CURTA = 0.12;

const RE_URL = /\bhttps?:\/\/\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:gov|com|org|net|br|leg|jus)\b(?:\.[a-z]{2})?\S*/gi;
const RE_ENTRE = [
  /\[[^\]]*\]/g, // citações [id]
  /\([^()]{0,300}\)/g, // termo original entre parênteses
  /"[^"\n]{0,300}"/g, /“[^”\n]{0,300}”/g, /«[^»\n]{0,300}»/g, /„[^“”\n]{0,300}[“”]/g, /‘[^’\n]{0,300}’/g,
  /(?<![\p{L}\p{N}])'[^'\n]{1,300}'(?![\p{L}\p{N}])/gu, // aspas simples (não o apóstrofo de l'impôt / don't)
];
const RE_ABREV = /(?<![\p{L}])\p{L}\.(?:\s?\p{L}\.)+/gu; // e.g., i.e., z.B., d.h., u.a.
const RE_ELISAO_FR = /(?<![\p{L}])(?:l|d|qu|n|c|j|jusqu|lorsqu|puisqu)['’](?=\p{L})/giu;
const RE_PALAVRA = /(?<![\p{L}\p{N}])\p{L}+(?:-\p{L}+)*(?![\p{L}\p{N}])/gu; // "1er", "2e", "1º" não são palavras
const RE_NUM_ANTES = /[\p{N}%º°ª]\s*$/u;
const RE_NUM_DEPOIS = /^\s*\p{N}/u;
const ehMaiuscula = (w) => w[0] !== w[0].toLowerCase();
const ehSigla = (w) => w === w.toUpperCase() && w !== w.toLowerCase(); // IBS, CBS, NCM, XV, I

/** Palavras da resposta que servem de prova: `livre` = fora de nome próprio e longe de número. */
function palavrasDe(texto) {
  let s = String(texto || '').replace(RE_URL, ' ');
  for (const rx of RE_ENTRE) s = s.replace(rx, ' ');
  s = s.replace(RE_ABREV, ' ');
  const elisoesFr = (s.match(RE_ELISAO_FR) || []).length;
  const achados = [...s.matchAll(RE_PALAVRA)];
  const out = [];
  for (let i = 0; i < achados.length; i++) {
    const w = achados[i][0];
    if (ehSigla(w)) continue;
    const ini = achados[i].index;
    const entreMaiusculas = !ehMaiuscula(w) && i > 0 && i < achados.length - 1
      && ehMaiuscula(achados[i - 1][0]) && ehMaiuscula(achados[i + 1][0]);
    const coladaANumero = RE_NUM_ANTES.test(s.slice(Math.max(0, ini - 4), ini)) || RE_NUM_DEPOIS.test(s.slice(ini + w.length, ini + w.length + 4));
    out.push({ w: w.toLowerCase(), livre: !entreMaiusculas && !coladaANumero });
  }
  return { palavras: out, elisoesFr };
}

/** Prova de `outro` contra `pedido` (a) e de `pedido` contra `outro` (b), só com palavras exclusivas de cada um no par. */
function compararPar(dados, pedido, outro) {
  let a = outro === 'fr' ? dados.elisoesFr : 0;
  let b = pedido === 'fr' ? dados.elisoesFr : 0;
  for (const { w, livre } of dados.palavras) {
    if (/^[a-xz]$/.test(w)) continue; // "a)", "e", "o", "y" de enumeração: letra solta não é prova
    if (NEUTRAS.has(w)) continue;
    const noOutro = PALAVRAS[outro].has(w);
    const noPedido = PALAVRAS[pedido].has(w);
    if (noOutro && !noPedido && !HOMOGRAFAS[pedido].has(w) && livre) a++;
    else if (noPedido && !noOutro && !HOMOGRAFAS[outro].has(w)) b++;
  }
  return { a, b };
}

/**
 * A resposta está claramente em outro idioma que não o pedido?
 * Devolve { ok: true } (aceita, inclusive na dúvida) ou { ok: false, detectado, pontos: { outro, pedido, palavras } }.
 */
export function conferirIdioma(texto, pedido) {
  if (!IDIOMAS_CONFERIDOS.includes(pedido)) return { ok: true };
  const dados = palavrasDe(texto);
  const total = dados.palavras.length;
  let pior = null;
  for (const outro of IDIOMAS_CONFERIDOS) {
    if (outro === pedido) continue;
    const { a, b } = compararPar(dados, pedido, outro);
    const errado = (a >= MIN_PONTOS && b <= MAX_PEDIDO && a >= RAZAO * b && a >= DENSIDADE * total)
      || (a >= MIN_PONTOS_CURTA && b === 0 && a >= DENSIDADE_CURTA * total);
    if (errado && (!pior || a > pior.pontos.outro)) pior = { detectado: outro, pontos: { outro: a, pedido: b, palavras: total } };
  }
  return pior ? { ok: false, ...pior } : { ok: true };
}

/** Diagnóstico (testes e medição): a prova de cada idioma contra o pedido. */
export function pontuarIdiomas(texto, pedido) {
  const dados = palavrasDe(texto);
  const pares = {};
  for (const outro of IDIOMAS_CONFERIDOS) if (outro !== pedido && IDIOMAS_CONFERIDOS.includes(pedido)) pares[outro] = compararPar(dados, pedido, outro);
  return { palavras: dados.palavras.length, pares };
}
