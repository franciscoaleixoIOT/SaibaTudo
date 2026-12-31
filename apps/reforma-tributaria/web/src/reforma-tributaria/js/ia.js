// IA da nuvem: pergunta, texto da resposta e citações (usado pelo assistente e pelo simulador).
// Pergunta à IA da nuvem. Se ela estava dormindo (o servidor gratuito dorme sem uso), espera ligar e pergunta de novo uma única vez.
// A espera consulta só o nosso /api/health: nada da pessoa vai junto.
import { semDadoPessoal } from './seguranca.js';

const ASK = '/reforma-tributaria/api/ask';
const SAUDE = '/reforma-tributaria/api/health?ia=1';
export const CADA_MS = 8000;
export const ATE_MS = 180_000;
const FALHA_LENTA_MS = 20_000; // falha rápida é cota ou credencial: repetir não adianta. Falha lenta é servidor acordando.

/**
 * @param {object} corpo o que vai para /api/ask (CPF e CNPJ saem da pergunta e da anterior aqui, antes do envio)
 * @param {{ aoEsperar?: () => void, continuar?: () => boolean }} op aoEsperar roda uma vez, quando a IA diz que está ligando
 * @returns {Promise<{ ok: boolean, d: object|null }>}
 */
export async function perguntarIa(corpo, { aoEsperar = () => {}, continuar = () => true, fetch: buscar = (...a) => globalThis.fetch(...a), now = () => Date.now(), dormir = (ms) => new Promise((ok) => setTimeout(ok, ms)) } = {}) {
  const limpo = { ...corpo, q: semDadoPessoal(corpo.q), ...(corpo.anterior ? { anterior: { ...corpo.anterior, q: semDadoPessoal(corpo.anterior.q) } } : {}) };
  const perguntar = async () => {
    const r = await buscar(ASK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(limpo) });
    const d = await r.json().catch(() => null);
    return { ok: Boolean(r.ok && d?.ok && d.answer), d };
  };
  const inicio = now();
  const primeira = await perguntar();
  if (primeira.ok || primeira.d?.error !== 'upstream_failed') return primeira;
  const lenta = now() - inicio >= FALHA_LENTA_MS;
  const fim = now() + ATE_MS;
  let dormia = false;
  while (continuar()) {
    const ia = await buscar(SAUDE).then((r) => r.json()).then((j) => j?.ia, () => null);
    if (ia === 'pronta') return dormia || lenta ? perguntar() : primeira;
    if (ia !== 'ligando') return primeira;
    if (!dormia) { dormia = true; aoEsperar(); }
    if (now() + CADA_MS > fim) return primeira;
    await dormir(CADA_MS);
  }
  return primeira;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function formatarInlineIa(linha, trechosMapa) {
  let html = esc(linha).replace(/\*\*([^*\n]{1,160})\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\[([A-Za-z0-9._-]{3,80})\]/g, (m, id) => (
    trechosMapa.has(id)
      ? `<button type="button" class="ia-citacao-chip" data-trecho-id="${esc(id)}" aria-expanded="false">[${esc(id)}]</button>`
      : m
  ));
  return html;
}

export function renderTextoIa(texto, trechosMapa) {
  const linhas = String(texto || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let listaTipo = null;
  const fecharLista = () => { if (listaTipo) { out.push(`</${listaTipo}>`); listaTipo = null; } };
  for (const bruta of linhas) {
    const l = bruta.trim();
    if (!l) { fecharLista(); continue; }
    const mUl = l.match(/^(?:[-•*])\s+(.+)$/);
    const mOl = l.match(/^\d+[.)]\s+(.+)$/);
    if (mUl) {
      if (listaTipo !== 'ul') { fecharLista(); out.push('<ul>'); listaTipo = 'ul'; }
      out.push(`<li>${formatarInlineIa(mUl[1], trechosMapa)}</li>`);
    } else if (mOl) {
      if (listaTipo !== 'ol') { fecharLista(); out.push('<ol>'); listaTipo = 'ol'; }
      out.push(`<li>${formatarInlineIa(mOl[1], trechosMapa)}</li>`);
    } else {
      fecharLista();
      out.push(`<p>${formatarInlineIa(l, trechosMapa)}</p>`);
    }
  }
  fecharLista();
  return out.join('');
}

/** Resposta da IA pronta para a tela. `trechosMapa`: id → trecho; só citação que está nele vira botão. */
export function htmlRespostaIa(d, { rotModo = '', aviso = '', trechosMapa = new Map() } = {}) {
  return `<div class="ia-box"><div class="ia-box-titulo">${esc(d.model || 'SaibaTudo IA')}${rotModo ? ` · ${esc(rotModo)}` : ''}</div><div class="ia-box-corpo">${renderTextoIa(d.answer, trechosMapa)}</div><div class="ia-trecho-detalhe"></div><small>${esc(aviso)}</small></div>`;
}

/** Tocar numa citação abre o trecho oficial embaixo da resposta; tocar de novo fecha. */
export function ligarCitacoes(area, trechosMapa) {
  area.querySelector('.ia-box-corpo')?.addEventListener('click', (ev) => {
    const chip = ev.target.closest('button[data-trecho-id]');
    if (!chip) return;
    const tid = chip.dataset.trechoId;
    const tObj = trechosMapa.get(tid);
    const det = area.querySelector('.ia-trecho-detalhe');
    if (!tObj || !det) return;
    const aberto = chip.getAttribute('aria-expanded') === 'true';
    area.querySelectorAll('button[data-trecho-id]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
    if (aberto) { det.innerHTML = ''; return; }
    chip.setAttribute('aria-expanded', 'true');
    det.innerHTML = `<div class="ia-trecho-expandido"><strong>${esc(tObj.titulo || tid)}${tObj.referenciaLegal ? ` (${esc(tObj.referenciaLegal)})` : ''}</strong><p>${esc(tObj.textoPt || tObj.texto || '')}</p></div>`;
  });
}
