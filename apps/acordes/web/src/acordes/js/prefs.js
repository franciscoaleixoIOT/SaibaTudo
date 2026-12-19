// Preferências (tema, tamanho do texto, idioma, notação, o instrumento em uso e o histórico do que foi digitado): ficam só neste navegador
// (localStorage). Nada daqui é enviado a servidor algum: o app não tem servidor. "Apagar os dados deste aparelho" apaga tudo.
import { normalizarIdioma } from './i18n/idiomas.js';

const CHAVE = 'sta:prefs';
// O tema é um só para o site todo: a escolha feita na página principal (ou em outro app) vale aqui, e a feita aqui vale lá.
const CHAVE_SITE = 'st26:prefs';
function lerSite() {
  try { return JSON.parse(localStorage.getItem(CHAVE_SITE) ?? 'null') ?? {}; } catch { return {}; }
}

/** Chaves das opções (os rótulos exibidos vêm do catálogo: ui.prefs.*). */
export const TEMAS = { SISTEMA: 'Seguir o sistema', CLARO: 'Claro', ESCURO: 'Escuro' };
export const FONTES = {
  PEQUENA: { rotulo: 'Pequena', fator: 0.9 }, NORMAL: { rotulo: 'Normal', fator: 1 },
  GRANDE: { rotulo: 'Grande', fator: 1.15 }, MUITO_GRANDE: { rotulo: 'Muito grande', fator: 1.3 }
};
/** Nomes das notas: 'auto' segue o idioma (sílabas em português, espanhol e francês; letras em inglês; H/B em alemão). */
export const NOTACOES = ['auto', 'letras', 'silabas', 'alema'];
/** Escrita das cifras: 'auto' segue o idioma (brasileira em português: C7M, Cm7(b5); internacional nos outros: Cmaj7, Cm7b5). */
export const ESCRITAS = ['auto', 'internacional', 'brasileira'];
/** O que aparece embaixo de cada corda no diagrama. */
export const ROTULOS = ['notas', 'graus', 'nada'];
export const MAX_HISTORICO = 50;
const VAZIO = Object.freeze([]);

/** `idioma` null = ainda não escolhido (vale a detecção: ?lang=, navegador, pt-BR). */
export const PADRAO = Object.freeze({
  tema: 'SISTEMA', tamanhoFonte: 'NORMAL', idioma: null, notacao: 'auto', escrita: 'auto', rotulos: 'notas', canhoto: false, som: true,
  afinacao: 'E2 A2 D3 G3 B3 E4', afinacaoId: 'violao', escalaMm: 650, capo: 0, casas: 15, subirMax: 0, descerMax: 4,
  historicoCifras: VAZIO, historicoAfinacoes: VAZIO, historicoAbertas: VAZIO, historicoProgressoes: VAZIO
});

let memoria = null; // fallback quando o armazenamento está bloqueado (modo privado etc.)

/** Histórico de um campo: só textos não vazios, sem espaços nas pontas, no máximo `maxChars` caracteres e os últimos MAX_HISTORICO. */
export function sanearHistorico(lista, maxChars = 80) {
  if (!Array.isArray(lista)) return [];
  return lista.filter((x) => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim().slice(0, maxChars)).slice(-MAX_HISTORICO);
}

const inteiro = (v, min, max, padrao) => (Number.isInteger(v) && v >= min && v <= max ? v : padrao);

/** Valida e completa as preferências lidas (valores inválidos voltam ao padrão). */
export function sanear(b) {
  const o = b && typeof b === 'object' ? b : {};
  const afinacao = typeof o.afinacao === 'string' && o.afinacao.trim() && o.afinacao.length <= 160 ? o.afinacao.trim() : PADRAO.afinacao;
  return {
    tema: o.tema in TEMAS ? o.tema : PADRAO.tema, tamanhoFonte: o.tamanhoFonte in FONTES ? o.tamanhoFonte : PADRAO.tamanhoFonte, idioma: normalizarIdioma(o.idioma),
    notacao: NOTACOES.includes(o.notacao) ? o.notacao : PADRAO.notacao, escrita: ESCRITAS.includes(o.escrita) ? o.escrita : PADRAO.escrita,
    rotulos: ROTULOS.includes(o.rotulos) ? o.rotulos : PADRAO.rotulos, canhoto: o.canhoto === true, som: o.som !== false,
    afinacao, afinacaoId: afinacao === PADRAO.afinacao ? 'violao' : typeof o.afinacaoId === 'string' && /^[a-z0-9-]{1,40}$/.test(o.afinacaoId) ? o.afinacaoId : null,
    escalaMm: inteiro(o.escalaMm, 200, 1200, PADRAO.escalaMm), capo: inteiro(o.capo, 0, 12, 0), casas: inteiro(o.casas, 5, 24, PADRAO.casas),
    subirMax: inteiro(o.subirMax, 0, 2, 0), descerMax: inteiro(o.descerMax, 0, 7, PADRAO.descerMax),
    historicoCifras: sanearHistorico(o.historicoCifras), historicoAfinacoes: sanearHistorico(o.historicoAfinacoes),
    historicoAbertas: sanearHistorico(o.historicoAbertas), historicoProgressoes: sanearHistorico(o.historicoProgressoes, 140)
  };
}

export function carregar() {
  let bruto = null;
  try { bruto = JSON.parse(localStorage.getItem(CHAVE) ?? 'null'); } catch { bruto = memoria; }
  memoria = sanear(bruto);
  const temaSite = lerSite().tema;
  if (temaSite in TEMAS) memoria = { ...memoria, tema: temaSite };
  return memoria;
}

export function salvar(p) {
  memoria = p;
  try {
    localStorage.setItem(CHAVE, JSON.stringify(p));
    const site = lerSite();
    if (p.tema in TEMAS && p.tema !== site.tema) localStorage.setItem(CHAVE_SITE, JSON.stringify({ ...site, tema: p.tema }));
  } catch { /* sem armazenamento: vale só nesta sessão */ }
}

/** Grava algumas chaves, mantendo as outras. Devolve as preferências novas. */
export function atualizar(mudancas) {
  const novo = sanear({ ...carregar(), ...mudancas });
  salvar(novo);
  return novo;
}

/** Grava só o idioma escolhido (mantendo as outras preferências). */
export const salvarIdioma = (idioma) => atualizar({ idioma: normalizarIdioma(idioma) });

/** Acrescenta um texto ao histórico de um campo (sem repetir o último) e devolve a lista nova. */
export function registrarNoHistorico(chave, texto) {
  const atual = carregar();
  const itens = atual[chave] ?? [];
  const limpo = String(texto ?? '').trim();
  if (!limpo || itens[itens.length - 1] === limpo) return itens;
  const novos = sanearHistorico([...itens, limpo]);
  salvar({ ...atual, [chave]: novos });
  return novos;
}

export function apagar() {
  memoria = null;
  try {
    localStorage.removeItem(CHAVE);
    // a chave do site só sai se não guardar nada além do tema (as outras preferências são de outro app)
    if (String(Object.keys(lerSite())) === 'tema') localStorage.removeItem(CHAVE_SITE);
  } catch { /* ignorado */ }
}

const ouvintesAparencia = new Set();
/** Avisa a cada aparência aplicada (o botão de tema da barra e a opção em Configurações ficam em sincronia). Devolve a função que cancela. */
export function aoAplicarAparencia(fn) { ouvintesAparencia.add(fn); return () => ouvintesAparencia.delete(fn); }

/** Ordem do botão de tema da barra (a mesma da página principal). */
export const CICLO_TEMA = Object.freeze(['SISTEMA', 'CLARO', 'ESCURO']);
/** O tema seguinte no ciclo Auto → Claro → Escuro. */
export const proximoTema = (tema) => CICLO_TEMA[(CICLO_TEMA.indexOf(tema) + 1) % CICLO_TEMA.length];

/** Aplica tema e tamanho de texto ao documento. */
export function aplicarAparencia(p, doc = document) {
  const r = doc.documentElement;
  if (p.tema === 'CLARO') r.setAttribute('data-theme', 'light');
  else if (p.tema === 'ESCURO') r.setAttribute('data-theme', 'dark');
  else r.removeAttribute('data-theme');
  r.style.setProperty('--fs', String(FONTES[p.tamanhoFonte].fator));
  for (const fn of ouvintesAparencia) fn(p);
}
