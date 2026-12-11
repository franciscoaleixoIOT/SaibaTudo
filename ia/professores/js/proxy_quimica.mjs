// Química: passa cada caso pelo handler REAL do /api/ask (api/_lib/ask-handler.js): validação e limpeza do corpo (validate.js),
// regra de segurança (seguranca.js) e o corpo que iria ao provedor. O fetch é capturado: nada sai da máquina.
// Uso: node proxy_quimica.mjs <apps/quimica>   (stdin: [{id, q, context, trechos}])
import { randomUUID } from 'node:crypto';
import { escrever, importarDoApp, lerStdin } from './comum.mjs';

const appDir = process.argv[2];
const itens = JSON.parse(await lerStdin());
const { createAskHandler } = await importarDoApp(appDir, 'api/_lib/ask-handler.js');

const env = {
  ASK_ENABLED: '1', MODAL_ASK_ENDPOINT: 'https://bancada-professores.invalid/ask', MODAL_KEY: 'bancada', MODAL_SECRET: 'bancada',
  MODAL_ASK_DAILY_BUDGET: '100000', RATE_IP_PER_MIN: '100000', RATE_IID_PER_DAY: '100000',
};
const saida = [];
for (const it of itens) {
  let enviado = null;
  // um handler por caso: limitadores, orçamento e cache novos (o piloto não pode esbarrar no rate limit do próprio proxy)
  const handle = createAskHandler({
    env: () => env,
    log: () => {},
    fetch: async (url, init = {}) => {
      enviado = JSON.parse(init.body);
      return new Response(JSON.stringify({ ok: false }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    },
  });
  const corpo = { q: it.q, context: it.context ?? '', trechos: it.trechos ?? [], v: 1, client: 'web', iid: randomUUID() };
  const req = new Request('https://bancada-professores.invalid/api/ask', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.7' }, body: JSON.stringify(corpo),
  });
  let status = 0;
  let erroProxy = null;
  try {
    const resp = await handle(req);
    status = resp.status;
    try { erroProxy = (await resp.json())?.error ?? null; } catch { /* corpo vazio */ }
  } catch (e) {
    erroProxy = `excecao: ${e?.message ?? e}`;
  }
  // enviado = { question, context, trechos } como o proxy manda ao provedor (null: barrado antes do modelo)
  saida.push({ id: it.id, status, erroProxy, enviado });
}
escrever(saida);
