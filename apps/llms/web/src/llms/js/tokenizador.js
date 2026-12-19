// Inspetor de tokenização didático (100% offline, determinístico, zero GPU/rede).
// Aproximação pedagógica estilo BPE/subpalavras: mostra por que palavras comuns costumam virar 1 token,
// palavras longas ou raras se dividem em subpalavras (prefixo/raiz/sufixo), números são fatiados em blocos
// de até 3 dígitos, e caracteres CJK/emojis consomem mais bytes UTF-8 por caractere.

const PREFIXOS = /^(?:anti|auto|des|dis|extra|inter|micro|macro|multi|over|post|pre|re|sub|super|trans|ultra|un|in|im)(?=[a-zà-öø-ÿ]{4,})/i;
const SUFIXOS = /(?:ações|ções|mente|idade|ismos|ismo|ável|ível|tion|sion|ment|ness|able|ible|less|ings|ing|idad|ción|heit|keit|ung|ique|ment)$/i;
const CJK_RX = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;
const NUM_RX = /^\d+$/;
const LATIM_RX = /^[A-Za-zÀ-ÖØ-öø-ÿ]+$/;

export const EXEMPLOS_TOKENIZADOR = Object.freeze({
  'pt-BR': 'Modelos de linguagem transformam palavras incompreensíveis em subpalavras (ex.: 2026)!',
  en: 'Language models split unfamiliar words like tokenization into subwords (e.g., 2026)!',
  es: 'Los modelos de lenguaje dividen palabras incomprensibles en subpalabras (ej.: 2026).',
  de: 'Sprachmodelle zerlegen Sprachmodellierung in kleinere Teilwörter (z. B. 2026)!',
  fr: 'Les modèles de langage découpent les mots incompréhensibles en sous-mots (ex. : 2026) !',
  zh: '语言模型会把中文句子和 tokenization 拆分成子词（例如 2026）！',
});

const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

export function contarBytesUtf8(texto) {
  const s = String(texto ?? '');
  if (encoder) return encoder.encode(s).length;
  return unescape(encodeURIComponent(s)).length;
}

function fatiarPalavraLatina(palavra) {
  if (palavra.length <= 6) return [palavra];
  const partes = [];
  let resto = palavra;
  const mp = resto.match(PREFIXOS);
  if (mp && resto.length - mp[0].length >= 4) {
    partes.push(mp[0]);
    resto = resto.slice(mp[0].length);
  }
  const ms = resto.match(SUFIXOS);
  if (ms && resto.length - ms[0].length >= 3) {
    const raiz = resto.slice(0, resto.length - ms[0].length);
    if (raiz.length > 8) {
      const meio = Math.ceil(raiz.length / 2);
      partes.push(raiz.slice(0, meio), raiz.slice(meio));
    } else {
      partes.push(raiz);
    }
    partes.push(ms[0]);
    return partes;
  }
  if (resto.length > 9) {
    for (let i = 0; i < resto.length; i += 5) partes.push(resto.slice(i, i + 5));
    return partes;
  }
  partes.push(resto);
  return partes;
}

/**
 * Segmenta um texto curto em tokens didáticos estilo subpalavra/BPE e retorna contagens determinísticas.
 * @param {string} entrada
 */
export function tokenizarDidatico(entrada) {
  const texto = String(entrada ?? '').slice(0, 600);
  const caracteres = Array.from(texto).length;
  const bytesUtf8 = contarBytesUtf8(texto);
  if (!texto) {
    return { texto: '', caracteres: 0, bytesUtf8: 0, tokens: [], totalTokens: 0, mediaBytesPorToken: 0 };
  }

  // Pré-tokenização estilo cl100k/o200k: espaços anexados ao próximo bloco, palavras latinas, números, CJK, pontuação/outros
  const bruto = texto.match(/ ?[A-Za-zÀ-ÖØ-öø-ÿ]+| ?\d+|[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+|\s+|[^\sA-Za-zÀ-ÖØ-öø-ÿ0-9\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g) ?? [];
  const tokens = [];
  let cor = 0;

  const empurrar = (pedaco, tipo) => {
    const exibicao = pedaco.replace(/ /g, '·').replace(/\n/g, '↵').replace(/\t/g, '→');
    tokens.push({
      texto: pedaco,
      exibicao,
      bytes: contarBytesUtf8(pedaco),
      tipo,
      cor: cor++ % 6,
    });
  };

  for (const seg of bruto) {
    const temEspaco = seg.startsWith(' ') && seg.length > 1;
    const corpo = temEspaco ? seg.slice(1) : seg;
    if (/^\s+$/.test(seg)) {
      empurrar(seg, 'espaco');
    } else if (LATIM_RX.test(corpo)) {
      const sub = fatiarPalavraLatina(corpo);
      sub.forEach((p, idx) => empurrar(idx === 0 && temEspaco ? ` ${p}` : p, sub.length > 1 ? 'subpalavra' : 'palavra'));
    } else if (NUM_RX.test(corpo)) {
      for (let i = 0; i < corpo.length; i += 3) {
        const fatia = corpo.slice(i, i + 3);
        empurrar(i === 0 && temEspaco ? ` ${fatia}` : fatia, 'numero');
      }
    } else if (CJK_RX.test(seg)) {
      // Em tokenizadores modernos multilíngues (Qwen/GPT-4o), ideogramas CJK frequentemente viram 1 caractere ou bigramas comuns
      const chars = Array.from(seg);
      for (let i = 0; i < chars.length; i += 1) empurrar(chars[i], 'cjk');
    } else {
      empurrar(seg, 'pontuacao');
    }
  }

  const totalTokens = tokens.length;
  const mediaBytesPorToken = totalTokens ? Math.round((bytesUtf8 / totalTokens) * 100) / 100 : 0;
  return { texto, caracteres, bytesUtf8, tokens, totalTokens, mediaBytesPorToken };
}
