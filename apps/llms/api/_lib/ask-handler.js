// Núcleo do POST /api/ask (Request/Response padrão): explicação gerada, ANCORADA no contexto do gráfico e nos trechos das seções que o app
// enviou. Provedor principal: Space privado do Hugging Face (ZeroGPU). Reserva (10/12/2026): endpoint no Modal, com orçamento diário próprio
// e baixo, usado só quando o Space falha (cota do dia esgotada, fora do ar, tempo esgotado, orçamento do dia). A resposta só sai se passar
// no MESMO verificador (fidelidade.js), venha de onde vier. O TEXTO DA PERGUNTA E A RESPOSTA NUNCA SÃO REGISTRADOS em log.
// Porte do ask-handler.js da química, sem a segurança química.
import { createHash } from 'node:crypto';
import { askAtivo, askTemHf, askTemModal, readConfig } from './config.js';
import { createSharedLimiter, orcamentoComCompartilhado } from './compartilhado.js';
import { temDadoPessoal } from './dadopessoal.js';
import { verificarFidelidade } from './fidelidade.js';
import { avaliarCors, clientIp, json, readJsonBody } from './http.js';
import { createCache, normalizeQuestion } from './cache.js';
import { createDailyBudget, createSlidingWindow, JANELAS } from './ratelimit.js';
import { MAX_ASK_BODY_BYTES, MAX_ASK_CONTEXT, validateAskBody } from './validate.js';

const MODO_ROTULO = {
  intuitivo: 'explicação intuitiva e simples',
  passo_a_passo: 'passo a passo numerado sem inventar números',
  matematico: 'explicação com notação matemática simples usando apenas números enviados',
};

/** Injeta diretiva curta de modo no contexto quando diferente do padrão (retrocompatível com Space e Modal). */
export function contextoComModo(context, modo = 'intuitivo') {
  const base = context || '';
  if (!modo || modo === 'intuitivo') return base;
  const cab = `DIRETRIZ_LLMS modo=${modo} (${MODO_ROTULO[modo] ?? modo}).`;
  if (!base) return cab.slice(0, MAX_ASK_CONTEXT);
  const limite = Math.max(0, MAX_ASK_CONTEXT - cab.length - 1);
  return limite > 0 ? `${cab}\n${base.slice(0, limite)}` : cab.slice(0, MAX_ASK_CONTEXT);
}

export function defaultLog(evento) {
  // Whitelist de campos: status, latência, cache, client, motivo, provedor e por que a reserva entrou — nunca pergunta, resposta, IP ou iid.
  const { evt, status, ms, cache, client, err, provider, reserva } = evento;
  console.log(JSON.stringify({ evt, status, ms, cache, client, err, provider, reserva }));
}

/** Estado em memória da instância (limitadores, orçamento, cache, requisições em andamento). */
const resumo = (texto) => createHash('sha256').update(String(texto)).digest('hex');

export function createAskState({ now = Date.now, cacheMax = 500, cacheTtlMs = 3600_000, shared = null } = {}) {
  const compartilhado = shared ?? createSharedLimiter({ now });
  return {
    shared: compartilhado,
    ipWindow: createSlidingWindow({ windowMs: JANELAS.MINUTO, now }),
    iidWindow: createSlidingWindow({ windowMs: JANELAS.DIA, now }),
    // orçamento dedicado do LLMs no Hugging Face (evita colisão com Química/Reforma no mesmo Redis) e outro para a reserva no Modal
    budgetHf: orcamentoComCompartilhado(createDailyBudget({ now }), compartilhado, 'ask-hf-llms'),
    budgetModal: orcamentoComCompartilhado(createDailyBudget({ now }), compartilhado, 'ask-modal-llms'),
    cache: createCache({ maxEntries: cacheMax, ttlMs: cacheTtlMs, now }),
    inflight: new Map(),
  };
}

/** Verificação pós-geração comum aos dois provedores: o mesmo verificador, o mesmo formato de saída. */
function conferir(resposta, dados, modelo, provedor) {
  const v = verificarFidelidade(resposta, dados);
  if (!v.ok) return { ok: false, kind: 'rejected', motivo: v.motivo };
  return { ok: true, answer: resposta, model: modelo, provedor };
}

/**
 * Chama o endpoint de texto no Modal (reserva; backend/modal/ask_app.py). Corpo: { question, lang, context, trechos }. Uma repetição em 5xx
 * (partida a frio), dentro do prazo `ate` (instante limite, em ms do relógio `now`). Cada tentativa consome o orçamento da reserva.
 * @returns {Promise<{ok:true, answer, model, provedor:'modal'} | {ok:false, kind:'budget'|'auth'|'upstream'|'bad_output'|'timeout'|'rejected', motivo?}>}
 */
export async function chamarModalAsk(cfg, dados, { doFetch, now, budget, ate = null }) {
  const limite = Math.min(now() + cfg.askModalTimeoutMs, ate ?? Infinity);
  const cab = { 'Content-Type': 'application/json' };
  if (cfg.modalKey && cfg.modalSecret) { cab['Modal-Key'] = cfg.modalKey; cab['Modal-Secret'] = cfg.modalSecret; }
  if (cfg.modalAskBearer) cab.Authorization = `Bearer ${cfg.modalAskBearer}`;
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const restante = limite - now();
    if (restante < 1000) return { ok: false, kind: tentativa === 0 ? 'timeout' : 'upstream' };
    if (!(await budget.consume(cfg.askModalDailyBudget))) return { ok: false, kind: tentativa === 0 ? 'budget' : 'upstream' };
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), Math.max(1, restante));
    try {
      const resp = await doFetch(cfg.modalAskEndpoint, {
        method: 'POST',
        headers: cab,
        body: JSON.stringify({ question: dados.q, lang: dados.lang, context: contextoComModo(dados.context, dados.modo), trechos: dados.trechos }),
        signal: ctl.signal,
      });
      if (resp.status >= 500) continue; // repete uma vez em 5xx
      if (resp.status === 401 || resp.status === 403) return { ok: false, kind: 'auth' };
      if (resp.status === 429) return { ok: false, kind: 'budget' }; // teto diário do próprio endpoint (defesa em profundidade)
      if (!resp.ok) return { ok: false, kind: 'upstream' };
      const texto = await resp.text();
      if (texto.length > 50_000) return { ok: false, kind: 'bad_output' };
      let corpo;
      try { corpo = JSON.parse(texto); } catch { return { ok: false, kind: 'bad_output' }; }
      if (corpo && corpo.ok === false) return { ok: false, kind: corpo.error === 'daily_cap' ? 'budget' : 'upstream' };
      const resposta = typeof corpo?.answer === 'string' ? corpo.answer.trim() : null;
      if (!resposta) return { ok: false, kind: 'bad_output' };
      return conferir(resposta, dados, typeof corpo.model === 'string' ? corpo.model : cfg.askModelVersion, 'modal');
    } catch (e) {
      if (e && e.name === 'AbortError') return { ok: false, kind: 'timeout' };
      return { ok: false, kind: 'upstream' };
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, kind: 'upstream' };
}

const RX_EVENT_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** Último evento "complete"/"error" de uma resposta SSE do Gradio: { evento, dado } ou null. */
export function lerSseGradio(texto) {
  let evento = null;
  let achado = null;
  for (const linha of String(texto ?? '').split(/\r?\n/)) {
    if (linha.startsWith('event:')) evento = linha.slice(6).trim();
    else if (linha.startsWith('data:') && (evento === 'complete' || evento === 'error')) achado = { evento, dado: linha.slice(5).trim() };
  }
  return achado;
}

/**
 * Chama o Space (Gradio): POST /gradio_api/call/ask → event_id; GET .../<event_id> → SSE. Entradas do Space: [pergunta, idioma, contexto, trechos (JSON)].
 * @returns {Promise<{ok:true, answer, model, provedor:'hf'} | {ok:false, kind:'budget'|'auth'|'upstream'|'bad_output'|'timeout'|'rejected', motivo?}>}
 */
export async function chamarHfAsk(cfg, dados, { doFetch, budget, prazoMs = null }) {
  if (!(await budget.consume(cfg.askHfDailyBudget))) return { ok: false, kind: 'budget' };
  const base = `${cfg.hfAskUrl.replace(/\/+$/, '')}/gradio_api/call/ask`;
  const cab = { Authorization: `Bearer ${cfg.hfToken}`, 'Content-Type': 'application/json' };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), Math.max(1, Math.min(cfg.askHfTimeoutMs, prazoMs ?? Infinity)));
  try {
    const corpo = JSON.stringify({ data: [dados.q, dados.lang, contextoComModo(dados.context, dados.modo), JSON.stringify(dados.trechos)] });
    const r1 = await doFetch(base, { method: 'POST', headers: cab, body: corpo, signal: ctl.signal });
    if (r1.status === 401 || r1.status === 403) return { ok: false, kind: 'auth' };
    if (!r1.ok) return { ok: false, kind: 'upstream' };
    let id;
    try { id = JSON.parse(await r1.text())?.event_id; } catch { return { ok: false, kind: 'bad_output' }; }
    if (typeof id !== 'string' || !RX_EVENT_ID.test(id)) return { ok: false, kind: 'bad_output' };
    const r2 = await doFetch(`${base}/${id}`, { method: 'GET', headers: { Authorization: cab.Authorization }, signal: ctl.signal });
    if (!r2.ok) return { ok: false, kind: 'upstream' };
    const texto = await r2.text();
    if (texto.length > 60_000) return { ok: false, kind: 'bad_output' };
    const fim = lerSseGradio(texto);
    if (!fim || fim.evento !== 'complete') return { ok: false, kind: 'upstream' }; // inclui cota do dia esgotada e fila cheia
    let saida;
    try { saida = JSON.parse(fim.dado)?.[0]; } catch { return { ok: false, kind: 'bad_output' }; }
    if (!saida || saida.ok === false) return { ok: false, kind: 'upstream' };
    const resposta = typeof saida.answer === 'string' ? saida.answer.trim() : null;
    if (!resposta) return { ok: false, kind: 'bad_output' };
    return conferir(resposta, dados, typeof saida.model === 'string' ? saida.model : cfg.askModelVersion, 'hf');
  } catch (e) {
    if (e && e.name === 'AbortError') return { ok: false, kind: 'timeout' };
    return { ok: false, kind: 'upstream' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Escolhe o provedor do texto gerado. Com o Space do Hugging Face configurado ele é o principal; o Modal só entra como RESERVA quando o
 * Space falha (cota do dia esgotada, fora do ar, credencial, saída inválida, tempo esgotado, orçamento do dia), com orçamento diário
 * próprio e baixo, e só se sobrar pelo menos 1 s do prazo total (ASK_TOTAL_TIMEOUT_MS). Resposta REPROVADA no verificador não é refeita
 * no outro provedor: é o mesmo modelo e o mesmo risco. Sem Hugging Face configurado, vale só o Modal.
 * O resultado da reserva leva `reserva: <motivo da falha do principal>` (vai para o log, sem texto).
 */
export async function chamarAsk(cfg, dados, { doFetch, now, state }) {
  const ate = now() + cfg.askTotalTimeoutMs;
  if (!askTemHf(cfg)) return chamarModalAsk(cfg, dados, { doFetch, now, budget: state.budgetModal, ate });
  const r = await chamarHfAsk(cfg, dados, { doFetch, budget: state.budgetHf, prazoMs: cfg.askTotalTimeoutMs });
  if (r.ok || r.kind === 'rejected' || !askTemModal(cfg) || ate - now() < 1000) return r;
  const reserva = await chamarModalAsk(cfg, dados, { doFetch, now, budget: state.budgetModal, ate });
  if (reserva.ok || reserva.kind === 'rejected') return { ...reserva, reserva: r.kind };
  // a reserva também falhou: devolve o motivo do principal (é o que o usuário e o operador precisam saber: cota, tempo, fora do ar)
  return r;
}

export function createAskHandler(deps = {}) {
  const getEnv = deps.env ?? (() => process.env);
  const now = deps.now ?? (() => Date.now());
  const doFetch = deps.fetch ?? ((...args) => globalThis.fetch(...args));
  const log = deps.log ?? defaultLog;
  const state = deps.state ?? createAskState({ now });

  return async function handleAsk(request) {
    const t0 = now();
    const cfg = readConfig(getEnv());
    const cors = avaliarCors(request, cfg.allowedOrigins, 'POST, OPTIONS');
    const meta = { client: undefined, cache: 'na' };
    const responder = (status, corpo, extra = {}) => {
      log({ evt: 'ask', status, ms: now() - t0, ...meta });
      return json(status, corpo, { ...cors.headers, ...extra });
    };

    if (!cors.allowed) return responder(403, { ok: false, error: 'origin' });
    if (request.method === 'OPTIONS') { meta.err = 'preflight'; return responder(204, null); }
    if (request.method !== 'POST') return responder(405, { ok: false, error: 'method_not_allowed' }, { Allow: 'POST, OPTIONS' });
    if (!askAtivo(cfg)) { meta.err = 'disabled'; return responder(503, { ok: false, error: 'disabled' }); }

    const corpo = await readJsonBody(request, MAX_ASK_BODY_BYTES);
    if (!corpo.ok) { meta.err = corpo.error; return responder(corpo.status, { ok: false, error: corpo.error }); }
    const v = validateAskBody(corpo.value);
    if (!v.ok) { meta.err = `invalid_${v.field ?? 'body'}`; return responder(v.status, { ok: false, error: v.error, field: v.field }); }
    const dados = v.value;
    const { q, lang, client, iid, context, trechos } = dados;
    meta.client = client;

    // --- rate limit (IP por minuto e iid por dia), local e depois compartilhado (Redis opcional; falha aberto)
    const ip = clientIp(request);
    const porIp = state.ipWindow.check(ip, cfg.rateIpPerMin);
    const iidResumo = resumo(iid).slice(0, 32); // o UUID da instalação nunca é guardado em claro (memória ou Redis)
    const porIid = state.iidWindow.check(iidResumo, cfg.rateIidPerDay);
    if (!porIp.allowed || !porIid.allowed) {
      meta.err = 'rate_limited';
      return responder(429, { ok: false, error: 'rate_limited' }, { 'Retry-After': String(Math.ceil(Math.max(porIp.retryAfterMs, porIid.retryAfterMs) / 1000)) });
    }
    state.ipWindow.record(ip);
    state.iidWindow.record(iidResumo);
    const globalIp = await state.shared.hit(`ask:ip:${ip}`, 60, cfg.rateIpPerMin);
    const globalIid = globalIp.allowed ? await state.shared.hit(`ask:iid:${iidResumo}`, 86400, cfg.rateIidPerDay) : globalIp;
    if (!globalIp.allowed || !globalIid.allowed) {
      meta.err = 'rate_limited';
      return responder(429, { ok: false, error: 'rate_limited' }, { 'Retry-After': String(Math.ceil(Math.max(globalIp.retryAfterMs, globalIid.retryAfterMs) / 1000)) });
    }

    // --- dado pessoal na pergunta: nunca chega ao modelo (nem ao log)
    if (temDadoPessoal(q)) { meta.err = 'dadopessoal'; return responder(422, { ok: false, error: 'dadopessoal' }); }

    // --- cache: a chave é um resumo SHA-256 de versão do modelo + idioma + modo + pergunta normalizada + contexto + trechos (nada em claro)
    const ids = trechos.map((t) => t.id).join(',');
    const chave = `ask|${resumo(`${cfg.askModelVersion}|${lang}|${dados.modo}|${normalizeQuestion(q)}|${normalizeQuestion(context)}|${ids}|${normalizeQuestion(trechos.map((t) => t.texto).join(' '))}`)}`;
    const emCache = state.cache.get(chave);
    if (emCache) { meta.cache = 'hit'; return responder(200, { ok: true, answer: emCache.answer, model: emCache.model, cached: true }); }
    meta.cache = 'miss';

    // --- chamada ao modelo: Space e, se ele falhar, a reserva (coalescida: pedidos idênticos simultâneos compartilham 1 chamada)
    let pendente = state.inflight.get(chave);
    if (!pendente) {
      pendente = chamarAsk(cfg, dados, { doFetch, now, state }).finally(() => state.inflight.delete(chave));
      state.inflight.set(chave, pendente);
    }
    const r = await pendente;
    if (r.reserva) meta.reserva = r.reserva;
    if (!r.ok) {
      meta.err = r.kind;
      if (r.kind === 'budget') return responder(503, { ok: false, error: 'budget' });
      if (r.kind === 'timeout') return responder(504, { ok: false, error: 'timeout' });
      if (r.kind === 'rejected') { meta.err = `rejected_${r.motivo}`; return responder(422, { ok: false, error: 'rejected', motivo: r.motivo }); }
      return responder(502, { ok: false, error: 'upstream' });
    }
    meta.provider = r.provedor;
    state.cache.set(chave, { answer: r.answer, model: r.model }, cfg.cacheTtlMs);
    return responder(200, { ok: true, answer: r.answer, model: r.model, cached: false });
  };
}
