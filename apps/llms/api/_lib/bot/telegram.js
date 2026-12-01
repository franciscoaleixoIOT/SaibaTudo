// Adaptador do Telegram + formatação HTML + contexto/limites por conversa para o bot @SaibaTudoLLMNetBot.
// Autocontido dentro de apps/llms/ (regra 1 do monorepo). Nunca registra token, texto nem id em claro.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { JANELAS, createSlidingWindow } from '../ratelimit.js';

export const API_TELEGRAM = 'https://api.telegram.org';
export const CABECALHO_SEGREDO = 'x-telegram-bot-api-secret-token';
export const CABECALHO_CONSULTA = 'x-saibatudo-consulta';
export const LIMITE_TELEGRAM = 4000;
export const TTL_CONVERSA_MS = 30 * 60_000;
const ESPERA_RETENTATIVA_MS = 500;

export function lerConfigTelegram(env = process.env) {
  const ids = String(env.BOT_TELEGRAM_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return { token: (env.BOT_TELEGRAM_TOKEN ?? '').trim(), segredo: (env.BOT_TELEGRAM_SECRET ?? '').trim(), ids: new Set(ids) };
}

export function idAutorizado(ids, remetenteId) {
  if (!ids || ids.size === 0) return false;
  return ids.has('*') || ids.has(String(remetenteId));
}

export function verificarSegredo(request, segredo) {
  if (!segredo) return false;
  const recebido = request.headers.get(CABECALHO_SEGREDO);
  if (typeof recebido !== 'string') return false;
  const a = Buffer.from(recebido, 'utf8');
  const b = Buffer.from(segredo, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

const idStr = (v) => (v === undefined || v === null ? null : String(v));

export function lerUpdate(update) {
  if (!update || typeof update !== 'object' || !Number.isInteger(update.update_id)) return null;
  const eventoId = `tg:${update.update_id}`;
  const m = update.message;
  if (m && typeof m === 'object' && typeof m.text === 'string' && m.chat?.type === 'private' && m.from?.id != null) {
    return { canal: 'telegram', remetenteId: idStr(m.from.id), conversaId: idStr(m.chat.id), texto: m.text, acao: null, idioma: m.from.language_code ?? 'pt-BR', eventoId, callbackId: null };
  }
  const cb = update.callback_query;
  if (cb && typeof cb === 'object' && typeof cb.data === 'string' && cb.from?.id != null && cb.message?.chat?.id != null) {
    return { canal: 'telegram', remetenteId: idStr(cb.from.id), conversaId: idStr(cb.message.chat.id), texto: null, acao: cb.data, idioma: cb.from.language_code ?? 'pt-BR', eventoId, callbackId: idStr(cb.id) };
  }
  return null;
}

export const escaparHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const textoSemHtml = (html) => String(html ?? '').replace(/<\/?[a-z]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export function dividir(texto, limite = LIMITE_TELEGRAM) {
  const s = String(texto ?? '');
  if (s.length <= limite) return [s];
  const partes = [];
  let i = 0;
  while (i < s.length) {
    if (s.length - i <= limite) { partes.push(s.slice(i)); break; }
    let corte = s.lastIndexOf('\n', i + limite);
    if (corte <= i) corte = i + limite;
    const abre = s.lastIndexOf('<', corte - 1);
    const fecha = s.lastIndexOf('>', corte - 1);
    if (abre > fecha && abre > i) corte = abre;
    partes.push(s.slice(i, corte));
    i = s[corte] === '\n' ? corte + 1 : corte;
  }
  return partes;
}

function blocoHtml(b) {
  if (!b || typeof b !== 'object') return '';
  if (b.tipo === 'texto') return escaparHtml(b.texto);
  if (b.tipo === 'aviso') return `⚠️ ${escaparHtml(b.texto)}`;
  if (b.tipo === 'lista') {
    const tit = b.titulo ? `<b>${escaparHtml(b.titulo)}</b>\n` : '';
    return tit + (b.itens ?? []).map((x) => `• ${escaparHtml(x)}`).join('\n');
  }
  if (b.tipo === 'tabela') {
    const linhas = [];
    if (Array.isArray(b.cabecalho) && b.cabecalho.length) linhas.push(`<b>${b.cabecalho.map(escaparHtml).join(' | ')}</b>`);
    for (const l of b.linhas ?? []) linhas.push(`• ${l.map(escaparHtml).join(': ')}`);
    return linhas.join('\n');
  }
  return '';
}

export function paraTelegramHtml({ titulo = null, blocos = [], rodape = '' }) {
  const pedacos = [];
  if (titulo) pedacos.push(`<b>${escaparHtml(titulo)}</b>`);
  for (const b of blocos) {
    const h = blocoHtml(b);
    if (h) pedacos.push(h);
  }
  const corpo = pedacos.join('\n\n');
  const rod = rodape ? `<i>${escaparHtml(rodape)}</i>` : '';
  const partes = dividir(corpo, LIMITE_TELEGRAM - 12);
  if (rod) {
    const ult = partes.at(-1);
    if (ult.length + rod.length + 2 <= LIMITE_TELEGRAM - 12) partes[partes.length - 1] = `${ult}\n\n${rod}`;
    else partes.push(rod);
  }
  if (partes.length === 1) return partes;
  return partes.map((p, i) => `(${i + 1}/${partes.length}) ${p}`);
}

export function tecladoInline(botoes) {
  if (!Array.isArray(botoes) || !botoes.length) return undefined;
  return {
    inline_keyboard: botoes.map((b) => {
      if (b.webApp) return [{ text: b.rotulo, web_app: { url: b.webApp } }];
      if (b.url) return [{ text: b.rotulo, url: b.url }];
      return [{ text: b.rotulo, callback_data: b.acao }];
    }),
  };
}

export function criarClienteTelegram({ token, fetchFn = (...a) => globalThis.fetch(...a), esperar = (ms) => new Promise((r) => setTimeout(r, ms)), log = () => {} }) {
  async function chamar(metodo, corpo) {
    try {
      const r = await fetchFn(`${API_TELEGRAM}/bot${token}/${metodo}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      return r.ok ? { ok: true, status: r.status } : { ok: false, status: r.status };
    } catch {
      return { ok: false, status: 0 };
    }
  }
  return {
    async enviar(chatId, html, { botoes = [] } = {}) {
      const corpo = { chat_id: chatId, text: html, parse_mode: 'HTML', disable_web_page_preview: true };
      const teclado = tecladoInline(botoes);
      if (teclado) corpo.reply_markup = teclado;
      let ultimo = { ok: false, status: 0 };
      for (let t = 0; t < 2; t++) {
        if (t > 0) await esperar(ESPERA_RETENTATIVA_MS);
        ultimo = await chamar('sendMessage', corpo);
        if (ultimo.ok) return true;
        if (ultimo.status === 400) break;
      }
      if (ultimo.status === 400) {
        const { parse_mode: _ign, ...simples } = corpo;
        simples.text = textoSemHtml(html);
        ultimo = await chamar('sendMessage', simples);
        if (ultimo.ok) return true;
      }
      log({ evt: 'bot_envio_falhou', status: ultimo.status });
      return false;
    },
    async responderCallback(callbackId, texto = '') {
      return (await chamar('answerCallbackQuery', { callback_query_id: callbackId, text: texto })).ok;
    },
  };
}

export const hashConversa = (id, chave = 'llms-bot') => createHmac('sha256', String(chave || 'llms-bot')).update(String(id)).digest('hex');

export function criarConversas({ shared = null, now = () => Date.now(), ttlMs = TTL_CONVERSA_MS, chave = 'llms-bot' } = {}) {
  const mem = new Map();
  const vistos = new Map();
  const wMin = createSlidingWindow({ windowMs: JANELAS.MINUTO, now });
  const wDia = createSlidingWindow({ windowMs: JANELAS.DIA, now });
  const ttlS = String(Math.max(1, Math.round(ttlMs / 1000)));
  const hk = (id) => hashConversa(id, chave);

  return {
    async obter(id) {
      const h = hk(id);
      const local = mem.get(h);
      if (local) {
        if (now() - local.guardadoEm <= ttlMs) return local;
        mem.delete(h);
      }
      if (shared?.ativo?.()) {
        try {
          const r = await shared.executar([['GET', `bot:llms:ctx:${h}`]]);
          const raw = r?.[0]?.result;
          if (typeof raw === 'string') {
            const parsed = JSON.parse(raw);
            if (parsed && now() - (parsed.guardadoEm ?? 0) <= ttlMs) { mem.set(h, parsed); return parsed; }
          }
        } catch { /* falha aberta */ }
      }
      return null;
    },
    async guardar(id, ctx) {
      const h = hk(id);
      const reg = { ...ctx, guardadoEm: now() };
      mem.set(h, reg);
      if (shared?.ativo?.()) {
        try { await shared.executar([['SET', `bot:llms:ctx:${h}`, JSON.stringify(reg), 'EX', ttlS]]); } catch { /* falha aberta */ }
      }
    },
    async apagar(id) {
      const h = hk(id);
      mem.delete(h);
      if (shared?.ativo?.()) {
        try { await shared.executar([['DEL', `bot:llms:ctx:${h}`]]); } catch { /* falha aberta */ }
      }
    },
    async jaVisto(eventoId) {
      const t = now();
      for (const [k, ts] of vistos) if (t - ts > ttlMs) vistos.delete(k);
      if (vistos.has(eventoId)) return true;
      vistos.set(eventoId, t);
      if (shared?.ativo?.()) {
        try {
          const r = await shared.executar([['SET', `bot:llms:evt:${hk(eventoId)}`, '1', 'EX', ttlS, 'NX']]);
          if (r && r[0]?.result === null) return true;
        } catch { /* falha aberta */ }
      }
      return false;
    },
    async limiteExcedido(id, { porMin, porDia }) {
      const h = hk(id);
      if (!wMin.check(h, porMin).allowed || !wDia.check(h, porDia).allowed) return true;
      wMin.record(h); wDia.record(h);
      if (shared?.ativo?.()) {
        try {
          const m = await shared.hit(`bot:llms:min:${h}`, 60, porMin);
          if (m && !m.allowed) return true;
          const d = await shared.hit(`bot:llms:dia:${h}`, 86400, porDia);
          if (d && !d.allowed) return true;
        } catch { /* falha aberta */ }
      }
      return false;
    },
  };
}
