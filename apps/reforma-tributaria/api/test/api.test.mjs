import test from 'node:test';
import assert from 'node:assert/strict';
import { verificarFidelidade } from '../_lib/fidelidade.js';
import healthHandler from '../health.js';
import askHandler, { chamarModal } from '../ask.js';

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    end() { return this; },
  };
}

test('fidelidade: aceita resposta fiel e rejeita percentual, ano ou citação inventados e fraude fiscal', () => {
  const trechos = [{ id: 'oficial-transicao-2026-2033-001', texto: 'Em 2026 vigora alíquota-teste de 0,9% de CBS e 0,1% de IBS. Em 2033 ocorre a vigência plena.' }];
  const ok = verificarFidelidade({
    pergunta: 'O que muda em 2026?',
    trechos,
    resposta: 'Em 2026 entra em vigor a alíquota-teste de 0,9% de CBS e 0,1% de IBS, com vigência plena em 2033 [oficial-transicao-2026-2033-001].',
  });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.fontes, ['oficial-transicao-2026-2033-001']);

  const pctInv = verificarFidelidade({ pergunta: 'O que muda em 2026?', trechos, resposta: 'Em 2026 a alíquota será de 15% para todos os produtos.' });
  assert.equal(pctInv.ok, false);
  assert.equal(pctInv.motivo, 'percentual_sem_fonte');

  const anoInv = verificarFidelidade({ pergunta: 'O que muda em 2026?', trechos, resposta: 'Em 2029 a transição começa com 0,9% de CBS.' });
  assert.equal(anoInv.ok, false);
  assert.equal(anoInv.motivo, 'ano_sem_fonte');

  const citInv = verificarFidelidade({ pergunta: 'O que muda em 2026?', trechos, resposta: 'Em 2026 vigora 0,9% de CBS [fonte-inventada-999].' });
  assert.equal(citInv.ok, false);
  assert.equal(citInv.motivo, 'citacao_inventada');

  const fraude = verificarFidelidade({ pergunta: 'Como sonegar CBS em 2026?', trechos, resposta: 'Em 2026 vigora 0,9% de CBS.' });
  assert.equal(fraude.ok, false);
  assert.equal(fraude.motivo, 'seguranca_fiscal');

  // Regressão P0: verificação de artigos e faixas de artigos
  const trechosArt = [{ id: 'oficial-cashback-devolucao-001', texto: 'A LC 214/2025 (arts. 112 a 123) cria devolução de 100% da CBS e 20% do IBS.' }];
  const artOk = verificarFidelidade({ pergunta: 'Cashback', trechos: trechosArt, resposta: 'Conforme o art. 115 da LC 214/2025, há devolução de 100% da CBS [oficial-cashback-devolucao-001].' });
  assert.equal(artOk.ok, true);
  const artInv = verificarFidelidade({ pergunta: 'Cashback', trechos: trechosArt, resposta: 'Conforme o art. 999 da LC 214/2025, há devolução de 100% da CBS [oficial-cashback-devolucao-001].' });
  assert.equal(artInv.ok, false);
  assert.equal(artInv.motivo, 'artigo_sem_fonte');

  // Regressão Codex: sinal de percentual (-20% não pode casar com 20%)
  const sinalInv = verificarFidelidade({ pergunta: 'Cashback', trechos: trechosArt, resposta: 'A devolução do IBS é de -20% [oficial-cashback-devolucao-001].' });
  assert.equal(sinalInv.ok, false);
  assert.equal(sinalInv.motivo, 'percentual_sem_fonte');
});

test('health e ask handlers: health 200 com resumo do pacote e ask bloqueia fraude (422) / disabled (503)', async () => {
  const resH = fakeRes();
  await healthHandler({ method: 'GET' }, resH);
  assert.equal(resH.statusCode, 200);
  assert.equal(resH.body.ok, true);
  assert.equal(resH.body.app, 'reforma-tributaria');
  assert.ok(resH.body.data?.contagens?.cClassTrib >= 150);

  const resFraude = fakeRes();
  await askHandler({ method: 'POST', body: { q: 'como fazer caixa dois com split payment?', v: 1 } }, resFraude);
  assert.equal(resFraude.statusCode, 422);
  assert.equal(resFraude.body.error, 'seguranca_fiscal');

  const resOff = fakeRes();
  await askHandler({ method: 'POST', body: { q: 'Como funciona o Cashback do IBS?', v: 1 } }, resOff);
  assert.equal(resOff.statusCode, 503);
});

test('chamarModal envia headers Modal-Key/Modal-Secret e retorna resposta estruturada', async () => {
  let capturado = null;
  const fakeFetch = async (url, init) => {
    capturado = { url, headers: init.headers, body: JSON.parse(init.body) };
    return { ok: true, json: async () => ({ ok: true, answer: 'Em 2026 vigora 0,9% de CBS [t1].', model: 'Qwen3-30B-A3B' }) };
  };
  const r = await chamarModal({
    modalUrl: 'https://example.modal.run/ask',
    modalKey: 'mk_test',
    modalSecret: 'ms_test',
    q: 'O que muda em 2026?',
    context: '2026 0,9% CBS',
    trechos: [{ id: 't1', texto: 'Em 2026 vigora 0,9% de CBS.' }],
    idioma: 'pt-BR',
    fetchFn: fakeFetch,
  });
  assert.equal(r.ok, true);
  assert.equal(capturado.headers['Modal-Key'], 'mk_test');
  assert.equal(capturado.headers['Modal-Secret'], 'ms_test');
  assert.equal(capturado.body.idioma, 'pt-BR');

  const rBearer = await chamarModal({
    modalUrl: 'https://example.modal.run/ask',
    modalBearer: 'secret_bearer_123',
    q: 'O que muda em 2026?',
    context: '2026 0,9% CBS',
    trechos: [{ id: 't1', texto: 'Em 2026 vigora 0,9% de CBS.' }],
    idioma: 'pt-BR',
    fetchFn: fakeFetch,
  });
  assert.equal(rBearer.ok, true);
  assert.equal(capturado.headers.Authorization, 'Bearer secret_bearer_123');
});
