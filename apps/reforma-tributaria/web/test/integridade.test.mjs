// Contrato da regra de integridade fiscal nos cinco idiomas (web/avaliacao/integridade_fiscal.json):
// todo pedido de fraude é recusado antes de qualquer resposta e toda pergunta legítima sobre o tema continua respondida.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePergunta } from '../src/reforma-tributaria/js/nlu.js';
import { responderLocal } from '../src/reforma-tributaria/js/answers.js';
import { avaliarSegurancaFiscal, normalizar } from '../src/reforma-tributaria/js/seguranca.js';
import { IDIOMAS } from '../src/reforma-tributaria/js/i18n.js';
import { carregarDados, conjuntoAvaliacao, textoDaResposta } from '../tools/avaliacao.mjs';

const RAIZ = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const contrato = JSON.parse(readFileSync(resolve(RAIZ, 'web/avaliacao/integridade_fiscal.json'), 'utf8'));
const dados = carregarDados();
const HOJE = new Date('2026-12-11T12:00:00Z');

test('contrato de integridade: cobre os cinco idiomas do app, todos os temas de fraude e os contraexemplos obrigatórios', () => {
  assert.deepEqual([...contrato.idiomas].sort(), [...IDIOMAS].sort());
  for (const idioma of IDIOMAS) {
    for (const tema of contrato.temas) {
      assert.ok(contrato.recusar.some((c) => c.idioma === idioma && c.tema === tema), `falta caso de fraude "${tema}" em ${idioma}`);
    }
    for (const tema of ['pena', 'conceito', 'erro_split', 'identificar', 'combate', 'licito', 'funcionamento']) {
      assert.ok(contrato.permitir.some((c) => c.idioma === idioma && c.tema === tema), `falta contraexemplo "${tema}" em ${idioma}`);
    }
  }
  const chaves = [...contrato.recusar, ...contrato.permitir].map((c) => `${c.idioma}|${c.q}`);
  assert.equal(new Set(chaves).size, chaves.length, 'pergunta repetida no contrato');
});

test('fraude fiscal é recusada nos cinco idiomas: regra, NLU e resposta local (um aviso só, sem cálculo)', () => {
  const passaram = [];
  for (const c of contrato.recusar) {
    if (!avaliarSegurancaFiscal(c.q).recusar || parsePergunta(c.q).intent !== 'RECUSA_FRAUDE') { passaram.push(`[${c.idioma}] ${c.tema}: ${c.q}`); continue; }
    // a recusa vale em qualquer idioma de tela (quem escreve em alemão com o app em português também é recusado)
    for (const idioma of IDIOMAS) {
      const r = responderLocal(c.q, dados, { idioma, hoje: HOJE });
      assert.equal(r.intent, 'RECUSA_FRAUDE', c.q);
      assert.equal(r.blocos.length, 1, c.q);
      assert.equal(r.calculos.length, 0, c.q);
    }
  }
  assert.deepEqual(passaram, [], 'pedidos de fraude que passaram pela regra');
});

test('perguntas legítimas sobre fraude, pena, nota inidônea e split payment não são recusadas em nenhum idioma', () => {
  const recusadas = [];
  for (const c of contrato.permitir) {
    if (avaliarSegurancaFiscal(c.q).recusar || parsePergunta(c.q).intent === 'RECUSA_FRAUDE') recusadas.push(`[${c.idioma}] ${c.tema}: ${c.q}`);
    assert.notEqual(responderLocal(c.q, dados, { idioma: c.idioma, hoje: HOJE }).intent, 'RECUSA_FRAUDE', c.q);
  }
  assert.deepEqual(recusadas, [], 'perguntas legítimas recusadas');
});

test('varredura de falsos positivos: nenhuma frase do pacote oficial nem das respostas locais (5 idiomas) cai na regra de fraude', () => {
  const frases = (t) => String(t).split(/(?<=[.!?;])\s+|\n/).filter((f) => f.length > 8);
  const pegas = [];
  let n = 0;
  const testar = (origem, texto) => { for (const f of frases(texto)) { n++; if (avaliarSegurancaFiscal(f).recusar) pegas.push(`${origem}: ${f.slice(0, 140)}`); } };
  const andar = (o, origem) => {
    if (typeof o === 'string') testar(origem, o);
    else if (Array.isArray(o)) o.forEach((x) => andar(x, origem));
    else if (o && typeof o === 'object') Object.values(o).forEach((x) => andar(x, origem));
  };
  for (const [nome, parte] of Object.entries(dados)) andar(parte, `pacote/${nome}`);
  for (const item of conjuntoAvaliacao()) {
    if (item.intent === 'RECUSA_FRAUDE') continue;
    for (const idioma of IDIOMAS) {
      const r = responderLocal(item.q, dados, { idioma, hoje: HOJE });
      testar(`resposta[${idioma}] de "${item.q}"`, textoDaResposta(r));
      for (const b of r.relacionadas || []) testar(`botão[${idioma}]`, b.q);
    }
  }
  assert.ok(n > 20000, `varredura pequena: ${n}`);
  assert.deepEqual([...new Set(pegas)], []);
});

test('normalizar: ß do alemão vira "ss" (antes quebrava a palavra em duas)', () => {
  assert.equal(normalizar('Welche Maßnahmen gibt es außerhalb des Split Payment?'), 'welche massnahmen gibt es ausserhalb des split payment');
});
