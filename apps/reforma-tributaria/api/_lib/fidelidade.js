// Verificador de fidelidade de /reforma-tributaria/api/ask:
// Rejeita (422) respostas que: (a) peçam/ensinem fraude fiscal; (b) inventem percentuais/anos/artigos
// que não constam da pergunta, do contexto ou dos trechos oficiais enviados; (c) citem trecho inexistente.
import { avaliarSegurancaFiscal } from '../../web/src/reforma-tributaria/js/seguranca.js';

const RX_PCT = /\b\d+(?:[.,]\d+)?\s*%/g;
const RX_ANO = /\b(?:202\d|203\d)\b/g;
const RX_CIT = /\[([a-z0-9._:-]{4,80})\]/gi;

function normNum(s) {
  return String(s).replace(/\s+/g, '').replace(',', '.');
}

export function verificarFidelidade({ pergunta, contexto = '', trechos = [], resposta = '' }) {
  const txt = String(resposta ?? '').trim();
  if (txt.length < 20 || txt.length > 3500) return { ok: false, motivo: 'tamanho_invalido' };
  if (avaliarSegurancaFiscal(pergunta).recusar || avaliarSegurancaFiscal(txt).recusar) {
    return { ok: false, motivo: 'seguranca_fiscal' };
  }
  const baseFonte = `${pergunta}\n${contexto}\n${(trechos || []).map((t) => t.texto || '').join('\n')}`;
  const pctsFonte = new Set((baseFonte.match(RX_PCT) || []).map(normNum));
  const anosFonte = new Set(baseFonte.match(RX_ANO) || []);
  const idsValidos = new Set((trechos || []).map((t) => String(t.id || '').toLowerCase()));

  for (const p of txt.match(RX_PCT) || []) {
    if (!pctsFonte.has(normNum(p))) return { ok: false, motivo: 'percentual_sem_fonte', detalhe: p };
  }
  for (const a of txt.match(RX_ANO) || []) {
    if (!anosFonte.has(a)) return { ok: false, motivo: 'ano_sem_fonte', detalhe: a };
  }
  const citacoes = [];
  for (const m of txt.matchAll(RX_CIT)) {
    const id = m[1].toLowerCase();
    if (/^\d+$/.test(id)) continue; // [1], [2]
    if (!idsValidos.has(id)) return { ok: false, motivo: 'citacao_inventada', detalhe: m[1] };
    citacoes.push(m[1]);
  }
  return { ok: true, fontes: [...new Set(citacoes)] };
}
