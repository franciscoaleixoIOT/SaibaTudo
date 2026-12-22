import test from 'node:test';
import assert from 'node:assert/strict';
import { criarHandlerExplicar, montarMensagens, validarPedidoExplicar } from '../_lib/explicar-handler.js';

function fakeRes() {
  const r = { statusCode: 200, headers: {}, body: null };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}

const PEDIDO_ACORDE = {
  v: 1,
  tipo: 'acorde',
  idioma: 'pt-BR',
  modo: 'detalhado',
  dados: {
    instrumento: 'Violão',
    afinacao: 'Mi Lá Ré Sol Si Mi',
    capo: 0,
    acorde: 'G7',
    intervalos: ['Sol (1)', 'Si (3)', 'Ré (5)', 'Fá (b7)'],
    fatos: ['Trítono entre Si e Fá'],
    posicoes: ['320001 · 3 dedos · 65mm'],
  },
};

const PEDIDO_MUSICA = {
  v: 1,
  tipo: 'musica',
  idioma: 'en',
  modo: 'tecnico',
  dados: {
    instrumento: 'Guitar',
    afinacao: 'E A D G B E',
    capo: 2,
    tom: 'G (major)',
    campo: ['I G', 'ii Am', 'V D', 'vi Em'],
    acordes: ['G (I)', 'D (V)', 'Em (vi)', 'C (IV)'],
    progressao: ['G[I]', 'D[V]', 'Em[vi]', 'C[IV]'],
    capoSugerido: '',
  },
};

test('validarPedidoExplicar: aceita acorde/música estruturados e rejeita letra/áudio/campos extras', () => {
  assert.equal(validarPedidoExplicar(PEDIDO_ACORDE).ok, true);
  assert.equal(validarPedidoExplicar(PEDIDO_MUSICA).ok, true);
  assert.equal(validarPedidoExplicar({ ...PEDIDO_MUSICA, dados: { ...PEDIDO_MUSICA.dados, letra: 'alguma letra' } }).ok, false);
  assert.equal(validarPedidoExplicar({ ...PEDIDO_ACORDE, audio: 'base64...' }).ok, false);
  assert.equal(validarPedidoExplicar({ ...PEDIDO_ACORDE, v: 2 }).ok, false);
  assert.equal(validarPedidoExplicar({ ...PEDIDO_ACORDE, dados: { ...PEDIDO_ACORDE.dados, capo: 99 } }).ok, false);
  assert.equal(validarPedidoExplicar({ ...PEDIDO_ACORDE, dados: { ...PEDIDO_ACORDE.dados, capo: true } }).ok, false);
  assert.equal(validarPedidoExplicar({ ...PEDIDO_ACORDE, dados: { ...PEDIDO_ACORDE.dados, acorde: {} } }).ok, false);
});

test('montarMensagens: respeita idioma e modo sem incluir texto de terceiros', () => {
  const m = montarMensagens(validarPedidoExplicar(PEDIDO_MUSICA).value);
  assert.equal(m.length, 2);
  assert.match(m[0].content, /English/);
  assert.match(m[0].content, /Modo técnico/i);
  assert.match(m[1].content, /Progressão \(sem letra\)/);
});

test('handler: responde 503 disabled quando desligado, e 200 + cache quando provedor responde', async () => {
  const hOff = criarHandlerExplicar({ env: {} });
  const rOff = fakeRes();
  await hOff({ method: 'POST', headers: {}, body: PEDIDO_ACORDE }, rOff);
  assert.equal(rOff.statusCode, 503);
  assert.equal(rOff.body.error, 'disabled');

  let chamadas = 0;
  const fetchFn = async (_url, init) => {
    chamadas++;
    const sent = JSON.parse(init.body);
    assert.equal(sent.max_tokens, 680);
    return {
      ok: true,
      json: async () => ({
        model: 'qwen-test',
        choices: [{ message: { content: '<think>interno</think>O acorde G7 cria tensão dominante pelo trítono entre Si e Fá.' } }],
      }),
    };
  };
  const hOn = criarHandlerExplicar({
    fetchFn,
    env: { ACORDES_IA_ENABLED: '1', ACORDES_IA_URL: 'https://example.invalid/v1/chat/completions', ACORDES_IA_TOKEN: 'tok' },
  });

  const r1 = fakeRes();
  await hOn({ method: 'POST', headers: { 'x-forwarded-for': '1.2.3.4' }, body: PEDIDO_ACORDE }, r1);
  assert.equal(r1.statusCode, 200);
  assert.equal(r1.body.ok, true);
  assert.equal(r1.body.cached, false);
  assert.doesNotMatch(r1.body.answer, /<think>/);

  const r2 = fakeRes();
  await hOn({ method: 'POST', headers: { 'x-forwarded-for': '1.2.3.4' }, body: PEDIDO_ACORDE }, r2);
  assert.equal(r2.statusCode, 200);
  assert.equal(r2.body.cached, true);
  assert.equal(chamadas, 1);
});

test('handler: HF Space ZeroGPU é o principal e cai para Modal backup com teto diário quando o HF falha', async () => {
  const chamadas = [];
  const fetchFn = async (url) => {
    const u = String(url);
    chamadas.push(u);
    if (u.includes('hf.space')) {
      if (u.includes('falha')) throw new Error('hf down');
      if (u.endsWith('/gradio_api/call/ask')) return { ok: true, json: async () => ({ event_id: 'ev1' }) };
      return { ok: true, text: async () => 'event: complete\ndata: ' + JSON.stringify([{ ok: true, answer: 'Explicação harmônica completa pelo Space ZeroGPU.', model: 'SaibaTudo Acordes IA' }]) + '\n\n' };
    }
    return { ok: true, json: async () => ({ ok: true, answer: 'Explicação de contingência via backup Modal L4.', model: 'Modal-L4' }) };
  };

  // 1) HF saudável -> responde sem tocar no Modal
  const hHf = criarHandlerExplicar({
    fetchFn,
    env: { ACORDES_IA_ENABLED: '1', ACORDES_HF_URL: 'https://ok.hf.space', HF_TOKEN: 'hf_tok', ACORDES_IA_URL: 'https://backup.modal.run' },
  });
  const r1 = fakeRes();
  await hHf({ method: 'POST', headers: {}, body: PEDIDO_ACORDE }, r1);
  assert.equal(r1.statusCode, 200);
  assert.equal(r1.body.provider, 'hf_space');
  assert.ok(chamadas.every((u) => u.includes('ok.hf.space')));

  // 2) HF fora do ar -> cai para Modal backup e respeita teto diário = 1
  chamadas.length = 0;
  const hFallback = criarHandlerExplicar({
    fetchFn,
    env: { ACORDES_IA_ENABLED: '1', ACORDES_HF_URL: 'https://falha.hf.space', HF_TOKEN: 'hf_tok', ACORDES_IA_URL: 'https://backup.modal.run', ACORDES_MODAL_DAILY_BUDGET: '1' },
  });
  const r2 = fakeRes();
  await hFallback({ method: 'POST', headers: {}, body: PEDIDO_ACORDE }, r2);
  assert.equal(r2.statusCode, 200);
  assert.equal(r2.body.provider, 'modal');

  // 2ª chamada diferente no mesmo dia com HF caído e orçamento Modal = 1 -> 503 budget_exceeded
  const r3 = fakeRes();
  await hFallback({ method: 'POST', headers: {}, body: PEDIDO_MUSICA }, r3);
  assert.equal(r3.statusCode, 503);
  assert.equal(r3.body.error, 'budget_exceeded');
});

test('handler: a cota gratuita do Space tem teto diário; esgotado, o provedor não é chamado', async () => {
  let chamadas = 0;
  const fetchFn = async (url) => {
    chamadas += 1;
    if (String(url).endsWith('/gradio_api/call/ask')) return { ok: true, json: async () => ({ event_id: 'e' }) };
    return { ok: true, text: async () => 'event: complete\ndata: ' + JSON.stringify([{ ok: true, answer: 'Explicação harmônica completa pelo Space.', model: 'm' }]) + '\n\n' };
  };
  let t = Date.UTC(2026, 11, 22, 12);
  const h = criarHandlerExplicar({ fetchFn, now: () => t, env: { ACORDES_IA_ENABLED: '1', ACORDES_HF_URL: 'https://ok.hf.space', HF_TOKEN: 'x', ACORDES_HF_DAILY_BUDGET: '1' } });
  const pedir = async (body) => { const r = fakeRes(); await h({ method: 'POST', headers: {}, body }, r); return r; };
  assert.equal((await pedir(PEDIDO_ACORDE)).statusCode, 200);
  const antes = chamadas;
  const r = await pedir(PEDIDO_MUSICA);
  assert.equal(r.statusCode, 503);
  assert.equal(r.body.error, 'budget_exceeded');
  assert.equal(chamadas, antes);
  t += 24 * 3600_000;
  assert.equal((await pedir(PEDIDO_MUSICA)).statusCode, 200, 'volta no dia seguinte');
});
