// Botões "Você também pode perguntar": todo botão gerado, em todo idioma, tem de levar a uma resposta entendida
// e da intenção que o botão promete. O teste segue os botões das respostas dos botões até não aparecer pergunta nova.
import test from 'node:test';
import assert from 'node:assert/strict';
import { responderLocal } from '../src/reforma-tributaria/js/answers.js';
import { IDIOMAS, catalogo } from '../src/reforma-tributaria/js/i18n.js';
import { MAX_RELACIONADAS, gerarRelacionadas, temasDaNovidade } from '../src/reforma-tributaria/js/relacionadas.js';
import { carregarDados, conjuntoAvaliacao } from '../tools/avaliacao.mjs';

const dados = carregarDados();
const DATAS = ['2026-12-11T12:00:00Z', '2027-06-01T12:00:00Z', '2033-06-01T12:00:00Z'].map((d) => new Date(d));
const SEM_BOTAO_OBRIGATORIO = new Set(['RECUSA_FRAUDE']);

function percorrer(idioma, hoje) {
  const fila = conjuntoAvaliacao().map((x) => ({ q: x.q, de: '(conjunto de avaliação)', espera: null }));
  const vistos = new Set(fila.map((x) => x.q));
  const falhas = [];
  let botoes = 0;
  while (fila.length) {
    const item = fila.shift();
    const r = responderLocal(item.q, dados, { idioma, hoje });
    if (item.de !== '(conjunto de avaliação)') {
      botoes++;
      if (!r.resolvida || r.intent === 'DESCONHECIDA' || r.intent === 'RECUSA_FRAUDE') falhas.push(`[${idioma}] botão "${item.q}" (em ${item.de}) caiu em ${r.intent}`);
      else if (item.espera && r.intent !== item.espera) falhas.push(`[${idioma}] botão "${item.q}" (em ${item.de}) esperava ${item.espera} e deu ${r.intent}`);
    }
    if (r.resolvida && !SEM_BOTAO_OBRIGATORIO.has(r.intent) && r.relacionadas.length < 3) falhas.push(`[${idioma}] "${item.q}" (${r.intent}) tem só ${r.relacionadas.length} botão(ões)`);
    assert.ok(r.relacionadas.length <= MAX_RELACIONADAS);
    for (const b of r.relacionadas) {
      assert.ok(b.q.length <= 300 && b.rotulo && b.id, `botão malformado em "${item.q}"`);
      assert.notEqual(b.q.trim().toLowerCase(), item.q.trim().toLowerCase(), 'o botão não repete a própria pergunta');
      if (!vistos.has(b.q)) { vistos.add(b.q); fila.push({ q: b.q, de: `"${item.q}"`, espera: b.espera }); }
    }
    assert.ok(vistos.size < 20000, 'a geração de botões não pode crescer sem limite');
  }
  return { falhas, botoes };
}

for (const idioma of IDIOMAS) {
  test(`botões relacionados (${idioma}): todos levam a uma resposta entendida, em 2026, 2027 e 2033`, () => {
    let total = 0;
    for (const hoje of DATAS) {
      const { falhas, botoes } = percorrer(idioma, hoje);
      assert.deepEqual(falhas, []);
      total += botoes;
    }
    assert.ok(total > 150, `poucos botões percorridos (${total})`);
  });
}

test('botões por regra: NCM leva a cClassTrib, CST, anexo e simulação; cronograma leva ao ano seguinte e ao split payment', () => {
  const hoje = DATAS[0];
  const ids = (q) => responderLocal(q, dados, { idioma: 'pt-BR', hoje }).relacionadas.map((b) => b.id);
  const ncm = ids('Consultar NCM 0201');
  assert.ok(ncm.some((i) => i.startsWith('cclasstrib-')) && ncm.some((i) => i.startsWith('cst-')) && ncm.includes('anexo-I') && ncm.some((i) => i.startsWith('sim-')), ncm.join());
  assert.ok(!ncm.includes('cashback'), 'alíquota zero não tem o que devolver: sem botão de cashback');
  assert.ok(ids('Consultar NCM 9999').includes('cashback'));
  assert.ok(ids('Consultar NCM 2203').includes('is'), 'item do Imposto Seletivo aponta para o IS');
  const cron = ids('O que muda em 2027?');
  assert.ok(cron.includes('ano-2028') && cron.includes('split'), cron.join());
  assert.ok(!ids('O que muda em 2033?').some((i) => i === 'ano-2034'));
  const sim = ids('Simular IBS e CBS de R$ 10.000 em 2032');
  assert.ok(sim.includes('sim-valor-10000-2033') && sim.includes('ano-2032'), sim.join());
  // idiomas: o rótulo muda, a regra não
  for (const idioma of IDIOMAS) {
    const r = responderLocal('cClassTrib 200034', dados, { idioma, hoje });
    assert.deepEqual(r.relacionadas.map((b) => b.id), responderLocal('cClassTrib 200034', dados, { idioma: 'pt-BR', hoje }).relacionadas.map((b) => b.id));
    assert.ok(r.relacionadas.some((b) => b.rotulo === catalogo(idioma).rel.dfe));
  }
});

test('novidades: tema de cada matéria vira botão; pergunta sem resposta oferece as sugestões da tela', () => {
  assert.deepEqual(temasDaNovidade({ resumo: 'Institui devolução geral progressiva da CBS e do IBS segundo a renda domiciliar per capita.' }), ['cashback']);
  assert.deepEqual(temasDaNovidade({ resumo: 'Dispõe sobre a pesca artesanal.' }), []);
  const semResposta = responderLocal('Qual a previsão do tempo para amanhã?', dados, { idioma: 'en' });
  assert.equal(semResposta.resolvida, false);
  assert.deepEqual(semResposta.relacionadas.map((b) => b.q), catalogo('en').sugestoes.slice(0, MAX_RELACIONADAS));
  const r = gerarRelacionadas({ intent: 'NOVIDADES', entidades: { temas: ['cashback', 'cg'] } }, dados, { idioma: 'pt-BR' });
  assert.deepEqual(r.slice(0, 2).map((b) => b.id), ['cashback', 'cg']);
});
