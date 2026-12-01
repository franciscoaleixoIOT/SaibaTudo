// POST /portal/api/bot/telegram — webhook do Hub + Roteador Inteligente @SaibaTudoNetBot.
// Sem logs de texto, id ou token: só { evt, canal, status, ms, motivo }.
import { criarClienteTelegram, criarRoteadorPortal, idAutorizado, lerConfigTelegram, lerUpdate, verificarSegredo } from '../_lib/bot/router.js';

export const MAX_BODY_BOT = 65_536;

const SECURITY_HEADERS = Object.freeze({
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
});

const json = (status, body, extra = {}) => new Response(JSON.stringify(body), { status, headers: { ...SECURITY_HEADERS, ...extra } });

export function logBot(evento) {
  const { evt, canal, status, ms, motivo } = evento;
  console.log(JSON.stringify({ evt, canal, status, ms, motivo }));
}

async function lerJson(request, maxBytes = MAX_BODY_BOT) {
  const tipo = (request.headers.get('content-type') || '').toLowerCase();
  if (!/^application\/json(\s*;.*)?$/.test(tipo.trim())) return { ok: false };
  const buf = Buffer.from(await request.arrayBuffer());
  if (buf.byteLength > maxBytes) return { ok: false };
  try { return { ok: true, value: JSON.parse(buf.toString('utf8')) }; } catch { return { ok: false }; }
}

export function createPortalTelegramHandler(deps = {}) {
  const env = deps.env ?? (() => process.env);
  const now = deps.now ?? (() => Date.now());
  const fetchFn = deps.fetch ?? ((...a) => globalThis.fetch(...a));
  const log = deps.log ?? logBot;
  const roteador = deps.roteador ?? criarRoteadorPortal({
    env,
    agora: now,
    fetchFn,
    autorizado: (m) => idAutorizado(lerConfigTelegram(env()).ids, m.remetenteId),
  });

  return async function handlePortalTelegram(request) {
    const t0 = now();
    const responder = (status, motivo, corpo = { ok: true }, extra = {}) => {
      log({ evt: 'bot', canal: 'telegram', status, ms: now() - t0, motivo });
      return json(status, corpo, extra);
    };
    if (request.method !== 'POST') return responder(405, 'metodo', { ok: false, error: 'method_not_allowed' }, { Allow: 'POST' });
    const cfg = lerConfigTelegram(env());
    if (!verificarSegredo(request, cfg.segredo)) return responder(401, 'auth_falhou', { ok: false, error: 'unauthorized' });
    if (!cfg.ativo) return responder(200, 'desligado');

    const corpo = await lerJson(request, MAX_BODY_BOT);
    if (!corpo.ok) return responder(200, 'corpo_invalido');
    const msg = lerUpdate(corpo.value);
    if (!msg) return responder(200, 'ignorado');

    const cliente = criarClienteTelegram({ token: cfg.token, fetchFn, esperar: deps.esperar, log: () => {} });
    if (msg.callbackId) await cliente.responderCallback(msg.callbackId);

    const saida = await roteador.processar(msg);
    if (saida.silencio) return responder(200, saida.motivo);

    let enviadas = true;
    for (const [i, parte] of saida.partes.entries()) {
      const ultima = i === saida.partes.length - 1;
      enviadas = (await cliente.enviar(msg.conversaId, parte, { botoes: ultima ? saida.botoes : [] })) && enviadas;
    }
    return responder(200, enviadas ? (saida.motivo ?? 'ok') : 'envio_falhou');
  };
}

export const handle = createPortalTelegramHandler();

export default async function nodeHandler(req, res) {
  let response;
  try {
    const url = new URL(req.url || '/', `https://${req.headers.host || 'localhost'}`);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (k.startsWith(':')) continue;
      if (Array.isArray(v)) for (const x of v) headers.append(k, x);
      else if (v !== undefined) headers.set(k, v);
    }
    const method = (req.method || 'GET').toUpperCase();
    let body;
    if (method !== 'GET' && method !== 'HEAD') {
      if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) body = Buffer.from(req.body);
      else if (req.body && typeof req.body === 'object') body = Buffer.from(JSON.stringify(req.body), 'utf8');
      else {
        const chunks = [];
        let total = 0;
        for await (const chunk of req) { total += chunk.length; if (total > MAX_BODY_BOT + 1) break; chunks.push(chunk); }
        body = Buffer.concat(chunks);
      }
    }
    response = await handle(new Request(url, { method, headers, ...(body !== undefined ? { body } : {}) }));
  } catch {
    response = json(500, { ok: false, error: 'internal' });
  }
  res.statusCode = response.status;
  response.headers.forEach((valor, nome) => res.setHeader(nome, valor));
  const buf = Buffer.from(await response.arrayBuffer());
  res.end(req.method === 'HEAD' ? undefined : buf);
}

export const config = { maxDuration: 30 };
