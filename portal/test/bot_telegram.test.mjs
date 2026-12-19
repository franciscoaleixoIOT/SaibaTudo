// Testes do Hub + Roteador Inteligente @SaibaTudoNetBot (portal/api/bot/telegram.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPortalTelegramHandler } from '../api/bot/telegram.js';
import { CABECALHO_CONSULTA, CABECALHO_SEGREDO, classificarDominio, urlMiniAppConsulta } from '../api/_lib/bot/router.js';

const URL_BOT = 'https://saibatudo.net/portal/api/bot/telegram';
const ENV = {
  BOT_ENABLED: '1',
  BOT_TELEGRAM_TOKEN: '999:portal',
  BOT_TELEGRAM_SECRET: 'segredo-portal',
  BOT_TELEGRAM_IDS: '*',
  BOT_SECRET_QUIMICA: 'sec-q',
  BOT_SECRET_LLMS: 'sec-l',
  BOT_SECRET_ELEICOES: 'sec-e',
  BOT_SECRET_ACHAVAGAIA: 'sec-a',
};
let uid = 500;
const update = (texto, from = 555) => ({ update_id: ++uid, message: { message_id: uid, from: { id: from, is_bot: false }, chat: { id: from, type: 'private' }, date: 1, text: texto } });
const req = (json, segredo = 'segredo-portal') => new Request(URL_BOT, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(segredo ? { [CABECALHO_SEGREDO]: segredo } : {}) },
  body: JSON.stringify(json),
});

test('classificarDominio: separa corretamente todos os 6 apps (incluindo Reforma, Acordes e multilíngue)', () => {
  assert.equal(classificarDominio('Qual a massa molar da água H2O?'), 'quimica');
  assert.equal(classificarDominio('molar mass of CO2'), 'quimica');
  assert.equal(classificarDominio('o que é token e embedding no Transformer?'), 'llms');
  assert.equal(classificarDominio('quem disputa a Presidência no TSE?'), 'eleicoes');
  assert.equal(classificarDominio('vagas desenvolvedor python remoto'), 'achavagaia');
  assert.equal(classificarDominio('como funciona o IBS e a CBS em 2027 no Simples Nacional?'), 'reforma');
  assert.equal(classificarDominio('C - G - Am - F'), 'acordes');
  assert.equal(classificarDominio('F#m7(b5)'), 'acordes');
  assert.equal(classificarDominio('como usar capotraste no violão'), 'acordes');
  assert.equal(classificarDominio('bom dia'), null);

  assert.equal(urlMiniAppConsulta('acordes', 'C - G - Am - F'), 'https://saibatudo.net/acordes/progressao?p=C%20-%20G%20-%20Am%20-%20F');
  assert.equal(urlMiniAppConsulta('acordes', 'Am7'), 'https://saibatudo.net/acordes/?c=Am7');
  assert.equal(urlMiniAppConsulta('reforma', 'IBS 2027'), 'https://saibatudo.net/reforma-tributaria/?q=IBS%202027');
});

test('roteamento Reforma, Acordes e Upstash Redis dedup/rate-limit no @SaibaTudoNetBot', async () => {
  const telegram = [];
  const redisCalls = [];
  const fetchFn = async (url, init) => {
    const u = String(url);
    if (u.startsWith('https://api.telegram.org/')) {
      telegram.push({ metodo: u.split('/').at(-1), body: JSON.parse(init.body) });
      return new Response('{"ok":true}', { status: 200 });
    }
    if (u.startsWith('https://redis.exemplo.upstash.io')) {
      const cmd = JSON.parse(init.body);
      redisCalls.push({ url: u, cmd });
      if (u.endsWith('/pipeline')) return new Response(JSON.stringify([{ result: 1 }, { result: 1 }]), { status: 200 });
      return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
    }
    return new Response('{"ok":false}', { status: 404 });
  };
  const handler = createPortalTelegramHandler({
    env: () => ({ ...ENV, UPSTASH_REDIS_REST_URL: 'https://redis.exemplo.upstash.io', UPSTASH_REDIS_REST_TOKEN: 'tok-test' }),
    fetch: fetchFn,
    log: () => {},
    esperar: async () => {},
  });

  assert.equal((await handler(req(update('como funciona o IBS e cashback?')))).status, 200);
  const btnsRef = telegram[0].body.reply_markup.inline_keyboard.flat();
  assert.ok(btnsRef.some((b) => b.web_app?.url?.startsWith('https://saibatudo.net/reforma-tributaria/?q=')));

  assert.equal((await handler(req(update('C - G - Am - F')))).status, 200);
  const btnsAc = telegram[1].body.reply_markup.inline_keyboard.flat();
  assert.ok(btnsAc.some((b) => b.web_app?.url === 'https://saibatudo.net/acordes/progressao?p=C%20-%20G%20-%20Am%20-%20F'));

  assert.ok(redisCalls.length >= 4, 'aciona Upstash Redis para dedup e rate-limit');
  assert.ok(!JSON.stringify(redisCalls).includes('555'), 'conversaId vai com hash, sem PII cru');

  // LGPD: CNPJ (ex.: MEI) também é bloqueado antes de encaminhar ou montar URL
  assert.equal((await handler(req(update('meu CNPJ 12.345.678/0001-90 entra no IBS?')))).status, 200);
  assert.match(telegram[2].body.text, /LGPD/i);

  // Upstash respondendo HTTP 200 com { error } faz fallback local sem silenciar o bot
  const tgErr = [];
  const handlerErr = createPortalTelegramHandler({
    env: () => ({ ...ENV, UPSTASH_REDIS_REST_URL: 'https://redis.exemplo.upstash.io', UPSTASH_REDIS_REST_TOKEN: 'tok-test' }),
    fetch: async (url, init) => {
      if (String(url).startsWith('https://api.telegram.org/')) {
        tgErr.push(JSON.parse(init.body));
        return new Response('{"ok":true}', { status: 200 });
      }
      return new Response(JSON.stringify({ error: 'OOM command not allowed' }), { status: 200 });
    },
    log: () => {},
    esperar: async () => {},
  });
  assert.equal((await handlerErr(req(update('IBS 2027')))).status, 200);
  assert.equal(tgErr.length, 1, 'não silencia mensagem quando Redis devolve { error }');
});

test('roteamento end-to-end: /start exibe 4 bots + Mini App; pergunta de química consulta especialista e inclui botão do bot especialista; LGPD bloqueia dado pessoal sem encaminhar', async () => {
  const telegram = [];
  const consultas = [];
  const logs = [];
  const fetchFn = async (url, init) => {
    const u = String(url);
    if (u.startsWith('https://api.telegram.org/')) {
      telegram.push({ metodo: u.split('/').at(-1), body: JSON.parse(init.body) });
      return new Response('{"ok":true}', { status: 200 });
    }
    consultas.push({ url: u, headers: init.headers, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ ok: true, silencio: false, partes: ['<b>Massa molar da água</b>\n18,015 g/mol'] }), { status: 200 });
  };
  const handler = createPortalTelegramHandler({ env: () => ENV, fetch: fetchFn, log: (e) => logs.push(e), esperar: async () => {} });

  assert.equal((await handler(req(update('oi'), 'errado'))).status, 401);

  assert.equal((await handler(req(update('/start')))).status, 200);
  const menuBotoes = telegram[0].body.reply_markup.inline_keyboard.flat();
  assert.ok(menuBotoes.some((b) => b.url === 'https://t.me/SaibaTudoQuimicaNetBot'));
  assert.ok(menuBotoes.some((b) => b.url === 'https://t.me/SaibaTudoLLMNetBot'));
  assert.ok(menuBotoes.some((b) => b.url === 'https://t.me/SaibaTudoEleicoesNetBot'));
  assert.ok(menuBotoes.some((b) => b.url === 'https://t.me/AchaVagaAibot'));
  assert.ok(menuBotoes.some((b) => b.web_app?.url === 'https://saibatudo.net/'));

  assert.equal((await handler(req(update('massa molar da água')))).status, 200);
  assert.equal(consultas.length, 1);
  assert.equal(consultas[0].url, 'https://saibatudo.net/quimica/api/bot/telegram');
  assert.equal(consultas[0].headers[CABECALHO_CONSULTA], '1');
  assert.equal(consultas[0].headers[CABECALHO_SEGREDO], 'sec-q');
  assert.ok(telegram[1].body.text.includes('18,015 g/mol'));
  assert.ok(telegram[1].body.reply_markup.inline_keyboard.flat().some((b) => b.url === 'https://t.me/SaibaTudoQuimicaNetBot'));

  assert.equal((await handler(req(update('meu email é teste@exemplo.com')))).status, 200);
  assert.equal(consultas.length, 1, 'dado pessoal nunca é encaminhado');
  assert.match(telegram[2].body.text, /LGPD/i);

  const logStr = JSON.stringify(logs);
  assert.ok(!logStr.includes('teste@exemplo.com') && !logStr.includes('999:portal') && !logStr.includes('sec-q'));
});
