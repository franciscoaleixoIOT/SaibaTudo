// Erros de sentido que não têm número inventado: o verificador via os números no trecho e deixava passar.
//
// Medido em 25/12/2026, na leitura das respostas da v3 e da v5: "en 2029 se extinguen PIS y Cofins" (é 2027), "No. En 2031, el ISS solo será del 70%"
// (a resposta é sim), "redução de 30% para médicos" (é 60%), "15,33 % IBS und 0,17 % CBS" (é o contrário).
// Cada regra é estreita de propósito: compara com um fato fixo da lei e, na dúvida, deixa passar.
const L = '(?<!\\p{L})', F = '(?!\\p{L})'; // limites de palavra que valem para letra acentuada
const FIM = '(?:exti(?:nt|ngu|nç)\\p{L}*|exti[nñ]c\\p{L}*|acaba\\p{L}*|deixa\\p{L}*\\s+de\\s+existir|dejan?\\s+de\\s+existir|desaparec\\p{L}*|elimina\\p{L}*|suprim\\p{L}*|abolish\\p{L}*|disappear\\p{L}*|cease\\p{L}*\\s+to\\s+exist|abgeschafft|entfallen|entfällt|wegfallen|supprim\\p{L}*|disparai\\p{L}*|prennent\\s+fin|prend\\s+fin|(?:is|are|be)\\s+replaced)';
const RE_FIM = new RegExp(L + FIM, 'iu');
const RE_NEGA_FIM = new RegExp(`${L}(?:n[ãa]o|no|not|nicht|ne|n['’]|j[áa]|already|ya|bereits|d[ée]j[àa]|ainda|still|noch|todav[íi]a|encore|until|até|hasta|bis|jusqu\\p{L}*)${F}`, 'iu');
const ANO = /(?<!\d)20(?:2[6-9]|3[0-3])(?!\d)/g;
const RE_BASE_2028 = /31\s*(?:\/12\/|\.?\s*(?:de\s+)?(?:dezembro|diciembre|dezember|décembre)\s+(?:de\s+)?)2028|december\s+31,?\s*2028/giu;

/** "PIS e Cofins" acabam em 2027; ICMS e ISS, em 2033. Só opina no pedaço de frase com um tributo, um verbo de fim e um ano. */
function fimNoAnoErrado(texto) {
  for (const frase of texto.replace(RE_BASE_2028, ' ').split(/(?<=[.!?;])\s+|\n+/)) {
    if (!RE_FIM.test(frase) || RE_NEGA_FIM.test(frase)) continue;
    const anos = [...frase.matchAll(ANO)];
    const contrib = /(?<!\p{L})(?:PIS|Cofins)(?!\p{L})/iu, velhos = /(?<!\p{L})(?:ICMS|ISS)(?!\p{L})/u;
    if (anos.length === 1) {
      const ano = Number(anos[0][0]);
      if (contrib.test(frase) && !velhos.test(frase) && ano !== 2027) return frase;
      if (velhos.test(frase) && !contrib.test(frase) && !/%/.test(frase) && ano !== 2033) return frase;
    } else { // "em 2029 se extinguem PIS e Cofins, e em 2033 ICMS e ISS": cada ano com o que vem depois dele, até o ano seguinte
      for (const [k, m] of anos.entries()) {
        const pedaco = frase.slice(m.index, anos[k + 1]?.index ?? frase.length);
        if (!/^20\d\d\s*[:)]/.test(pedaco) && RE_FIM.test(pedaco) && !/%/.test(pedaco) && /^.{4,45}(?<!\p{L})PIS(?!\p{L})/u.test(pedaco) && !velhos.test(pedaco) && Number(m[0]) !== 2027) return frase;
      }
    }
  }
  return null;
}

const RE_EXISTE = /(?:(?:continua|segu|sigu|vai|v[ãa]o|ainda|todav[íi]a|a[úu]n)\p{L}*[^?]{0,25}?(?:exist|cobrad|cobran|valend|vigente)|exist\p{L}*\s+(?:em|en|in)|still\s+(?:be\s+)?(?:exist|around|charged|there|apply|in\s+force)|gibt\s+es[^?]{0,30}noch|noch\s+(?:erhoben|geben)|existera|encore\s+(?:en|perçu|exist))/iu;
const SIM = /^\W*(?:sim|yes|s[íi]|ja|oui)(?!\p{L})/iu, NAO = /^\W*(?:n[ãa]o|no|nein|non)(?!\p{L})/iu;

/** "O ISS ainda existe em 2031?": até 2032 é sim, de 2033 em diante é não. */
function simNaoTrocado(pergunta, texto) {
  const p = String(pergunta || '');
  const anos = [...p.matchAll(/(?<!\d)20[2-4]\d(?!\d)/g)].map((m) => Number(m[0]));
  if (anos.length !== 1 || !/(?<!\p{L})(?:ICMS|ISS)(?!\p{L})/u.test(p) || !RE_EXISTE.test(p) || !p.includes('?')) return null;
  if (anos[0] <= 2032 ? NAO.test(texto) : SIM.test(texto)) return texto.slice(0, 100);
  return null;
}

const RE_SAUDE = /(?<!\p{L})(?:m[ée]dic[oa]s?|consultas?\s+m[ée]dicas?|dentist\p{L}*|psic[óo]log\p{L}*|(?:servi[çc]os?|servicios?)\s+de\s+(?:sa[úu]de|salud)|doctors?|physicians?|medical\s+(?:services?|consultations?|care)|health(?:care)?\s+services?|[äa]rzt\p{L}*|gesundheits\p{L}*|m[ée]decins?|consultations?\s+m[ée]dicales?|services?\s+de\s+sant[ée])(?!\p{L})/iu;
const RE_VETERINARIO = /m[ée]dic[oa]s?\s+veterin\p{L}*|veterin\p{L}*\s+(?:doctors?|physicians?)|tier[äa]rzt\p{L}*|m[ée]decins?\s+v[ée]t[ée]rinaires?/giu;
// "30% (...). O trecho cita advogados, médicos, engenheiros...": a lista das profissões do art. 127 com médico no meio
const RE_LISTA_30 = /(?:advogad|engenheir|contador|arquitet|economist|lawyer|engineer|accountant|architect|abogad|ingenier|anw[äa]lt|ingenieur|architekt|avocat|ing[ée]nieur|comptable)\p{L}*,\s*(?:(?:os|the|los|las|les|die)\s+)?(?:m[ée]dic[oa]s|doctors|[äa]rzte|m[ée]decins)(?!\p{L})\s*(?:,|\s(?:e|y|and|und|et)\s)/iu;
/** Serviço de saúde tem 60% (art. 130); os 30% são das profissões do art. 127, que não incluem médico. */
function saudeCom30(texto) {
  const semVeterinario = texto.replace(RE_VETERINARIO, ' ');
  if (/(?<![\d.,])30\s*%/.test(texto) && RE_LISTA_30.test(semVeterinario)) return semVeterinario.match(RE_LISTA_30)[0];
  for (const f of semVeterinario.split(/(?<=[.!?;])\s+|\n+/)) {
    if (RE_SAUDE.test(f) && /(?<![\d.,])30\s*(?:%|por\s+ciento|percent|prozent|pour\s+cent)/iu.test(f) && !/60\s*%/.test(f) && !RE_NEGA_FIM.test(f)) return f;
  }
  return null;
}

// 1ª faixa do comércio dentro do DAS em 2027 e 2028: CBS 15,33% e IBS 0,17% (LC 214/2025, Anexo XVIII)
const RE_DAS_TROCADO = /15[.,]33\s*%\**\s*(?:\(?\s*(?:de|do|of|der|die|da|du|d['’]|for|para|für)?\s*)?\**IBS|IBS\**\s*(?:é|is|es|ist|est|beträgt|:|de|of|(?:é|is|es|est)\s+(?:de|of))?\s*\**15[.,]33\s*%|0[.,]17\s*%\**\s*(?:\(?\s*(?:de|do|of|der|die|da|du|for|para|für)?\s*)?\**CBS|CBS\**\s*(?:é|is|es|ist|est|beträgt|:|(?:é|is|es|est)\s+(?:de|of))?\s*\**0[.,]17\s*%/iu;

// "O IBS fica em 10% até 2032": ele sobe todo ano
const RE_IBS_PARADO = /(?:permanec\p{L}*|continua|mant[ée]m-se|fica|stays?|remains?|se\s+mantiene|permanece|bleibt|reste)\s+[^.;%]{0,45}?(?:at[ée]|until|hasta|bis|jusqu['’]?(?:en|à|au)?)\s+(?:\p{L}+\s+){0,2}20(?:30|31|32|33)/iu;
function ibsParado(texto) {
  let doIbs = false;
  for (const f of texto.split(/(?<=[.!?;])\s+|\n+/)) {
    const cita = /(?<!\p{L})IBS(?!\p{L})/u.test(f), outros = /(?<!\p{L})(?:ICMS|ISS|CBS)(?!\p{L})/u.test(f);
    if ((cita || doIbs) && !outros && RE_IBS_PARADO.test(f) && /2029/.test(f)) return f;
    doIbs = cita && !outros;
  }
  return null;
}

// Profissões do art. 127 (30%). Veterinário sai antes, com RE_VETERINARIO: também é 30%, mas o nome traz "médico".
const RE_PROFISSAO_30 = /(?<!\p{L})(?:advogad|engenheir|contador|arquitet|economist|administrador|lawyer|engineer|accountant|architect|abogad|ingenier|contable|anw[äa]lt|ingenieur|architekt|steuerberater|avocat|ing[ée]nieur|comptable)\p{L}*/iu;
const RE_MESMA = /(?<!\p{L})(?:mesm[oa]s?|igual|iguais|same|equal|mism[oa]s?|iguales|gleich\p{L}*|dieselben?|m[êe]mes?)(?!\p{L})/iu;
const RE_REDUCAO = /(?<!\p{L})(?:redu\p{L}*|descont\p{L}*|descuento\p{L}*|discount\p{L}*|cut|erm[äa][ßs]\p{L}*|nachlass|r[ée]duction\p{L}*|remise)(?!\p{L})/iu;
const pcts = (t) => new Set([...t.matchAll(/(?<![\d.,])(\d+(?:[.,]\d+)?)\s*%/g)].map((m) => m[1].replace(',', '.')));

/** "Arquiteto tem redução de 60%?" → "Sim. ... redução de 30%": o sim contradiz o que vem depois. E saúde (60%) não tem a mesma redução das profissões (30%). */
function simNaReducaoErrada(pergunta, texto) {
  if (!SIM.test(texto) || !pergunta.includes('?') || !RE_REDUCAO.test(pergunta)) return null;
  const p = pergunta.replace(RE_VETERINARIO, ' ');
  if (RE_MESMA.test(p) && RE_SAUDE.test(p) && RE_PROFISSAO_30.test(p)) return texto.slice(0, 100);
  const pedido = [...pcts(p)];
  if (pedido.length !== 1 || !['30', '60'].includes(pedido[0])) return null;
  const frase = texto.replace(SIM, '').replace(/^[\s.,:;!–—-]+/, '').split(/(?<=[.!?])\s+|\n+/)[0];
  const dito = pcts(frase);
  return dito.has(pedido[0] === '60' ? '30' : '60') && !dito.has(pedido[0]) ? texto.slice(0, 100) : null;
}

// Recolher IBS e CBS por fora do DAS é escolha da empresa do Simples (LC 214/2025, art. 41). Acima do sublimite a regra é outra: aí não opina.
const RE_OBRIGA = /(?<!\p{L})(?:obrigad[oa]s?|obrigat[óo]ri[oa]|precisa|tem\s+(?:que|de)|must|ha(?:s|ve)\s+to|required|obliged|mandatory|obligad[oa]s?|obligatorio|debe|tiene\s+que|muss|m[üu]ssen|verpflichtet|oblig[ée]e?s?|obligatoire|doit)(?!\p{L})/iu;
const RE_POR_FORA = /por\s+fora|fora\s+do\s+(?:DAS|Simples)|regime\s+regular|outside|separately|regular\s+regime|por\s+fuera|fuera\s+del|por\s+separado|r[ée]gimen\s+regular|außerhalb|separat|getrennt|regelbesteuerung|hors\s+du|s[ée]par[ée]ment|r[ée]gime\s+(?:r[ée]gulier|normal)/iu;
const RE_LIMITE_SIMPLES = /sub-?l[íi]mit|limit|l[íi]mite|acima|above|encima|über|au-del[àa]|plafond|R\$|\d[.,]\d\s*mi/iu;
function simplesObrigado(pergunta, texto) {
  if (!SIM.test(texto) || !/(?<!\p{L})simples(?!\p{L})/iu.test(pergunta) || !RE_OBRIGA.test(pergunta) || !RE_POR_FORA.test(pergunta)) return null;
  return RE_LIMITE_SIMPLES.test(pergunta) || /sub-?l[íi]mit/iu.test(texto) ? null : texto.slice(0, 100);
}

// O IBS é cobrado a 0,1% em 2027 e 2028 e sobe a partir de 2029: "já é cobrado em 2028?" é sim; "já é cobrado por inteiro?" é outra pergunta.
const RE_JA_COBRADO = /(?<!\p{L})(?:j[áa]|already|ya|schon|bereits|d[ée]j[àa])(?!\p{L})[^?]{0,30}(?:cobra|charged|collected|erhoben|per[çc]u|pag|paid|gezahlt|pay[ée])|(?:charged|collected)\s+(?:already|yet)/iu;
const RE_INTEIRO = /chei[oa]|inteir[oa]|integral|total|plen[oa]|complet|full|whole|enter[oa]|voll|ganz|plein|enti[èe]r|s[óo]\s+o\s+IBS|only|\d\s*%/iu;
function ibsJaCobrado(pergunta, texto) {
  const anos = [...pergunta.matchAll(/(?<!\d)20[2-4]\d(?!\d)/g)].map((m) => Number(m[0]));
  if (!NAO.test(texto) || anos.length !== 1 || anos[0] < 2027 || !pergunta.includes('?')) return null;
  return /(?<!\p{L})IBS(?!\p{L})/u.test(pergunta) && !/(?<!\p{L})(?:ICMS|ISS|CBS|MEI)(?!\p{L})/u.test(pergunta) && RE_JA_COBRADO.test(pergunta) && !RE_INTEIRO.test(pergunta) ? texto.slice(0, 100) : null;
}

const RE_SEM_VIGOR = /not\s+yet\s+in\s+(?:force|effect)|ainda\s+n[ãa]o\s+(?:est[áa]|entr\p{L}+)\s+em\s+vigor|(?:todav[íi]a|a[úu]n)\s+no\s+(?:est[áa]|entr\p{L}+)\s+en\s+vigor|noch\s+nicht\s+in\s+kraft|pas\s+encore\s+en\s+vigueur/iu;
const RE_ABAIXO_DE_10 = /(?:below|under|abaixo\s+de|por\s+debajo\s+del?|unter|(?:en\s+)?dessous\s+de)\s+(?:os\s+|los\s+|the\s+)?10\s*%[^.;]{0,30}20(?:30|31|32|33)/iu;
/** "The CBS is not yet in force in 2027" (vale desde 2027, e o IBS a 0,1%); "stays below 10% until 2032" (é 10% em 2029 e sobe todo ano). */
function vigenciaNegada(texto) {
  let doIbs = false;
  for (const f of texto.split(/(?<=[.!?;])\s+|\n+/)) {
    const cita = /(?<!\p{L})IBS(?!\p{L})/u.test(f), outros = /(?<!\p{L})(?:ICMS|ISS|PIS|Cofins)(?!\p{L})/u.test(f);
    if (!outros && /(?<!\p{L})(?:IBS|CBS)(?!\p{L})/u.test(f) && RE_SEM_VIGOR.test(f) && /20(?:2[7-9]|3[0-3])/.test(f) && !/2026/.test(f)) return f;
    if ((cita || doIbs) && !outros && RE_ABAIXO_DE_10.test(f)) return f;
    doIbs = cita && !outros;
  }
  return null;
}

// "Remédio do Farmácia Popular vai pagar imposto?" → "Sim. ... têm alíquota zero": quem lê só o começo entende o contrário.
const RE_PAGA = /(?<!\p{L})(?:pag(?:a|am|ar|ará|arão|an|ará|arán)|tributad[oa]s?|gravad[oa]s?|pay|pays|taxed|zahl(?:t|en)|besteuert|pai(?:e|ent)|pay(?:er|era|eront)|tax[ée]e?s?|impos[ée]e?s?)(?!\p{L})/iu;
const RE_PEDE_BENEFICIO = /(?<!\p{L})(?:menos|less|lower|weniger|moins|zero|cero|null|isent\p{L}*|exent\p{L}*|exempt\p{L}*|exon[ée]r\p{L}*|livre|libre|free|befreit|deix\p{L}*|dej\p{L}*|stop|sem|sin|without|ohne|sans|n[ãa]o|not|nicht|pas)(?!\p{L})/iu;
const RE_ZERO = /al[íi]quotas?\s+(?:[ée]\s+|de\s+)?zero|zero[-\s]rate|(?:rate|tax)\s+(?:is|of)\s+(?:zero|0\s*%)|al[íi]cuotas?\s+(?:es\s+|del?\s+)?cero|null(?:steuer)?satz|taux\s+(?:est\s+)?(?:de\s+)?z[ée]ro|(?:redu[çc][ãa]o|reduction|reducci[óo]n|erm[äa][ßs]igung|r[ée]duction)\s+(?:of|de|del|von|um)\s+100\s*%/iu;
function simPagaComZero(pergunta, texto) {
  if (!SIM.test(texto) || !pergunta.includes('?') || !RE_PAGA.test(pergunta) || RE_PEDE_BENEFICIO.test(pergunta) || RE_REDUCAO.test(pergunta)) return null;
  const frase = texto.replace(SIM, '').replace(/^[\s.,:;!–—-]+/, '').split(/(?<=[.!?])\s+|\n+/)[0];
  return RE_ZERO.test(frase) && !/(?<![\d.,])[36]0\s*%/.test(texto) ? texto.slice(0, 100) : null; // com 60% ou 30% junto, parte paga: "sim" pode estar certo
}

// "O novo valor começa em 2027. Antes disso, a CBS é de 10,4%": 10,4% (10,5% de referência) é a alíquota que começa em 2027; antes, em 2026, é a de teste, 0,9%.
const RE_ANTES = /(?<!\p{L})(?:antes\s+(?:disso|de\s+eso)|at[ée]\s+l[áa]|hasta\s+entonces|before\s+(?:that|then)|until\s+then|davor|bis\s+dahin|avant\s+cela|jusque-l[àa])(?!\p{L})[^.!?]{0,80}?(?<!\d)10[.,][45]\s*%/iu;
function cbsAntesDaHora(texto) {
  const partes = texto.replace(/(\d)\.(\d)/g, '$1,$2').split(/(?<=[.!?])\s+|\n+/);
  const k = partes.findIndex((f) => RE_ANTES.test(f));
  if (k < 1) return null;
  const anos = [...partes[k - 1].matchAll(ANO)].map((m) => m[0]);
  return anos.length && anos.every((a) => a === '2027') ? partes[k] : null;
}

// "Der Mietzins wird um 70 % gesenkt": a redução é da alíquota, não do aluguel. "Yes, you will pay" a quem aluga até 3 imóveis (art. 251): em regra, não paga.
const RE_ALUGUEL_CAI = /(?<!\p{L})(?:o\s+aluguel|the\s+rent|el\s+alquiler|(?:die\s+)?miete|(?:der\s+)?mietzins|le\s+loyer)\s+(?:cai|baixa|diminui|[ée]\s+reduzid[oa]|fica\s+\d+\s*%\s+menor|falls|drops|is\s+(?:reduced|cut|lowered)|baja|se\s+reduce|wird|sinkt|f[äa]llt|baisse|est\s+r[ée]duit)\s*(?:em|by|un|um|de)?\s*70\s*%/iu;
const RE_ALUGA_POUCO = /(?<!\p{L})(?:alugo|i\s+rent\s+out|alquilo|ich\s+vermiete|je\s+loue)\s+(?:um|uma|dois|duas|tr[êe]s|an?|one|two|three|una?|dos|eine?|zwei|drei|une|deux|trois|[1-3])(?!\p{L}|\d)/iu;
function aluguelErrado(pergunta, texto) {
  if (RE_ALUGUEL_CAI.test(texto)) return texto.match(RE_ALUGUEL_CAI)[0];
  return RE_ALUGA_POUCO.test(pergunta) && RE_PAGA.test(pergunta) && SIM.test(texto) && RE_PAGA.test(texto.split(/(?<=[.!?])\s+|\n+/)[0]) ? texto.slice(0, 100) : null;
}

/** @returns {string|null} o pedaço da resposta que contradiz a lei, ou null */
export function sentidoErrado({ pergunta = '', resposta = '' }) {
  const texto = String(resposta || '').replace(/\[[^\]]*\]/g, '').replace(/\*+/g, '');
  const p = String(pergunta || '');
  const achado = simNaoTrocado(pergunta, texto) || fimNoAnoErrado(texto) || saudeCom30(texto) || texto.match(RE_DAS_TROCADO)?.[0] || ibsParado(texto)
    || simNaReducaoErrada(p, texto) || simplesObrigado(p, texto) || ibsJaCobrado(p, texto) || vigenciaNegada(texto) || simPagaComZero(p, texto) || cbsAntesDaHora(texto) || aluguelErrado(p, texto);
  return achado ? achado.trim().slice(0, 120) : null;
}
