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

  const nbsMatch = raw.match(/\bnbs\s*[:#-]?\s*(\d(?:\.\d{4}\.\d{2}\.\d{2}|\d{8}))/i);
  const nbs = nbsMatch ? nbsMatch[1].replace(/\./g, '') : null;

  let ncm = null;
  if (!nbs) {
    const ncmRot = raw.match(/\bncm\s*[:#-]?\s*(\d{4}(?:\.?\d{2}){0,2})\b/i);
    const ncmPont = raw.match(/\b(\d{4}\.\d{2}\.\d{2})\b/);
    if (ncmRot) ncm = ncmRot[1].replace(/\./g, '');
    else if (ncmPont) ncm = ncmPont[1].replace(/\./g, '');
  }

  const cctMatch = raw.match(/\bcclasstrib\s*[:#-]?\s*(\d{6})\b/i);
  const cstMatch = raw.match(/\bcst\s*[:#-]?\s*(\d{3})\b/i);
  const anoMatch = raw.match(/\b(202[6-9]|203[0-3])\b/);

  let anexo = null;
  const anexoNum = raw.match(/\b(?:anexo|annex|anhang|annexe)\s*(1[0-5]|[1-9])\b/i);
  const anexoRom = raw.match(/\b(?:anexo|annex|anhang|annexe)\s+(xv|xiv|xiii|xii|xi|x|ix|viii|vii|vi|v|iv|iii|ii|i)\b/i);
  if (anexoNum) anexo = anexoNum[1];
  else if (anexoRom) anexo = String(ROMANO_MAP[anexoRom[1].toUpperCase()]);

  const redMatch =
    raw.match(/\b(?:reducao|redução|reduction|reduccion|reducción|ermassigung|ermäßigung|desconto)\s*(?:de\s*)?(\d{1,3})\s*%?/i) ||
    raw.match(/\b(30|60|100)\s*%\s*(?:de\s+)?(?:reducao|redução|reduction)/i);

  const valor = extrairValorReais(raw);
  const regime = /\bhibrid[oa]\b/.test(n)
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
    anexo,
    valor,
    reducaoPct: redMatch ? Number(redMatch[1]) : null,
    regime,
  };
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

  if (/\b(saldo\s+credor|saldos\s+credores|credito\s+acumulado|creditos\s+acumulados|ressarcimento\s+de\s+icms)\b/.test(n)) {
    return { ...base, intent: 'SALDOS_CREDORES' };
  }
  if (/\b(simular|simule|simulacao|simulate|simuler|berechnen|calcular\s+(ibs|cbs|imposto|reforma|tributo))\b/.test(n) || (ent.valor !== null && /\b(ibs|cbs|imposto\s+seletivo|reforma)\b/.test(n))) {
    return { ...base, intent: 'SIMULAR_CALCULO' };
  }
  if (/\b(cashback|devolucao\s+(personalizada|de\s+tributo|ibs|cbs)|cadunico|baixa\s+renda|botijao\s+de\s+gas)\b/.test(n)) {
    return { ...base, intent: 'CASHBACK' };
  }
  if (/\b(split\s*payment|pagamento\s+dividido|liquidacao\s+financeira)\b/.test(n)) {
    return { ...base, intent: 'SPLIT_PAYMENT' };
  }
  if (/\b(cesta\s+basica|aliquota\s+zero|basic\s+food\s+basket|panier\s+de\s+base|grundnahrungsmittel|arroz|feijao)\b/.test(n)) {
    return { ...base, intent: 'CONSULTA_ANEXO', anexo: '1' };
  }
  if (/\b(imposto\s+seletivo|imposto\s+do\s+pecado|selective\s+tax|impuesto\s+selectivo|selektive\s+steuer|taxe\s+selective)\b/.test(n)) {
    return { ...base, intent: 'IMPOSTO_SELETIVO' };
  }
  if (/\b(simples\s+nacional|regime\s+hibrido|guia\s+das|recolhimento\s+no\s+das|dentro\s+do\s+das|mei|simei)\b/.test(n)) {
    return { ...base, intent: 'SIMPLES_NACIONAL' };
  }
  if (/\b(itcmd|heranca|doacao\s+causa\s+mortis|imposto\s+sobre\s+heranca)\b/.test(n)) {
    return { ...base, intent: 'ITCMD' };
  }
  if (/\b(comite\s+gestor|cg-?ibs|lc\s*227|plp\s*108)\b/.test(n)) {
    return { ...base, intent: 'COMITE_GESTOR' };
  }
  if (/\b(nota\s+tecnica|nf-?e|nfc-?e|nfs-?e|ct-?e|dfe|df-e|danfse)\b/.test(n)) {
    return { ...base, intent: 'NOTA_FISCAL_DFE' };
  }
  if (/\b(novidade|tramitacao|plp|projeto\s+de\s+lei|camara|senado)\b/.test(n)) {
    return { ...base, intent: 'NOVIDADES' };
  }
  if (/\b(transicao|cronograma|transition|transicion|ubergang|quando\s+comeca|quando\s+entra|o\s+que\s+muda)\b/.test(n) || ent.ano) {
    return { ...base, intent: 'CRONOGRAMA_TRANSICAO' };
  }
  return { ...base, intent: 'CONCEITO' };
}
