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
