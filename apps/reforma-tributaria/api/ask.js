// POST /reforma-tributaria/api/ask — explicação por IA ancorada em trechos oficiais + verificador de fidelidade.
import { avaliarSegurancaFiscal } from '../web/src/reforma-tributaria/js/seguranca.js';
import { verificarFidelidade } from './_lib/fidelidade.js';

function lerSseGradio(sseText) {
  let ultimo = null;
  for (const bloco of String(sseText || '').split(/\r?\n\r?\n/)) {
    const linhas = bloco.split(/\r?\n/);
    const ev = (linhas.find((l) => l.startsWith('event:')) || '').slice(6).trim();
    const dado = (linhas.find((l) => l.startsWith('data:')) || '').slice(5).trim();
    if (ev === 'complete' && dado) {
      try { ultimo = JSON.parse(dado)?.[0] ?? null; } catch { /* ignora */ }
    }
  }
  return ultimo;
}

export async function chamarSpace({ spaceUrl, token, q, context, trechos, idioma = 'pt-BR', fetchFn = globalThis.fetch }) {
  const base = spaceUrl.replace(/\/+$/, '');
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  const r1 = await fetchFn(`${base}/gradio_api/call/ask`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ data: [q, context, JSON.stringify(trechos), idioma] }),
  });
  if (!r1.ok) throw new Error(`space_post_${r1.status}`);
  const { event_id: eventId } = await r1.json();
  if (!eventId) throw new Error('space_no_event_id');
  const r2 = await fetchFn(`${base}/gradio_api/call/ask/${eventId}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r2.ok) throw new Error(`space_sse_${r2.status}`);
  return lerSseGradio(await r2.text());
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method_not_allowed' }); return; }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const q = String(body.q || '').trim().slice(0, 300);
  const context = String(body.context || '').trim().slice(0, 3600);
  const idioma = ['pt-BR', 'en', 'es', 'de', 'fr'].includes(body.idioma) ? body.idioma : 'pt-BR';
  const trechos = Array.isArray(body.trechos)
    ? body.trechos.slice(0, 6).filter((t) => t && typeof t.id === 'string' && typeof t.texto === 'string').map((t) => ({ id: t.id.slice(0, 80), texto: t.texto.slice(0, 1200) }))
    : [];

  if (q.length < 3 || body.v !== 1) { res.status(400).json({ ok: false, error: 'bad_request' }); return; }
  if (avaliarSegurancaFiscal(q).recusar) { res.status(422).json({ ok: false, error: 'seguranca_fiscal' }); return; }

  const spaceUrl = process.env.HF_ASK_SPACE_URL || '';
  const token = process.env.HF_TOKEN || '';
  if (process.env.ASK_ENABLED !== '1' || !spaceUrl || !token) {
    res.status(503).json({ ok: false, error: 'disabled' });
    return;
  }

  try {
    const out = await chamarSpace({ spaceUrl, token, q, context, trechos, idioma });
    if (!out || out.ok !== true || typeof out.answer !== 'string') {
      res.status(502).json({ ok: false, error: 'provider_error' });
      return;
    }
    const ver = verificarFidelidade({ pergunta: q, contexto: context, trechos, resposta: out.answer });
    if (!ver.ok) {
      res.status(422).json({ ok: false, error: 'rejected', motivo: ver.motivo });
      return;
    }
    res.status(200).json({
      ok: true,
      answer: out.answer.trim(),
      model: out.model || process.env.ASK_MODEL_VERSION || 'SaibaTudo Reforma Tributária IA',
      fontes: ver.fontes,
    });
  } catch {
    res.status(502).json({ ok: false, error: 'upstream_failed' });
  }
}

export const config = { maxDuration: 50 };
