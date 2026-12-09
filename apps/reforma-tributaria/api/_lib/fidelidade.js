// Verificador server-side de fidelidade da resposta da IA (espelho rigoroso do Eleições 2026 e Química).
// Garante: (1) nenhum percentual, ano ou artigo inventado fora das fontes oficiais carregadas no servidor,
// (2) nenhuma citação [id] inventada, (3) recusa de qualquer conteúdo de fraude/sonegação fiscal.
import { avaliarSegurancaFiscal } from '../../web/src/reforma-tributaria/js/seguranca.js';

const RE_PCT = /(?<![a-z0-9])([+-]?\d+(?:[.,]\d+)?)\s*%/gi;
const RE_ANO = /\b(20\d{2})\b/g;
const RE_CITACAO = /\[([a-z0-9][a-z0-9._-]{2,60})\]/gi;
const RE_ART = /\b(?:arts?\.?|artigos?)\s*(\d+[a-z-]*)\b/gi;
const RE_ART_RANGE = /\b(?:arts?\.?|artigos?)\s*(\d+)\s*(?:a|e|–|-)\s*(\d+)\b/gi;

function extrairSet(texto, rx) {
  const set = new Set();
  for (const m of String(texto || '').matchAll(rx)) {
    set.add(m[1].replace(',', '.').toLowerCase());
  }
  return set;
}

function extrairArtigos(texto) {
  const s = String(texto || '');
  const set = extrairSet(s, RE_ART);
  for (const m of s.matchAll(RE_ART_RANGE)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > 0 && b >= a && b - a <= 40) {
      for (let k = a; k <= b; k++) set.add(String(k));
    }
  }
  return set;
}

export function verificarFidelidade({ pergunta = '', contexto = '', trechos = [], resposta = '' }) {
  const r = String(resposta || '').trim();
  if (!r || r.length < 12) return { ok: false, motivo: 'resposta_vazia' };
  if (avaliarSegurancaFiscal(pergunta).recusar || avaliarSegurancaFiscal(r).recusar) {
    return { ok: false, motivo: 'seguranca_fiscal' };
  }

  // Evidência ancorada SOMENTE no contexto oficial + trechos oficiais (NUNCA confia em números trazidos só pela pergunta!)
  const corpusFonte = [contexto, ...trechos.map((t) => `${t.id || ''} ${t.texto || ''}`)].join('\n');
  const idsValidos = new Set(trechos.map((t) => String(t.id || '').toLowerCase()).filter(Boolean));

  const pctsFonte = extrairSet(corpusFonte, RE_PCT);
  for (const p of extrairSet(r, RE_PCT)) {
    if (!pctsFonte.has(p)) return { ok: false, motivo: 'percentual_sem_fonte', detalhe: `${p}%` };
  }

  const anosFonte = extrairSet(corpusFonte, RE_ANO);
  for (const a of extrairSet(r, RE_ANO)) {
    if (!anosFonte.has(a)) return { ok: false, motivo: 'ano_sem_fonte', detalhe: a };
  }

  const artsFonte = extrairArtigos(corpusFonte);
  for (const art of extrairArtigos(r)) {
    if (!artsFonte.has(art)) return { ok: false, motivo: 'artigo_sem_fonte', detalhe: `art. ${art}` };
  }

  const citacoes = [];
  for (const m of r.matchAll(RE_CITACAO)) {
    const id = m[1].toLowerCase();
    if (idsValidos.size > 0 && !idsValidos.has(id)) {
      return { ok: false, motivo: 'citacao_inventada', detalhe: id };
    }
    citacoes.push(m[1]);
  }

  return { ok: true, fontes: [...new Set(citacoes)] };
}
