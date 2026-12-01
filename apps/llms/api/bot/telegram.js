// POST /llms/api/bot/telegram — webhook do bot @SaibaTudoLLMNetBot + modo consulta interna para o Portal (@SaibaTudoNetBot).
// Sem logs de texto, id ou token: só { evt, canal, status, ms, motivo }. Kill switch: BOT_ENABLED.
import { createAskState } from '../_lib/ask-handler.js';
import { createSharedLimiter } from '../_lib/compartilhado.js';
import { json, readJsonBody, toNodeHandler } from '../_lib/http.js';
import { ACAO_EXPLICAR, TEXTOS, criarNucleo, lerConfigBot, vetoresDoDisco } from '../_lib/bot/nucleo.js';
import { CABECALHO_CONSULTA, criarClienteTelegram, criarConversas, idAutorizado, lerConfigTelegram, lerUpdate, paraTelegramHtml, verificarSegredo } from '../_lib/bot/telegram.js';

export const MAX_BODY_BOT = 65_536;

export function logBot(evento) {
  const { evt, canal, status, ms, motivo } = evento;
  console.log(JSON.stringify({ evt, canal, status, ms, motivo }));
}

export function createTelegramBotHandler(deps = {}) {
  const env = deps.env ?? (() => process.env);
  const now = deps.now ?? (() => Date.now());
  const fetchFn = deps.fetch ?? ((...a) => globalThis.fetch(...a));
  const log = deps.log ?? logBot;
  const obterVetores = deps.obterVetores ?? (() => vetoresDoDisco());
  const conversas = deps.conversas ?? criarConversas({ shared: createSharedLimiter({ env, now }), now, chave: lerConfigTelegram(env()).segredo });
  const estadoAsk = deps.estadoAsk ?? createAskState({ now });
  const nucleo = deps.nucleo ?? criarNucleo({
    obterVetores,
    env,
    agora: now,
    fetchFn,
    log: () => {},
    autorizado: (m) => m.canal === 'portal' || idAutorizado(lerConfigTelegram(env()).ids, m.remetenteId),
    conversas,
    estadoAsk,
  });

  return async function handleTelegram(request) {
    const t0 = now();
    const responder = (status, motivo, corpo = { ok: true }, extra = {}) => {
      log({ evt: 'bot', canal: 'telegram', status, ms: now() - t0, motivo });
      return json(status, corpo, extra);
    };
    if (request.method !== 'POST') return responder(405, 'metodo', { ok: false, error: 'method_not_allowed' }, { Allow: 'POST' });
    const cfgTg = lerConfigTelegram(env());
    if (!verificarSegredo(request, cfgTg.segredo)) return responder(401, 'auth_falhou', { ok: false, error: 'unauthorized' });
    if (!lerConfigBot(env()).ativo) return responder(200, 'desligado');

    const corpo = await readJsonBody(request, MAX_BODY_BOT);
    if (!corpo.ok) return responder(200, 'corpo_invalido');

    if (request.headers.get(CABECALHO_CONSULTA) === '1') {
      const texto = typeof corpo.value?.texto === 'string' ? corpo.value.texto.trim() : '';
      if (!texto) return responder(200, 'ignorado', { ok: true, silencio: true, partes: [] });
      const cid = String(corpo.value?.conversaId ?? 'portal');
      const eventoId = `portal:${now()}:${Math.random().toString(36).slice(2, 10)}`;
      const saida = await nucleo.processar({ canal: 'portal', remetenteId: 'portal', conversaId: `portal:${cid}`, texto, acao: null, idioma: String(corpo.value?.idioma ?? 'pt-BR'), eventoId, callbackId: null });
      const partes = saida.silencio ? [] : paraTelegramHtml(saida.resposta);
      return responder(200, saida.motivo ?? 'ok', { ok: true, silencio: Boolean(saida.silencio), partes, interpretacao: saida.interpretacao ?? null });
    }

    const msg = lerUpdate(corpo.value);
    if (!msg) return responder(200, 'ignorado');

    const cliente = criarClienteTelegram({ token: cfgTg.token, fetchFn, esperar: deps.esperar, log: () => {} });
    if (msg.callbackId) await cliente.responderCallback(msg.callbackId, String(msg.acao ?? '').startsWith(ACAO_EXPLICAR) ? TEXTOS.gerando : '');

    const saida = await nucleo.processar(msg);
    if (saida.silencio) return responder(200, saida.motivo);

    const partes = paraTelegramHtml(saida.resposta);
    let enviadas = true;
    for (const [i, parte] of partes.entries()) {
      const ultima = i === partes.length - 1;
      enviadas = (await cliente.enviar(msg.conversaId, parte, { botoes: ultima ? saida.botoes : [] })) && enviadas;
    }
    return responder(200, enviadas ? (saida.motivo ?? 'ok') : 'envio_falhou');
  };
}

export const handle = createTelegramBotHandler();
export default toNodeHandler(handle, { maxBodyBytes: MAX_BODY_BOT });
export const config = { maxDuration: 50 };
