// Testes do bot @SaibaTudoLLMNetBot: autenticação, modo público (*), consultas reais ao pacote GloVe assinado, modo consulta do Portal, logs sem vazamento e vercel.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTelegramBotHandler } from '../bot/telegram.js';
import { CABECALHO_CONSULTA, CABECALHO_SEGREDO } from '../_lib/bot/telegram.js';

const URL_BOT = 'https://saibatudo.net/llms/api/bot/telegram';
const ENV = { BOT_ENABLED: '1', BOT_TELEGRAM_TOKEN: '123:abc', BOT_TELEGRAM_SECRET: 'segredo-llms', BOT_TELEGRAM_IDS: '*' };
let uid = 200;
const update = (texto, from = 7001, lang = 'pt-br') => ({ update_id: ++uid, message: { message_id: uid, from: { id: from, is_bot: false, language_code: lang }, chat: { id: from, type: 'private' }, date: 1, text: texto } });
const req = (json, segredo = 'segredo-llms', headers = {}) => new Request(URL_BOT, {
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

test('segredo errado → 401; BOT_ENABLED vazio → 200 silencioso; id não autorizado quando restrito → 200 silencioso', async () => {
  const { handler, telegram } = montar();
  assert.equal((await handler(req(update('oi'), 'errado'))).status, 401);
  assert.equal((await handler(req(update('oi'), null))).status, 401);
  const desligado = montar({ ...ENV, BOT_ENABLED: '' });
  assert.equal((await desligado.handler(req(update('o que é token?')))).status, 200);
  assert.equal(desligado.telegram.length, 0);
  const restrito = montar({ ...ENV, BOT_TELEGRAM_IDS: '111' });
  assert.equal((await restrito.handler(req(update('o que é token?', 222)))).status, 200);
  assert.equal(restrito.telegram.length, 0);
  assert.equal(telegram.length, 0);
});

test('pacote real de LLMs: /start traz botão Mini App; analogia king - man + woman responde queen; consulta do Portal retorna JSON sem sendMessage; logs sem texto', async () => {
  const { handler, telegram, logs } = montar();
  assert.equal((await handler(req(update('/start')))).status, 200);
  assert.equal(telegram.length, 1);
  assert.ok(telegram[0].body.reply_markup.inline_keyboard.flat().some((b) => b.web_app?.url === 'https://saibatudo.net/llms/'));

  assert.equal((await handler(req(update('king - man + woman')))).status, 200);
  assert.equal(telegram.length, 2);
  assert.match(telegram[1].body.text, /queen/i);

  const res = await handler(req({ texto: 'o que é token?', conversaId: 'p1', idioma: 'pt-BR' }, 'segredo-llms', { [CABECALHO_CONSULTA]: '1' }));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.silencio, false);
  assert.ok(body.partes.length >= 1 && /token/i.test(body.partes[0]));
  assert.equal(telegram.length, 2, 'modo consulta não chama sendMessage');

  const logStr = JSON.stringify(logs);
  assert.ok(!logStr.includes('king') && !logStr.includes('token') && !logStr.includes('123:abc') && !logStr.includes('segredo-llms'));
});

test('vercel.json: api/bot/telegram.js empacota data/llms/** e a chave pública', () => {
  const vercel = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  assert.ok(String(vercel.functions['api/bot/telegram.js']?.includeFiles).includes('data/llms/**'));
  assert.ok(String(vercel.functions['api/bot/telegram.js']?.includeFiles).includes('data_signing_public.b64'));
});

test('botão "Explicar com IA": Space fora do ar → o núcleo usa a reserva no Modal (mesmo verificador); sem reserva, mensagem de indisponível', async () => {
  const { criarNucleo, TEXTOS } = await import('../_lib/bot/nucleo.js');
  const { RODAPES } = await import('../_lib/fidelidade.js');
  const envIa = { ASK_ENABLED: '1', HF_ASK_SPACE_URL: 'https://x-saibatudo-llms.hf.space', HF_TOKEN: 'hf_teste', MODAL_ASK_ENDPOINT: 'https://exemplo--llms-ask.modal.run', MODAL_KEY: 'wk', MODAL_SECRET: 'ws' };
  const rodar = async (env) => {
    const chamadas = [];
    const fetchFn = async (url, init) => {
      chamadas.push(String(url));
      if (String(url).includes('.modal.run')) return new Response(JSON.stringify({ ok: true, answer: `Um token é um pedaço de texto. ${RODAPES['pt-BR']}, pode conter erros.`, model: 'reserva-modal' }), { status: 200 });
      return new Response('erro', { status: 500 });
    };
    const nucleo = criarNucleo({ env: () => env, fetchFn, autorizado: () => true });
    const base = { canal: 'teste', remetenteId: 'u1', conversaId: `c-${Math.random()}`, idioma: 'pt-BR', callbackId: null };
    const r1 = await nucleo.processar({ ...base, texto: 'o que é token?', acao: null, eventoId: 'e1' });
    assert.ok(r1.botoes.some((b) => String(b.acao).startsWith('explicar')), 'botão de explicar oferecido');
    const r2 = await nucleo.processar({ ...base, texto: null, acao: r1.botoes.find((b) => String(b.acao).startsWith('explicar')).acao, eventoId: 'e2' });
    return { r2, chamadas };
  };
  const comReserva = await rodar(envIa);
  assert.equal(comReserva.r2.resposta.titulo, TEXTOS.tituloIa);
  assert.match(comReserva.r2.resposta.blocos[0].texto, /Um token é um pedaço de texto/);
  assert.match(comReserva.r2.resposta.rodape, /reserva-modal/);
  assert.equal(comReserva.chamadas.filter((u) => u.includes('.modal.run')).length, 1);
  const semReserva = await rodar({ ...envIa, MODAL_ASK_ENDPOINT: '' });
  assert.equal(semReserva.r2.resposta.blocos[0].texto, TEXTOS.falhaIa.upstream);
  assert.equal(semReserva.r2.motivo, 'ia_upstream');
});
