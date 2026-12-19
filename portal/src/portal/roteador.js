// Roteador de busca local-first da home de saibatudo.net (sem rede, sem servidor, 6 idiomas).
// Classifica consultas de usuário nos 5 apps ativos (Reforma Tributária, Química, LLMs, Acordes, AchaVagaAI)
// e devolve a URL direta (deep link) preservando o idioma da página.

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

const RX_CIFRA_UNICA = /^[A-GH](?:#|b|♯|♭)?(?:maj7|maj9|maj|min7|min|m7b5|m7\(b5\)|m7|m9|m6|m|dim7|dim|°7|°|ø|aug|\+|sus2|sus4|sus|add9|add11|7M|7\([#b0-9+-]+\)|7|6\/9|6|9|11|13|5)?(?:\/[A-GH](?:#|b|♯|♭)?)?$/;
const RX_GRAU_ROMANO = /^(?:b?(?:I|II|III|IV|V|VI|VII)|i|ii|iii|iv|v|vi|vii)(?:maj7|7M|m7b5|m7|m|dim|°|ø|sus4|7|6)?$/;

/** Detecta se o texto é uma cifra única (ex.: "Am7", "F#m7(b5)") ou uma progressão (ex.: "C - G - Am - F", "I - V - vi - IV"). */
export function detectarCifraOuProgressao(texto) {
  const bruto = String(texto ?? '').trim();
  if (!bruto || bruto.length > 140) return null;
  if (RX_CIFRA_UNICA.test(bruto)) {
    // Evita confundir palavras comuns curtas de 1 letra como "A" ou "E" sem contexto, ou fórmulas como "B" / "C" / "F" / "H" isoladas
    if (/^[A-H]$/.test(bruto)) return null;
    return { tipo: 'acorde', valor: bruto };
  }
  const limpo = bruto
    .replace(/->|→|[|;,]+/g, ' ')
    .replace(/\s+[-–—]\s+/g, ' ')
    .replace(/(?<=[A-Za-z0-9)#°º+])[-–—](?=[A-Za-z])/g, ' ')
    .trim();
  const partes = limpo.split(/\s+/).filter(Boolean);
  if (partes.length >= 2 && partes.length <= 16) {
    const todosCifra = partes.every((p) => RX_CIFRA_UNICA.test(p));
    const todosRomano = partes.every((p) => RX_GRAU_ROMANO.test(p));
    if (todosCifra || todosRomano) {
      // Exige pelo menos 1 sinal musical ou >=3 acordes quando são só letras soltas para evitar "A E"
      const temSinal = partes.some((p) => p.length >= 2) || partes.length >= 3;
      if (temSinal) return { tipo: 'progressao', valor: partes.join(' - ') };
    }
  }
  return null;
}

const REGRAS = [
  {
    app: 'reforma',
    padroes: [
      /\b(reforma tributaria|ibs|cbs|imposto seletivo|cesta basica|cashback|split payment|simples nacional|simples hibrido|regime regular|lucro presumido|lucro real|cclasstrib|ncm|nbs|cst|itcmd|ec\s*132|lc\s*214|lc\s*227|cg-?ibs|aliquota|tributo|tributos|imposto|impostos|nota fiscal|nf-?e|nfse|anexo\s+[ivx0-9]+|credito tributario|tax reform|brazilian vat|steuerreform|reforme fiscale)\b/,
      /(?:税制改革|消费税|增值税)/,
    ],
  },
  {
    app: 'acordes',
    padroes: [
      /\b(acorde|acordes|cifra|cifras|progressao|progressoes|violao|guitarra|ukulele|cavaquinho|viola caipira|bandolim|pestana|capotraste|capo|afinacao|afinacoes|campo harmonico|dedilhado|escala musical|chord|chords|chord progression|fretboard|guitar|tuning|akkord|akkorde|gitarre|accord|accords|guitare|acordeon)\b/,
      /(?:和弦|吉他|尤克里里|调音)/,
    ],
  },
  {
    app: 'quimica',
    padroes: [
      /\b(quimica|chemistry|chemie|chimie|tabela periodica|periodic table|massa molar|molar mass|massa atomica|numero atomico|eletronegatividade|configuracao eletronica|estequiometria|stoichiometry|balancear|entalpia|equilibrio quimico|nox|gas ideal|molaridade|diluicao|solubilidade|ponto de fusao|ponto de ebulicao|ghs|pictograma|ficha de seguranca|acido|molecula|composto|elemento quimico|ph|poh|pka|mol\/l|g\/mol|iupac|pubchem|isomero|ligacao covalente|ligacao ionica)\b/,
      /\b(h2o|nacl|hcl|h2so4|naoh|co2|nh3|ch4|kcl|caco3|fe2o3|o2|n2|h2|cl2|c6h12o6|hno3|h3po4|ch3cooh|kmno4)\b/i,
      /\b(hidrogenio|helio|litio|carbono|nitrogenio|oxigenio|fluor|sodio|magnesio|aluminio|silicio|fosforo|enxofre|cloro|potassio|calcio|ferro|cobre|zinco|prata|ouro|mercurio|chumbo|uranio|etanol|metanol|acetona|benzeno|amonia|glicose|agua oxigenada|bicarbonato|water|sodium|oxygen|hydrogen|carbon|iron|gold|silver|wasser|sauerstoff|eau)\b/,
      /(?:化学|元素周期表|摩尔质量|分子)/,
    ],
  },
  {
    app: 'llms',
    padroes: [
      /\b(llm|llms|modelo de linguagem|modelos de linguagem|language model|sprachmodell|modele de langage|embedding|embeddings|vetor de palavra|vetores de palavras|word vector|glove|word2vec|transformer|transformers|atencao|self-attention|attention|token|tokens|tokenizacao|tokenizer|bpe|softmax|temperatura|camada mlp|parametros|cosseno|similaridade de cosseno|cosine similarity|produto escalar|pca|analogia|analogy|vizinhos de|proximo token|king\s*-\s*man|rei\s*-\s*homem)\b/,
      /(?:语言模型|词向量|分词|注意力机制|余弦相似度)/,
    ],
  },
  {
    app: 'achavagaia',
    padroes: [
      /\b(achavaga|achavagaai|vaga|vagas|emprego|empregos|curriculo|curriculum|cv|linkedin|gupy|catho|indeed|recrutador|recrutadora|entrevista|candidatura de emprego|ats|triagem de curriculo|carta de apresentacao|negociar salario|transicao de carreira|portfolio|home office|trabalho remoto|job|jobs|resume|interview|career|trabajo|empleo|stellenangebote|lebenslauf|emploi|entretien)\b/,
      /(?:求职|简历|面试|工作机会)/,
    ],
  },
];

/**
 * Classifica uma consulta digitada na home em um dos 5 apps ativos.
 * @returns {{ app: 'reforma'|'quimica'|'llms'|'acordes'|'achavagaia', subtipo?: 'acorde'|'progressao', valor?: string } | null}
 */
export function classificarConsultaPortal(texto) {
  const bruto = String(texto ?? '').trim();
  if (!bruto) return null;

  const musical = detectarCifraOuProgressao(bruto);
  if (musical) return { app: 'acordes', subtipo: musical.tipo, valor: musical.valor };

  const s = norm(bruto);
  const pontos = { reforma: 0, acordes: 0, quimica: 0, llms: 0, achavagaia: 0 };
  for (const r of REGRAS) {
    for (const rx of r.padroes) {
      if (rx.test(s) || rx.test(bruto)) pontos[r.app] += 1;
    }
  }
  const ordenado = Object.entries(pontos).sort((a, b) => b[1] - a[1]);
  if (ordenado[0][1] > 0) return { app: ordenado[0][0] };
  return null;
}

/** Monta a URL interna (deep link) do app de destino preservando o idioma da página. */
export function urlDestinoPortal(classificacao, texto, idioma = 'pt-BR') {
  const q = String(texto ?? '').trim().slice(0, 180);
  const lang5 = idioma === 'pt-BR' ? null : (idioma === 'zh' ? 'en' : idioma);
  const lang6 = idioma === 'pt-BR' ? null : idioma;

  const montar = (caminho, params) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v != null && String(v).trim() !== '') qs.set(k, String(v));
    }
    const str = qs.toString();
    return str ? `${caminho}?${str}` : caminho;
  };

  switch (classificacao?.app) {
    case 'reforma':
      return montar('/reforma-tributaria/', { lang: lang5, q });
    case 'quimica':
      return montar('/quimica/', { lang: lang5, q });
    case 'llms':
      return montar('/llms/', { lang: lang6, q });
    case 'acordes':
      if (classificacao.subtipo === 'progressao') return montar('/acordes/progressao', { lang: lang5, p: classificacao.valor || q });
      if (classificacao.subtipo === 'acorde') return montar('/acordes/', { lang: lang5, c: classificacao.valor || q });
      return montar('/acordes/', { lang: lang5 });
    case 'achavagaia':
      return '/achavagaia/';
    default:
      return null;
  }
}
