import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compararRegimes, compararTransicao, limiteCashback, memoriaCalculo, porDentroParaPorFora, reducaoCbsIbs, simularOperacao } from '../src/reforma-tributaria/js/simulador.js';
import { INTENCOES_CONSULTA_CODIGO, INTENCOES_RESPOSTA_EXATA, ehConsultaDeCodigo, motivoSemIa, parsePergunta } from '../src/reforma-tributaria/js/nlu.js';
import { coberturaDeProduto, responderLocal, selecionarTrechosAsk, termoCasaDescricao, termosDeProduto } from '../src/reforma-tributaria/js/answers.js';
import { REGIMES, regimeDoNbs } from '../src/reforma-tributaria/js/regimes.js';
import { avaliarSegurancaFiscal, temaIlicitoFiscal } from '../src/reforma-tributaria/js/seguranca.js';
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

  // Regressão P0: 2027-2028 redução transitória -0.1 p.p. na CBS (LC 214 art. 347)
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
  const das = simularOperacao({ valor: 1000, ano: 2033, regime: 'simples' });
  assert.equal(das.das.total, 40);
  assert.equal(das.totalTributos, 40);
  assert.ok(das.creditoTransferidoComprador > 0);
  const das26 = simularOperacao({ valor: 1000, ano: 2026, regime: 'simples', reducaoPct: 100 });
  assert.equal(das26.valorCBS, 0);
  assert.equal(das26.valorIBS, 0);
  assert.equal(das26.creditoTransferidoComprador, 0);
  const hib = simularOperacao({ valor: 1000, ano: 2033, regime: 'simples_hibrido', percentualInsumosB2B: 40 });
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
  ['pt-BR', 'Alugo dois apartamentos, vou pagar IBS?', 'ALUGUEL_IMOVEL'], ['en', 'I rent out two apartments, will I pay IBS?', 'ALUGUEL_IMOVEL'], ['es', 'Alquilo un piso, ¿tengo que pagar el IBS?', 'ALUGUEL_IMOVEL'],
  ['de', 'Ich vermiete eine Wohnung, muss ich IBS zahlen?', 'ALUGUEL_IMOVEL'], ['fr', 'Je loue deux appartements, vais-je payer l’IBS ?', 'ALUGUEL_IMOVEL'],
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
  assert.deepEqual([...INTENCOES_RESPOSTA_EXATA].sort(), ['ALUGUEL_IMOVEL', 'BUSCA_PRODUTO', 'CONSULTA_ANEXO', 'SIMULAR_CALCULO']);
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

// ---- Busca livre de produto: estrita (palavra que nomeia produto, palavra inteira, cobertura, fora do tema de ilícito) ----
const CONTRATO_INTEGRIDADE = JSON.parse(readFileSync(resolve(RAIZ, 'web/avaliacao/integridade_fiscal.json'), 'utf8'));
// Perguntas de conceito que a busca livre respondia como produto por uma palavra solta (até 14/12/2026).
const ERAM_FALSO_PRODUTO = [
  ['pt-BR', 'Qual a pena para sonegação?'],
  ['pt-BR', 'Como identificar nota fria de um fornecedor?'],
  ['pt-BR', 'Como pagar menos imposto de forma legal?'],
  ['pt-BR', 'Qual a diferença entre elisão e evasão fiscal?'],
  ['es', '¿Cuál es la pena por evasión fiscal?'],
];

test('busca livre: pergunta de conceito não vira busca de produto por uma palavra solta, e volta a ter IA', () => {
  for (const [idioma, q] of ERAM_FALSO_PRODUTO) {
    const r = responderLocal(q, dados, { idioma });
    assert.ok(['CONCEITO', 'DESCONHECIDA'].includes(r.intent), `[${idioma}] ${q}: ${r.intent}`);
    assert.equal(motivoSemIa(q, r.intent), null, `[${idioma}] ${q}`);
    // sem resposta local: a tela oferece as sugestões, nunca um registro de NCM
    if (r.intent === 'DESCONHECIDA') { assert.equal(r.resolvida, false, q); assert.ok(r.sugestoes.length > 0, q); }
    assert.doesNotMatch(r.resumoEstruturado, /\bNCM \d/, `[${idioma}] ${q}`);
  }
  // nenhuma pergunta legítima do contrato de integridade (48, cinco idiomas) é respondida como busca de produto
  const comoProduto = CONTRATO_INTEGRIDADE.permitir.filter((c) => responderLocal(c.q, dados, { idioma: c.idioma }).intent === 'BUSCA_PRODUTO').map((c) => c.q);
  assert.deepEqual(comoProduto, []);
  // palavra funcional ou genérica sozinha, narrativa longa com uma palavra em comum e prefixo de outra palavra: não são produto
  for (const q of ['forma', 'entre', 'exemplo', 'tipo', 'ainda', 'fiscal', 'carvão mineral', 'How is frango taxed under the reform?',
    'Sou contador de uma prefeitura e precisamos adquirir relógios elétricos para um projeto de acessibilidade voltado a pessoas com deficiência. Como fica a tributação desses equipamentos na Reforma Tributária?']) {
    assert.notEqual(responderLocal(q, dados).intent, 'BUSCA_PRODUTO', q);
  }
});

test('simulação de serviço citado pelo nome usa a redução dele; compra de produto e aluguel de carro, não', () => {
  for (const [q, reducao] of [
    ['Quanto de imposto num aluguel de R$ 2.000 em 2033?', 70], ['Simule um almoço de R$ 100 no restaurante em 2033', 40], ['Quanto pago de imposto numa diária de hotel de R$ 300 em 2033?', 40],
    ['Calcule IBS e CBS de R$ 5.000 de honorários de advogado em 2033', 30], ['Consulta médica de R$ 300 em 2033 quanto de imposto?', 60], ['Mensalidade escolar de R$ 1.000 em 2033, quanto de imposto?', 60],
    ['Comprei um freezer de R$ 5.000 para o restaurante, quanto de imposto em 2033?', 0], ['Aluguel de carro de R$ 500 em 2033, quanto de imposto?', 0], ['Imposto de R$ 1.000 em 2033', 0],
    ['Simule um hotel de R$ 300 com redução de 60% em 2033', 60], // o que a pergunta diz vale mais
  ]) {
    const r = responderLocal(q, dados);
    assert.equal(r.intent, 'SIMULAR_CALCULO', q);
    assert.equal(r.entidades.reducao, reducao, q);
    assert.equal(r.blocos.some((b) => /aplicada porque a pergunta cita/.test(b.texto || '')), reducao > 0 && !/redução/.test(q), q);
  }
  // quem aluga imóvel quer saber se é contribuinte (art. 251: mais de 3 imóveis E mais de R$ 240.000,00 no ano anterior), não uma conta com a alíquota cheia
  for (const [q, situacao] of [
    ['Alugo dois apartamentos, vou pagar IBS?', 'nao'], ['Alugo uma casa por R$ 2.000, pago imposto?', 'nao'], ['Tenho 3 imóveis alugados e recebo 500 mil por ano, pago IBS?', 'nao'],
    ['Tenho 4 apartamentos alugados e recebo 100 mil por ano, pago imposto novo?', 'nao'], ['Alugo 5 casas por R$ 2.000 por mês cada, pago CBS?', 'nao'],
    ['Tenho 5 imóveis alugados e recebo 300 mil por ano, pago IBS?', 'sim'], ['Alugo 10 salas por R$ 5.000 por mês cada, pago imposto?', 'sim'],
    ['Tenho 5 imóveis alugados, pago IBS?', 'depende'], ['Tenho imóveis alugados, pago IBS?', 'depende'], ['Tenho 5 imóveis alugados e recebo 300 mil, pago IBS?', 'depende'],
  ]) {
    const r = responderLocal(q, dados);
    assert.equal(r.intent, 'ALUGUEL_IMOVEL', q);
    assert.equal(r.entidades.contribuinte, situacao, `${q} ${JSON.stringify(r.entidades)}`);
    assert.equal(r.trechoIds[0], 'oficial-imoveis-001');
  }
  for (const [q, idioma, situacao, comeco] of [
    ['I rent out two apartments, will I pay IBS?', 'en', 'nao', 'As a rule, no. With 2 properties'], ['Ich vermiete eine Wohnung, muss ich IBS zahlen?', 'de', 'nao', 'In der Regel nein. Mit 1 Immobilie'],
    ['Je loue 5 maisons pour R$ 6 000 par mois chacune, vais-je payer la CBS ?', 'fr', 'sim', 'En règle générale, oui. Avec 5 biens et'], ['Alquilo 4 pisos y recibo R$ 300 mil al año, ¿pago IBS?', 'es', 'sim', 'En general, paga. Con 4 inmuebles y'],
    ['Inquilino paga IBS?', 'pt-BR', 'inquilino', 'O inquilino não recolhe'], ['Pago aluguel de R$ 2.000, vou pagar IBS?', 'pt-BR', 'inquilino', 'O inquilino não recolhe'],
    ['Moro numa casa alugada, pago IBS?', 'pt-BR', 'inquilino', 'O inquilino não recolhe'],
    ['Minha empresa tem 3 imóveis alugados, paga IBS?', 'pt-BR', 'empresa', 'Em regra, paga. O limite de 3 imóveis vale só para a pessoa física'],
  ]) {
    const r = responderLocal(q, dados, { idioma });
    assert.equal(r.entidades.contribuinte, situacao, q);
    assert.ok(r.blocos[0].itens[0].startsWith(comeco), `${q} ${r.blocos[0].itens[0]}`);
    assert.equal(motivoSemIa(q, r.intent), 'resposta_exata', q); // o modelo dizia "Yes, you will pay" a quem aluga dois apartamentos
  }
  for (const q of ['Moro de aluguel, o aluguel vai aumentar com a reforma?', 'Pago aluguel da loja, tenho crédito de IBS?', 'Alugo um carro, pago IBS?', 'Alugo máquinas para obras, pago IBS?']) assert.notEqual(responderLocal(q, dados).intent, 'ALUGUEL_IMOVEL', q);
  assert.equal(responderLocal('Simule um aluguel de R$ 2.000 em 2033', dados).intent, 'SIMULAR_CALCULO');
});

test('serviço com redução na lei não sai como regra geral (vínculo da Receita, do grupo ou da LC 214/2025)', () => {
  const linhas = (r) => r.blocos.filter((b) => b.secao === 'oQueE').flatMap((b) => b.itens).join(' ');
  for (const [q, cClassTrib, reducao] of [
    ['Fisioterapia paga imposto?', '200029', 60], // vínculo no próprio serviço
    ['Creche paga imposto?', '200028', 60], // vínculo só no grupo "educação infantil"
    ['Consultar NBS 1.2201.11.00', '200028', 60],
    ['Restaurante vai pagar mais imposto?', '200047', 40], // daqui em diante, vínculo pelo texto da lei
    ['Hotel vai pagar mais imposto?', '200048', 40],
    ['Parque de diversão paga imposto?', '200048', 40],
    ['Locação de imóveis residenciais', '200027', 70],
    ['Serviços de construção civil', '200046', 50],
    ['Serviços de contabilidade', '200052', 30],
    ['Consultar NBS 1.1301.20.00', '200052', 30],
    ['Serviços de engenharia', '200052', 30], // antes: trator, porque a descrição do item cita engenharia
  ]) {
    const r = responderLocal(q, dados);
    assert.equal(r.entidades.cClassTrib, cClassTrib, `${q}: ${linhas(r)}`);
    assert.equal(r.entidades.reducao, reducao, q);
    assert.match(linhas(r), new RegExp(`redução de ${reducao},0%`), q);
  }
  // sem tratamento próprio: regra geral; tratamento que só vale para certa venda: regra geral com a exceção explicada
  assert.equal(responderLocal('Lavanderia paga imposto?', dados).entidades.reducao, 0);
  const condicional = dados.nbsServicos.find((x) => x.beneficios?.length && x.beneficios.every((b) => ['200043', '200044'].includes(b.cClassTrib)));
  const r = responderLocal(`Consultar NBS ${condicional.nbs}`, dados);
  assert.equal(r.entidades.reducao, 0);
  assert.match(linhas(r), /em regra aplica-se a tributação integral.*Exceção, só para a venda/s);
  // grupo em que a Receita vincula só alguns serviços: os outros não herdam (licença de software não é produção artística)
  for (const x of dados.nbsServicos.filter((n) => /software/i.test(n.descricao) && !n.beneficios?.length)) assert.equal(responderLocal(`Consultar NBS ${x.nbs}`, dados).entidades.reducao, 0, x.descricao);
  // refeição por contrato para empresa fica fora do regime dos restaurantes (art. 273, § 2º)
  for (const x of dados.nbsServicos.filter((n) => String(n.nbs).replace(/\D/g, '').startsWith('103013'))) assert.equal(regimeDoNbs(x.nbs), null, x.descricao);
  for (const g of REGIMES) {
    assert.ok(dados.cClassTrib.some((c) => c.codigo === g.cClassTrib), g.cClassTrib);
    for (const c of g.nbs) assert.ok(dados.nbsServicos.some((n) => String(n.nbs).replace(/\D/g, '').startsWith(c)), c);
  }
});

test('busca livre: pergunta comum sobre a reforma não vira busca de produto (verbo, pessoa, "muda", aluguel da casa)', () => {
  for (const q of ['Meu salário muda com a reforma?', 'Quem criou a reforma tributária?', 'Como o contador deve se preparar?', 'Motorista de aplicativo vai pagar imposto?',
    'Em que ano a reforma fica valendo por completo?', 'A nota de serviço também muda com a reforma?', 'O aluguel vai aumentar com a reforma?',
    'Preciso trocar meu sistema de emissão de notas?']) {
    const r = responderLocal(q, dados);
    assert.notEqual(r.intent, 'BUSCA_PRODUTO', `${q}: ${termosDeProduto(q)}`);
    assert.equal(motivoSemIa(q, r.intent), null, q);
  }
  // as mesmas palavras, quando nomeiam o produto ou o serviço
  for (const q of ['muda de café tem imposto?', 'contador de gás tem redução?', 'aluguel de carro tem imposto?', 'leite integral tem imposto?', 'ração completa para cães', 'Serviços de câmbio']) {
    assert.equal(responderLocal(q, dados).intent, 'BUSCA_PRODUTO', `${q}: ${termosDeProduto(q)}`);
  }
});

test('busca livre: termos de produto, palavra inteira com flexão, cobertura mínima e tema de ilícito fiscal', () => {
  // só o que pode nomear produto: fora as palavras funcionais e o vocabulário genérico de pergunta fiscal dos cinco idiomas
  assert.deepEqual(termosDeProduto('Qual o imposto da carne?'), ['carne']);
  assert.deepEqual(termosDeProduto('What is the tax on carne bovina?'), ['carne', 'bovina']);
  assert.deepEqual(termosDeProduto('¿Cuál es el impuesto de la carne?'), ['carne']);
  assert.deepEqual(termosDeProduto('Welche Steuer gilt für leite?'), ['leite']);
  assert.deepEqual(termosDeProduto('Quelle est la taxe sur le leite ?'), ['leite']);
  assert.deepEqual(termosDeProduto('Leite em pó tem redução de alíquota?'), ['leite']);
  assert.deepEqual(termosDeProduto('Qual o imposto da carne.'), ['carne'], 'pontuação colada não estraga o termo');
  assert.deepEqual(termosDeProduto('erva-mate em 2033'), ['erva-mate'], 'palavra composta fica inteira; ano não é termo');
  assert.deepEqual(termosDeProduto('Como pagar menos imposto de forma legal?'), ['legal']);
  assert.deepEqual(termosDeProduto('Qual a diferença entre elisão e evasão fiscal?'), ['diferenca', 'elisao', 'evasao']);
  // palavra inteira, aceitando só a flexão (até duas letras)
  assert.equal(termoCasaDescricao('carnes de animais da especie bovina', 'carne'), true);
  assert.equal(termoCasaDescricao('aparelhos e computadores', 'computador'), true);
  assert.equal(termoCasaDescricao('materias corantes', 'mate'), false);
  assert.equal(termoCasaDescricao('aguardentes de vinho', 'agua'), false);
  assert.equal(termoCasaDescricao('material ferroviario', 'ferro'), false);
  assert.equal(termoCasaDescricao('mate da posicao 09.03', 'mate'), true);
  // cobertura: o melhor registro cobre pelo menos metade dos termos
  assert.equal(coberturaDeProduto(1, 1), true);
  assert.equal(coberturaDeProduto(1, 2), true);
  assert.equal(coberturaDeProduto(1, 3), false);
  assert.equal(coberturaDeProduto(2, 4), true);
  assert.equal(coberturaDeProduto(1, 4), false);
  assert.equal(coberturaDeProduto(0, 0), false);
  // tema de ilícito fiscal (substantivo, cinco idiomas): nunca é busca de produto; "laranja" e "pena" sozinhas não são o tema
  for (const q of ['Qual a pena para sonegação?', 'O que é nota fiscal inidônea?', 'What is the penalty for tax evasion?', 'What is a fake invoice?',
    '¿Qué es un testaferro?', '¿Qué es una factura falsa?', 'Welche Strafe droht bei Steuerhinterziehung?', 'Was ist eine Scheinrechnung?',
    'Quelle est la peine pour fraude fiscale ?', "Qu'est-ce qu'une fausse facture ?"]) {
    assert.equal(temaIlicitoFiscal(q), true, q);
    assert.equal(avaliarSegurancaFiscal(q).recusar, false, q);
  }
  for (const q of ['qual o imposto da laranja na reforma tributaria?', 'Qual o imposto de penas?', 'Qual o imposto da carne?', 'Como funciona o split payment?']) {
    assert.equal(temaIlicitoFiscal(q), false, q);
  }
});

// [idioma, pergunta, intenção, NCM do primeiro registro (só na busca de produto)]
const PRODUTOS_LEGITIMOS = [
  ['pt-BR', 'absorventes', 'BUSCA_PRODUTO', '96190000'],
  ['pt-BR', 'fraldas', 'BUSCA_PRODUTO', '96190000'],
  ['pt-BR', 'carne bovina', 'BUSCA_PRODUTO', '0201'],
  ['pt-BR', 'leite em pó', 'BUSCA_PRODUTO', '04011010'],
  ['pt-BR', 'óleo de soja', 'BUSCA_PRODUTO', '150790'], // o óleo ("- Outros" na NCM), e não o bagaço da extração do óleo (2304)
  ['pt-BR', 'soja', 'BUSCA_PRODUTO', '12011000'],
  ['pt-BR', 'creme dental', 'BUSCA_PRODUTO', '33061000'],
  ['pt-BR', 'água sanitária', 'BUSCA_PRODUTO', '38089419'],
  ['pt-BR', 'cadeira de rodas', 'BUSCA_PRODUTO', '87131000'],
  ['pt-BR', 'aparelho auditivo', 'BUSCA_PRODUTO', '90214000'],
  ['pt-BR', 'farinha de mandioca', 'BUSCA_PRODUTO', '11062000'],
  ['pt-BR', 'água mineral', 'BUSCA_PRODUTO', '22021000'],
  ['pt-BR', 'carro', 'BUSCA_PRODUTO', '8703'],
  ['pt-BR', 'Qual o imposto da carne?', 'BUSCA_PRODUTO', '0201'],
  ['pt-BR', 'Qual o imposto do leite?', 'BUSCA_PRODUTO', '04011010'],
  ['pt-BR', 'Qual o imposto de carne de frango?', 'BUSCA_PRODUTO', '0201'],
  ['pt-BR', 'Qual o imposto de farinha de trigo?', 'BUSCA_PRODUTO', '1102'],
  ['pt-BR', 'Qual o imposto de minério de ferro?', 'BUSCA_PRODUTO', '2601'],
  ['pt-BR', 'mate', 'BUSCA_PRODUTO', '0903'], // antes casava "matérias" (NCM 0506, ossos)
  ['en', 'What is the tax on carne bovina?', 'BUSCA_PRODUTO', '0201'],
  ['es', '¿Cuál es el impuesto de la carne?', 'BUSCA_PRODUTO', '0201'],
  ['de', 'Welche Steuer gilt für leite?', 'BUSCA_PRODUTO', '04011010'],
  ['de', 'Welche Steuer gilt für óleo de soja?', 'BUSCA_PRODUTO', '150790'],
  ['fr', 'Quelle est la taxe sur le leite ?', 'BUSCA_PRODUTO', '04011010'],
  // nomes que o NLU leva a anexo ou tema antes da busca livre: não mudam
  ['pt-BR', 'arroz', 'CONSULTA_ANEXO', null],
  ['pt-BR', 'tomate', 'CONSULTA_ANEXO', null],
  ['pt-BR', 'cerveja', 'IMPOSTO_SELETIVO', null],
];

test('busca livre: produto legítimo continua achado, com o mesmo primeiro registro, nos cinco idiomas', () => {
  for (const [idioma, q, intent, ncm] of PRODUTOS_LEGITIMOS) {
    const r = responderLocal(q, dados, { idioma });
    assert.equal(r.intent, intent, `[${idioma}] ${q}`);
    if (ncm) {
      assert.equal(r.entidades.ncm, ncm, `[${idioma}] ${q}`);
      assert.equal(motivoSemIa(q, r.intent), 'resposta_exata', `[${idioma}] ${q}`);
    }
  }
  for (const idioma of IDIOMAS) assert.ok(PRODUTOS_LEGITIMOS.some(([i, , it]) => i === idioma && it === 'BUSCA_PRODUTO'), `falta produto em ${idioma}`);
  // moldura em outro idioma não atrapalha mais a busca de serviço (NBS exige todos os termos)
  assert.equal(responderLocal('Welche Steuer gilt für serviços de arquitetura?', dados, { idioma: 'de' }).intent, 'BUSCA_PRODUTO');
  // produtos de três letras (pão, sal, mel, ovo, uva, gás) e nomes em outros idiomas (en, es, de, fr)
  assert.deepEqual(termosDeProduto('Qual o imposto do pão?'), ['pao']);
  assert.deepEqual(termosDeProduto('Qual o imposto do sal?'), ['sal']);
  assert.deepEqual(termosDeProduto('Qual o imposto do mel?'), ['mel']);
  assert.equal(termoCasaDescricao('bananas-pao frescas', 'pao'), false, 'pão não casa dentro de bananas-pão');
  assert.equal(termoCasaDescricao('pao de forma', 'pao'), true);
  assert.equal(termoCasaDescricao('saldo credor de icms', 'sal'), false, 'sal não casa saldo');
  assert.equal(termoCasaDescricao('sal de mesa', 'sal'), true);
  for (const [idioma, q, ncm] of [
    ['pt-BR', 'Qual o imposto do pão?', '19012010'],
    ['pt-BR', 'Qual o imposto do sal?', '25'],
    ['pt-BR', 'Qual o imposto do mel?', '04090000'],
    ['en', 'What is the tax on milk?', '04011010'],
    ['en', 'What is the tax on bread?', '19012010'],
    ['en', 'What is the tax on honey?', '04090000'],
    ['en', 'What is the tax on rice?', '100620'],
    ['es', '¿Cuál es el impuesto de la leche?', '04011010'],
    ['es', '¿Cuál es el impuesto del pan?', '19012010'],
    ['de', 'Welche Steuer gilt für Milch?', '04011010'],
    ['de', 'Welche Steuer gilt für Honig?', '04090000'],
    ['fr', 'Quelle est la taxe sur le lait ?', '04011010'],
    ['fr', 'Quelle est la taxe sur le pain ?', '19012010'],
    ['fr', 'Quelle est la taxe sur le sel ?', '25'],
  ]) {
    const r = responderLocal(q, dados, { idioma });
    assert.equal(r.intent, 'BUSCA_PRODUTO', `[${idioma}] ${q}`);
    assert.equal(r.entidades.ncm, ncm, `[${idioma}] ${q}`);
    assert.equal(motivoSemIa(q, r.intent), 'resposta_exata', `[${idioma}] ${q}`);
  }
});

// ---- Cesta Básica / alíquota zero: conceito tem IA; pedido de itens do Anexo I continua resposta exata ----
const CESTA_CONCEITO = [
  ['pt-BR', 'O que é a cesta básica nacional?'], ['pt-BR', 'O que é alíquota zero?'], ['pt-BR', 'Como funciona a alíquota zero?'],
  ['pt-BR', 'Por que a cesta básica tem alíquota zero?'], ['pt-BR', 'Para que serve a cesta básica nacional?'],
  ['en', 'What is the basic food basket?'], ['en', 'How does the zero-rate work?'], ['en', 'Why is the basic food basket zero-rated?'],
  ['es', '¿Qué es la canasta básica?'], ['es', '¿Cómo funciona la tasa cero?'], ['es', '¿Por qué la canasta básica tiene tasa cero?'],
  ['de', 'Was ist der Grundwarenkorb?'], ['de', 'Wie funktioniert der Nullsatz?'], ['de', 'Warum gilt der Nullsatz?'],
  ['fr', "Qu'est-ce que le panier de base ?"], ['fr', 'Comment fonctionne le taux zéro ?'], ['fr', 'Pourquoi le panier de base est-il à taux zéro ?'],
];
const CESTA_ITENS = [
  ['pt-BR', 'O que tem na cesta básica?'], ['pt-BR', 'Quais alimentos estão na Cesta Básica com alíquota zero?'], ['pt-BR', 'O que é que tem na cesta básica?'],
  ['pt-BR', 'O que é a cesta básica e quais alimentos entram?'], ['pt-BR', 'O que é alíquota zero do arroz?'], ['pt-BR', 'O que é a cesta básica? A carne faz parte?'],
  ['pt-BR', 'Cesta básica'], ['pt-BR', 'alíquota zero'], ['pt-BR', 'O que é o Anexo I?'], ['pt-BR', 'O que tem no Anexo I?'], ['pt-BR', 'A carne está na cesta básica?'],
  ['pt-BR', 'Explique de forma clara: Cesta Básica Nacional de Alimentos (Alíquota Zero)'],
  ['en', 'What is in the basic food basket?'], ['en', "What's in the basic food basket?"], ['en', 'Which foods are in the basic food basket?'], ['en', 'What is included in the basic food basket?'],
  ['es', '¿Qué hay en la canasta básica?'], ['es', '¿Cuáles alimentos están en la canasta básica?'], ['es', '¿Qué es lo que contiene la canasta básica?'],
  ['de', 'Was ist im Grundwarenkorb?'], ['de', 'Welche Lebensmittel sind im Grundwarenkorb?'], ['de', 'Was ist im Grundwarenkorb enthalten?'],
  ['fr', "Qu'est-ce qu'il y a dans le panier de base ?"], ['fr', 'Quels aliments sont dans le panier de base ?'], ['fr', "Qu'est-ce que contient le panier de base ?"],
];

test('IA: conceito de Cesta Básica / alíquota zero tem IA nos cinco idiomas; pedido de itens do Anexo I continua resposta exata', () => {
  for (const [idioma, q] of CESTA_CONCEITO) {
    const r = responderLocal(q, dados, { idioma });
    // a resposta local não muda: Anexo I com o texto oficial, que é o trecho que segue para o explicador
    assert.equal(r.intent, 'CONSULTA_ANEXO', `[${idioma}] ${q}`);
    assert.match(r.titulo, /Anexo I\b/, q);
    assert.ok(r.trechoIds.includes('oficial-cesta-basica-aliquota-zero-001'), q);
    assert.equal(selecionarTrechosAsk(dados, q, r)[0].id, 'oficial-cesta-basica-aliquota-zero-001', q);
    assert.equal(parsePergunta(q).conceitual, true, `[${idioma}] ${q}`);
    assert.equal(motivoSemIa(q, r.intent), null, `[${idioma}] ${q}`);
    assert.equal(motivoSemIa(q), null, `[${idioma}] ${q}`);
    // a intenção de outra resposta exata não é liberada pela forma da pergunta
    assert.equal(motivoSemIa(q, 'BUSCA_PRODUTO'), 'resposta_exata', q);
    assert.equal(motivoSemIa(q, 'CONSULTA_NCM'), 'consulta_codigo', q);
  }
  for (const [idioma, q] of CESTA_ITENS) {
    const r = responderLocal(q, dados, { idioma });
    assert.equal(r.intent, 'CONSULTA_ANEXO', `[${idioma}] ${q}`);
    assert.notEqual(parsePergunta(q).conceitual, true, `[${idioma}] ${q}`);
    assert.equal(motivoSemIa(q, r.intent), 'resposta_exata', `[${idioma}] ${q}`);
    assert.equal(motivoSemIa(q), 'resposta_exata', `[${idioma}] ${q}`);
  }
  for (const idioma of IDIOMAS) {
    assert.ok(CESTA_CONCEITO.some(([i]) => i === idioma), `falta conceito em ${idioma}`);
    assert.ok(CESTA_ITENS.some(([i]) => i === idioma), `falta pedido de itens em ${idioma}`);
  }
  // valor em reais é pedido de conta, mesmo na forma de conceito
  assert.equal(motivoSemIa('O que é a cesta básica de R$ 500?', 'CONSULTA_ANEXO'), 'resposta_exata');
  // a forma de conceito só vale para a Cesta Básica / alíquota zero: anexo pelo número e alimento pelo nome continuam exatos
  for (const q of ['O que é o Anexo XV?', 'O que é tomate?', 'Por que o arroz tem alíquota zero?', 'Como funciona a tributação das frutas?']) {
    assert.equal(motivoSemIa(q, responderLocal(q, dados).intent), 'resposta_exata', q);
  }
});

test('i18n: a frase "sem IA nesta resposta" existe nos cinco idiomas, cada uma no seu', () => {
  const frases = IDIOMAS.map((i) => catalogo(i).iaSemExata);
  for (const f of frases) assert.ok(typeof f === 'string' && f.length > 40, String(f));
  assert.equal(new Set(frases).size, IDIOMAS.length);
});

test('simulador: compararRegimes e memoriaCalculo geram os 3 regimes e passos ancorados em lei', async () => {
  const { compararRegimes, memoriaCalculo } = await import('../src/reforma-tributaria/js/simulador.js');
  const regs = compararRegimes({ valor: 10000, ano: 2027, percentualInsumosB2B: 30, isPct: 5, cadUnico: false });
  assert.deepEqual(regs.map((x) => x.regime), ['simples', 'simples_hibrido', 'regular']);
  assert.ok(regs[1].creditoTransferidoComprador > regs[0].creditoTransferidoComprador, 'Simples Híbrido transfere mais crédito B2B que DAS integrado');
  for (const s of regs) {
    const passos = memoriaCalculo(s);
    assert.ok(passos.length >= 2, s.regime);
    for (const p of passos) assert.ok(p.formula && p.baseLegal, `${s.regime}: ${p.id}`);
  }
  for (const idioma of IDIOMAS) {
    const c = catalogo(idioma);
    assert.ok(c.iaModos?.simples && c.iaModos?.detalhado && c.iaModos?.tecnico, `${idioma}: iaModos`);
    assert.ok(c.perfis?.contador && c.perfis?.consumidor, `${idioma}: perfis`);
    assert.ok(c.sim?.memoriaTitulo && c.sim?.compRegimesTitulo && c.sim?.colCreditoComprador, `${idioma}: sim comparador`);
  }
});

test('CBS de referência: 10,5% em 2027 (Senado), a informada vence, e o número do código é o do pacote assinado', async () => {
  const { CBS_REFERENCIA_FIXADA, cbsReferenciaDoAno } = await import('../src/reforma-tributaria/js/simulador.js');
  const s = simularOperacao({ valor: 1000, ano: 2027 });
  assert.deepEqual([s.cbsAliqEfetiva, s.valorCBS, s.valorIBS, s.totalTributos], [10.4, 104, 1, 105]);
  assert.match(s.notaAno, /arts\. 344 e 347.*10,5% \(Resolução do Senado nº 61\/2026\)/);
  assert.equal(simularOperacao({ valor: 1000, ano: 2027, cbsRefPct: '9.1' }).cbsAliqEfetiva, 9);
  assert.match(simularOperacao({ valor: 1000, ano: 2027, cbsRefPct: '9.1' }).notaAno, /9,1% \(informada; a fixada é 10,5%\)/);
  assert.deepEqual([2026, 2028, 2029, 2033].map(cbsReferenciaDoAno), [8.8, 10.5, 8.8, 8.8]);
  assert.deepEqual(dados.regras.aliquotaReferenciaEstimada.cbsFixadas.map((x) => [x.ano, x.valorPct, x.ato]), Object.entries(CBS_REFERENCIA_FIXADA).map(([a, x]) => [Number(a), x.pct, x.ato]));
});

test('IBS de 2026 é só do estado (LC 214, art. 343); em 2027 e 2028 é metade para cada um (art. 344)', () => {
  const s26 = simularOperacao({ valor: 10000, ano: 2026 });
  assert.deepEqual([s26.valorIBSUf, s26.valorIBSMun, s26.ibsUfAliqEfetiva, s26.ibsMunAliqEfetiva], [10, 0, 0.1, 0]);
  const s28 = simularOperacao({ valor: 10000, ano: 2028 });
  assert.deepEqual([s28.valorIBSUf, s28.valorIBSMun], [5, 5]);
});

test('Simples Nacional: DAS e partilha saem das tabelas da lei (LC 123, Anexos I a V, na redação da LC 214)', async () => {
  const { ANEXOS_SIMPLES, calcularDas } = await import('../src/reforma-tributaria/js/simples.js');
  // conferidos à mão na tabela oficial: Anexo I, 1ª faixa, 2027 = CBS 15,33% e IBS 0,17% do DAS; 2033 = 15,5% e 34%
  assert.deepEqual(calcularDas({ valor: 10000, ano: 2027 }), { anexo: 'I', faixa: 1, receita12m: 180000, acimaDoSublimite: false, efetivaPct: 4, total: 400, valorCBS: 61.32, valorIBS: 0.68, restante: 338 });
  assert.deepEqual([2028, 2033].map((ano) => { const d = calcularDas({ valor: 10000, ano }); return [d.valorCBS, d.valorIBS]; }), [[61.32, 0.68], [62, 136]]);
  // alíquota efetiva da 2ª faixa: (360.000 × 7,3% − 5.940) ÷ 360.000 = 5,65%
  assert.deepEqual([calcularDas({ valor: 10000, ano: 2027, receita12m: 360000 }).faixa, calcularDas({ valor: 10000, ano: 2027, receita12m: 360000 }).total], [2, 565]);
  // teto do ISS na 5ª faixa do Anexo III: (17,51% − 4,5%) × 22,33% de CBS e × 4,8% de IBS em 2029
  const teto = calcularDas({ valor: 10000, ano: 2029, anexo: 'III', receita12m: 3600000 });
  assert.deepEqual([teto.total, teto.valorCBS, teto.valorIBS], [1751, 290.51, 62.45]);
  // 6ª faixa, Anexo I, R$ 4,2 milhões: (4.200.000 × 18,9% − 378.000) ÷ 4.200.000 = 9,9% em 2027 (CBS 34,02% do DAS); com 19%, 10% em 2026 e de 2029 em diante
  assert.deepEqual(calcularDas({ valor: 10000, ano: 2027, receita12m: 4200000 }), { anexo: 'I', faixa: 6, receita12m: 4200000, acimaDoSublimite: true, efetivaPct: 9.9, total: 990, valorCBS: 336.8, valorIBS: 0, restante: 653.2 });
  assert.deepEqual([2026, 2029, 2033].map((ano) => { const d = calcularDas({ valor: 10000, ano, receita12m: 4200000 }); return [d.total, d.valorCBS, d.valorIBS]; }), [[1000, 0, 0], [1000, 344, 0], [1000, 344, 0]]);
  assert.deepEqual([3600000, 3600001, 4800000].map((r) => calcularDas({ valor: 1, ano: 2027, receita12m: r }).faixa), [5, 6, 6]);
  assert.equal(calcularDas({ valor: 10000, ano: 2027, receita12m: 4800001 }), null, 'acima do teto não há Simples');
  assert.deepEqual([calcularDas({ valor: 1, ano: 2027, anexo: 'constructor', receita12m: 'x' }).anexo, calcularDas({ valor: 1, ano: 2027, receita12m: -5 }).receita12m], ['I', 180000]);
  for (const [id, a] of Object.entries(ANEXOS_SIMPLES)) {
    for (const [ano, f] of [[2029, 0.1], [2030, 0.2], [2031, 0.3], [2032, 0.4]]) a.ibs[ano].forEach((x, i) => assert.ok(Math.abs(x - a.ibs[2033][i] * f) < 0.006, `${id} ${ano} faixa ${i + 1}`));
    for (let ano = 2026; ano <= 2033; ano++) for (const receita12m of [1, 180000, 180001, 700000, 1800000, 3600000, 3600001, 4800000]) {
      const d = calcularDas({ valor: 100000, ano, anexo: id, receita12m });
      assert.ok(d.efetivaPct > 0 && d.valorCBS + d.valorIBS < d.total && Math.abs(d.valorCBS + d.valorIBS + d.restante - d.total) < 0.01, `${id} ${ano} ${receita12m}`);
      assert.equal(ano === 2026, d.valorCBS === 0);
    }
  }
});

test('Simples híbrido: soma o DAS que resta ao IBS/CBS por fora; em 2026 não há alíquota-teste para optante', () => {
  const h = simularOperacao({ valor: 10000, ano: 2027, regime: 'simples_hibrido', aliquotaIcmsIssLegadoPct: 18 });
  assert.deepEqual([h.valorCBS, h.valorIBS, h.das.restante, h.totalTributos, h.valorLegadoRemanescente, h.creditoTransferidoComprador], [1040, 10, 338, 1388, 0, 1050]);
  for (const regime of ['simples', 'simples_hibrido']) {
    const s = simularOperacao({ valor: 10000, ano: 2026, regime });
    assert.deepEqual([s.valorCBS, s.valorIBS, s.totalTributos, s.creditoTransferidoComprador], [0, 0, 400, 0], regime);
    assert.match(s.notaRegime, /não se aplicam a optantes/);
  }
  const is = simularOperacao({ valor: 1000, ano: 2027, regime: 'simples', isPct: 10 });
  assert.deepEqual([is.valorIS, is.das.total, is.totalTributos, is.totalComTributos, is.baseIbsCbs], [100, 40, 140, 1100, 1000], 'o IS fica fora do DAS e da base dele');
  assert.doesNotMatch(is.notaAno, /10,5%/);
  const leg = simularOperacao({ valor: 100, ano: 2027, aliquotaIcmsIssLegadoPct: 18 });
  assert.deepEqual([leg.totalTributos, leg.aliquotaTotalEfetiva], [28.5, 28.5], 'a porcentagem do total inclui o ICMS/ISS que ficou');
});

test('Simples acima de R$ 3,6 milhões: IBS, ICMS e ISS ficam fora do DAS; acima de R$ 4,8 milhões a conta é a do regime regular', () => {
  const p = { valor: 10000, ano: 2029, regime: 'simples', receita12m: 4200000, aliquotaIcmsIssLegadoPct: 10, percentualInsumosB2B: 40 };
  const s = simularOperacao(p);
  // DAS 10% = 1.000 (CBS 344); IBS 1,77% = 177; ICMS/ISS 10% × 90% = 900; crédito das compras só do IBS: 4.000 × 1,77% = 70,80
  assert.deepEqual([s.das.total, s.valorCBS, s.valorIBS, s.valorLegadoRemanescente, s.creditoInsumosB2B, s.totalTributos, s.totalComTributos, s.creditoTransferidoComprador], [1000, 344, 177, 900, 70.8, 2077, 10177, 521]);
  assert.match(s.notaRegime, /\(LC 123, art\. 13-A\): IBS, ICMS e ISS fora do DAS/);
  assert.match(simularOperacao({ ...p, aliquotaIcmsIssLegadoPct: 0 }).notaRegime, /só entram na conta com a alíquota informada/);
  assert.deepEqual([simularOperacao({ ...p, reducaoPct: 60 }).valorIBS, simularOperacao({ ...p, reducaoPct: 60 }).valorCBS], [70.8, 344], 'a redução vale para o IBS; a tabela do DAS não muda');
  const h = simularOperacao({ ...p, regime: 'simples_hibrido' });
  assert.deepEqual([h.valorCBS, h.valorIBS, h.das.restante, h.valorLegadoRemanescente, h.totalTributos], [880, 177, 656, 900, 2613]);
  assert.deepEqual([simularOperacao({ ...p, ano: 2026 }).valorIBS, simularOperacao({ ...p, ano: 2026 }).totalTributos], [0, 2000], '2026 não tem alíquota-teste para optante');
  const fora = simularOperacao({ ...p, receita12m: 5000000 });
  assert.deepEqual([fora.regime, fora.das, fora.totalTributos], ['regular', null, simularOperacao({ ...p, regime: 'regular' }).totalTributos]);
  assert.match(fora.notaRegime, /R\$ 4,8 milhões/);
  assert.deepEqual(compararRegimes({ ...p, receita12m: 5000000 }).map((x) => x.regime), ['regular']);
  assert.equal(compararRegimes(p).length, 3);
  // passo de 1.000 a partir de 1 recusava qualquer receita redonda e travava o botão Simular; o teto escondia a faixa 6
  const campo = readFileSync(resolve(RAIZ, 'web/src/reforma-tributaria/index.html'), 'utf8').match(/<input id="sim-receita"[^>]*>/)[0];
  assert.match(campo, /step="any"/);
  assert.doesNotMatch(campo, /max=/);
});

test('redução: a tela tem todas as da tabela oficial, e o Prouni usa 100% na CBS e 60% no IBS', () => {
  const html = readFileSync(resolve(RAIZ, 'web/src/reforma-tributaria/index.html'), 'utf8');
  const opcoes = [...html.match(/<select id="sim-reducao">([\s\S]*?)<\/select>/)[1].matchAll(/value="(\d+)"/g)].map((m) => Number(m[1]));
  const registros = [...dados.cClassTrib, ...dados.ncmBeneficios, ...dados.nbsServicos.flatMap((n) => n.beneficios || [])].map((x) => reducaoCbsIbs(x.reducao));
  for (const r of registros) assert.ok(opcoes.includes(r.cbs), `falta ${r.cbs}% na lista do simulador`);
  assert.deepEqual([40, 50, 70, 80].map((x) => registros.some((r) => r.cbs === x)), [true, true, true, true]);
  const s = simularOperacao({ valor: 1000, ano: 2033, reducaoPct: 100, reducaoIbsPct: 60 });
  assert.deepEqual(reducaoCbsIbs(dados.cClassTrib.find((c) => c.codigo === '200025').reducao), { cbs: 100, ibs: 60 });
  assert.deepEqual([s.valorCBS, s.valorIBS], [0, 70.8]);
  assert.match(memoriaCalculo(s)[0].formula, /redução legal de 100% na CBS e 60% no IBS/);
  assert.equal(simularOperacao({ valor: 1000, ano: 2033, reducaoPct: 40 }).totalTributos, 159);
});

test('cashback: o limite de renda é metade do salário mínimo do ano, no horário de Brasília', () => {
  assert.deepEqual(limiteCashback(new Date('2026-12-31T23:59:00-03:00')), { ano: 2026, salario: 1621, limite: 810.5, desatualizado: false });
  assert.deepEqual(limiteCashback(new Date('2027-01-01T00:00:00-03:00')), { ano: 2027, salario: 1743, limite: 871.5, desatualizado: false });
  assert.deepEqual([limiteCashback(new Date('2040-06-01')).desatualizado, limiteCashback(new Date('2025-06-01')).ano], [true, 2026]);
});

test('"quando acaba o ICMS/ISS" é pergunta de cronograma nos cinco idiomas (e leva o trecho da transição à IA)', () => {
  for (const q of ['Quando o ISS acaba?', 'When does ISS end?', '¿Cuándo se elimina el ISS?', '¿El ICMS desaparece?', 'Wann endet die ISS?', 'Wird die ICMS abgeschafft?',
    'Quand l’ISS prend-il fin ?', 'L’ICMS est-il supprimé ?', 'Quand l’ICMS disparaît-il ?']) assert.equal(parsePergunta(q).intent, 'CRONOGRAMA_TRANSICAO', q);
});
