// Botões "Você também pode perguntar": gerados por regra a partir da intenção e das entidades da resposta
// (códigos, anexo, ano, redução), no idioma do app. Cada botão é uma pergunta que o próprio NLU local entende —
// o teste web/test/relacionadas.test.mjs percorre todos os botões gerados e reprova o que cair em "não entendi".
import { catalogo } from './i18n.js';
import { normalizar } from './seguranca.js';

const ROMANOS = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
const LOCALE = { 'pt-BR': 'pt-BR', en: 'en-US', es: 'de-DE', de: 'de-DE', fr: 'fr-FR' };
export const MAX_RELACIONADAS = 6;

const anoValido = (a) => Number.isInteger(a) && a >= 2026 && a <= 2033;

/** Temas (chaves de botão) que uma novidade legislativa ou ato oficial toca, pelo texto da ementa. */
export function temasDaNovidade(item) {
  const t = normalizar(`${item?.titulo || ''} ${item?.identificacao || ''} ${item?.resumo || ''}`);
  const regras = [
    ['cashback', /\b(cashback|devolucao|renda\s+domiciliar|familias\s+beneficiarias)\b/],
    ['simples', /\b(simples\s+nacional|microempresas?|empresas?\s+de\s+pequeno\s+porte|microempreendedor|mei)\b/],
    ['is', /\bimposto\s+seletivo\b/],
    ['cg', /\b(comite\s+gestor|cgibs|cg-ibs)\b/],
    ['split', /\b(split\s+payment|liquidacao\s+financeira)\b/],
    ['dfe', /\b(notas?\s+fisca(l|is)|documentos?\s+fisca(l|is)|nota\s+tecnica|informe\s+tecnico|nf-?e|nfc-?e|nfs-?e|danfe|dere|leiautes?)\b/],
    ['cesta', /\b(cesta\s+basica|alimentos)\b/],
    ['reducoes', /\b(saude|educacao|medicamentos?|deficiencia|reducao\s+de\s+aliquotas?|regimes?\s+(diferenciados?|especificos?)|cooperativas?)\b/],
    ['itcmd', /\b(itcmd|heranca|doacao)\b/],
    ['saldos', /\b(saldos?\s+credor(es)?|creditos?\s+acumulados?)\b/],
    ['aliquota', /\baliquotas?\s+de\s+referencia\b/],
    ['cronograma', /\b(transicao|periodo\s+de\s+teste|ano-teste)\b/],
  ];
  return regras.filter(([, rx]) => rx.test(t)).map(([k]) => k);
}

/**
 * @param {{intent: string, entidades?: object, pergunta?: string}} resposta
 * @returns {{id: string, rotulo: string, q: string, espera: string|null}[]}
 */
export function gerarRelacionadas(resposta, dados, { idioma = 'pt-BR', hoje = new Date() } = {}) {
  const cat = catalogo(idioma);
  const T = cat.rel;
  const e = resposta.entidades || {};
  const anoHoje = Math.min(2033, Math.max(2026, hoje.getUTCFullYear()));
  const fmtInt = (v) => new Intl.NumberFormat(LOCALE[idioma] || 'pt-BR', { maximumFractionDigits: 0 }).format(v);
  const tpl = (s, ...args) => String(s).replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)] ?? ''));
  const out = [];
  const add = (id, espera, texto) => { if (texto) out.push({ id, rotulo: texto, q: texto, espera }); };

  const B = {
    cclasstrib: (c) => c && add(`cclasstrib-${c}`, 'CONSULTA_CCLASSTRIB', tpl(T.cclasstrib, c)),
    cst: (c) => c && add(`cst-${c}`, 'CONSULTA_CST', tpl(T.cst, c)),
    anexo: (rom) => rom && ROMANOS.includes(rom) && add(`anexo-${rom}`, 'CONSULTA_ANEXO', tpl(T.anexo, rom)),
    ncm: (c) => c && add(`ncm-${c}`, 'CONSULTA_NCM', tpl(T.ncm, c)),
    nbs: (c) => c && add(`nbs-${c}`, 'CONSULTA_NBS', tpl(T.nbs, c)),
    sim: (ano) => anoValido(ano) && add(`sim-${ano}`, 'SIMULAR_CALCULO', tpl(T.sim, ano)),
    simRed: (red, ano) => red > 0 && anoValido(ano) && add(`sim-red-${red}-${ano}`, 'SIMULAR_CALCULO', tpl(T.simRed, red, ano)),
    simValor: (valor, ano) => Number.isInteger(valor) && valor > 0 && anoValido(ano) && add(`sim-valor-${valor}-${ano}`, 'SIMULAR_CALCULO', tpl(T.simValor, fmtInt(valor), ano)),
    simHibrido: (ano) => anoValido(ano) && add(`sim-hibrido-${ano}`, 'SIMULAR_CALCULO', tpl(T.simHibrido, ano)),
    ano: (ano) => anoValido(ano) && add(`ano-${ano}`, 'CRONOGRAMA_TRANSICAO', tpl(T.ano, ano)),
    cronograma: () => add('cronograma', 'CRONOGRAMA_TRANSICAO', T.cronograma),
    cashback: () => add('cashback', 'CASHBACK', T.cashback),
    split: () => add('split', 'SPLIT_PAYMENT', T.split),
    is: () => add('is', 'IMPOSTO_SELETIVO', T.is),
    simples: () => add('simples', 'SIMPLES_NACIONAL', T.simples),
    cesta: () => add('cesta', 'CONSULTA_ANEXO', T.cesta),
    reducoes: () => add('reducoes', 'REDUCOES', T.reducoes),
    dfe: () => add('dfe', 'NOTA_FISCAL_DFE', T.dfe),
    cg: () => add('cg', 'COMITE_GESTOR', T.cg),
    itcmd: () => add('itcmd', 'ITCMD', T.itcmd),
    saldos: () => add('saldos', 'SALDOS_CREDORES', T.saldos),
    novidades: () => add('novidades', 'NOVIDADES', T.novidades),
    marcos: () => add('marcos', 'MARCOS_LEGAIS', T.marcos),
    aliquota: () => add('aliquota', 'ALIQUOTA_REFERENCIA', T.aliquota),
    ibscbs: () => add('ibscbs', 'IBS_CBS', T.ibscbs),
  };
  const anoCashbackCbs = Number(String(dados?.regras?.cashback?.inicioCbs || '').slice(0, 4)) || null;
  const anoCashbackIbs = Number(String(dados?.regras?.cashback?.inicioIbs || '').slice(0, 4)) || null;

  switch (resposta.intent) {
    case 'CONSULTA_NCM':
    case 'BUSCA_PRODUTO':
      if (resposta.intent === 'BUSCA_PRODUTO') B.ncm(e.ncm);
      B.cclasstrib(e.cClassTrib); B.cst(e.cst); B.anexo(e.anexo);
      if (e.reducao > 0) B.simRed(e.reducao, 2033); else B.sim(2033);
      if (e.temIS) B.is();
      else if (!(e.reducao >= 100)) B.cashback();
      B.dfe();
      break;
    case 'CONSULTA_CCLASSTRIB':
      B.cst(e.cst); B.anexo(e.anexo); B.ncm(e.ncm);
      if (e.reducao > 0) { B.simRed(e.reducao, 2033); B.reducoes(); } else B.sim(2033);
      B.dfe();
      break;
    case 'CONSULTA_CST':
      for (const c of (e.filhos || []).slice(0, 2)) B.cclasstrib(c);
      B.dfe(); B.reducoes(); B.cronograma();
      break;
    case 'CONSULTA_NBS':
      B.cclasstrib(e.cClassTrib);
      if (e.reducao > 0) B.simRed(e.reducao, 2033); else B.sim(2033);
      B.dfe(); B.reducoes(); B.simples();
      break;
    case 'CONSULTA_ANEXO': {
      B.ncm(e.ncm); B.cclasstrib(e.cClassTrib);
      if (e.reducao > 0) B.simRed(e.reducao, 2033);
      const i = ROMANOS.indexOf(e.anexo);
      B.anexo(e.anexo === 'I' ? 'XV' : e.anexo === 'XV' ? 'I' : ROMANOS[i >= 1 && i < 15 ? i + 1 : 1]);
      if (e.anexo === 'I' || e.anexo === 'XV') B.reducoes(); else B.cesta();
      if (!(e.reducao >= 100)) B.cashback();
      break;
    }
    case 'CRONOGRAMA_TRANSICAO': {
      const anos = (e.anos || []).filter(anoValido);
      const ref = anos.length ? Math.max(...anos) : anoHoje;
      if (ref < 2033) B.ano(ref + 1); else if (anos.length) B.cronograma();
      B.sim(ref); B.split();
      if (ref >= 2027) B.is();
      B.cashback(); B.saldos(); B.aliquota();
      break;
    }
    case 'SIMULAR_CALCULO': {
      const ano = anoValido(e.ano) ? e.ano : 2033;
      B.simValor(e.valor, ano < 2033 ? ano + 1 : 2026);
      if (!(e.reducao > 0)) B.simRed(60, ano);
      B.ano(ano);
      if (e.regime === 'regular') B.simHibrido(ano);
      B.aliquota(); B.cashback();
      break;
    }
    case 'CASHBACK':
      B.cesta(); B.ano(anoCashbackCbs); B.ano(anoCashbackIbs); B.sim(2033); B.split(); B.reducoes();
      break;
    case 'SPLIT_PAYMENT':
      B.dfe(); B.cronograma(); B.simples(); B.cg(); B.saldos();
      break;
    case 'SIMPLES_NACIONAL':
      B.simHibrido(2033); B.split(); B.dfe(); B.ano(anoHoje < 2033 ? anoHoje + 1 : 2033); B.saldos(); B.ibscbs();
      break;
    case 'IMPOSTO_SELETIVO':
      B.ncm(e.ncm); B.ano(e.anoInicio); B.cronograma(); B.reducoes(); B.ibscbs();
      break;
    case 'COMITE_GESTOR':
      B.itcmd(); B.split(); B.novidades(); B.dfe(); B.marcos();
      break;
    case 'ITCMD':
      B.cg(); B.novidades(); B.marcos(); B.cronograma();
      break;
    case 'SALDOS_CREDORES':
      B.ano(2027); B.ano(2033); B.sim(2033); B.cg(); B.ibscbs();
      break;
    case 'ALUGUEL_IMOVEL':
      B.reducoes(); B.sim(2033); B.cronograma(); B.ibscbs();
      break;
    case 'NOTA_FISCAL_DFE':
      B.cclasstrib('000001'); B.cst('000'); B.novidades(); B.ano(anoHoje); B.split(); B.simples();
      break;
    case 'NOVIDADES':
      for (const k of e.temas || []) if (B[k]) B[k]();
      B.marcos(); B.cg(); B.cronograma(); B.dfe();
      break;
    case 'IBS_CBS':
      B.aliquota(); B.sim(2033); B.cronograma(); B.cashback(); B.split(); B.reducoes();
      break;
    case 'REDUCOES':
      B.anexo('II'); B.anexo('III'); B.anexo('VII'); B.cesta(); B.simRed(60, 2033); B.cashback();
      break;
    case 'ALIQUOTA_REFERENCIA':
      B.sim(2033); B.ano(2027); B.cronograma(); B.ibscbs(); B.reducoes();
      break;
    case 'MARCOS_LEGAIS':
      B.cg(); B.novidades(); B.cronograma(); B.ibscbs(); B.dfe();
      break;
    case 'RECUSA_FRAUDE':
      B.split(); B.ibscbs(); B.cronograma();
      break;
    case 'CONCEITO':
      B.ibscbs(); B.cronograma(); B.cashback(); B.simples();
      break;
    default:
      for (const s of cat.sugestoes) out.push({ id: `sugestao-${out.length}`, rotulo: s, q: s, espera: null });
  }

  const propria = normalizar(resposta.pergunta || '');
  const vistos = new Set();
  return out.filter((b) => {
    const k = normalizar(b.q);
    if (!k || k === propria || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  }).slice(0, MAX_RELACIONADAS);
}
