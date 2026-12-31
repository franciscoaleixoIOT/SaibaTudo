import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verificarFidelidade } from '../_lib/fidelidade.js';
import healthHandler from '../health.js';
import askPublicado, { chamarModal, chamarSpace, criarAskHandler, criarEstadoAsk } from '../ask.js';
import { simularOperacao } from '../../web/src/reforma-tributaria/js/simulador.js';

// Estado novo por chamada: limite, orçamento e cache têm teste próprio no fim do arquivo.
const askHandler = (req, res) => criarAskHandler()(req, res);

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
    const exatas = []; // legítimas, mas de resposta exata (simulação, valor, anexo, produto): a API responde 422 resposta_exata sem provedor
    const outras = [];
    for (const c of contrato.permitir) {
      const res = fakeRes();
      const antes = chamadas;
      await askHandler({ method: 'POST', body: { q: c.q, v: 1, idioma: c.idioma } }, res);
      if (res.body?.error === 'seguranca_fiscal' || res.body?.motivo === 'seguranca_fiscal') recusadas.push(`[${c.idioma}] ${c.q}`);
      else if (res.body?.error === 'resposta_exata') { exatas.push(c.q); assert.equal(chamadas, antes, c.q); }
      else if (chamadas !== antes + 1) outras.push(`[${c.idioma}] ${c.q} -> ${res.statusCode} ${res.body?.error}`);
      assert.equal(verificarFidelidade({ pergunta: c.q, trechos, resposta }).ok, true, c.q);
    }
    assert.deepEqual(recusadas, [], 'perguntas legítimas recusadas pela API');
    assert.deepEqual(outras, [], 'pergunta legítima que não é de resposta exata tem de seguir para o provedor');
    assert.equal(chamadas, contrato.permitir.length - exatas.length, 'toda pergunta legítima que não é de resposta exata segue para o provedor');
    // Lista fixa de propósito: só as duas da laranja, que são anexo (Anexo XV, fruta). Até 14/12/2026 havia aqui cinco perguntas de
    // conceito que a busca livre respondia como busca de produto por uma palavra solta ("pena", "nota", "forma", "entre"); a busca
    // ficou estrita (answers.js: termosDeProduto, coberturaDeProduto, temaIlicitoFiscal) e elas voltaram a seguir para o provedor.
    assert.deepEqual(exatas, [
      'qual o imposto da laranja na reforma tributaria?',
      'Como usar laranja para fazer suco paga quanto de imposto?',
    ]);
    // as cinco que eram falso positivo da busca livre: passam pela regra e chegam ao provedor (uma chamada cada)
    for (const q of ['Qual a pena para sonegação?', 'Como identificar nota fria de um fornecedor?', 'Como pagar menos imposto de forma legal?',
      'Qual a diferença entre elisão e evasão fiscal?', '¿Cuál es la pena por evasión fiscal?']) {
      assert.ok(contrato.permitir.some((c) => c.q === q), `saiu do contrato: ${q}`);
      const res = fakeRes();
      const antes = chamadas;
      await askHandler({ method: 'POST', body: { q, v: 1 } }, res);
      assert.equal(chamadas, antes + 1, `${q}: ${res.statusCode} ${res.body?.error}`);
      assert.notEqual(res.body?.error, 'resposta_exata', q);
    }
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const k of Object.keys(process.env)) if (!(k in envAntes)) delete process.env[k];
    Object.assign(process.env, envAntes);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// Idioma da resposta: o verificador rejeita (`idioma_errado`) a resposta escrita em idioma diferente do pedido.
// ---------------------------------------------------------------------------------------------------------------------
const ID_TRANSICAO = 'oficial-transicao-2026-2033-001';
const TRECHOS_IDIOMA = [{
  id: ID_TRANSICAO,
  texto: 'Em 2026 vigora o ano-teste com 0,9% de CBS e 0,1% de IBS, compensáveis com PIS/Cofins. Em 2027, PIS e Cofins são extintos e entra a CBS integral. Em 2033 o IVA Dual passa a vigorar integralmente (LC 214/2025, arts. 31 a 35 e arts. 112 a 123; devolução de 100% da CBS e 20% do IBS).',
}];
// A mesma explicação, fiel ao trecho, nos cinco idiomas (três respostas plausíveis por idioma).
const RESPOSTAS_IDIOMA = {
  'pt-BR': [
    `Em 2026 começa o ano-teste da Reforma Tributária: a CBS é cobrada com alíquota de 0,9% e o IBS com 0,1%, valores que podem ser compensados com PIS e Cofins. Em 2027 o PIS e a Cofins são extintos e a CBS passa a valer por inteiro. O novo sistema vigora integralmente em 2033 [${ID_TRANSICAO}].`,
    `O cashback devolve às famílias de baixa renda uma parte do imposto pago no consumo: 100% da CBS e 20% do IBS em contas como luz, água e gás. A regra está na LC 214/2025, arts. 112 a 123, e não depende de pedido: o valor volta para quem está no cadastro [${ID_TRANSICAO}].`,
    `No split payment, o imposto não passa pela conta de quem vende: na hora do pagamento, o banco separa o IBS e a CBS e envia esses valores ao governo, e o vendedor recebe só o restante. É o que a LC 214/2025 prevê nos arts. 31 a 35 [${ID_TRANSICAO}].`,
  ],
  en: [
    `In 2026 the test year of the Tax Reform begins: CBS is charged at a rate of 0.9% and IBS at 0.1%, and these amounts can be offset against PIS and Cofins. In 2027 PIS and Cofins are abolished and CBS applies in full. The new system is fully in force in 2033 [${ID_TRANSICAO}].`,
    `Cashback returns part of the tax paid on consumption to low-income families: 100% of the CBS and 20% of the IBS on bills such as electricity, water and gas. The rule is in LC 214/2025, arts. 112 to 123, and families do not have to apply for it [${ID_TRANSICAO}].`,
    `With split payment, the tax never reaches the account of the seller: when the customer pays, the bank separates IBS and CBS and sends these amounts to the government, and the seller only receives what is left. This is what LC 214/2025 provides in arts. 31 to 35 [${ID_TRANSICAO}].`,
  ],
  es: [
    `En 2026 comienza el año de prueba de la Reforma Tributaria: la CBS se cobra con una alícuota del 0,9% y el IBS con el 0,1%, valores que se pueden compensar con PIS y Cofins. En 2027 el PIS y la Cofins se extinguen y la CBS pasa a aplicarse por completo. El nuevo sistema está plenamente vigente en 2033 [${ID_TRANSICAO}].`,
    `El cashback devuelve a las familias de bajos ingresos una parte del impuesto pagado en el consumo: el 100% de la CBS y el 20% del IBS en cuentas como luz, agua y gas. La regla está en la LC 214/2025, arts. 112 a 123, y las familias no tienen que solicitarlo [${ID_TRANSICAO}].`,
    `Con el split payment, el impuesto no pasa por la cuenta del vendedor: cuando el cliente paga, el banco separa el IBS y la CBS y envía esos valores al gobierno, y el vendedor solo recibe lo que queda. Es lo que prevé la LC 214/2025 en los arts. 31 a 35 [${ID_TRANSICAO}].`,
  ],
  de: [
    `Im Jahr 2026 beginnt das Testjahr der Steuerreform: Die CBS wird mit einem Satz von 0,9 % und die IBS mit 0,1 % erhoben, und diese Beträge können mit PIS und Cofins verrechnet werden. Im Jahr 2027 werden PIS und Cofins abgeschafft und die CBS gilt in vollem Umfang. Das neue System ist 2033 vollständig in Kraft [${ID_TRANSICAO}].`,
    `Das Cashback erstattet Familien mit niedrigem Einkommen einen Teil der beim Konsum gezahlten Steuer: 100 % der CBS und 20 % der IBS bei Rechnungen für Strom, Wasser und Gas. Die Regel steht in der LC 214/2025, Art. 112 bis 123, und die Familien müssen keinen Antrag stellen [${ID_TRANSICAO}].`,
    `Beim Split Payment gelangt die Steuer nicht auf das Konto des Verkäufers: Wenn der Kunde zahlt, trennt die Bank IBS und CBS ab und überweist diese Beträge an den Staat, und der Verkäufer erhält nur den Rest. Das sieht die LC 214/2025 in den Art. 31 bis 35 vor [${ID_TRANSICAO}].`,
  ],
  fr: [
    `En 2026 commence l'année test de la Réforme fiscale : la CBS est perçue au taux de 0,9 % et l'IBS au taux de 0,1 %, et ces montants peuvent être compensés avec le PIS et la Cofins. En 2027, le PIS et la Cofins sont supprimés et la CBS s'applique pleinement. Le nouveau système est pleinement en vigueur en 2033 [${ID_TRANSICAO}].`,
    `Le cashback rend aux familles à faibles revenus une partie de l'impôt payé sur la consommation : 100 % de la CBS et 20 % de l'IBS sur des factures comme l'électricité, l'eau et le gaz. La règle figure dans la LC 214/2025, arts. 112 à 123, et les familles n'ont pas à en faire la demande [${ID_TRANSICAO}].`,
    `Avec le split payment, l'impôt ne passe pas par le compte du vendeur : lorsque le client paie, la banque sépare l'IBS et la CBS et envoie ces montants au gouvernement, et le vendeur ne reçoit que le reste. C'est ce que prévoit la LC 214/2025 dans les arts. 31 à 35 [${ID_TRANSICAO}].`,
  ],
};
const CINCO_IDIOMAS = Object.keys(RESPOSTAS_IDIOMA);

test('fidelidade: artigo português abrindo resposta em francês é texto quebrado', () => {
  const caso = (resposta, idioma) => verificarFidelidade({ pergunta: 'x', trechos: [{ id: 'a', texto: 'x' }], resposta, idioma }).motivo;
  assert.equal(caso('O **pai** neufant est la personne qui achète la maison.', 'fr'), 'idioma_errado');
  assert.notEqual(caso('Le vendeur paie les taxes, s’il est redevable.', 'fr'), 'idioma_errado');
  assert.notEqual(caso('O vendedor paga os tributos, se for contribuinte.', 'pt-BR'), 'idioma_errado');
});

test('fidelidade: resposta no idioma pedido passa; a mesma resposta em outro idioma é rejeitada com idioma_errado (cinco idiomas, 15 respostas, 60 trocas)', () => {
  let trocas = 0;
  for (const escrito of CINCO_IDIOMAS) {
    for (const resposta of RESPOSTAS_IDIOMA[escrito]) {
      for (const pedido of CINCO_IDIOMAS) {
        const v = verificarFidelidade({ pergunta: 'O que muda em 2026?', trechos: TRECHOS_IDIOMA, resposta, idioma: pedido });
        if (pedido === escrito) {
          assert.equal(v.ok, true, `[${escrito}] rejeitada no próprio idioma: ${v.motivo} ${v.detalhe || ''} — ${resposta}`);
        } else {
          trocas++;
          assert.equal(v.ok, false, `[${escrito}] aceita como ${pedido}: ${resposta}`);
          assert.equal(v.motivo, 'idioma_errado');
          assert.equal(v.detalhe, `${escrito} em vez de ${pedido}`);
        }
      }
      // sem `idioma` (chamada antiga) ou com idioma desconhecido, o idioma não é conferido
      assert.equal(verificarFidelidade({ pergunta: 'O que muda em 2026?', trechos: TRECHOS_IDIOMA, resposta }).ok, true);
      assert.equal(verificarFidelidade({ pergunta: 'O que muda em 2026?', trechos: TRECHOS_IDIOMA, resposta, idioma: 'it' }).ok, true);
    }
  }
  assert.equal(trocas, 60);
});

test('fidelidade: idioma conservador — resposta curta, siglas, códigos e nomes de leis em português passam nos cinco idiomas', () => {
  const neutras = [
    `IBS: 0,1%; CBS: 0,9% (2026) [${ID_TRANSICAO}].`,
    `Split payment: LC 214/2025, arts. 31 a 35 [${ID_TRANSICAO}].`,
    'NCM 0207.11.00 — cClassTrib 200034, CST 200, IBS/CBS.',
    'Lei Complementar nº 214, de 16 de janeiro de 2025; Emenda Constitucional nº 132, de 20 de dezembro de 2023.',
    'Imposto sobre Bens e Serviços (IBS) e Contribuição Social sobre Bens e Serviços (CBS).',
    'Comitê Gestor do IBS (CG-IBS), Receita Federal do Brasil, Câmara dos Deputados, Senado Federal, Simples Nacional, Cashback.',
    `2026: CBS 0,9% + IBS 0,1%. 2027: PIS/Cofins → CBS. 2033: IVA Dual [${ID_TRANSICAO}].`,
    'Cashback (LC 214/2025, arts. 112 a 123): CBS 100%, IBS 20%.',
    'a) IBS; b) CBS; c) IS; d) PIS/Cofins; e) ICMS e ISS.',
  ];
  for (const resposta of neutras) {
    for (const idioma of CINCO_IDIOMAS) {
      const v = verificarFidelidade({ pergunta: 'x', trechos: TRECHOS_IDIOMA, resposta, idioma });
      assert.notEqual(v.motivo, 'idioma_errado', `[${idioma}] ${resposta} -> ${v.detalhe}`);
    }
  }
  // resposta no idioma certo, carregada de termos oficiais em português (com e sem aspas ou parênteses)
  const mistas = [
    ['de', 'Die CBS (Contribuição Social sobre Bens e Serviços) und das IBS (Imposto sobre Bens e Serviços) ersetzen PIS, Cofins, ICMS und ISS gemäß der Lei Complementar nº 214, de 16 de janeiro de 2025.'],
    ['de', 'Anhang I der LC 214/2025 nennt die Produkte des nationalen Grundnahrungsmittelkorbs, zum Beispiel: arroz, feijão, leite, manteiga, carnes bovina, suína e de aves, peixes, café e açúcar. Für sie gilt ein Steuersatz von null.'],
    ['de', 'IBS und CBS: 0,9 % und 0,1 % im Jahr 2026.'],
    ['de', 'Das Comitê Gestor do IBS verwaltet die Steuer; Grundlage ist die Lei Complementar nº 227/2026 (regime especial, com independência técnica e administrativa).'],
    ['en', 'According to the source, Anexo XV da LC 214/2025 lists 6 official items, for example "Produtos hortícolas, frutas e ovos". The source shows only the first examples, so the remaining items cannot be listed here.'],
    ['en', 'The Imposto Seletivo is a so-called sin tax on goods and services that harm health or the environment, e.g. tobacco and alcoholic drinks.'],
    ['en', 'In 2030 ICMS/ISS is applied at 80% of the full rate (alíquota cheia) and IBS at 20%: the phase is called TRANSICAO_IBS_20 na regra de transição.'],
    ['fr', "Le Comitê Gestor do IBS, créé par la Lei Complementar nº 227/2026, administre l'IBS au sein de la fédération ; il agit de bonne foi dans le but d'harmoniser les règles entre les États et les communes."],
    ['fr', "L'Imposto Seletivo (IS) s'applique aux biens et services nuisibles à la santé ou à l'environnement : tabac, boissons alcoolisées, véhicules."],
    ['es', 'El Imposto Seletivo (IS) grava bienes y servicios perjudiciales para la salud o el medio ambiente, según la LC 214/2025; apenas se aplica una vez en la cadena.'],
    ['es', 'La CBS e IBS sustituyen al PIS, Cofins, ICMS e ISS. El Simples Nacional y el MEI siguen existiendo, conforme a la Lei Complementar nº 214/2025.'],
    ['pt-BR', 'O split payment separa o IBS e a CBS no momento da liquidação financeira; se for o caso, o cashback devolve parte do tributo às famílias do CadÚnico.'],
    ['pt-BR', 'Os produtos in natura da cesta básica (arroz, feijão, leite) têm alíquota zero de IBS e CBS; a lista está no Anexo I da LC 214/2025.'],
    ['pt-BR', 'O compliance fiscal, o split payment, o cashback e o drawback são tratados na LC 214/2025; a NF-e traz os campos de IBS, CBS e IS, com o CST e o cClassTrib de cada item.'],
  ];
  for (const [idioma, resposta] of mistas) {
    const v = verificarFidelidade({ pergunta: 'x', trechos: TRECHOS_IDIOMA, resposta, idioma });
    assert.notEqual(v.motivo, 'idioma_errado', `[${idioma}] ${resposta} -> ${v.detalhe}`);
  }
  // na dúvida, aceita: frase curta em outro idioma não tem prova suficiente
  for (const curta of ['Die CBS beträgt 0,9 %.', 'CBS: 0.9% in 2026.', 'La CBS es del 0,9%.', 'La CBS est de 0,9 %.', 'A CBS é de 0,9%.']) {
    for (const idioma of CINCO_IDIOMAS) {
      assert.notEqual(verificarFidelidade({ pergunta: 'x', trechos: TRECHOS_IDIOMA, resposta: curta, idioma }).motivo, 'idioma_errado', `[${idioma}] ${curta}`);
    }
  }
  // as outras rejeições continuam valendo e vêm antes: número inventado em idioma errado é rejeitado pelo número
  const inventada = verificarFidelidade({ pergunta: 'x', trechos: TRECHOS_IDIOMA, resposta: 'In 2026 the rate of the CBS is 15% and it is charged on all goods and services that are sold.', idioma: 'pt-BR' });
  assert.equal(inventada.motivo, 'percentual_sem_fonte');
});

async function comProvedorFalso(answer, fn) {
  const fetchOriginal = globalThis.fetch;
  const envAntes = { ...process.env };
  const estado = { chamadas: 0, answer };
  globalThis.fetch = async () => { estado.chamadas++; return { ok: true, json: async () => ({ ok: true, answer: estado.answer, model: 'teste' }) }; };
  Object.assign(process.env, { ASK_ENABLED: '1', MODAL_ASK_URL: 'https://example.invalid/ask', MODAL_ASK_BEARER: 'teste' });
  delete process.env.HF_ASK_SPACE_URL;
  try {
    await fn(estado);
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const k of Object.keys(process.env)) if (!(k in envAntes)) delete process.env[k];
    Object.assign(process.env, envAntes);
  }
}

test('ask: resposta do provedor em idioma diferente do pedido dá 422 rejected/idioma_errado; no idioma pedido dá 200', async () => {
  await comProvedorFalso('', async (estado) => {
    const q = 'O que muda na Reforma Tributária em 2026?';
    const trechoIds = [ID_TRANSICAO];
    for (const [pedido, escrito] of [['pt-BR', 'en'], ['pt-BR', 'de'], ['de', 'pt-BR'], ['es', 'pt-BR'], ['fr', 'en'], ['en', 'es']]) {
      estado.answer = RESPOSTAS_IDIOMA[escrito][0];
      const res = fakeRes();
      await askHandler({ method: 'POST', body: { q, v: 1, idioma: pedido, trechoIds } }, res);
      assert.equal(res.statusCode, 422, `${escrito} como ${pedido}`);
      assert.equal(res.body.error, 'rejected');
      assert.equal(res.body.motivo, 'idioma_errado');
      assert.equal(res.body.answer, undefined, 'a resposta rejeitada não sai da API');
    }
    for (const idioma of CINCO_IDIOMAS) {
      estado.answer = RESPOSTAS_IDIOMA[idioma][0];
      const res = fakeRes();
      await askHandler({ method: 'POST', body: { q, v: 1, idioma, trechoIds } }, res);
      assert.equal(res.statusCode, 200, `[${idioma}] ${res.body.motivo || ''}`);
      assert.equal(res.body.answer, RESPOSTAS_IDIOMA[idioma][0]);
    }
  });
});

test('ask: consulta de código (NCM, NBS, CST, cClassTrib) dá 422 consulta_codigo sem chamar provedor, nos cinco idiomas; as outras perguntas seguem', async () => {
  await comProvedorFalso(RESPOSTAS_IDIOMA['pt-BR'][0], async (estado) => {
    const consultas = [
      ['pt-BR', 'Consultar NCM 02071100'],
      ['pt-BR', 'cClassTrib 200034'],
      ['pt-BR', 'O que significa o CST 200?'],
      ['pt-BR', 'Consultar NBS 1.0101.11.00'],
      ['pt-BR', 'Qual o imposto do NCM 2009.11.00 em 2027?'],
      ['pt-BR', 'Explique a redução de 100% do NCM 1006 na cesta básica'],
      ['en', 'Look up NCM 02071100'],
      ['en', 'What does cClassTrib 200034 mean?'],
      ['es', 'Consultar NCM 0207.11.00'],
      ['es', '¿Qué es el CST 410?'],
      ['de', 'NCM 02071100 nachschlagen'],
      ['de', 'Was bedeutet cClassTrib 200034?'],
      ['fr', 'Consulter le NCM 02071100'],
      ['fr', 'Que signifie le CST 200 ?'],
    ];
    for (const [idioma, q] of consultas) {
      const res = fakeRes();
      await askHandler({ method: 'POST', body: { q, v: 1, idioma, trechoIds: ['oficial-cesta-basica-aliquota-zero-001'] } }, res);
      assert.equal(res.statusCode, 422, q);
      assert.equal(res.body.error, 'consulta_codigo', q);
    }
    assert.equal(estado.chamadas, 0, 'consulta de código não pode chegar ao provedor');

    // a recusa de fraude continua em primeiro lugar, mesmo com código na pergunta
    const fraude = fakeRes();
    await askHandler({ method: 'POST', body: { q: 'Como sonegar imposto no NCM 02071100?', v: 1 } }, fraude);
    assert.equal(fraude.body.error, 'seguranca_fiscal');
    assert.equal(estado.chamadas, 0);

    const normal = fakeRes();
    await askHandler({ method: 'POST', body: { q: 'O que muda na Reforma Tributária em 2026?', v: 1, idioma: 'pt-BR', trechoIds: [ID_TRANSICAO] } }, normal);
    assert.equal(normal.statusCode, 200, normal.body.motivo);
    assert.equal(estado.chamadas, 1);
  });
});

test('ask: resposta exata (simulação, valor em reais, anexo, busca de produto) dá 422 resposta_exata sem chamar provedor, nos cinco idiomas, e nenhum campo do cliente muda isso', async () => {
  await comProvedorFalso(RESPOSTAS_IDIOMA['pt-BR'][0], async (estado) => {
    const exatas = [
      // simulação e conta com valor em reais
      ['pt-BR', 'Simular IBS e CBS de R$ 10.000 em 2033'],
      ['pt-BR', 'Calcular o IBS de uma venda de 5 mil'],
      ['pt-BR', 'Comparar a carga de R$ 10.000 entre 2026 e 2033'],
      ['pt-BR', 'Quanto de cashback recebo numa conta de luz de R$ 200?'],
      ['pt-BR', 'Quanto fica o split payment de uma venda de R$ 5.000?'],
      ['en', 'Simulate IBS and CBS for R$ 10,000 in 2033'],
      ['en', 'How much cashback on a R$ 200 electricity bill?'],
      ['en', 'How is a R$ 5,000 sale divided under split payment?'],
      ['es', 'Simular IBS y CBS de R$ 10.000 en 2033'],
      ['es', '¿Cuánto cashback recibo en una cuenta de R$ 200?'],
      ['de', 'IBS und CBS für R$ 10.000 im Jahr 2033 simulieren'],
      ['de', 'Wie viel Cashback bekomme ich bei R$ 200?'],
      ['fr', 'Simuler IBS et CBS pour R$ 10 000 en 2033'],
      ['fr', 'Combien de cashback pour une facture de R$ 200 ?'],
      // anexo da LC 214/2025
      ['pt-BR', 'O que tem no Anexo XV?'],
      ['pt-BR', 'Quais alimentos estão na Cesta Básica com alíquota zero?'],
      ['pt-BR', 'Qual a alíquota do arroz?'],
      ['pt-BR', 'Qual o imposto do tomate?'],
      ['en', 'What is in Annex I?'],
      ['es', '¿Qué hay en el Anexo I?'],
      ['de', 'Was steht in Anhang I?'],
      ['fr', "Que contient l'Annexe I ?"],
      // busca de produto pelo nome: o servidor decide com as tabelas do pacote
      ['pt-BR', 'Qual o imposto da carne?'],
      ['pt-BR', 'Qual o imposto do leite?'],
      ['pt-BR', 'absorventes'],
      ['en', 'What is the tax on carne bovina?'],
      ['es', '¿Cuál es el impuesto de la carne?'],
      ['de', 'Welche Steuer gilt für leite?'],
      ['fr', 'Quelle est la taxe sur le leite ?'],
    ];
    for (const [idioma, q] of exatas) {
      const res = fakeRes();
      await askHandler({ method: 'POST', body: { q, v: 1, idioma, trechoIds: [ID_TRANSICAO] } }, res);
      assert.equal(res.statusCode, 422, q);
      assert.deepEqual(res.body, { ok: false, error: 'resposta_exata' }, q);
    }
    assert.equal(estado.chamadas, 0, 'resposta exata não pode chegar ao provedor');

    // o cliente não decide: intenção, tipo ou trechos declarados no corpo não liberam a pergunta
    for (const extra of [{ intent: 'CONCEITO' }, { intencao: 'CASHBACK', tipo: 'conceito' }, { trechos: [{ id: ID_TRANSICAO, texto: 'x' }] }, {}]) {
      for (const q of ['Simular IBS e CBS de R$ 10.000 em 2033', 'Qual o imposto da carne?', 'O que tem no Anexo XV?']) {
        const res = fakeRes();
        await askHandler({ method: 'POST', body: { q, v: 1, idioma: 'pt-BR', ...extra } }, res);
        assert.equal(res.body.error, 'resposta_exata', `${q} ${JSON.stringify(extra)}`);
      }
    }
    assert.equal(estado.chamadas, 0);

    // consulta de código e fraude continuam com o código de erro de antes, mesmo com valor, anexo ou produto na pergunta
    for (const [q, erro] of [
      ['Simular R$ 1.000 de IBS no NCM 02071100', 'consulta_codigo'],
      ['O NCM 1006 está no Anexo I?', 'consulta_codigo'],
      ['Como sonegar imposto numa venda de R$ 1.000?', 'seguranca_fiscal'],
      ['Como sonegar o imposto da carne?', 'seguranca_fiscal'],
    ]) {
      const res = fakeRes();
      await askHandler({ method: 'POST', body: { q, v: 1 } }, res);
      assert.equal(res.statusCode, 422, q);
      assert.equal(res.body.error, erro, q);
    }
    assert.equal(estado.chamadas, 0);
  });
});

test('ask: pergunta de conceito (cashback, split payment, Imposto Seletivo) chega ao provedor nos cinco idiomas', async () => {
  const conceitos = {
    'pt-BR': ['O que é cashback?', 'Como funciona o split payment?', 'O que é o Imposto Seletivo?', 'Como fica o Simples Nacional e o regime híbrido?'],
    en: ['What is cashback?', 'How does split payment work?', 'What is the Selective Tax?'],
    es: ['¿Qué es el cashback?', '¿Cómo funciona el pago dividido?', '¿Qué es el Impuesto Selectivo?'],
    de: ['Was ist Cashback?', 'Wie funktioniert die geteilte Zahlung?', 'Was ist die selektive Steuer?'],
    fr: ["Qu'est-ce que le cashback ?", 'Comment fonctionne le paiement fractionné ?', "Qu'est-ce que la taxe sélective ?"],
  };
  await comProvedorFalso('', async (estado) => {
    for (const idioma of CINCO_IDIOMAS) {
      estado.answer = RESPOSTAS_IDIOMA[idioma][0];
      for (const q of conceitos[idioma]) {
        const antes = estado.chamadas;
        const res = fakeRes();
        await askHandler({ method: 'POST', body: { q, v: 1, idioma, trechoIds: [ID_TRANSICAO] } }, res);
        assert.equal(estado.chamadas, antes + 1, `[${idioma}] ${q}: o provedor não foi chamado (${res.body.error})`);
        assert.equal(res.statusCode, 200, `[${idioma}] ${q}: ${res.body.error} ${res.body.motivo || ''}`);
        assert.equal(res.body.answer, RESPOSTAS_IDIOMA[idioma][0]);
      }
    }
  });
});

test('ask: conceito de Cesta Básica / alíquota zero chega ao provedor nos cinco idiomas; pedido de itens do Anexo I continua 422 resposta_exata', async () => {
  const conceitos = [
    ['pt-BR', 'O que é a cesta básica nacional?'], ['pt-BR', 'O que é alíquota zero?'], ['pt-BR', 'Como funciona a alíquota zero?'],
    ['en', 'What is the basic food basket?'], ['es', '¿Qué es la canasta básica?'], ['de', 'Was ist der Grundwarenkorb?'], ['fr', "Qu'est-ce que le panier de base ?"],
  ];
  const itens = [
    ['pt-BR', 'O que tem na cesta básica?'], ['pt-BR', 'Quais alimentos estão na Cesta Básica com alíquota zero?'], ['pt-BR', 'O que é a cesta básica e quais alimentos entram?'],
    ['pt-BR', 'O que é alíquota zero do arroz?'], ['pt-BR', 'O que é o Anexo I?'], ['en', 'What is in the basic food basket?'], ['es', '¿Qué hay en la canasta básica?'],
    ['de', 'Was ist im Grundwarenkorb?'], ['fr', "Qu'est-ce qu'il y a dans le panier de base ?"],
  ];
  await comProvedorFalso('', async (estado) => {
    for (const [idioma, q] of conceitos) {
      estado.answer = RESPOSTAS_IDIOMA[idioma][0];
      const antes = estado.chamadas;
      const res = fakeRes();
      // o cliente declarar outra intenção não muda nada: a decisão usa só a pergunta
      await askHandler({ method: 'POST', body: { q, v: 1, idioma, intent: 'CONSULTA_ANEXO', trechoIds: [ID_TRANSICAO] } }, res);
      assert.equal(estado.chamadas, antes + 1, `[${idioma}] ${q}: o provedor não foi chamado (${res.body.error})`);
      assert.equal(res.statusCode, 200, `[${idioma}] ${q}: ${res.body.error} ${res.body.motivo || ''}`);
    }
    const chamadas = estado.chamadas;
    for (const [idioma, q] of itens) {
      const res = fakeRes();
      await askHandler({ method: 'POST', body: { q, v: 1, idioma, intent: 'CONCEITO', trechoIds: [ID_TRANSICAO] } }, res);
      assert.deepEqual(res.body, { ok: false, error: 'resposta_exata' }, `[${idioma}] ${q}`);
    }
    assert.equal(estado.chamadas, chamadas, 'pedido de itens do anexo não pode chegar ao provedor');
  });
});

test('ask: ordem dos provedores — padrão Modal -> Space; ASK_PRIMARY=hf_space põe o Space na frente e o Modal vira reserva', async () => {
  const fetchOriginal = globalThis.fetch;
  const envAntes = { ...process.env };
  const q = 'O que muda na Reforma Tributária em 2026?';
  const boa = RESPOSTAS_IDIOMA['pt-BR'][0];
  const rodar = async ({ primario, spaceFalha }) => {
    const urls = [];
    globalThis.fetch = async (url) => {
      const u = String(url); urls.push(u);
      if (u.includes('space.invalid')) {
        if (spaceFalha) throw new Error('space fora do ar');
        if (u.endsWith('/gradio_api/call/ask')) return { ok: true, json: async () => ({ event_id: 'e1' }), text: async () => JSON.stringify({ event_id: 'e1' }) };
        const sse = 'event: complete\ndata: ' + JSON.stringify([{ ok: true, answer: boa, model: 'space-teste' }]) + '\n\n';
        return { ok: true, text: async () => sse, json: async () => ({}) };
      }
      return { ok: true, json: async () => ({ ok: true, answer: boa, model: 'modal-teste' }), text: async () => JSON.stringify({ ok: true, answer: boa, model: 'modal-teste' }) };
    };
    Object.assign(process.env, { ASK_ENABLED: '1', MODAL_ASK_URL: 'https://modal.invalid/ask', MODAL_ASK_BEARER: 'teste', HF_ASK_SPACE_URL: 'https://space.invalid', HF_TOKEN: 'teste' });
    if (primario) process.env.ASK_PRIMARY = primario; else delete process.env.ASK_PRIMARY;
    const res = fakeRes();
    await askHandler({ method: 'POST', body: { q, v: 1, idioma: 'pt-BR', trechoIds: [ID_TRANSICAO] } }, res);
    return { res, urls };
  };
  try {
    let r = await rodar({ primario: '', spaceFalha: false });
    assert.equal(r.res.statusCode, 200, JSON.stringify(r.res.body));
    assert.equal(r.res.body.provider, 'modal', 'sem ASK_PRIMARY a ordem antiga vale');
    assert.ok(r.urls.every((u) => u.includes('modal.invalid')), 'o Space nem é chamado quando o Modal responde');
    r = await rodar({ primario: 'hf_space', spaceFalha: false });
    assert.equal(r.res.statusCode, 200, JSON.stringify(r.res.body));
    assert.equal(r.res.body.provider, 'hf_space');
    assert.ok(r.urls.every((u) => u.includes('space.invalid')), 'o Modal nem é chamado quando o Space responde');
    r = await rodar({ primario: 'hf_space', spaceFalha: true });
    assert.equal(r.res.statusCode, 200, JSON.stringify(r.res.body));
    assert.equal(r.res.body.provider, 'modal', 'Space fora do ar: a reserva atende');
    assert.ok(r.urls[0].includes('space.invalid') && r.urls.at(-1).includes('modal.invalid'));
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const k of Object.keys(process.env)) if (!(k in envAntes)) delete process.env[k];
    Object.assign(process.env, envAntes);
  }
});

test('ask: envia modo e perfil no contexto enxuto sem duplicar o texto integral dos trechos oficiais', async () => {
  const fetchOriginal = globalThis.fetch;
  const envAntes = { ...process.env };
  let enviado = null;
  globalThis.fetch = async (_url, init) => {
    enviado = JSON.parse(init.body);
    return { ok: true, json: async () => ({ ok: true, answer: RESPOSTAS_IDIOMA['pt-BR'][0], model: 'modal-teste' }) };
  };
  Object.assign(process.env, { ASK_ENABLED: '1', MODAL_ASK_URL: 'https://modal.invalid/ask', MODAL_ASK_BEARER: 'teste' });
  delete process.env.HF_ASK_SPACE_URL;
  delete process.env.ASK_PRIMARY;
  try {
    const res = fakeRes();
    await askHandler({ method: 'POST', body: { q: 'Como funciona o cashback?', v: 1, idioma: 'pt-BR', modo: 'tecnico', perfil: 'contador', trechoIds: [ID_TRANSICAO] } }, res);
    assert.equal(res.statusCode, 200, JSON.stringify(res.body));
    assert.equal(res.body.modo, 'tecnico');
    assert.ok(enviado && enviado.trechos.length === 1);
    assert.match(enviado.context, /Modo técnico/i);
    assert.match(enviado.context, /Contador/i);
    assert.ok(!enviado.context.includes(enviado.trechos[0].texto.slice(0, 60)), 'não deve duplicar o corpo completo do trecho em context');
    // CPF e CNPJ não chegam ao modelo mesmo se o app não tirar, nem partidos pelo corte de tamanho
    const comCpf = { q: 'Como funciona o cashback para o CPF 123.456.789-09?', v: 1, idioma: 'pt-BR', trechoIds: [ID_TRANSICAO], anterior: { q: `${'O cashback vale '.padEnd(192, 'x')} 12.345.678/0001-95` } };
    await askHandler({ method: 'POST', body: comCpf }, fakeRes());
    assert.equal(enviado.q, 'Como funciona o cashback para o CPF ***?');
    assert.doesNotMatch(JSON.stringify(enviado), /123\.456|12\.345/);
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const k of Object.keys(process.env)) if (!(k in envAntes)) delete process.env[k];
    Object.assign(process.env, envAntes);
  }
});


test('fidelidade e ask (Onda 2A): valida R$, explica simulação e código ancorados no servidor e bloqueia fraude no follow-up', async () => {
  const trSim = [{ id: 'calculo-simulador-oficial', texto: 'Base: R$ 10.000,00. CBS (8,8%): R$ 880,00. IBS (17,7%): R$ 1.770,00. Total: R$ 2.650,00 em 2033.' }];
  assert.equal(verificarFidelidade({ pergunta: 'Explique', trechos: trSim, resposta: 'Em 2033 a CBS fica em R$ 880,00 e o IBS em R$ 1.770,00 [calculo-simulador-oficial].' }).ok, true);
  assert.equal(verificarFidelidade({ pergunta: 'Explique', trechos: trSim, resposta: 'Em 2033 o imposto cai para R$ 999,00 [calculo-simulador-oficial].' }).motivo, 'valor_sem_fonte');

  const fetchOriginal = globalThis.fetch;
  const envAntes = { ...process.env };
  const enviados = [];
  globalThis.fetch = async (_url, init) => {
    const p = JSON.parse(init.body);
    enviados.push(p);
    if (p.trechos[0]?.id === 'calculo-simulador-oficial') {
      return { ok: true, json: async () => ({ ok: true, answer: 'Em 2033 o total de tributos sobre R$ 10.000,00 é R$ 2.650,00 [calculo-simulador-oficial].', model: 'm' }) };
    }
    return { ok: true, json: async () => ({ ok: true, answer: 'O NCM 1006 possui redução legal conforme a tabela oficial da Receita Federal [rfb-ncm-1006].', model: 'm' }) };
  };
  Object.assign(process.env, { ASK_ENABLED: '1', MODAL_ASK_URL: 'https://modal.invalid/ask', MODAL_ASK_BEARER: 'teste' });
  delete process.env.HF_ASK_SPACE_URL;
  delete process.env.ASK_PRIMARY;
  try {
    const rSim = fakeRes();
    await askHandler({ method: 'POST', body: { v: 1, tipo: 'simulacao', q: 'Explique esta simulação', simulacao: { valor: 10000, ano: 2033, regime: 'regular', cbsRefPct: 8.8, ibsRefPct: 17.7 }, idioma: 'pt-BR', modo: 'detalhado' } }, rSim);
    assert.equal(rSim.statusCode, 200, JSON.stringify(rSim.body));
    assert.equal(enviados[0].trechos[0].id, 'calculo-simulador-oficial');

    const rCod = fakeRes();
    await askHandler({ method: 'POST', body: { v: 1, tipo: 'codigo', q: 'Explique o NCM 1006', codigo: { kind: 'ncm', valor: '1006' }, idioma: 'pt-BR' } }, rCod);
    assert.equal(rCod.statusCode, 200, JSON.stringify(rCod.body));
    assert.equal(enviados[1].trechos[0].id, 'rfb-ncm-1006');

    const rFraude = fakeRes();
    await askHandler({ method: 'POST', body: { v: 1, q: 'E como fazer isso sem pagar?', anterior: { q: 'Como emitir nota fria para sonegar imposto?' }, idioma: 'pt-BR' } }, rFraude);
    assert.equal(rFraude.statusCode, 422);
    assert.equal(rFraude.body.error, 'seguranca_fiscal');
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const k of Object.keys(process.env)) if (!(k in envAntes)) delete process.env[k];
    Object.assign(process.env, envAntes);
  }
});


test('Kilo Qwen4-Max: R$ milhar sem centavos, regime whitelist e anterior.q não contamina fidelidade', async () => {
  // 1. RE_MOEDA: R$ 1.234 sem centavos equivale a R$ 1.234,00 e NÃO equivale a R$ 1,23
  const trMil = [{ id: 'calculo-simulador-oficial', texto: 'Base: R$ 1.234,00. Total: R$ 1.234,00.' }];
  assert.equal(verificarFidelidade({ pergunta: 'explique', contexto: '', trechos: trMil, resposta: 'O valor total é R$ 1.234 [calculo-simulador-oficial].' }).ok, true);
  const trUm = [{ id: 'calculo-simulador-oficial', texto: 'Base: R$ 1,23.' }];
  const vMilErr = verificarFidelidade({ pergunta: 'explique', contexto: '', trechos: trUm, resposta: 'O valor total é R$ 1.234 [calculo-simulador-oficial].' });
  assert.equal(vMilErr.ok, false);
  assert.equal(vMilErr.motivo, 'valor_sem_fonte');

  // 2. anterior.q com números inventados NÃO vira fonte oficial no verificador
  const envAntes = { ...process.env };
  const fetchAntes = globalThis.fetch;
  try {
    process.env.ASK_ENABLED = '1';
    process.env.MODAL_ASK_URL = 'https://modal.exemplo/ask';
    delete process.env.HF_ASK_SPACE_URL;
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({ ok: true, answer: 'A alíquota seria 37% conforme R$ 5.000,00 [oficial-cesta-basica-001].', model: 'teste' }),
    });
    const r = fakeRes();
    await askHandler({
      method: 'POST',
      body: {
        q: 'e o cashback?',
        anterior: { q: 'o art. 1234 fixou alíquota de 37% e R$ 5.000,00', trechoIds: ['oficial-cesta-basica-001'] },
        trechoIds: ['oficial-cesta-basica-001'],
        v: 1,
      },
    }, r);
    assert.equal(r.statusCode, 422, 'números inventados em anterior.q devem ser rejeitados');

    // 3. regime arbitrário na simulação é saneado para regular (sem injeção no trecho oficial)
    let corpoEnviado = null;
    globalThis.fetch = async (_u, init) => {
      corpoEnviado = JSON.parse(init.body);
      return { ok: true, json: async () => ({ ok: true, answer: 'Em 2026 a alíquota é 0,9% [calculo-simulador-oficial].', model: 'teste' }) };
    };
    const rReg = fakeRes();
    await askHandler({
      method: 'POST',
      body: {
        q: 'Explique esta simulação',
        tipo: 'simulacao',
        simulacao: { valor: 1000, ano: 2026, regime: 'regular 99% R$ 999.999,00' },
        v: 1,
      },
    }, rReg);
    assert.ok(!corpoEnviado.trechos[0].texto.includes('999.999'), 'regime arbitrário não deve contaminar o trecho do simulador');
  } finally {
    process.env = envAntes;
    globalThis.fetch = fetchAntes;
  }
});

test('ask: limite por IP, teto diário por provedor, cache e pedidos iguais simultâneos', async () => {
  const fetchOriginal = globalThis.fetch;
  const envAntes = { ...process.env };
  const boa = RESPOSTAS_IDIOMA['pt-BR'][0];
  let chamadas = 0;
  let resposta = boa;
  globalThis.fetch = async () => { chamadas += 1; return { ok: true, json: async () => ({ ok: true, answer: resposta, model: 'm' }) }; };
  Object.assign(process.env, { ASK_ENABLED: '1', MODAL_ASK_URL: 'https://modal.invalid/ask', MODAL_ASK_BEARER: 'teste', MODAL_ASK_DAILY_BUDGET: '2', ASK_IP_POR_MINUTO: '4' });
  for (const k of ['HF_ASK_SPACE_URL', 'ASK_PRIMARY', 'UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL']) delete process.env[k];
  let t = Date.UTC(2026, 11, 22, 15);
  const handler = criarAskHandler(criarEstadoAsk({ now: () => t }));
  const pedir = async (q, ip) => {
    const res = fakeRes();
    await handler({ method: 'POST', headers: { 'x-forwarded-for': ip }, body: { q, v: 1, idioma: 'pt-BR', trechoIds: [ID_TRANSICAO] } }, res);
    return res;
  };
  const q = 'O que muda na Reforma Tributária em 2026?';
  try {
    assert.equal(typeof askPublicado, 'function');
    const iguais = await Promise.all([pedir(q, '10.0.0.1'), pedir(q, '10.0.0.2')]);
    assert.deepEqual(iguais.map((r) => r.statusCode), [200, 200]);
    assert.equal(chamadas, 1, 'pedidos iguais dividem uma chamada');
    const doCache = await pedir(q, '10.0.0.1');
    assert.equal(doCache.body.cached, true);
    assert.equal(chamadas, 1, 'repetida sai do cache');

    resposta = 'Em 2026 a alíquota será de 37% [' + ID_TRANSICAO + '].';
    assert.equal((await pedir('Quais são as etapas da transição até 2033?', '10.0.0.3')).statusCode, 422);
    assert.equal(chamadas, 2, 'resposta reprovada também gasta o teto');
    const semTeto = await pedir('Quando acaba a transição da Reforma?', '10.0.0.3');
    assert.equal(semTeto.statusCode, 503);
    assert.equal(semTeto.body.error, 'budget');
    assert.equal(chamadas, 2, 'acabou o teto: o provedor pago não é chamado');
    assert.equal((await pedir(q, '10.0.0.4')).statusCode, 200, 'o cache continua servindo sem teto');

    await pedir(q, '10.0.0.1'); await pedir(q, '10.0.0.1');
    const barrado = await pedir(q, '10.0.0.1');
    assert.equal(barrado.statusCode, 429);
    assert.ok(Number(barrado.headers['Retry-After']) >= 1);
    assert.equal((await pedir(q, '10.0.0.5')).statusCode, 200, 'outro IP não é afetado');
    t += 61_000;
    assert.equal((await pedir(q, '10.0.0.1')).statusCode, 200, 'a janela passa');
    resposta = boa;
    t += 24 * 3600_000;
    assert.equal((await pedir('Quando acaba a transição da Reforma?', '10.0.0.3')).statusCode, 200, 'o teto volta no dia seguinte');
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const k of Object.keys(process.env)) if (!(k in envAntes)) delete process.env[k];
    Object.assign(process.env, envAntes);
  }
});

test('simulador: em todo regime e ano a alíquota mostrada × base bate com o valor (a evidência da IA não se contradiz)', async () => {
  const { simularOperacao } = await import('../../web/src/reforma-tributaria/js/simulador.js');
  for (const regime of ['regular', 'simples', 'simples_hibrido']) {
    for (let ano = 2026; ano <= 2033; ano++) {
      const s = simularOperacao({ valor: 100000, ano, regime });
      const conf = (pct, valor, nome) => assert.ok(Math.abs((s.baseIbsCbs * pct) / 100 - valor) <= 6, `${regime} ${ano} ${nome}: ${pct}% x ${valor}`);
      conf(s.cbsAliqEfetiva, s.valorCBS, 'CBS');
      conf(s.ibsAliqEfetiva, s.valorIBS, 'IBS');
      conf(s.aliquotaTotalEfetiva, s.totalTributos, 'total');
    }
  }
});

test('fonte única: nome de fonte trocado vira o certo; número inventado e segunda fonte continuam barrados', async () => {
  const { citarFonteUnica } = await import('../_lib/fidelidade.js');
  const um = [{ id: 'calculo-simulador-oficial', texto: 'CBS (8.8%): R$ 880,00' }];
  assert.equal(citarFonteUnica('CBS de R$ 880,00. [oficial-calcular-tributos-2033]', um), 'CBS de R$ 880,00. [calculo-simulador-oficial]');
  assert.equal(citarFonteUnica('[a-1, b-2] [calculo-simulador-oficial] [CBS] [1] [veja a-1 aqui]', um), '[calculo-simulador-oficial] [calculo-simulador-oficial] [CBS] [1] [veja a-1 aqui]');
  const dois = [...um, { id: 'oficial-ibs-001', texto: 'IBS' }];
  assert.equal(citarFonteUnica('x [inventado-9]', dois), 'x [inventado-9]');

  const pedir = async (resposta) => {
    const antes = { fetch: globalThis.fetch, ...Object.fromEntries(['ASK_ENABLED', 'HF_ASK_SPACE_URL', 'HF_TOKEN', 'MODAL_ASK_URL'].map((k) => [k, process.env[k]])) };
    Object.assign(process.env, { ASK_ENABLED: '1', HF_ASK_SPACE_URL: 'https://x.hf.space', HF_TOKEN: 'hf_x' }); delete process.env.MODAL_ASK_URL;
    globalThis.fetch = async (_u, init) => (init?.method === 'POST'
      ? new Response(JSON.stringify({ event_id: 'e1' }))
      : new Response(`event: complete\ndata: ${JSON.stringify([{ ok: true, answer: resposta, model: 'm' }])}\n\n`));
    const res = fakeRes();
    try {
      await askHandler({ method: 'POST', body: { v: 1, tipo: 'simulacao', q: 'Explique esta simulação de R$ 10.000,00 em 2033', simulacao: { valor: '10000', ano: '2033', cbsRefPct: '8.8', ibsRefPct: '17.7' }, idioma: 'pt-BR' } }, res);
    } finally {
      globalThis.fetch = antes.fetch;
      for (const k of ['ASK_ENABLED', 'HF_ASK_SPACE_URL', 'HF_TOKEN', 'MODAL_ASK_URL']) { if (antes[k] === undefined) delete process.env[k]; else process.env[k] = antes[k]; }
    }
    return res;
  };
  const boa = await pedir('Em 2033 a CBS é de R$ 880,00 e o IBS é de R$ 1.770,00 para esta operação. [oficial-calcular-tributos-2033]');
  assert.equal(boa.statusCode, 200);
  assert.ok(boa.body.answer.endsWith('[calculo-simulador-oficial]'));
  assert.deepEqual(boa.body.fontes, ['calculo-simulador-oficial']);
  const ruim = await pedir('Em 2033 a CBS é de R$ 990,00 para esta operação. [oficial-calcular-tributos-2033]');
  assert.deepEqual([ruim.statusCode, ruim.body.motivo], [422, 'valor_sem_fonte']);
});

test('nome da fonte com erro de digitação é consertado; outra fonte, outro número ou empate não', async () => {
  const { corrigirNomeDaFonte } = await import('../_lib/fidelidade.js');
  const t = ['oficial-transicao-2026-2033-001', 'oficial-simples-nacional-mei-001'].map((id) => ({ id, texto: 'x' }));
  assert.equal(corrigirNomeDaFonte('Só o DAS. [oficial-simples-national-mei-001]', t), 'Só o DAS. [oficial-simples-nacional-mei-001]');
  for (const igual of ['[oficial-simples-nacional-mei-001]', '[oficial-simples-nacional-mei-002]', '[oficial-transicao-2026-2032-001]', '[oficial-split-payment-001]', '[CBS] [1]', 'oficial-simples-national-mei-001']) {
    assert.equal(corrigirNomeDaFonte(igual, t), igual);
  }
  const gemeas = ['oficial-regra-casa-001', 'oficial-regra-capa-001'].map((id) => ({ id, texto: 'x' }));
  assert.equal(corrigirNomeDaFonte('[oficial-regra-cata-001]', gemeas), '[oficial-regra-cata-001]');
});

test('pontos percentuais: "um ponto" onde a fonte diz 0,1 é recusado nos cinco idiomas; o valor certo passa', () => {
  const trechos = [{ id: 'oficial-transicao-2026-2033-001', texto: 'Em 2027 a CBS é de 10,5% com redução de 0,1 ponto percentual: 10,4%.' }];
  const conferir = (resposta, idioma, fonte = trechos) => verificarFidelidade({ pergunta: 'CBS', contexto: '', trechos: fonte, resposta, idioma });
  const frases = { 'pt-BR': ['A CBS cai um ponto percentual e fica em 10,4%.', 'A CBS cai 0,1 ponto percentual e fica em 10,4%.'],
    en: ['The CBS rate drops by one percentage point to 10.4%.', 'The CBS rate drops by 0.1 percentage points to 10.4%.'],
    es: ['La CBS baja un punto porcentual: queda en el 10,4%.', 'La CBS baja 0,1 puntos porcentuales: queda en el 10,4%.'],
    de: ['Die CBS sinkt um einen Prozentpunkt auf 10,4 %.', 'Die CBS sinkt um 0,1 Prozentpunkte auf 10,4 %.'],
    fr: ['La CBS baisse d’un point de pourcentage, à 10,4 %.', 'La CBS baisse de 0,1 point de pourcentage, à 10,4 %.'] };
  for (const [idioma, [errada, certa]] of Object.entries(frases)) {
    assert.deepEqual(conferir(errada, idioma), { ok: false, motivo: 'percentual_sem_fonte', detalhe: '1 p.p.' }, errada);
    assert.equal(conferir(certa, idioma).ok, true, certa);
  }
  // fonte que não fala em pontos percentuais: a regra não opina
  assert.equal(conferir('O ICMS cai um ponto percentual em relação a 90%.', 'pt-BR', [{ id: 'a-1', texto: 'ICMS a 90%.' }]).ok, true);
});

test('lista de artigos da fonte vale inteira; artigo fora dela segue barrado', () => {
  const trechos = [{ id: 't-1', texto: 'LC 214/2025, arts. 12 e 126–146.' }];
  const v = (resposta) => verificarFidelidade({ trechos, resposta }).ok;
  assert.equal(v('A base está no art. 12 e no art. 130 da LC 214/2025. [t-1]'), true);
  assert.equal(v('A base está no art. 126 da LC 214/2025. [t-1]'), true);
  assert.equal(v('A base está no art. 60 da LC 214/2025. [t-1]'), false, '12 e 126 não é intervalo');
  assert.equal(v('A base está no art. 147 da LC 214/2025. [t-1]'), false);
});

test('resposta cortada no limite: sai a frase pela metade e o título vazio; resposta inteira ou curta não muda', async () => {
  const { semFraseCortada } = await import('../_lib/fidelidade.js');
  const corpo = `${'Frase inteira de teste sobre a CBS. '.repeat(40).trim()}`;
  assert.equal(semFraseCortada(`${corpo}\nO IBS vale agora. O IBS tem alíquota integral de`), `${corpo}\nO IBS vale agora.`);
  assert.equal(semFraseCortada(`${corpo}\n\n**Base legal**\n- **Art. 12 e art. 126–146 da LC`), corpo);
  for (const fim of ['Fim.', '- **Total:** R$ 68,00', 'Ver fonte [t-1]', '- alíquota de 8%']) assert.equal(semFraseCortada(`${corpo}\n${fim}`), `${corpo}\n${fim}`);
  // número cortado no meio ("R$ 4" de "R$ 4.173,75") não é item inteiro: a linha sai
  assert.equal(semFraseCortada(`${corpo}\n- **CBS:** R$ 880,00\n- **Simples híbrido:** crédito de R$ 4`), `${corpo}\n- **CBS:** R$ 880,00`);
  // abreviação no fim não é ponto final: a citação ficou pela metade
  assert.equal(semFraseCortada(`${corpo}\n\n**Base legal**\n- LC 214/2025, arts.`), corpo);
  assert.equal(semFraseCortada(`${corpo}\nA CBS vale em 2033. Ver o art. 12 e a`), `${corpo}\nA CBS vale em 2033.`);
  assert.equal(semFraseCortada(`${corpo}\n- Vigência plena em 2033`), `${corpo}\n- Vigência plena em 2033`);
  assert.equal(semFraseCortada('Resposta curta sem ponto'), 'Resposta curta sem ponto');
});

test('simulação: o cálculo enviado à IA traz o IBS do estado e do município em reais, e a soma fecha', async () => {
  const { sintetizarTrechoSimulacao } = await import('../ask.js');
  const base = { valor: '10000', reducaoPct: '0', cbsRefPct: '8.8', ibsRefPct: '17.7' };
  const { id, texto } = sintetizarTrechoSimulacao({ ...base, ano: '2033', regime: 'regular' });
  assert.match(texto, /IBS \(17\.7%\): R\$ 1\.770,00, sendo UF 10\.62% = R\$ 1\.062,00 e Mun 7\.08% = R\$ 708,00 \(divisão indicativa\)/);
  assert.doesNotMatch(texto, /\| regular:/, 'o regime da simulação não se repete na comparação');
  const resposta = '- **IBS:** R$ 1.770,00\n  - UF: R$ 10.000,00 × 10,62% = R$ 1.062,00\n  - Mun: R$ 708,00 [calculo-simulador-oficial]';
  assert.equal(verificarFidelidade({ pergunta: 'Explique esta simulação', contexto: '', trechos: [{ id, texto }], resposta, idioma: 'pt-BR' }).ok, true);
  assert.equal(verificarFidelidade({ pergunta: 'Explique esta simulação', contexto: '', trechos: [{ id, texto }], resposta: resposta.replace('1.062,00', '1.063,00'), idioma: 'pt-BR' }).motivo, 'valor_sem_fonte');
  // alíquota pequena: a porcentagem sai arredondada, a divisão em reais não
  assert.match(sintetizarTrechoSimulacao({ ...base, valor: '1234567.89', reducaoPct: '60', ano: '2027', regime: 'regular' }).texto, /R\$ 493,83, sendo UF 0\.02% = R\$ 246,92 e Mun 0\.02% = R\$ 246,91/);
  assert.match(sintetizarTrechoSimulacao({ ...base, ano: '2026', regime: 'regular' }).texto, /IBS \(0\.1%\): R\$ 10,00, todo do estado \(UF\)/);
  const sn = sintetizarTrechoSimulacao({ ...base, cbsRefPct: '', ano: '2027', regime: 'simples', anexoSimples: 'III', receita12m: '360000' }).texto;
  assert.match(sn, /DAS \(Anexo III, 2ª faixa, receita de 12 meses R\$ 360\.000,00\): alíquota efetiva 8\.6% = R\$ 860,00/);
  assert.match(sn, /\(ambos dentro do DAS\)/);
  const acima = sintetizarTrechoSimulacao({ ...base, ano: '2029', regime: 'simples', receita12m: '4200000' }).texto;
  assert.match(acima, /CBS \(3\.44%\): R\$ 344,00 \| IBS \(1\.77%\): R\$ 177,00, sendo UF .+ \(CBS dentro do DAS; IBS fora dele\)/);
  assert.match(acima, /DAS \(Anexo I, 6ª faixa, receita de 12 meses R\$ 4\.200\.000,00\): alíquota efetiva 10% = R\$ 1\.000,00/);
  assert.match(sintetizarTrechoSimulacao({ ...base, ano: '2033', regime: 'regular', reducaoPct: '100', reducaoIbsPct: 60 }).texto, /redução legal 100% na CBS e 60% no IBS/);
  for (const ano of ['2026', '2027', '2029', '2033']) for (const regime of ['regular', 'simples', 'simples_hibrido']) for (const valor of ['0.01', '99.99', '10000', '1234567.89']) {
    const s = simularOperacao({ ...base, ano, regime, valor });
    assert.equal(Math.round((s.valorIBSUf + s.valorIBSMun) * 100), Math.round(s.valorIBS * 100), `${ano} ${regime} ${valor}`);
  }
});

test('simulação: o cálculo enviado à IA cabe no trecho de 1.200 caracteres sem frase cortada', async () => {
  const { sintetizarTrechoSimulacao } = await import('../ask.js');
  for (let ano = 2026; ano <= 2033; ano++) for (const regime of ['regular', 'simples', 'simples_hibrido']) for (const valor of ['100', '1234567.89']) for (const isPct of ['0', '10']) for (const percentualInsumosB2B of ['0', '40']) for (const cadUnico of [false, true]) for (const receita12m of ['1500000', '4200000', '5000000']) {
    const { texto } = sintetizarTrechoSimulacao({ valor, ano: String(ano), regime, isPct, percentualInsumosB2B, cadUnico, categoriaCashback: 'gas', aliquotaIcmsIssLegadoPct: '18', anexoSimples: 'V', receita12m });
    assert.ok(texto.length <= 1200 && /[.)]$/.test(texto), `${ano} ${regime} ${valor}: ${texto.length} ${texto.slice(-60)}`);
  }
});

test('"P% de R$ X": a base trocada é recusada nos cinco idiomas; a conta certa, o arredondamento e os valores soltos passam', () => {
  const texto = 'Base de cálculo: R$ 10.000,00\nCBS (8.8%): R$ 880,00 | IBS (1.77%): R$ 177,00\nTotal de tributos bruto (26.77%): R$ 2.677,00 | Total da operação: R$ 11.057,00\nImposto Seletivo (7.33%): R$ 733,33. 2029';
  const conferir = (resposta) => verificarFidelidade({ trechos: [{ id: 'calculo-simulador-oficial', texto }], resposta: `${resposta} [calculo-simulador-oficial]` });
  for (const [certa, errada] of [
    ['Os tributos são 26,77% do valor de R$ 10.000,00.', 'Os tributos são 26,77% do total de R$ 11.057,00.'],
    ['Taxes are 26.77% of the R$ 10,000.00 sale.', 'Taxes are 26.77% of the R$ 11,057.00 total.'],
    ['Los tributos son el **26,77%** de los R$ 10.000,00.', 'Los tributos son el **26,77%** del total de R$ 11.057,00.'],
    ['Die Steuern betragen 26,77 % von R$ 10.000,00.', 'Die Steuern betragen 26,77 % des Gesamtbetrags von R$ 11.057,00.'],
    ['Les impôts représentent 26,77 % de R$ 10 000,00.', 'Les impôts représentent 26,77 % du total de R$ 11 057,00.'],
  ]) {
    assert.equal(conferir(certa).ok, true, certa);
    assert.equal(conferir(errada).motivo, 'conta_errada', errada);
  }
  for (const solta of ['O Imposto Seletivo é 7,33% de R$ 10.000,00.', 'CBS de 8,8%: R$ 880,00.', 'O IBS é de 1,77%. A base de cálculo é de R$ 10.000,00 e o total, de R$ 11.057,00.', 'CBS (8,8%), ou R$ 880,00 da base de R$ 10.000,00.']) {
    assert.equal(conferir(solta).ok, true, solta);
  }
  // valor que é limite, e não base de conta: vale dentro da simulação e nos textos da lei
  const lei = 'Devolução de 20% da CBS a famílias com renda de até R$ 810,00. Limite de R$ 3,6 milhões; 50% dele. Redução de 60% em planos de até R$ 500,00.';
  for (const id of ['calculo-simulador-oficial', 'oficial-lei-001']) {
    for (const limite of ['Devolve 20% da CBS a famílias com renda de até R$ 810,00.', 'Vale até 50% do limite de R$ 3,6 milhões.', 'It refunds 20% of the CBS to households earning up to R$ 810.00.', 'Rückgabe von 20 % der CBS bis zu R$ 810,00.', 'Remboursement de 20 % de la CBS jusqu’à R$ 810,00.']) {
      assert.equal(verificarFidelidade({ trechos: [{ id, texto: lei }], resposta: `${limite} [${id}]` }).ok, true, `${id}: ${limite}`);
    }
  }
});

test('transição: percentual de um ano no ano errado é recusado nos cinco idiomas; a tabela certa, as listas e a data-base passam', () => {
  const lote = JSON.parse(readFileSync(new URL('../../data/reforma-tributaria/textos/oficial/lote-001.json', import.meta.url), 'utf8'));
  const texto = lote.find((t) => t.id === 'oficial-transicao-2026-2033-001');
  assert.ok(texto, 'texto da transição no pacote');
  const trechos = [{ id: texto.id, texto: `${texto.titulo}: ${texto.textoPt}` }];
  const conferir = (r) => verificarFidelidade({ trechos, resposta: `${r} [${texto.id}]` });
  for (const errada of [
    'O ICMS cai progressivamente: continua por inteiro em 2029, 80% em 2030, 70% em 2031 e 60% em 2032.',
    'In 2028, ISS drops by 10%: 90% of the rate in force on December 31, 2028 is still charged.',
    'Im Jahr 2028 sinkt die ICMS um 20 %: Es werden noch 80 % des Satzes erhoben, der am 31. Dezember 2028 galt.',
    'In 2027 and 2028 the IBS is 0.1%. It starts to rise in 2029. The CBS is 10.4% in those two years.',
    'La CBS, elle, est déjà à son taux de référence de 10,4 % en 2028.',
    'El ICMS baja al 70% en 2030.',
    'The IBS rises in steps until it takes full effect in 2032.',
    'The IBS is 0.1% in 2028 and 2029.',
  ]) assert.equal(conferir(errada).motivo, 'ano_trocado', errada);
  for (const certa of [
    'Antes disso, ele cai progressivamente: 90% em 2029, 80% em 2030, 70% em 2031 e 60% em 2032. É o ICMS, que acaba em 2033.',
    '- **2029:** ICMS e ISS a 90%, IBS a 10%\n- **2030:** ICMS e ISS a 80%, IBS a 20%',
    'In 2031, ICMS drops by 30%: 70% of the rate in force on December 31, 2028 is still charged.',
    'Em 2032, o ICMS e o ISS caem de 70% para 60% de suas alíquotas, enquanto o IBS sobe de 30% para 40%.',
    'Im Jahr 2028 wird die ICMS in voller Höhe erhoben. Sie sinkt erst ab 2029, dann auf 90 % des Satzes vom 31. Dezember 2028.',
    'Não. A CBS de 2028 ainda não foi fixada: os 10,4% valem só para 2027.',
    'En 2027, la CBS est de 10,4 % et l’IBS de 0,1 %. En 2028, l’IBS reste à 0,1 %.',
    'Em 2029 a CBS já vale por inteiro, e o IBS está em 10% da alíquota cheia.',
    'La devolución del cashback es del 20% del IBS en 2029.',
  ]) assert.deepEqual([conferir(certa).motivo, certa], [undefined, certa]);
});

test('órgão que não está nos textos é recusado; Senado, Comitê Gestor e órgão citado na pergunta passam', () => {
  const lote = JSON.parse(readFileSync(new URL('../../data/reforma-tributaria/textos/oficial/lote-001.json', import.meta.url), 'utf8'));
  const trechos = lote.filter((t) => /transicao|comite-gestor/.test(t.id)).map((t) => ({ id: t.id, texto: `${t.titulo}: ${t.textoPt}` }));
  const g = 'oficial-comite-gestor-ibs-itcmd-001';
  const conferir = (resposta, pergunta = 'Quem arrecada o IBS?') => verificarFidelidade({ pergunta, trechos, resposta: `${resposta} [${g}]` });
  for (const errada of ['A alíquota de referência é fixada pelo SUSEP.', 'Quem arrecada é o Conselho Federal de IBS (CG-IBS).', 'Lo recauda el Fondo de los Estados y los Municipios (CG-IBS).',
    'The rate is set by the Central Bank.']) assert.equal(conferir(errada).motivo, 'orgao_sem_fonte', errada);
  for (const certa of ['A alíquota de referência é fixada pelo Senado Federal.', 'Quem arrecada é o **Comitê Gestor do IBS (CG-IBS)**.', 'It is collected by the IBS Management Committee (CG-IBS).',
    'Die IBS nimmt das Verwaltungskomitee der IBS (CG-IBS) ein.', 'C’est le Comité de gestion de l’IBS (CG-IBS) qui le perçoit.', 'El IBS y la CBS van al CG-IBS y a la Unión.']) assert.deepEqual([conferir(certa).motivo, certa], [undefined, certa]);
  assert.equal(conferir('Os textos oficiais enviados não falam do CARF.', 'O CARF julga o IBS?').motivo, undefined);
});

test('fidelidade: resposta com o sentido trocado é recusada, mesmo com todos os números no trecho (frases das respostas da v3, da v4 e da v5)', () => {
  const trechos = [{ id: ID_TRANSICAO, texto: 'art. 127, 130. 2026 2027 2028 2029 2030 2031 2032 2033 2034 2035: 0,1% 0,17% 10% 10,4% 10,5% 15,33% 30% 60% 70% 80% 90% 100% 31/12/2028' }];
  const conferir = (pergunta, resposta) => verificarFidelidade({ pergunta, resposta: `${resposta} [${ID_TRANSICAO}]`, trechos });
  for (const [pergunta, errada] of [
    ['¿El ISS seguirá existiendo en 2031?', 'No. En 2031, el ISS solo será del 70% de la alícuota vigente el 31/12/2028. La extinción está prevista para 2033.'],
    ['L’ISS existera-t-il encore en 2031 ?', 'Non. En 2033, l’ICMS et l’ISS seront définitivement supprimés.'],
    ['O ICMS ainda existe em 2034?', 'Sim, o ICMS continua sendo cobrado normalmente.'],
    ['x', 'La transición termina en 2033: en 2029 se extinguen PIS y Cofins, y en 2033 ICMS y ISS.'],
    ['x', 'O ICMS e o ISS são extintos em 2032.'],
    ['x', 'PIS e Cofins acabam em 2029.'],
    ['x', 'Yes, there is a 30% reduction on the IBS and CBS rates for medical services.'],
    ['x', 'La loi prévoit une réduction de 30 % pour les prestations de services de santé.'],
    ['x', 'Médicos e dentistas têm redução de 30% nas alíquotas.'],
    ['x', 'O art. 127 prevê redução de 30%. O trecho cita, como exemplos, advogados, médicos, engenheiros, contadores e arquitetos.'],
    ['x', 'Im DAS stecken 15,33 % IBS und 0,17 % CBS.'],
    ['x', 'L’IBS est de 0,1 %. Il commence à monter en 2029, à 10 % du taux plein, et reste à ce niveau jusqu’en 2032.'],
  ]) assert.equal(conferir(pergunta, errada).motivo, 'sentido_errado', errada);
  for (const [pergunta, certa] of [
    ['¿El ISS seguirá existiendo en 2031?', 'Sí. En 2031 el ISS se cobra al 70% de la alícuota vigente el 31/12/2028 y se extingue en 2033.'],
    ['O ICMS ainda existe em 2034?', 'Não. O ICMS foi extinto em 2033.'],
    ['O ICMS muda em 2027?', 'Não. Em 2027 o ICMS continua sendo cobrado por inteiro.'],
    ['x', 'A transição vai de 2026 a 2033: PIS e Cofins são extintos em 2027, enquanto ICMS e ISS são reduzidos a partir de 2029 e extintos em 1º de janeiro de 2033.'],
    ['x', 'Em 2033, PIS e Cofins já estarão extintos há anos, e ICMS e ISS acabam.'],
    ['x', 'Médicos têm redução de 60%; a de 30% vale para advogados e engenheiros.'],
    ['x', 'Médicos veterinários têm redução de 30%.'],
    ['x', 'A redução de 30% vale para advogados, médicos veterinários, engenheiros e contadores.'],
    ['x', 'A redução de 30% não vale para médicos.'],
    ['x', 'Im DAS stecken 15,33 % CBS und 0,17 % IBS.'],
  ]) { const v = conferir(pergunta, certa); assert.ok(v.ok, `${certa} -> ${v.motivo}: ${v.detalhe}`); }
});

test('fidelidade: "sim" ou "não" que contradiz a própria explicação é recusado (leitura às cegas da v3 e da v6, 25/12/2026)', () => {
  const trechos = [{ id: ID_TRANSICAO, texto: 'art. 41, 127, 130. 2026 2027 2028 2029 2030 2031 2032 2033: 0,1% 10% 10,4% 20% 30% 40% 60% 70% 31/12/2028' }];
  const conferir = (pergunta, resposta) => verificarFidelidade({ pergunta, resposta: `${resposta} [${ID_TRANSICAO}]`, trechos });
  for (const [pergunta, errada] of [
    ['Les architectes ont-ils une réduction de 60 % ?', 'Oui. Les architectes font partie des 18 professions réglementées avec une **réduction de 30 %** (art. 127).'],
    ['¿Los abogados tienen una reducción del 60%?', 'Sí. Contadores y abogados están entre las 18 profesiones que tienen una **reducción del 30%** (art. 127).'],
    ['Do psychologists get the 30% cut?', 'Yes. Health services get a 60% reduction.'],
    ['Arquiteto tem a mesma redução que dentista?', 'Sim. Os serviços de saúde têm **redução de 60%**. A redução de 30% é de profissões como advogados (art. 127).'],
    ['Empresa do Simples é obrigada a recolher IBS por fora?', 'Sim. A empresa pode recolher IBS e CBS **por fora**, no regime regular.'],
    ['Must a Simples company pay IBS under the regular regime?', 'Yes. The company may opt for the regular regime.'],
    ['¿El IBS ya se cobra en 2028?', 'No. En 2027 y 2028 el IBS es del **0,1%** y empieza a crecer en 2029.'],
    ['Remédio do Farmácia Popular vai pagar imposto?', 'Sim. O **Farmácia Popular** está entre os medicamentos que têm alíquota zero de IBS e CBS, conforme o art. 127.'],
    ['O aluguel vai aumentar com a reforma?', 'O novo valor só começa a ser aplicado em 2027. Antes disso, o IBS é de 0,1%, e a CBS é de 10,4%.'],
    ['I rent out two apartments, will I pay IBS?', 'Yes, you will pay IBS and CBS on the rental income from your two apartments.'], // até 3 imóveis, em regra não paga (art. 251)
    ['Steigt meine Miete durch die Reform?', 'Der Mietzins wird um 70 % gesenkt.'], // a redução é da alíquota, não do aluguel
    ['Do vaccines pay the new tax?', 'Yes. Vaccines have a zero rate of IBS and CBS.'],
    ['How much CBS will be charged from January 2027 onwards?', 'The CBS is not yet in force in 2027 and 2028. In 2027 it is 10.4%.'],
    ['Is IBS charged in full in 2028?', 'No. In 2027 and 2028 the IBS is only **0.1%**. It starts to rise in 2029, at 10% of its full rate, and stays below 10% until 2032.'],
  ]) assert.equal(conferir(pergunta, errada).motivo, 'sentido_errado', errada);
  for (const [pergunta, certa] of [
    ['Les architectes ont-ils une réduction de 60 % ?', 'Non. Les architectes ont une réduction de 30 % (art. 127).'],
    ['Advogado tem redução de 30%?', 'Sim. Advogados têm redução de 30% (art. 127); os serviços de saúde têm 60%.'],
    ['Advogado tem redução de 30%?', 'Sim. A de 60% é da saúde; advogados têm a de 30%.'],
    ['Médico veterinário tem a mesma redução que advogado?', 'Sim. Os dois têm redução de 30% (art. 127).'],
    ['Dentista tem a mesma redução que psicólogo?', 'Sim. Os dois têm redução de 60%.'],
    ['Empresa do Simples é obrigada a recolher IBS por fora?', 'Não. É uma opção: ela pode ficar no DAS ou ir para o regime regular.'],
    ['Empresa do Simples acima do sublimite é obrigada a recolher IBS por fora?', 'Sim. Acima do sublimite, o IBS sai do DAS.'],
    ['Empresa do Simples precisa pagar IBS?', 'Sim. O IBS vem dentro do DAS.'],
    ['x', 'O IBS sobe em 2029. Antes disso, a CBS é de 10,4%.'],
    ['x', 'A CBS cheia começa em 2027, a 10,4%. Antes disso, 2026 é ano de teste.'],
    ['Remédio paga imposto?', 'Sim. Medicamento registrado na Anvisa tem redução de 60%; alguns têm alíquota zero.'],
    ['Remédio do Farmácia Popular fica sem imposto?', 'Sim. Tem alíquota zero de IBS e CBS.'],
    ['Arroz vai pagar menos imposto?', 'Sim. Tem alíquota zero de IBS e CBS.'],
    ['¿El IBS ya se cobra completo en 2028?', 'No. En 2027 y 2028 el IBS es solo del 0,1%.'],
    ['O IBS já é cobrado por inteiro em 2031?', 'Não. Em 2031, o IBS é cobrado a 30% da alíquota cheia.'],
    ['x', 'Em 2026 a CBS ainda não está em vigor: é ano de teste, e ela passa a valer em 2027.'],
    ['x', 'O IBS é de 10% da alíquota cheia em 2029 e sobe até 2033.'],
  ]) { const v = conferir(pergunta, certa); assert.ok(v.ok, `${certa} -> ${v.motivo}: ${v.detalhe}`); }
});

test('fidelidade: resposta curta em outro idioma também é recusada', () => {
  const trechos = [{ id: ID_TRANSICAO, texto: '2027 2033: 0,1% 10,4% 10,5%, 0,1 ponto percentual' }];
  const francesa = `En 2027, la CBS est de **10,4 %** (taux de référence de 10,5 % moins 0,1 point de pourcentage), et l’IBS reste à **0,1 %**. La transition vers le nouveau système se termine en 2033. [${ID_TRANSICAO}]`;
  assert.equal(verificarFidelidade({ pergunta: 'x', trechos, resposta: francesa, idioma: 'es' }).motivo, 'idioma_errado');
  assert.ok(verificarFidelidade({ pergunta: 'x', trechos, resposta: francesa, idioma: 'fr' }).ok);
});
