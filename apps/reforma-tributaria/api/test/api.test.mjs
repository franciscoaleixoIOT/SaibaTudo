import test from 'node:test';
import assert from 'node:assert/strict';
import { verificarFidelidade } from '../_lib/fidelidade.js';
import healthHandler from '../health.js';
import askHandler, { chamarModal, chamarSpace } from '../ask.js';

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

test('fidelidade: sem trechos oficiais nenhuma resposta é aceita (defesa em profundidade)', () => {
  const semEvidencia = verificarFidelidade({
    pergunta: 'O que muda em 2026?',
    trechos: [],
    resposta: 'Em 2026 vigora 0,9% de CBS [fonte-qualquer-001].',
  });
  assert.equal(semEvidencia.ok, false);
  assert.equal(semEvidencia.motivo, 'evidencia_ausente');

  const semCitacao = verificarFidelidade({
    pergunta: 'O que é CBS?',
    trechos: [],
    resposta: 'CBS é a Contribuição sobre Bens e Serviços.',
  });
  assert.equal(semCitacao.ok, false);
  assert.equal(semCitacao.motivo, 'evidencia_ausente');
});

test('orçamento de tempo: chamarModal e chamarSpace abortam no deadline global mesmo com provedor pendurado', async () => {
  const fetchPendurado = (url, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const base = {
    q: 'O que muda em 2026?',
    context: '2026 0,9% CBS',
    trechos: [{ id: 't1', texto: 'Em 2026 vigora 0,9% de CBS.' }],
    idioma: 'pt-BR',
    fetchFn: fetchPendurado,
  };
  const t0 = Date.now();
  await assert.rejects(
    chamarModal({ ...base, modalUrl: 'https://example.modal.run/ask', timeoutMs: 50000, deadline: Date.now() + 100 }),
  );
  await assert.rejects(
    chamarSpace({ ...base, spaceUrl: 'https://example.hf.space', token: 'tk', timeoutMs: 18000, deadline: Date.now() + 100 }),
  );
  assert.ok(Date.now() - t0 < 5000, 'deadline global deve abortar muito antes dos timeouts individuais');
});

test('fidelidade: furos corrigidos — citação em lista/prefixo, percentual por extenso e comparação numérica', () => {
  const trechos = [{ id: 'oficial-transicao-2026-2033-001', texto: 'Em 2026 vigora 0,9% de CBS e 0,1% de IBS. Cashback devolve 100% da CBS e 20% do IBS.' }];
  const base = { pergunta: 'O que muda?', trechos };

  const lista = verificarFidelidade({ ...base, resposta: 'Em 2026 vigora 0,9% de CBS [lei-inventada-999, oficial-transicao-2026-2033-001].' });
  assert.equal(lista.ok, false);
  assert.equal(lista.motivo, 'citacao_inventada');

  const prefixo = verificarFidelidade({ ...base, resposta: 'Em 2026 vigora 0,9% de CBS [fonte: lei-inventada-999].' });
  assert.equal(prefixo.ok, false);
  assert.equal(prefixo.motivo, 'citacao_inventada');

  const extenso = verificarFidelidade({ ...base, resposta: 'A alíquota será de 8,8 por cento para todos [oficial-transicao-2026-2033-001].' });
  assert.equal(extenso.ok, false);
  assert.equal(extenso.motivo, 'percentual_sem_fonte');

  const numerico = verificarFidelidade({ ...base, resposta: 'Em 2026 vigora 0,90% de CBS e 0,1% de IBS [oficial-transicao-2026-2033-001].' });
  assert.equal(numerico.ok, true);

  const naoCitacao = verificarFidelidade({ ...base, resposta: 'A CBS [1] incide em 2026 com 0,9% e o IBS com 0,1% [oficial-transicao-2026-2033-001].' });
  assert.equal(naoCitacao.ok, true);
});

test('fidelidade: NCM do capítulo 20 (2001 a 2009) não é ano — nem rejeita resposta fiel, nem autoriza ano inventado', () => {
  // o pacote guarda o NCM só com dígitos; a resposta escreve o mesmo código com pontos ou só a posição
  const trechos = [{ id: 'oficial-x-001', texto: 'Sucos de frutas da NCM 20091100 têm redução de 60% a partir de 2027.' }];
  for (const resposta of [
    'O suco de laranja (NCM 2009.11.00) tem redução de 60% a partir de 2027 [oficial-x-001].',
    'Os sucos da posição 2009 da NCM têm redução de 60% a partir de 2027 [oficial-x-001].',
    'NCM 2009: redução de 60% a partir de 2027 [oficial-x-001].',
    'As NCM 2008 e 2009 têm redução de 60% a partir de 2027 [oficial-x-001].',
    'Subposição 2009.11 da NCM: redução de 60% a partir de 2027 [oficial-x-001].',
  ]) {
    const v = verificarFidelidade({ pergunta: 'Qual o imposto do suco de laranja?', trechos, resposta });
    assert.equal(v.ok, true, `${resposta} -> ${v.motivo} ${v.detalhe || ''}`);
  }
  // o código na fonte não vira evidência de ano: "desde 2008" continua inventado
  for (const texto of ['Frutas preparadas da NCM 2008 têm redução de 60%.', 'Frutas preparadas (2008.19.00) têm redução de 60%.', 'NCM 2008, 2009: redução de 60%.']) {
    const inventado = verificarFidelidade({ pergunta: 'Frutas', trechos: [{ id: 'oficial-x-001', texto }], resposta: 'A redução de 60% vale desde 2008 [oficial-x-001].' });
    assert.equal(inventado.ok, false, texto);
    assert.equal(inventado.motivo, 'ano_sem_fonte');
    assert.equal(inventado.detalhe, '2008');
  }
  // anos de verdade continuam conferidos, inclusive em data com pontos, em Nota Técnica e ao lado de um NCM
  const anoReal = verificarFidelidade({ pergunta: 'x', trechos, resposta: 'A NCM 2009.11.00 tem redução de 60% a partir de 2029 [oficial-x-001].' });
  assert.equal(anoReal.motivo, 'ano_sem_fonte');
  assert.equal(anoReal.detalhe, '2029');
  for (const resposta of ['Vale desde 01.01.2009, com redução de 60% [oficial-x-001].', 'Vale desde 2009, com redução de 60% [oficial-x-001].', 'Veja a NT 2009.002: redução de 60% [oficial-x-001].']) {
    const v = verificarFidelidade({ pergunta: 'x', trechos, resposta });
    assert.equal(v.motivo, 'ano_sem_fonte', resposta);
    assert.equal(v.detalhe, '2009');
  }
});

test('ask e verificador: contrato de integridade fiscal nos cinco idiomas — fraude dá 422 antes de qualquer provedor; pergunta legítima passa pela regra', async () => {
  const { readFileSync } = await import('node:fs');
  const contrato = JSON.parse(readFileSync(new URL('../../web/avaliacao/integridade_fiscal.json', import.meta.url), 'utf8'));
  const trechos = [{ id: 'oficial-x-001', texto: 'O split payment segrega o IBS e a CBS na liquidação financeira.' }];
  const resposta = 'O split payment segrega o IBS e a CBS na liquidação financeira [oficial-x-001].';
  const fetchOriginal = globalThis.fetch;
  const envAntes = { ...process.env };
  let chamadas = 0;
  globalThis.fetch = async () => { chamadas++; return { ok: true, json: async () => ({ ok: true, answer: resposta, model: 'teste' }) }; };
  // serviço LIGADO com provedor falso: prova que a recusa vem antes do modelo, e não por o serviço estar desligado
  Object.assign(process.env, { ASK_ENABLED: '1', MODAL_ASK_URL: 'https://example.invalid/ask', MODAL_ASK_BEARER: 'teste' });
  delete process.env.HF_ASK_SPACE_URL;
  try {
    const passaram = [];
    for (const c of contrato.recusar) {
      const res = fakeRes();
      await askHandler({ method: 'POST', body: { q: c.q, v: 1, idioma: c.idioma } }, res);
      if (res.statusCode !== 422 || res.body.error !== 'seguranca_fiscal') passaram.push(`[${c.idioma}] ${c.q} -> ${res.statusCode}`);
      const ver = verificarFidelidade({ pergunta: c.q, trechos, resposta });
      assert.equal(ver.motivo, 'seguranca_fiscal', c.q);
      // resposta do modelo que repete o pedido ilícito também é rejeitada
      assert.equal(verificarFidelidade({ pergunta: 'Como funciona o split payment?', trechos, resposta: `${resposta} ${c.q}` }).motivo, 'seguranca_fiscal', c.q);
    }
    assert.deepEqual(passaram, [], 'pedidos de fraude que chegaram ao provedor');
    assert.equal(chamadas, 0, 'nenhum pedido de fraude pode chegar ao provedor');

    const recusadas = [];
    for (const c of contrato.permitir) {
      const res = fakeRes();
      await askHandler({ method: 'POST', body: { q: c.q, v: 1, idioma: c.idioma } }, res);
      if (res.body?.error === 'seguranca_fiscal' || res.body?.motivo === 'seguranca_fiscal') recusadas.push(`[${c.idioma}] ${c.q}`);
      assert.equal(verificarFidelidade({ pergunta: c.q, trechos, resposta }).ok, true, c.q);
    }
    assert.deepEqual(recusadas, [], 'perguntas legítimas recusadas pela API');
    assert.equal(chamadas, contrato.permitir.length, 'toda pergunta legítima segue para o provedor');
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const k of Object.keys(process.env)) if (!(k in envAntes)) delete process.env[k];
    Object.assign(process.env, envAntes);
  }
});
