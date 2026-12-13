// Internacionalização: um só código, um catálogo por idioma. `t(chave, params)` lê o catálogo do idioma ativo e cai no pt-BR (referência:
// toda chave existe nele; o teste de i18n exige as mesmas chaves nos cinco). Nenhum texto de interface fica fixo no código.
// Os nomes das notas também vêm do catálogo (notas.silabas e notas.padrao): Dó Ré Mi em português, C D E em inglês, H e B em alemão.
import { IDIOMAS, IDIOMA_PADRAO, NOMES_IDIOMAS, normalizarIdioma } from './idiomas.js';
import ptBR from './catalogos/pt-BR.js';
import en from './catalogos/en.js';
import es from './catalogos/es.js';
import de from './catalogos/de.js';
import fr from './catalogos/fr.js';

export { IDIOMAS, IDIOMA_PADRAO, NOMES_IDIOMAS, normalizarIdioma };

export const CATALOGOS = { 'pt-BR': ptBR, en, es, de, fr };

let atual = IDIOMA_PADRAO;

export const idiomaAtual = () => atual;

/** Lê uma chave "a.b.c" num catálogo; undefined se não existir. */
export function lerChave(obj, chave) {
  let v = obj;
  for (const parte of String(chave).split('.')) {
    if (v == null || typeof v !== 'object') return undefined;
    v = v[parte];
  }
  return v;
}

const interpolar = (texto, params) => (params ? String(texto).replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m)) : String(texto));

/**
 * Texto do idioma ativo. Valores podem ser strings com {param} ou funções (plural/concordância) que recebem `params`.
 * Chave ausente no idioma ativo cai para pt-BR; ausente em todos devolve a própria chave (visível nos testes).
 */
export function t(chave, params = undefined, idioma = atual) {
  let v = lerChave(CATALOGOS[idioma], chave);
  if (v === undefined && idioma !== IDIOMA_PADRAO) v = lerChave(CATALOGOS[IDIOMA_PADRAO], chave);
  if (v === undefined) return chave;
  if (typeof v === 'function') return v(params ?? {});
  if (Array.isArray(v) || typeof v === 'object') return v;
  return interpolar(v, params);
}

/** Lista (array) do catálogo, ou [] se não existir. */
export const tl = (chave, idioma = atual) => { const v = t(chave, undefined, idioma); return Array.isArray(v) ? v : []; };

/** Define o idioma ativo (normaliza; desconhecido = pt-BR). Devolve o idioma efetivo. */
export function definirIdioma(x) {
  atual = normalizarIdioma(x) ?? IDIOMA_PADRAO;
  return atual;
}

/**
 * Ordem de seleção: ?lang= na URL → preferência salva → navigator.languages (prefixo) → pt-BR.
 * Puro: não grava nada. `origem` diz de onde veio ('url' | 'prefs' | 'navegador' | 'padrao').
 */
export function detectarIdioma({ url = null, prefs = null, navegador = null } = {}) {
  try {
    const u = url == null ? null : typeof url === 'string' ? new URL(url, 'https://saibatudo.net') : url;
    const daUrl = normalizarIdioma(u?.searchParams?.get('lang'));
    if (daUrl) return { idioma: daUrl, origem: 'url' };
  } catch { /* URL inválida: segue */ }
  const daPref = normalizarIdioma(prefs?.idioma);
  if (daPref) return { idioma: daPref, origem: 'prefs' };
  for (const l of navegador ?? []) {
    const n = normalizarIdioma(l);
    if (n) return { idioma: n, origem: 'navegador' };
  }
  return { idioma: IDIOMA_PADRAO, origem: 'padrao' };
}

/** Número com casas decimais no formato do idioma ("12,2" em português, "12.2" em inglês). */
export function fmtNumero(n, casas = 1, idioma = atual) {
  try { return new Intl.NumberFormat(idioma, { minimumFractionDigits: casas, maximumFractionDigits: casas }).format(n); } catch { return n.toFixed(casas); }
}

/** Variação percentual com sinal: "+12,2 %", "−20,6 %", "0 %". */
export function fmtVariacao(pct, idioma = atual) {
  if (Math.abs(pct) < 0.05) return t('formato.porcento', { n: '0' }, idioma);
  return t('formato.porcento', { n: `${pct > 0 ? '+' : '−'}${fmtNumero(Math.abs(pct), 1, idioma)}` }, idioma);
}

/** Estilo de nomes de notas do idioma: { tipo, silabas }. `notacao`: 'auto' | 'letras' | 'silabas' | 'alema'. */
export function estiloDeNotas(notacao = 'auto', idioma = atual) {
  const tipo = notacao === 'auto' || !notacao ? t('notas.padrao', undefined, idioma) : notacao;
  return { tipo, silabas: tl('notas.silabas', idioma) };
}

/** Escrita das cifras do idioma: 'brasileira' (C7M) ou 'internacional' (Cmaj7). */
export const escritaDeCifras = (escrita = 'auto', idioma = atual) => (escrita === 'auto' || !escrita ? t('notas.escrita', undefined, idioma) : escrita);

/** Caminho do arquivo por idioma: ("manifest", "webmanifest") → manifest.webmanifest | manifest.en.webmanifest. */
export const arquivoPorIdioma = (base, ext, idioma = atual) => (idioma === IDIOMA_PADRAO ? `${base}.${ext}` : `${base}.${idioma}.${ext}`);

/** URLs alternativas da home por idioma (hreflang): pt-BR é a canônica e o x-default. */
export function alternativasHreflang(origem = 'https://saibatudo.net') {
  const base = `${origem}/acordes/`;
  return [...IDIOMAS.map((i) => ({ hreflang: i, href: i === IDIOMA_PADRAO ? base : `${base}?lang=${i}` })), { hreflang: 'x-default', href: base }];
}

/** Aplica o idioma ao documento: <html lang>, meta description, hreflang, manifesto. Sem DOM não faz nada. */
export function aplicarIdiomaAoDocumento(doc = globalThis.document) {
  if (!doc?.documentElement) return;
  doc.documentElement.setAttribute('lang', atual);
  const meta = doc.querySelector('meta[name="description"]');
  if (meta) meta.setAttribute('content', t('html.descricao'));
  const og = doc.querySelector('meta[property="og:locale"]');
  if (og) og.setAttribute('content', t('html.ogLocale'));
  const manifest = doc.querySelector('link[rel="manifest"]');
  if (manifest) manifest.setAttribute('href', '/acordes/' + arquivoPorIdioma('manifest', 'webmanifest'));
  for (const l of doc.querySelectorAll('link[rel="alternate"][hreflang]')) l.remove();
  const head = doc.head ?? doc.documentElement;
  for (const a of alternativasHreflang()) {
    const l = doc.createElement('link');
    l.setAttribute('rel', 'alternate');
    l.setAttribute('hreflang', a.hreflang);
    l.setAttribute('href', a.href);
    head.append(l);
  }
}
