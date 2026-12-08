// NLU local determinístico (5 idiomas) + extração exata de códigos (NCM, NBS, CST, cClassTrib, Anexo, Ano, Valor).
import { avaliarSegurancaFiscal, normalizar } from './seguranca.js';

export const INTENTS = [
  'RECUSA_FRAUDE',
  'SIMULAR_CALCULO',
  'CONSULTA_NCM',
  'CONSULTA_CCLASSTRIB',
  'CONSULTA_CST',
  'CONSULTA_ANEXO',
  'CRONOGRAMA_TRANSICAO',
  'CASHBACK',
  'SPLIT_PAYMENT',
  'SIMPLES_NACIONAL',
  'IMPOSTO_SELETIVO',
  'COMITE_GESTOR',
  'NOTA_FISCAL_DFE',
  'NOVIDADES',
  'CONCEITO',
  'DESCONHECIDA',
];

function extrairValorReais(texto) {
  const m = /(?:r\$\s*|brl\s*)(\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)|(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:reais|brl)\b/i.exec(texto);
  if (!m) return null;
  let raw = (m[1] || m[2] || '').replace(/\s+/g, '');
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(raw)) raw = raw.replace(/\./g, '').replace(',', '.');
  else if (raw.includes(',') && !raw.includes('.')) raw = raw.replace(',', '.');
  const v = Number(raw);
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function parsePergunta(pergunta) {
  const original = String(pergunta ?? '').trim().slice(0, 300);
  const n = normalizar(original);
  const base = {
    intent: 'DESCONHECIDA',
    textoOriginal: original,
    ncm: null,
    cClassTrib: null,
    cst: null,
    anexo: null,
    ano: null,
    valor: null,
    reducao: null,
    seguranca: null,
  };
  if (!n) return base;

  // 1. Segurança fiscal sempre primeiro
  const seg = avaliarSegurancaFiscal(original);
  if (seg.recusar) return { ...base, intent: 'RECUSA_FRAUDE', seguranca: seg };

  // 2. Extração exata de entidades estruturadas
  const mAno = /\b(2026|2027|2028|2029|2030|2031|2032|2033)\b/.exec(n);
  if (mAno) base.ano = Number(mAno[1]);

  const mValor = extrairValorReais(original);
  if (mValor != null) base.valor = mValor;

  const mRed = /\b(30|60|100)\s*(?:%|por cento|percent)\b/.exec(n);
  if (mRed) base.reducao = Number(mRed[1]);

  const mNcm = /\bncm\s*[:#-]?\s*(\d{4,8})\b/.exec(n) || /\b(\d{4}\.\d{2}\.\d{2}|\d{8})\b/.exec(original);
  if (mNcm) base.ncm = mNcm[1].replace(/\D/g, '');

  const mCct = /\bcclasstrib\s*[:#-]?\s*(\d{6})\b/.exec(n) || (/\b(cclasstrib|classificacao tributaria)\b/.test(n) && /\b(\d{6})\b/.exec(n));
  if (mCct) base.cClassTrib = mCct[1];

  const mCst = /\bcst\s*[:#-]?\s*(\d{3})\b/.exec(n);
  if (mCst) base.cst = mCst[1];

  const mAnx = /\b(?:anexo|annex|anhang|annexe)\s+([ivx]{1,4}|\d{1,2})\b/i.exec(n);
  if (mAnx) {
    const rom = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15 };
    const tok = mAnx[1].toLowerCase();
    base.anexo = String(rom[tok] ?? Number(tok));
  }

  // 3. Roteamento determinístico por intenção
  if (base.valor != null && /\b(simular|simule|calcular|calcule|quanto pago|quanto custa|simulate|calculate|berechnen|simuler|ibs|cbs)\b/.test(n)) {
    return { ...base, intent: 'SIMULAR_CALCULO' };
  }
  if (base.ncm) return { ...base, intent: 'CONSULTA_NCM' };
  if (base.cClassTrib) return { ...base, intent: 'CONSULTA_CCLASSTRIB' };
  if (base.cst) return { ...base, intent: 'CONSULTA_CST' };
  if (base.anexo || /\b(cesta basica|basic food basket|grundwarenkorb|panier de base|aliquota zero|zero rate)\b/.test(n)) {
    return { ...base, intent: 'CONSULTA_ANEXO', anexo: base.anexo || '1' };
  }
  if (/\b(cashback|devolucao|cadunico|baixa renda)\b/.test(n)) return { ...base, intent: 'CASHBACK' };
  if (/\b(split payment|pagamento dividido|liquidacao financeira)\b/.test(n)) return { ...base, intent: 'SPLIT_PAYMENT' };
  if (/\b(simples nacional|mei\b|microempresa|das\b|regime hibrido)\b/.test(n)) return { ...base, intent: 'SIMPLES_NACIONAL' };
  if (/\b(imposto seletivo|imposto do pecado|selective tax|impuesto selectivo|selektive steuer|taxe selective)\b/.test(n)) return { ...base, intent: 'IMPOSTO_SELETIVO' };
  if (/\b(cg ibs|cgibs|comite gestor|lc 227|plp 108|itcmd|heranca|doacao|management committee|verwaltungskomitee)\b/.test(n)) return { ...base, intent: 'COMITE_GESTOR' };
  if (/\b(nota fiscal|nf e|nfe|nfce|nfse|danfe|nota tecnica|nt 2025|nt 2026|cst\b|cclasstrib|xml|dfe|df e)\b/.test(n)) return { ...base, intent: 'NOTA_FISCAL_DFE' };
  if (/\b(novidade|novidades|tramitacao|camara|senado|dou|ultimas|recentes|projeto de lei|plp)\b/.test(n)) return { ...base, intent: 'NOVIDADES' };
  if (base.ano || /\b(transicao|cronograma|quando comeca|quando entra|calendario|aliquota teste|transition|ubergang|fases)\b/.test(n)) {
    return { ...base, intent: 'CRONOGRAMA_TRANSICAO' };
  }
  if (/\b(ibs|cbs|iva|reforma|aliquota|reducao|saude|educacao|medicamento|profissao|advogado|medico|engenheiro|contador|combustivel|imovel|credito|nao cumulatividade|lc 214|ec 132|tax reform|steuerreform|reforme fiscale)\b/.test(n)) {
    return { ...base, intent: 'CONCEITO' };
  }
  return base;
}
