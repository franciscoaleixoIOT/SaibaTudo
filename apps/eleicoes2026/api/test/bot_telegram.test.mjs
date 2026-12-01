// Testes do bot @SaibaTudoEleicoesNetBot: autenticação, pacote assinado real do TSE, neutralidade estrita, consulta do Portal, logs sem vazamento e vercel.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTelegramBotHandler } from '../bot/telegram.js';
import { CABECALHO_CONSULTA, CABECALHO_SEGREDO } from '../_lib/bot/telegram.js';

const URL_BOT = 'https://saibatudo.net/api/bot/telegram';
const ENV = { BOT_ENABLED: '1', BOT_TELEGRAM_TOKEN: '123:abc', BOT_TELEGRAM_SECRET: 'segredo-el', BOT_TELEGRAM_IDS: '*' };
let uid = 300;
const update = (texto, from = 8001) => ({ update_id: ++uid, message: { message_id: uid, from: { id: from, is_bot: false }, chat: { id: from, type: 'private' }, date: 1, text: texto } });
const req = (json, segredo = 'segredo-el', headers = {}) => new Request(URL_BOT, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(segredo ? { [CABECALHO_SEGREDO]: segredo } : {}), ...headers },
  body: JSON.stringify(json),
});

function montar(env = ENV) {
  const telegram = [];
  const logs = [];
  const fetchFn = async (url, init) => {
    const u = String(url);
    if (u.startsWith('https://api.telegram.org/')) {
      telegram.push({ metodo: u.split('/').at(-1), body: JSON.parse(init.body) });
      return new Response('{"ok":true}', { status: 200 });
    }
    return new Response('error', { status: 500 });
  };
  const handler = createTelegramBotHandler({ env: () => env, fetch: fetchFn, log: (e) => logs.push(e), esperar: async () => {} });
  return { handler, telegram, logs };
}

test('segredo errado → 401; BOT_ENABLED vazio → 200 silencioso', async () => {
  const { handler, telegram } = montar();
  assert.equal((await handler(req(update('oi'), 'errado'))).status, 401);
  const desligado = montar({ ...ENV, BOT_ENABLED: '' });
  assert.equal((await desligado.handler(req(update('quem venceu?')))).status, 200);
  assert.equal(desligado.telegram.length, 0);
  assert.equal(telegram.length, 0);
});

test('pacote real do TSE: /start com Mini App; neutralidade recusa recomendação; consulta do Portal retorna JSON sem sendMessage; logs sem texto', async () => {
  const { handler, telegram, logs } = montar();
  assert.equal((await handler(req(update('/start')))).status, 200);
  assert.equal(telegram.length, 1);
  assert.ok(telegram[0].body.reply_markup.inline_keyboard.flat().some((b) => b.web_app?.url === 'https://saibatudo.net/eleicoes2026/'));

  assert.equal((await handler(req(update('em quem devo votar para presidente?')))).status, 200);
  assert.equal(telegram.length, 2);
  assert.match(telegram[1].body.text, /recomenda|neutr|decisão/i);

  const res = await handler(req({ texto: 'Quem disputa a Presidência?', conversaId: 'p1' }, 'segredo-el', { [CABECALHO_CONSULTA]: '1' }));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.silencio, false);
  assert.ok(body.partes.length >= 1 && body.partes[0].length > 30);
  assert.equal(telegram.length, 2, 'modo consulta não chama sendMessage');

  const logStr = JSON.stringify(logs);
  assert.ok(!logStr.includes('votar') && !logStr.includes('Presidência') && !logStr.includes('123:abc') && !logStr.includes('segredo-el'));
});

test('vercel.json: api/bot/telegram.js empacota os JSONs e manifesto de data/eleicoes2026 sem fotos', () => {
  const vercel = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  const inc = String(vercel.functions?.['api/bot/telegram.js']?.includeFiles ?? '');
  assert.ok(inc.includes('data/eleicoes2026/') && !inc.includes('fotos'));
});
