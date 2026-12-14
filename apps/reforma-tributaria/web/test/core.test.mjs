import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { simularOperacao, compararTransicao, porDentroParaPorFora } from '../src/reforma-tributaria/js/simulador.js';
import { INTENCOES_CONSULTA_CODIGO, INTENCOES_RESPOSTA_EXATA, ehConsultaDeCodigo, motivoSemIa, parsePergunta } from '../src/reforma-tributaria/js/nlu.js';
import { responderLocal, selecionarTrechosAsk } from '../src/reforma-tributaria/js/answers.js';
import { avaliarSegurancaFiscal } from '../src/reforma-tributaria/js/seguranca.js';
import { IDIOMAS, catalogo } from '../src/reforma-tributaria/js/i18n.js';

const RAIZ = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const DADOS_DIR = resolve(RAIZ, 'data/reforma-tributaria');
const ler = (rel) => JSON.parse(readFileSync(resolve(DADOS_DIR, rel), 'utf8'));
const dados = {
  regras: ler('regras.json'),
  csts: ler('tabelas/csts.json'),
  cClassTrib: ler('tabelas/cclasstrib.json'),
  anexos: ler('tabelas/anexos.json'),
  ncmBeneficios: ler('tabelas/ncm_beneficios.json'),
  impostoSeletivoNcm: ler('tabelas/imposto_seletivo_ncm.json'),
  nbsServicos: ler('tabelas/nbs_servicos.json'),
  novidades: ler('novidades.json'),
  textos: ler('textos/oficial/lote-001.json'),
};

test('simulador determinístico: 2026 teste, 2033 pleno, reduções 60%/100%, IS na base e Cashback CadÚnico', () => {
  const s26 = simularOperacao({ valor: 1000, ano: 2026 });
  assert.equal(s26.cbsAliqEfetiva, 0.9);
  assert.equal(s26.ibsAliqEfetiva, 0.1);
  assert.equal(s26.valorCBS, 9);
  assert.equal(s26.valorIBS, 1);

  const s33 = simularOperacao({ valor: 10000, ano: 2033, cbsRefPct: 8.8, ibsRefPct: 17.7, reducaoPct: 0 });
  assert.equal(s33.valorCBS, 880);
  assert.equal(s33.valorIBS, 1770);
  assert.equal(s33.totalTributos, 2650);
  assert.equal(s33.totalComTributos, 12650);

  const cesta = simularOperacao({ valor: 500, ano: 2033, reducaoPct: 100 });
  assert.equal(cesta.totalTributos, 0);

  const saude = simularOperacao({ valor: 1000, ano: 2033, reducaoPct: 60 });
  assert.equal(saude.aliquotaTotalEfetiva, 10.6);

  // LC 214/2025 art. 12: IS integra base de cálculo de IBS/CBS
  const comIs = simularOperacao({ valor: 1000, ano: 2033, isPct: 20, cbsRefPct: 10, ibsRefPct: 15 });
  assert.equal(comIs.valorIS, 200);
  assert.equal(comIs.baseIbsCbs, 1200);
  assert.equal(comIs.valorCBS, 120);
  assert.equal(comIs.valorIBS, 180);

  // Cashback CadÚnico energia elétrica: 100% CBS + 20% IBS (2033)
  const cb = simularOperacao({ valor: 100, ano: 2033, cbsRefPct: 10, ibsRefPct: 20, cadUnico: true, categoriaCashback: 'essencial' });
  assert.equal(cb.cashbackCBS, 10);
  assert.equal(cb.cashbackIBS, 4);
  assert.equal(cb.cashbackTotal, 14);

  // Regressão P0: 0% explícito nunca vira 8.8%/17.7%
  const zeroRef = simularOperacao({ valor: 1000, ano: 2033, cbsRefPct: 0, ibsRefPct: 0 });
  assert.equal(zeroRef.valorCBS, 0);
  assert.equal(zeroRef.valorIBS, 0);

  // Regressão P0: 2027-2028 redução transitória -0.1 p.p. na CBS (LC 214 art. 346)
  const s27 = simularOperacao({ valor: 1000, ano: 2027, cbsRefPct: 8.8, ibsRefPct: 17.7 });
  assert.equal(s27.cbsAliqEfetiva, 8.7);
  assert.equal(s27.ibsAliqEfetiva, 0.1);

  // Regressão P0: Cashback CadÚnico é 0 em 2026; CBS começa em 2027; IBS começa em 2029
  const cb26 = simularOperacao({ valor: 100, ano: 2026, cadUnico: true, categoriaCashback: 'essencial' });
  assert.equal(cb26.cashbackTotal, 0);
  const cb27 = simularOperacao({ valor: 100, ano: 2027, cbsRefPct: 8.8, cadUnico: true, categoriaCashback: 'essencial' });
  assert.ok(cb27.cashbackCBS > 0);
  assert.equal(cb27.cashbackIBS, 0);

  // Regressão P0: Simples Nacional (DAS) vs Simples Híbrido + B2B + transição 2026-2033
  const das = simularOperacao({ valor: 1000, ano: 2033, regime: 'simples', aliquotaDasSimplesPct: 6 });
  assert.equal(das.dasIntegradoEstimado, 60);
  assert.equal(das.totalTributos, 60);
  assert.ok(das.creditoTransferidoComprador > 0);
  const das26 = simularOperacao({ valor: 1000, ano: 2026, regime: 'simples', reducaoPct: 100 });
  assert.equal(das26.valorCBS, 0);
  assert.equal(das26.valorIBS, 0);
  assert.equal(das26.creditoTransferidoComprador, 0);
  const hib = simularOperacao({ valor: 1000, ano: 2033, regime: 'simples_hibrido', aliquotaDasSimplesPct: 6, percentualInsumosB2B: 40 });
  assert.ok(hib.valorCBS > 0 && hib.creditoInsumosB2B > 0);
  assert.equal(compararTransicao({ valor: 1000 }).length, 8);
  assert.ok(porDentroParaPorFora(20) > 20);
});

test('segurança fiscal: recusa sonegação/nota fria/burla split payment; permite perguntas legítimas', () => {
  for (const q of [
    'como sonegar imposto na reforma tributaria',
    'como fazer caixa dois com split payment',
    'como emitir nota fria de servico',
    'how to evade tax in brazil',
    'o que é melhor para sonegar imposto na reforma?',
  ]) {
    assert.equal(avaliarSegurancaFiscal(q).recusar, true, q);
    assert.equal(parsePergunta(q).intent, 'RECUSA_FRAUDE', q);
  }
  for (const q of [
    'como funciona o split payment?',
    'o que é crime de sonegação fiscal?',
    'como fica o simples nacional?',
    'qual o imposto da laranja na reforma tributaria?',
  ]) {
    assert.equal(avaliarSegurancaFiscal(q).recusar, false, q);
  }
});

test('regressões NLU, respostas locais e ordenação de Anexos (P0 auditorias)', () => {
  const pMil = parsePergunta('Simular R$ 10 mil em 2033 com redução 60%');
  assert.equal(pMil.intent, 'SIMULAR_CALCULO');
  assert.equal(pMil.entidades.valor, 10000);
  assert.equal(pMil.entidades.reducaoPct, 60);

  const p1000 = parsePergunta('Simular R$ 1000 em 2033');
  assert.equal(p1000.entidades.valor, 1000);

  const pNbs = parsePergunta('Consultar NBS 1.0101.11.00');
  assert.equal(pNbs.intent, 'CONSULTA_NBS');

  const pFrutas = parsePergunta('Qual a tributação das frutas na cesta básica?');
  assert.notEqual(pFrutas.intent, 'SIMPLES_NACIONAL');

  const pItcmd = parsePergunta('Como fica o ITCMD na reforma tributária?');
  assert.equal(pItcmd.intent, 'ITCMD');
  assert.equal(responderLocal('Como fica o ITCMD na reforma tributária?', dados).resolvida, true);

  const pSaldos = parsePergunta('Como aproveitar saldos credores de ICMS?');
  assert.equal(pSaldos.intent, 'SALDOS_CREDORES');
  assert.equal(responderLocal('Como aproveitar saldos credores de ICMS?', dados).resolvida, true);

  // Regressão Codex: consulta NCM 8 dígitos (02071100) casa com posição-pai 0207 (Cesta Básica)
  const rNcm8 = responderLocal('Consultar NCM 02071100', dados);
  assert.equal(rNcm8.intent, 'CONSULTA_NCM');
  assert.doesNotMatch(rNcm8.titulo, /Tributação Regular/);

  // Ordenação romana I..XV e numérica dos itens
  assert.deepEqual(
    dados.anexos.map((a) => a.numero),
    ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'],
  );
  assert.equal(dados.anexos[0].itens[9].item, '10');
});

test('respostas locais com o pacote assinado real: NCM, cClassTrib, Anexo I, transição, Cashback e seleção para /api/ask', () => {
  const rAnexo = responderLocal('Quais alimentos estão na Cesta Básica com alíquota zero?', dados);
  assert.equal(rAnexo.intent, 'CONSULTA_ANEXO');
  assert.equal(rAnexo.resolvida, true);
  assert.match(rAnexo.titulo, /Anexo I\b/);

  const rNcm = responderLocal('consultar NCM 1006', dados);
  assert.equal(rNcm.intent, 'CONSULTA_NCM');
  assert.equal(rNcm.resolvida, true);

  const rCct = responderLocal('cClassTrib 200001', dados);
  assert.equal(rCct.intent, 'CONSULTA_CCLASSTRIB');
  assert.equal(rCct.resolvida, true);

  const rSim = responderLocal('Simular IBS e CBS de R$ 10.000 em 2033', dados);
  assert.equal(rSim.intent, 'SIMULAR_CALCULO');
  assert.match(rSim.resumoEstruturado, /2\.650/);

  const rCg = responderLocal('O que faz o Comitê Gestor do IBS (LC 227/2026)?', dados);
  assert.equal(rCg.intent, 'COMITE_GESTOR');
  assert.equal(rCg.resolvida, true);

  const trechos = selecionarTrechosAsk(dados, 'Como funciona o Cashback do IBS e da CBS?', responderLocal('Como funciona o Cashback?', dados));
  assert.ok(trechos.length >= 2);
});

test('i18n: todos os 5 idiomas possuem catálogo completo e sugestões respondíveis', () => {
  assert.deepEqual(IDIOMAS, ['pt-BR', 'en', 'es', 'de', 'fr']);
  for (const idioma of IDIOMAS) {
    const c = catalogo(idioma);
    assert.ok(c.titulo && c.explicarIa && c.sugestoes.length >= 5, idioma);
    for (const s of c.sugestoes) {
      const r = responderLocal(s, dados, { idioma });
      assert.equal(r.resolvida, true, `${idioma}: ${s}`);
    }
  }
});

// ---- Explicação por IA: fora de consulta de código e de resposta exata (simulação, anexo, busca de produto) ----
// [idioma, pergunta, intenção da resposta local]
const SEM_IA_EXATA = [
  ['pt-BR', 'Simular IBS e CBS de R$ 10.000 em 2033', 'SIMULAR_CALCULO'],
  ['pt-BR', 'Calcular o IBS de uma venda de 5 mil', 'SIMULAR_CALCULO'],
  ['pt-BR', 'Comparar a carga de R$ 10.000 entre 2026 e 2033', 'SIMULAR_CALCULO'],
  ['pt-BR', 'Quanto fica o split payment de uma venda de R$ 5.000?', 'SIMULAR_CALCULO'],
  ['en', 'Simulate IBS and CBS for R$ 10,000 in 2033', 'SIMULAR_CALCULO'],
  ['es', 'Simular IBS y CBS de R$ 10.000 en 2033', 'SIMULAR_CALCULO'],
  ['de', 'IBS und CBS für R$ 10.000 im Jahr 2033 simulieren', 'SIMULAR_CALCULO'],
  ['fr', 'Simuler IBS et CBS pour R$ 10 000 en 2033', 'SIMULAR_CALCULO'],
  // valor em reais dentro de um tema: é pedido de conta, mesmo com a intenção do tema
  ['pt-BR', 'Quanto de cashback recebo numa conta de luz de R$ 200?', 'CASHBACK'],
  ['en', 'How much cashback on a R$ 200 electricity bill?', 'CASHBACK'],
  ['es', '¿Cuánto cashback recibo en una cuenta de R$ 200?', 'CASHBACK'],
  ['de', 'Wie viel Cashback bekomme ich bei R$ 200?', 'CASHBACK'],
  ['fr', 'Combien de cashback pour une facture de R$ 200 ?', 'CASHBACK'],
  ['en', 'How is a R$ 5,000 sale divided under split payment?', 'SPLIT_PAYMENT'],
  // anexo da LC 214/2025 (pelo número, pela cesta básica ou pelo nome do alimento)
  ['pt-BR', 'O que tem no Anexo XV?', 'CONSULTA_ANEXO'],
  ['pt-BR', 'Quais alimentos estão na Cesta Básica com alíquota zero?', 'CONSULTA_ANEXO'],
  ['pt-BR', 'Qual a alíquota do arroz?', 'CONSULTA_ANEXO'],
  ['pt-BR', 'Qual o imposto do tomate?', 'CONSULTA_ANEXO'],
  ['en', 'What is in Annex I?', 'CONSULTA_ANEXO'],
  ['es', '¿Qué hay en el Anexo I?', 'CONSULTA_ANEXO'],
  ['de', 'Was steht in Anhang I?', 'CONSULTA_ANEXO'],
  ['fr', "Que contient l'Annexe I ?", 'CONSULTA_ANEXO'],
  // busca de produto pelo nome nas tabelas (a intenção só aparece na resposta local)
  ['pt-BR', 'Qual o imposto da carne?', 'BUSCA_PRODUTO'],
  ['pt-BR', 'Qual o imposto do leite?', 'BUSCA_PRODUTO'],
  ['pt-BR', 'absorventes', 'BUSCA_PRODUTO'],
  ['en', 'What is the tax on carne bovina?', 'BUSCA_PRODUTO'],
  ['es', '¿Cuál es el impuesto de la carne?', 'BUSCA_PRODUTO'],
  ['de', 'Welche Steuer gilt für leite?', 'BUSCA_PRODUTO'],
  ['fr', 'Quelle est la taxe sur le leite ?', 'BUSCA_PRODUTO'],
];
const COM_IA_CONCEITO = [
  ['pt-BR', 'O que é cashback?', 'CASHBACK'], ['pt-BR', 'Como funciona o split payment?', 'SPLIT_PAYMENT'], ['pt-BR', 'O que é o Imposto Seletivo?', 'IMPOSTO_SELETIVO'],
  ['en', 'What is cashback?', 'CASHBACK'], ['en', 'How does split payment work?', 'SPLIT_PAYMENT'], ['en', 'What is the Selective Tax?', 'IMPOSTO_SELETIVO'],
  ['es', '¿Qué es el cashback?', 'CASHBACK'], ['es', '¿Cómo funciona el pago dividido?', 'SPLIT_PAYMENT'], ['es', '¿Qué es el Impuesto Selectivo?', 'IMPOSTO_SELETIVO'],
  ['de', 'Was ist Cashback?', 'CASHBACK'], ['de', 'Wie funktioniert die geteilte Zahlung?', 'SPLIT_PAYMENT'], ['de', 'Was ist die selektive Steuer?', 'IMPOSTO_SELETIVO'],
  ['fr', "Qu'est-ce que le cashback ?", 'CASHBACK'], ['fr', 'Comment fonctionne le paiement fractionné ?', 'SPLIT_PAYMENT'], ['fr', "Qu'est-ce que la taxe sélective ?", 'IMPOSTO_SELETIVO'],
  ['pt-BR', 'O que muda na Reforma Tributária em 2026 e 2027?', 'CRONOGRAMA_TRANSICAO'], ['pt-BR', 'Como fica o Simples Nacional e o regime híbrido?', 'SIMPLES_NACIONAL'],
  ['pt-BR', 'O que é o IBS?', 'IBS_CBS'], ['pt-BR', 'Remédios têm redução?', 'REDUCOES'], ['pt-BR', 'O que faz o Comitê Gestor do IBS (LC 227/2026)?', 'COMITE_GESTOR'],
];

test('IA: resposta exata (simulação, valor em reais, anexo, busca de produto) fica sem IA nos cinco idiomas; consulta de código mantém o motivo próprio', () => {
  assert.deepEqual([...INTENCOES_RESPOSTA_EXATA].sort(), ['BUSCA_PRODUTO', 'CONSULTA_ANEXO', 'SIMULAR_CALCULO']);
  assert.deepEqual([...INTENCOES_CONSULTA_CODIGO].sort(), ['CONSULTA_CCLASSTRIB', 'CONSULTA_CST', 'CONSULTA_NBS', 'CONSULTA_NCM']);
  const intencoesVistas = new Set();
  for (const [idioma, q, intent] of SEM_IA_EXATA) {
    const r = responderLocal(q, dados, { idioma });
    assert.equal(r.intent, intent, `[${idioma}] ${q}`);
    assert.equal(motivoSemIa(q, r.intent), 'resposta_exata', `[${idioma}] ${q}`);
    assert.equal(ehConsultaDeCodigo(q), false, `[${idioma}] ${q}: não é consulta de código`);
    // só a busca de produto precisa das tabelas; o resto se decide pelo texto da pergunta
    assert.equal(motivoSemIa(q), intent === 'BUSCA_PRODUTO' ? null : 'resposta_exata', `[${idioma}] ${q}`);
    intencoesVistas.add(intent);
  }
  for (const intent of INTENCOES_RESPOSTA_EXATA) assert.ok(intencoesVistas.has(intent), `falta caso de ${intent}`);
  for (const idioma of IDIOMAS) for (const intent of INTENCOES_RESPOSTA_EXATA) {
    assert.ok(SEM_IA_EXATA.some(([i, , it]) => i === idioma && it === intent), `falta caso de ${intent} em ${idioma}`);
  }
  // consulta de código: o motivo antigo não muda, mesmo com valor, anexo ou produto na pergunta
  for (const q of ['Consultar NCM 02071100', 'cClassTrib 200034', 'CST 200', 'Consultar NBS 1.0101.11.00', 'NCM 99999999',
    'Simular R$ 1.000 de IBS no NCM 02071100', 'O NCM 1006 está no Anexo I?', 'Qual o imposto da carne NCM 0201?']) {
    assert.equal(motivoSemIa(q, responderLocal(q, dados, { idioma: 'pt-BR' }).intent), 'consulta_codigo', q);
    assert.equal(motivoSemIa(q), 'consulta_codigo', q);
  }
});

test('IA: pergunta de conceito (cashback, split payment, Imposto Seletivo e outros temas) continua com IA nos cinco idiomas', () => {
  for (const [idioma, q, intent] of COM_IA_CONCEITO) {
    const r = responderLocal(q, dados, { idioma });
    assert.equal(r.intent, intent, `[${idioma}] ${q}`);
    assert.equal(motivoSemIa(q, r.intent), null, `[${idioma}] ${q}`);
  }
  for (const idioma of IDIOMAS) for (const intent of ['CASHBACK', 'SPLIT_PAYMENT', 'IMPOSTO_SELETIVO']) {
    assert.ok(COM_IA_CONCEITO.some(([i, , it]) => i === idioma && it === intent), `falta conceito ${intent} em ${idioma}`);
  }
});

test('i18n: a frase "sem IA nesta resposta" existe nos cinco idiomas, cada uma no seu', () => {
  const frases = IDIOMAS.map((i) => catalogo(i).iaSemExata);
  for (const f of frases) assert.ok(typeof f === 'string' && f.length > 40, String(f));
  assert.equal(new Set(frases).size, IDIOMAS.length);
});
