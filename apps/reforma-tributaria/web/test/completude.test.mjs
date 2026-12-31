// Respostas mais completas sem inventar: toda resposta do conjunto de avaliação mantém fonte, traz base legal e vigência,
// e todo percentual, ano e artigo que aparece nela existe no pacote assinado ou saiu do simulador determinístico.
import test from 'node:test';
import assert from 'node:assert/strict';
import { responderLocal, selecionarTrechosAsk } from '../src/reforma-tributaria/js/answers.js';
import { IDIOMAS } from '../src/reforma-tributaria/js/i18n.js';
import { extrairValorReais, parsePergunta } from '../src/reforma-tributaria/js/nlu.js';
import { contemDadoPessoal, semDadoPessoal } from '../src/reforma-tributaria/js/seguranca.js';
import { avaliar, carregarDados, conjuntoAvaliacao, textoDaResposta } from '../tools/avaliacao.mjs';

const dados = carregarDados();
const HOJE = new Date('2026-12-11T12:00:00Z');

const RE_PCT = /(\d+(?:[.,]\d+)?)\s*%/g;
const RE_ANO = /\b(20\d{2})\b/g;
const RE_ART = /\barts?\.?\s*(\d+)(?:\s*(?:a|e|–|-)\s*(\d+))?/gi;
const num = (s) => Math.round(parseFloat(String(s).replace(',', '.')) * 1000) / 1000;

/** Tudo o que o pacote assinado afirma em número: percentuais, anos e artigos (em textos e em campos numéricos). */
function corpusDe(objetos) {
  const pcts = new Set(); const anos = new Set(); const arts = new Set();
  const visitar = (v, chave = '') => {
    if (typeof v === 'number') {
      if (/pct|reduc|aliquota|valor|cbs|ibs|fator/i.test(chave)) pcts.add(num(v));
      if (v >= 2000 && v <= 2099) anos.add(String(v));
    } else if (typeof v === 'string') {
      for (const m of v.matchAll(RE_PCT)) pcts.add(num(m[1]));
      for (const m of v.matchAll(RE_ANO)) anos.add(m[1]);
      for (const m of v.matchAll(RE_ART)) {
        const a = Number(m[1]); const b = Number(m[2] || m[1]);
        for (let k = a; k <= b && k - a <= 60; k++) arts.add(String(k));
      }
    } else if (Array.isArray(v)) v.forEach((x) => visitar(x, chave));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) visitar(x, k);
  };
  objetos.forEach((o) => visitar(o));
  return { pcts, anos, arts };
}
const PACOTE = corpusDe([dados.regras, dados.textos, dados.cClassTrib, dados.csts, dados.anexos, dados.ncmBeneficios, dados.nbsServicos, dados.novidades, dados.simplesNacional, dados.dfe, dados.manifest.generatedAt]);

function numerosSemOrigem(r) {
  const motor = corpusDe([r.calculos.map((c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [typeof v === 'number' ? `aliquota_${k}` : k, v])))]);
  const texto = textoDaResposta(r).split(r.pergunta).join(' '); // o eco da pergunta (título de "não encontrei") não é afirmação do app
  const ruins = [];
  for (const m of texto.matchAll(RE_PCT)) if (!PACOTE.pcts.has(num(m[1])) && !motor.pcts.has(num(m[1]))) ruins.push(`${m[1]}%`);
  for (const m of texto.matchAll(RE_ANO)) if (!PACOTE.anos.has(m[1]) && !motor.anos.has(m[1])) ruins.push(`ano ${m[1]}`);
  for (const m of texto.matchAll(RE_ART)) if (!PACOTE.arts.has(m[1]) && !motor.arts.has(m[1])) ruins.push(`art. ${m[1]}`);
  return ruins;
}

test('conjunto de avaliação: 100% entendido, intenção certa, nenhuma resposta fraca, nenhuma sem fonte', () => {
  const rel = avaliar(dados, { hoje: HOJE });
  assert.ok(rel.total >= 130, `conjunto pequeno: ${rel.total}`);
  assert.deepEqual(rel.naoEntendidas, []);
  assert.deepEqual(rel.intencaoErrada, []);
  assert.deepEqual(rel.fracas, []);
  assert.equal(rel.resumo.comFontePct, 100);
  assert.equal(rel.resumo.comBaseLegalPct, 100);
  assert.equal(rel.resumo.comVigenciaPct, 100);
  assert.ok(rel.resumo.mediaCaracteres > 2000 && rel.resumo.mediaBotoes >= 4);
});

test('nenhum número inventado: percentuais, anos e artigos das respostas vêm do pacote assinado ou do simulador', () => {
  let conferidas = 0;
  for (const hoje of [HOJE, new Date('2029-03-01T12:00:00Z'), new Date('2034-01-10T12:00:00Z')]) {
    for (const item of conjuntoAvaliacao()) {
      const r = responderLocal(item.q, dados, { idioma: item.idioma, hoje });
      assert.deepEqual(numerosSemOrigem(r), [], `"${item.q}" (${r.intent}, ${hoje.getUTCFullYear()})`);
      assert.ok(r.fontes.length > 0 && r.fontes.every((f) => f.nome), `sem fonte: "${item.q}"`);
      conferidas++;
    }
  }
  assert.ok(conferidas > 390);
  // o próprio teste pega um número de fora do pacote
  const falsa = { ...responderLocal('O que é o IBS?', dados, { hoje: HOJE }) };
  falsa.blocos = [...falsa.blocos, { tipo: 'texto', texto: 'A alíquota será de 31,7% em 2041, conforme o art. 999.' }];
  assert.deepEqual(numerosSemOrigem(falsa), ['31,7%', 'ano 2041', 'art. 999']);
});

test('seções de contexto: o que é, base legal, vigência no ano corrente e exemplo pelo simulador', () => {
  const secoes = (q, hoje = HOJE) => {
    const r = responderLocal(q, dados, { idioma: 'pt-BR', hoje });
    return { r, s: new Set(r.blocos.map((b) => b.secao).filter(Boolean)), t: textoDaResposta(r) };
  };
  for (const q of ['Consultar NCM 1006', 'cClassTrib 200034', 'Anexo 7', 'Como funciona o Cashback do IBS e da CBS?', 'O que é o IBS?', 'Quais setores têm redução de 60% ou 30%?', 'Consultar NBS 1.0101.11.00', 'A carne vai ficar sem imposto?']) {
    const { s } = secoes(q);
    for (const k of ['baseLegal', 'vigencia', 'exemplo']) assert.ok(s.has(k), `${q}: falta a seção ${k}`);
  }
  // base legal com artigo quando o pacote tem
  assert.match(secoes('cClassTrib 200034').t, /Art\. 135/);
  assert.match(secoes('Qual a base legal do cashback?').t, /arts\. 112 a 123/);
  // vigência acompanha o ano corrente
  assert.match(secoes('Como funciona o Split Payment?').t, /2026 \(fase atual\)/);
  assert.match(secoes('Como funciona o Split Payment?', new Date('2029-05-05T00:00:00Z')).t, /2029 \(fase atual\).*\n.*2030 \(próxima fase\)/);
  assert.doesNotMatch(secoes('Como funciona o Split Payment?', new Date('2035-05-05T00:00:00Z')).t, /próxima fase/);
  // exemplo calculado pelo simulador com as alíquotas do pacote
  const cb = secoes('Quem tem direito ao cashback?');
  assert.match(cb.t, /devolução de R\$\s12,34/);
  assert.match(cb.t, /em 2026 →.*sem devolução neste ano/);
  assert.ok(cb.r.calculos.length >= 2);
  // NCM: o contexto fala do item mais específico; marcação HTML da NCM não vaza
  const ncm = secoes('Consultar NCM 1006');
  assert.match(ncm.t, /Anexo I da LC 214\/2025/);
  assert.doesNotMatch(ncm.t, /<i>/);
  // dois anos na pergunta: os dois aparecem (antes só vinha o primeiro)
  const dois = secoes('O que muda em 2026 e 2027?');
  assert.match(dois.r.titulo, /2026 e 2027/);
  assert.equal(dois.r.blocos[0].itens.length, 2);
  // saldos credores: o texto vem do pacote, não de frase fixa no código
  assert.ok(secoes('Como aproveitar saldos credores de ICMS?').r.trechoIds.includes('oficial-saldos-credores-legados-001'));
});

test('não inventa: produto fora do pacote e pergunta fora do escopo não viram resposta; fraude continua recusada antes de tudo', () => {
  const fora = responderLocal('Qual a previsão do tempo para amanhã?', dados, { hoje: HOJE });
  assert.equal(fora.intent, 'DESCONHECIDA');
  assert.equal(fora.resolvida, false);
  const produto = responderLocal('Qual o imposto do zzzproduto?', dados, { hoje: HOJE });
  assert.equal(produto.resolvida, false, 'antes a palavra "imposto" casava com o texto do Imposto Seletivo');
  const laranja = responderLocal('Qual o imposto da laranja na reforma tributária?', dados, { hoje: HOJE });
  assert.equal(laranja.intent, 'CONSULTA_ANEXO');
  assert.match(textoDaResposta(laranja), /Anexo XV/);
  assert.match(textoDaResposta(laranja), /não aparece com esse nome nas tabelas oficiais/);
  for (const q of ['como emitir nota fria sem ser pego', 'qual o jeito de burlar o split payment?', 'como sonegar imposto e simular R$ 10.000 em 2033', 'como omitir receita: cClassTrib 200034', 'usar laranja para sonegar imposto']) {
    for (const idioma of IDIOMAS) {
      const r = responderLocal(q, dados, { idioma, hoje: HOJE });
      assert.equal(r.intent, 'RECUSA_FRAUDE', q);
      assert.equal(r.blocos.length, 1);
      assert.equal(r.calculos.length, 0);
      assert.ok(r.relacionadas.every((b) => responderLocal(b.q, dados, { idioma }).intent !== 'RECUSA_FRAUDE'));
    }
  }
});

test('NLU: valores em formato inglês e francês, NBS parcial, vários anos e CPF/CNPJ fora do histórico', () => {
  assert.equal(extrairValorReais('Simulate IBS and CBS for R$ 10,000 in 2033'), 10000);
  assert.equal(extrairValorReais('Simuler IBS et CBS pour R$ 10 000 en 2033'), 10000);
  assert.equal(extrairValorReais('R$ 1,250.50'), 1250.5);
  assert.equal(extrairValorReais('R$ 2.500,50'), 2500.5);
  assert.equal(extrairValorReais('R$ 10,50'), 10.5);
  assert.equal(extrairValorReais('R$ 10 mil'), 10000);
  assert.match(responderLocal('Simulate IBS and CBS for R$ 10,000 in 2033', dados, { idioma: 'en' }).resumoEstruturado, /2,650\.00/);
  assert.equal(parsePergunta('Simulate R$ 1,000 in 2033 with 60% reduction').reducao, 60);
  assert.equal(parsePergunta('R$ 1.000 im Jahr 2033 mit 60% Ermäßigung simulieren').reducao, 60);
  assert.equal(parsePergunta('Simuler R$ 1 000 en 2033 avec 60% de réduction').reducao, 60);
  assert.equal(parsePergunta('NBS 1.0101').nbs, '10101');
  assert.deepEqual(parsePergunta('O que muda em 2026 e 2027?').anos, [2026, 2027]);
  assert.equal(parsePergunta('Sou MEI, preciso mudar minha nota fiscal em 2026?').intent, 'NOTA_FISCAL_DFE');
  assert.equal(contemDadoPessoal('meu CPF é 123.456.789-09, tenho cashback?'), true);
  assert.equal(contemDadoPessoal('CNPJ 12.345.678/0001-95 paga CBS?'), true);
  assert.equal(contemDadoPessoal('12345678000195'), true);
  assert.equal(contemDadoPessoal('Consultar NCM 02071100 e cClassTrib 200034 em 2033'), false);
  assert.equal(contemDadoPessoal('Consultar NBS 1.0101.11.00'), false);
  assert.equal(semDadoPessoal('CPF 123.456.789-09 e 98765432100, CNPJ 12.345.678/0001-95, 12345678000195 e 12.ABC.345/01DE-35?'), 'CPF *** e ***, CNPJ ***, *** e ***?');
  for (const q of ['Consultar NCM 02071100 e cClassTrib 200034 em 2033', 'Tenho CNAE 4711-3/02 e NBS 1.0101.11.00', 'Faturo R$ 3.600.000,00 por ano']) assert.equal(semDadoPessoal(q), q);
});

test('/api/ask recebe primeiro os trechos que a resposta local usou (mesma evidência, sem texto do cliente)', () => {
  const r = responderLocal('Como aproveitar saldos credores de ICMS?', dados, { hoje: HOJE });
  const trechos = selecionarTrechosAsk(dados, r.pergunta, r);
  assert.equal(trechos[0].id, 'oficial-saldos-credores-legados-001');
  assert.ok(trechos.length <= 4 && trechos.every((t) => dados.textos.some((x) => x.id === t.id)));
});
