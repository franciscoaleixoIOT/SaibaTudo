import test from 'node:test';
import assert from 'node:assert/strict';
import { verificarFidelidade } from '../_lib/fidelidade.js';
import healthHandler from '../health.js';
import askHandler from '../ask.js';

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
