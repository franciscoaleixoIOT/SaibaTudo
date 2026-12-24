// A IA dorme quando ninguém a usa: a visita leve diz se ela está pronta ou ligando, sem GPU, sem dado da pessoa e sem repetir a cada visitante.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ESPERA_MS, criarProntidao } from '../_lib/prontidao.js';
import { handleHealth } from '../health.js';
import { mkRequest } from './_helpers.mjs';

const URL_SPACE = 'https://x.hf.space/';
const pronto = () => new Response('{"version":"5"}', { status: 200, headers: { 'content-type': 'application/json' } });

test('pronta só com JSON 200; página HTML, erro, queda e demora contam como ligando', async () => {
  const casos = [
    [async () => pronto(), 'pronta'],
    [async () => new Response('<html>Starting</html>', { status: 200, headers: { 'content-type': 'text/html' } }), 'ligando'],
    [async () => new Response('', { status: 503 }), 'ligando'],
    [async () => { throw new TypeError('rede'); }, 'ligando'],
    [(_u, { signal }) => new Promise((_ok, falhar) => { signal.addEventListener('abort', () => falhar(signal.reason)); }), 'ligando'],
  ];
  for (const [doFetch, esperado] of casos) assert.equal(await criarProntidao({ doFetch, esperaMs: 20 })(URL_SPACE, 'hf_x'), esperado);
  assert.equal(await criarProntidao({ doFetch: async () => assert.fail('não deveria visitar') })('', ''), 'desligada');
});

test('uma visita serve a todos: junta pedidos simultâneos e guarda por 1 min (pronta) ou 5 s (ligando)', async () => {
  let t = 0; let visitas = 0; let acordada = false; const urls = [];
  const p = criarProntidao({ now: () => t, doFetch: async (u, init) => { visitas += 1; urls.push([u, init.method ?? 'GET', init.body]); return acordada ? pronto() : new Response('', { status: 503 }); } });
  assert.deepEqual(await Promise.all([p(URL_SPACE, 'k'), p(URL_SPACE, 'k'), p(URL_SPACE, 'k')]), ['ligando', 'ligando', 'ligando']);
  assert.equal(visitas, 1);
  assert.deepEqual(urls[0], ['https://x.hf.space/config', 'GET', undefined]);
  acordada = true; t = 4000; assert.equal(await p(URL_SPACE, 'k'), 'ligando');
  t = 5000; assert.equal(await p(URL_SPACE, 'k'), 'pronta');
  t = 64_000; await p(URL_SPACE, 'k'); assert.equal(visitas, 2);
  t = 65_000; await p(URL_SPACE, 'k'); assert.equal(visitas, 3);
});

test('health só visita a IA com ?ia=1 e nunca mostra a credencial', async () => {
  const env = { ASK_ENABLED: '1', HF_ASK_SPACE_URL: 'https://x.hf.space', HF_TOKEN: 'hf_segredo' };
  const chamadas = [];
  const deps = { semDados: true, prontidao: async (...a) => { chamadas.push(a); return 'ligando'; } };
  const ler = async (busca, e = env) => { const texto = await (await handleHealth(mkRequest({ method: 'GET', url: `https://saibatudo.net/quimica/api/health${busca}` }), e, deps)).text(); assert.ok(!texto.includes('hf_segredo')); return JSON.parse(texto); };
  assert.equal('ia' in await ler(''), false);
  assert.equal(chamadas.length, 0);
  assert.equal((await ler('?ia=1')).ia, 'ligando');
  assert.equal(chamadas.length, 1);
  assert.equal((await ler('?ia=1', { ...env, ASK_ENABLED: '' })).ia, 'desligada');
  assert.equal((await ler('?ia=1', { ...env, HF_TOKEN: '', MODAL_ASK_ENDPOINT: 'https://x.modal.run', MODAL_KEY: 'k', MODAL_SECRET: 's' })).ia, 'desligada', 'só com a reserva não há Space para esperar');
  assert.equal(chamadas.length, 1, 'desligada não visita');
});

test('a visita termina antes do limite da função, senão "ligando" nunca chega ao site', async () => {
  const { config } = await import('../health.js');
  assert.ok(ESPERA_MS <= (config.maxDuration - 1) * 1000, `${ESPERA_MS} ms para ${config.maxDuration} s`);
});

test('a cópia do LLMs é igual (só muda a linha que diz de onde veio)', async () => {
  const ler = async (u) => (await readFile(new URL(u, import.meta.url), 'utf8')).replace(/Cópia .*$/m, '').replaceAll('\r\n', '\n');
  let copia;
  try { copia = await ler('../../../llms/api/_lib/prontidao.js'); } catch { return; } // app publicado sozinho
  assert.equal(copia, await ler('../_lib/prontidao.js'));
});
