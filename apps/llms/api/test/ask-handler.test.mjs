// POST /api/ask: kill switch, validação (lang obrigatório), limites, Space do Hugging Face simulado (POST call/ask → event_id → SSE), verificador
// (rodapé, número), cache por pergunta+idioma+contexto, dado pessoal na pergunta, e nenhum texto de pergunta/resposta no log.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAskHandler, createAskState, lerSseGradio } from '../_lib/ask-handler.js';
import { RODAPES } from '../_lib/fidelidade.js';
import { capturarLog, mkRequest, novoIid, relogio, IID_V4 } from './_helpers.mjs';

const ENV = Object.freeze({ ASK_ENABLED: '1', HF_ASK_SPACE_URL: 'https://x-saibatudo-llms.hf.space', HF_TOKEN: 'hf_teste', ASK_MODEL_VERSION: 'qwen3-4b-base', HF_ASK_DAILY_BUDGET: '100' });
const corpo = (extra = {}) => ({ q: 'o que mostra o gráfico?', lang: 'pt-BR', context: 'palavras: king, queen; cosseno 0.87', trechos: [{ id: 'pt-BR:embeddings', texto: 'Vetores de 50 números.' }], v: 1, client: 'web', iid: novoIid(), ...extra });
const post = (json, origin = 'https://saibatudo.net') => mkRequest({ url: 'https://saibatudo.net/llms/api/ask', json, headers: { origin, 'x-forwarded-for': '203.0.113.9' } });

/** Space simulado: responde ao POST com event_id e ao GET com SSE "complete" contendo a resposta. */
function spaceFalso(answer, { model = 'Qwen3-4B', status = 200 } = {}) {
  const chamadas = [];
  const fetch = async (url, init = {}) => {
    chamadas.push({ url: String(url), method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : null, auth: init.headers?.Authorization });
    if (init.method === 'POST') return new Response(JSON.stringify({ event_id: 'ev123' }), { status });
    const dado = JSON.stringify([{ ok: true, answer, model, gpu_s: 2.1 }]);
    return new Response(`event: complete\ndata: ${dado}\n\n`, { status: 200 });
  };
  return { fetch, chamadas };
}
const montar = (fetch, env = ENV) => {
  const now = relogio();
  const { log, eventos } = capturarLog();
  const handle = createAskHandler({ env: () => env, fetch, now, log, state: createAskState({ now }) });
  return { handle, eventos, now };
};

test('cache e limitador não guardam a pergunta nem o iid em claro: chaves são resumos (hash)', async () => {
  const now = relogio();
  const { log } = capturarLog();
  const state = createAskState({ now });
  const handle = createAskHandler({ env: () => ENV, fetch: spaceFalso(`O gráfico mostra king. ${RODAPES['pt-BR']}.`).fetch, now, log, state });
  const r = await handle(post(corpo({ q: 'palavra secreta xyzzy no gráfico', iid: IID_V4 })));
  assert.equal(r.status, 200);
  const chaves = [...state.cache.keys()];
  assert.equal(chaves.length, 1);
  assert.ok(!/xyzzy|secreta/.test(chaves[0]) && /^ask\|[0-9a-f]{64}$/.test(chaves[0]), chaves[0]);
  assert.ok(!JSON.stringify(state.iidWindow.chaves?.() ?? []).includes(IID_V4), 'iid em claro no limitador');
});

test('lerSseGradio: pega o último evento complete/error', () => {
  assert.deepEqual(lerSseGradio('event: heartbeat\ndata: 1\n\nevent: complete\ndata: [1]\n'), { evento: 'complete', dado: '[1]' });
  assert.equal(lerSseGradio('data: x'), null);
});

test('desligada por padrão: 503 disabled sem ASK_ENABLED ou sem Space', async () => {
  for (const env of [{}, { ASK_ENABLED: '1' }, { ASK_ENABLED: '1', HF_ASK_SPACE_URL: 'https://x.hf.space' }]) {
    const { handle } = montar(async () => { throw new Error('não deveria chamar'); }, env);
    const res = await handle(post(corpo()));
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { ok: false, error: 'disabled' });
  }
});

test('feliz: chama o Space com [pergunta, idioma, contexto, trechos], devolve answer + model + cached:false e não loga a pergunta', async () => {
  const { fetch, chamadas } = spaceFalso(`O gráfico mostra king e queen com cosseno 0.87. ${RODAPES['pt-BR']}, pode conter erros.`);
  const { handle, eventos } = montar(fetch);
  const res = await handle(post(corpo()));
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.ok, true);
  assert.equal(j.model, 'Qwen3-4B');
  assert.equal(j.cached, false);
  assert.match(j.answer, /king e queen/);
  assert.equal(chamadas[0].method, 'POST');
  assert.equal(chamadas[0].url, 'https://x-saibatudo-llms.hf.space/gradio_api/call/ask');
  assert.equal(chamadas[0].auth, 'Bearer hf_teste');
  assert.deepEqual(chamadas[0].body.data.slice(0, 3), ['o que mostra o gráfico?', 'pt-BR', 'palavras: king, queen; cosseno 0.87']);
  assert.deepEqual(JSON.parse(chamadas[0].body.data[3]), [{ id: 'pt-BR:embeddings', texto: 'Vetores de 50 números.' }]);
  assert.equal(chamadas[1].url, 'https://x-saibatudo-llms.hf.space/gradio_api/call/ask/ev123');
  const texto = JSON.stringify(eventos);
  assert.ok(!texto.includes('gráfico') && !texto.includes('king'), 'log sem pergunta nem resposta');
  assert.equal(eventos.at(-1).status, 200);
  assert.equal(eventos.at(-1).provider, 'hf');
});

test('verificador: sem rodapé → 422 rejected (motivo rodape); número fora do contexto → 422 (motivo numero)', async () => {
  const semRodape = montar(spaceFalso('O gráfico mostra king e queen.').fetch);
  const r1 = await semRodape.handle(post(corpo()));
  assert.equal(r1.status, 422);
  assert.deepEqual(await r1.json(), { ok: false, error: 'rejected', motivo: 'rodape' });
  const numero = montar(spaceFalso(`O cosseno é 0.91. ${RODAPES['pt-BR']}.`).fetch);
  const r2 = await numero.handle(post(corpo()));
  assert.deepEqual(await r2.json(), { ok: false, error: 'rejected', motivo: 'numero' });
});

test('cache: a mesma pergunta+idioma+contexto volta do cache (cached:true) sem chamar o Space de novo; idioma diferente não', async () => {
  const { fetch, chamadas } = spaceFalso(`Explicação. ${RODAPES['pt-BR']}.`);
  const { handle } = montar(fetch);
  const iid = novoIid();
  await handle(post(corpo({ iid })));
  const r2 = await handle(post(corpo({ iid })));
  assert.equal((await r2.json()).cached, true);
  assert.equal(chamadas.length, 2, 'uma chamada (POST+GET) só');
  await handle(post(corpo({ iid, lang: 'en' })));
  assert.equal(chamadas.length, 4, 'outro idioma = nova chamada');
});

test('400 em corpo inválido (sem lang, pergunta curta), 403 em origem não permitida, 405 em GET, 429 acima do limite por minuto', async () => {
  const { handle } = montar(spaceFalso(`x ${RODAPES['pt-BR']}`).fetch);
  const semLang = await handle(post(corpo({ lang: undefined })));
  assert.equal(semLang.status, 400);
  assert.equal((await semLang.json()).field, 'lang');
  assert.equal((await handle(post(corpo({ q: 'ab' })))).status, 400);
  assert.equal((await handle(post(corpo(), 'https://malicioso.example'))).status, 403);
  assert.equal((await handle(mkRequest({ method: 'GET', url: 'https://saibatudo.net/llms/api/ask', headers: { origin: 'https://saibatudo.net' } }))).status, 405);
  const limitado = montar(spaceFalso(`x ${RODAPES['pt-BR']}`).fetch, { ...ENV, RATE_IP_PER_MIN: '2' });
  await limitado.handle(post(corpo({ q: 'pergunta um sobre vetores' })));
  await limitado.handle(post(corpo({ q: 'pergunta dois sobre vetores' })));
  const r = await limitado.handle(post(corpo({ q: 'pergunta tres sobre vetores' })));
  assert.equal(r.status, 429);
  assert.ok(r.headers.get('retry-after'));
});

test('dado pessoal na pergunta → 422 dadopessoal sem chamar o Space; Space fora do ar → 502; timeout → 504; orçamento do dia → 503 budget', async () => {
  const chamou = { n: 0 };
  const { handle } = montar(async () => { chamou.n++; return new Response('x'); });
  const r = await handle(post(corpo({ q: 'meu email é fulano@gmail.com, explique' })));
  assert.deepEqual(await r.json(), { ok: false, error: 'dadopessoal' });
  assert.equal(chamou.n, 0);
  const fora = montar(async () => new Response('erro', { status: 500 }));
  assert.equal((await fora.handle(post(corpo()))).status, 502);
  const lento = montar(async (_u, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('abort'), { name: 'AbortError' })))), { ...ENV, HF_ASK_TIMEOUT_MS: '1000' });
  assert.equal((await lento.handle(post(corpo()))).status, 504);
  const semVerba = montar(spaceFalso(`x ${RODAPES['pt-BR']}`).fetch, { ...ENV, HF_ASK_DAILY_BUDGET: '0' });
  const rb = await semVerba.handle(post(corpo()));
  assert.equal(rb.status, 503);
  assert.equal((await rb.json()).error, 'budget');
});

// ------------------------------------------------------------------ reserva no Modal (10/12/2026)
const ENV_MODAL = Object.freeze({ ...ENV, MODAL_ASK_ENDPOINT: 'https://exemplo--saibatudoia-explica-llms-ask-ask.modal.run', MODAL_KEY: 'wk-teste', MODAL_SECRET: 'ws-teste', MODAL_ASK_DAILY_BUDGET: '5' });
const BOA = `O gráfico mostra king e queen com cosseno 0.87. ${RODAPES['pt-BR']}, pode conter erros.`;
const ehModal = (url) => String(url).includes('.modal.run');

/** Space e Modal simulados. `space`: 'ok' | 'http500' | 'cota' (SSE error, como na cota do ZeroGPU esgotada) | texto da resposta. `modal`: lista de respostas (uma por chamada). */
function provedores({ space = 'http500', modal = [], aoChamarSpace = null } = {}) {
  const chamadas = { space: 0, modal: [] };
  const fila = [...modal];
  const fetch = async (url, init = {}) => {
    if (ehModal(url)) {
      chamadas.modal.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
      const r = fila.shift() ?? { status: 500 };
      return new Response(typeof r.body === 'string' ? r.body : JSON.stringify(r.body ?? {}), { status: r.status ?? 200 });
    }
    chamadas.space += 1;
    aoChamarSpace?.();
    if (space === 'http500') return new Response('erro', { status: 500 });
    if (init.method === 'POST') return new Response(JSON.stringify({ event_id: 'ev1' }), { status: 200 });
    if (space === 'cota') return new Response('event: error\ndata: null\n\n', { status: 200 });
    const answer = space === 'ok' ? BOA : space;
    return new Response(`event: complete\ndata: ${JSON.stringify([{ ok: true, answer, model: 'Qwen3-4B' }])}\n\n`, { status: 200 });
  };
  return { fetch, chamadas };
}
const respModal = (answer = BOA, extra = {}) => ({ status: 200, body: { ok: true, answer, model: 'llms-lora-v1-20261205 (Modal)', ms: 900, ...extra } });

test('reserva: Space fora do ar (5xx) ou com a cota do dia esgotada (SSE error) → responde pelo Modal, com o verificador, e registra provedor e motivo', async () => {
  for (const [space, motivo] of [['http500', 'upstream'], ['cota', 'upstream']]) {
    const p = provedores({ space, modal: [respModal()] });
    const { handle, eventos } = montar(p.fetch, ENV_MODAL);
    const res = await handle(post(corpo()));
    assert.equal(res.status, 200, space);
    assert.deepEqual(await res.json(), { ok: true, answer: BOA, model: 'llms-lora-v1-20261205 (Modal)', cached: false });
    assert.equal(p.chamadas.modal.length, 1);
    const c = p.chamadas.modal[0];
    assert.equal(c.url, `${ENV_MODAL.MODAL_ASK_ENDPOINT}/`, "URL normalizada (https obrigatório)");
    assert.equal(c.headers['Modal-Key'], 'wk-teste');
    assert.equal(c.headers['Modal-Secret'], 'ws-teste');
    assert.equal(c.headers.Authorization, undefined, 'sem MODAL_ASK_BEARER não vai Authorization (o token do HF nunca vai ao Modal)');
    assert.deepEqual(c.body, { question: 'o que mostra o gráfico?', lang: 'pt-BR', context: 'palavras: king, queen; cosseno 0.87', trechos: [{ id: 'pt-BR:embeddings', texto: 'Vetores de 50 números.' }] });
    assert.equal(eventos.at(-1).provider, 'modal');
    assert.equal(eventos.at(-1).reserva, motivo);
    assert.ok(!JSON.stringify(eventos).includes('king'), 'log sem pergunta nem resposta');
  }
});

test('reserva: orçamento do dia do Space esgotado → Modal responde sem chamar o Space; a segunda pergunta igual vem do cache', async () => {
  const p = provedores({ space: 'ok', modal: [respModal()] });
  const { handle, eventos } = montar(p.fetch, { ...ENV_MODAL, HF_ASK_DAILY_BUDGET: '0' });
  const iid = novoIid();
  const res = await handle(post(corpo({ iid })));
  assert.equal(res.status, 200);
  assert.equal(p.chamadas.space, 0);
  assert.equal(eventos.at(-1).reserva, 'budget');
  assert.equal((await (await handle(post(corpo({ iid })))).json()).cached, true);
  assert.equal(p.chamadas.modal.length, 1);
});

test('reserva: a resposta do Modal passa pelo MESMO verificador (número fora → 422, sem nova tentativa); resposta do Space reprovada NÃO vai ao Modal', async () => {
  const ruim = provedores({ space: 'http500', modal: [respModal(`O cosseno é 0.91. ${RODAPES['pt-BR']}.`), respModal()] });
  const r1 = await montar(ruim.fetch, ENV_MODAL).handle(post(corpo()));
  assert.equal(r1.status, 422);
  assert.deepEqual(await r1.json(), { ok: false, error: 'rejected', motivo: 'numero' });
  assert.equal(ruim.chamadas.modal.length, 1);
  const rejeitada = provedores({ space: `O cosseno é 0.91. ${RODAPES['pt-BR']}.`, modal: [respModal()] });
  const r2 = await montar(rejeitada.fetch, ENV_MODAL).handle(post(corpo()));
  assert.equal(r2.status, 422);
  assert.equal(rejeitada.chamadas.modal.length, 0, 'mesmo modelo, mesmo risco: não refaz no outro provedor');
});

test('reserva desligada: sem endpoint, sem credencial ou com MODAL_ASK_DAILY_BUDGET=0 o Modal não é chamado e vale o erro do Space', async () => {
  const semCredencial = { ...ENV_MODAL, MODAL_KEY: '' };
  const semEndpoint = { ...ENV_MODAL, MODAL_ASK_ENDPOINT: '' };
  const http = { ...ENV_MODAL, MODAL_ASK_ENDPOINT: 'http://inseguro.modal.run/ask' };
  for (const env of [semCredencial, semEndpoint, http]) {
    const p = provedores({ space: 'http500', modal: [respModal()] });
    assert.equal((await montar(p.fetch, env).handle(post(corpo()))).status, 502);
    assert.equal(p.chamadas.modal.length, 0);
  }
  const semVerba = provedores({ space: 'http500', modal: [respModal()] });
  const r = await montar(semVerba.fetch, { ...ENV_MODAL, MODAL_ASK_DAILY_BUDGET: '0' }).handle(post(corpo()));
  assert.equal(r.status, 502, 'orçamento da reserva zerado: fica o motivo do principal');
  assert.equal(semVerba.chamadas.modal.length, 0);
  const tudoEsgotado = provedores({ space: 'ok', modal: [respModal()] });
  const rb = await montar(tudoEsgotado.fetch, { ...ENV_MODAL, HF_ASK_DAILY_BUDGET: '0', MODAL_ASK_DAILY_BUDGET: '0' }).handle(post(corpo()));
  assert.equal(rb.status, 503);
  assert.equal((await rb.json()).error, 'budget');
});

test('reserva: repete uma vez em 5xx do Modal (partida a frio) e respeita o orçamento; 401, 429 e saída inválida devolvem o motivo do principal', async () => {
  const frio = provedores({ space: 'http500', modal: [{ status: 503 }, respModal()] });
  assert.equal((await montar(frio.fetch, ENV_MODAL).handle(post(corpo()))).status, 200);
  assert.equal(frio.chamadas.modal.length, 2);
  const umaSo = provedores({ space: 'http500', modal: [{ status: 503 }, respModal()] });
  assert.equal((await montar(umaSo.fetch, { ...ENV_MODAL, MODAL_ASK_DAILY_BUDGET: '1' }).handle(post(corpo()))).status, 502);
  assert.equal(umaSo.chamadas.modal.length, 1, 'cada tentativa consome o orçamento da reserva');
  for (const resposta of [{ status: 401 }, { status: 429 }, { status: 200, body: 'não é json' }, { status: 200, body: { ok: false, error: 'daily_cap' } }, { status: 200, body: { ok: true, answer: '' } }]) {
    const p = provedores({ space: 'http500', modal: [resposta] });
    assert.equal((await montar(p.fetch, ENV_MODAL).handle(post(corpo()))).status, 502, JSON.stringify(resposta));
    assert.equal(p.chamadas.modal.length, 1);
  }
});

test('reserva: sem prazo sobrando (ASK_TOTAL_TIMEOUT_MS) o Modal não é chamado', async () => {
  const now = relogio();
  const { log, eventos } = capturarLog();
  const p = provedores({ space: 'http500', modal: [respModal()], aoChamarSpace: () => now.avancar(44_500) });
  const handle = createAskHandler({ env: () => ENV_MODAL, fetch: p.fetch, now, log, state: createAskState({ now }) });
  assert.equal((await handle(post(corpo()))).status, 502);
  assert.equal(p.chamadas.modal.length, 0);
  assert.equal(eventos.at(-1).reserva, undefined);
});

test('só o Modal configurado (sem Space): ASK_ENABLED liga o /api/ask e a chamada leva Authorization: Bearer quando há MODAL_ASK_BEARER', async () => {
  const env = { ASK_ENABLED: '1', ASK_MODEL_VERSION: 'llms-lora-v1-20261205', MODAL_ASK_ENDPOINT: ENV_MODAL.MODAL_ASK_ENDPOINT, MODAL_ASK_BEARER: 'segredo-bearer' };
  const p = provedores({ modal: [respModal(BOA, { model: undefined })] });
  const { handle, eventos } = montar(p.fetch, env);
  const res = await handle(post(corpo()));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).model, 'llms-lora-v1-20261205', 'sem model na resposta vale ASK_MODEL_VERSION');
  assert.equal(p.chamadas.space, 0);
  assert.equal(p.chamadas.modal[0].headers.Authorization, 'Bearer segredo-bearer');
  assert.equal(p.chamadas.modal[0].headers['Modal-Key'], undefined);
  assert.equal(eventos.at(-1).provider, 'modal');
  assert.ok(!JSON.stringify(eventos).includes('segredo-bearer'));
  assert.equal((await montar(p.fetch, { ...env, ASK_ENABLED: '' }).handle(post(corpo()))).status, 503, 'kill switch vale para a reserva também');
});


test('L1/L2 (Onda 2C): modo didático (intuitivo/passo_a_passo/matematico) injeta diretiva, separa cache e rejeita inválido', async () => {
  const bodies = [];
  const p = provedores({
    space: 'ok',
    aoChamarSpace: () => {},
  });
  const fetchWrap = async (url, init) => {
    if (init?.method === 'POST' && String(url).includes('/gradio_api/call/ask')) {
      bodies.push(JSON.parse(init.body));
    }
    return p.fetch(url, init);
  };
  const { handle } = montar(fetchWrap, ENV_MODAL);

  // modo inválido -> 400
  const rBad = await handle(post(corpo({ modo: 'poetico' })));
  assert.equal(rBad.status, 400);
  assert.equal((await rBad.json()).field, 'modo');

  // modo padrão (intuitivo): contexto limpo sem DIRETRIZ_LLMS
  const r1 = await handle(post(corpo({ modo: 'intuitivo' })));
  assert.equal(r1.status, 200);
  assert.ok(!bodies[0].data[2].includes('DIRETRIZ_LLMS'));

  // modo matematico: cache miss e diretiva injetada no contexto
  const r2 = await handle(post(corpo({ modo: 'matematico' })));
  assert.equal(r2.status, 200);
  assert.equal((await r2.json()).cached, false);
  assert.ok(bodies[1].data[2].startsWith('DIRETRIZ_LLMS modo=matematico'));
});
