// Intenções SÓ DO CLIENTE Q2 (CINETICA, ELETROQUIMICA, COLIGATIVAS): o golden próprio (contracts/nlu_calc_golden_cases.json)
// roda o parse E a resposta (fixture e pacote real), conferindo intenção, entidades, fonte/licença por bloco, TeX e números
// só do pacote/cálculo. Também exercita os métodos resposta* (tela Calculadoras) e as guardas de roteamento.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DADOS, DADOS_REAIS, RAIZ, lojaNova } from './support.mjs';
import { AnswerBuilder } from '../src/quimica/js/answers.js';
import { Dicionario } from '../src/quimica/js/dicionario.js';
import { parse, INTENTS_CALC } from '../src/quimica/js/nlu.js';
import { definirIdioma } from '../src/quimica/js/i18n/index.js';
import { validarTexDaResposta } from './tex.mjs';

const golden = JSON.parse(readFileSync(resolve(RAIZ, 'contracts/nlu_calc_golden_cases.json'), 'utf8'));
const IDIOMAS = ['pt-BR', 'en', 'es', 'de', 'fr'];

function validar(r, q) {
  assert.equal(r.origem, 'LOCAL', q);
  assert.ok(!/NaN|undefined|\[object|null\b/.test(r.directAnswer ?? ''), `${q}: lixo no texto: ${(r.directAnswer ?? '').slice(0, 160)}`);
  for (const b of r.blocos ?? []) {
    const fs = Array.isArray(b.fonte) ? b.fonte : [b.fonte];
    assert.ok(fs.length && fs.every((f) => f && f.nome), `${q}: bloco ${b.tipo} sem fonte`);
  }
  validarTexDaResposta(r, q);
}

async function temCid(store, cid) {
  if (cid == null) return false;
  try { return !!(await store.composto(cid)); } catch { return false; }
}

test('contrato Q2: estrutura do golden próprio (intenções do cliente, ≥5 casos pt-BR por intenção, ≥1 nos demais idiomas)', () => {
  assert.deepEqual(INTENTS_CALC, ['CINETICA', 'ELETROQUIMICA', 'COLIGATIVAS']);
  const conhecidas = new Set([...INTENTS_CALC, 'CONCEITO']);
  for (const c of golden.casos) {
    assert.ok(conhecidas.has(c.intent), `intenção desconhecida: ${c.intent}`);
    assert.ok(IDIOMAS.includes(c.idioma), `idioma: ${c.idioma}`);
    assert.ok(c.q && c.q.trim(), 'pergunta vazia');
  }
  for (const intent of INTENTS_CALC) {
    const pt = golden.casos.filter((c) => c.idioma === 'pt-BR' && c.intent === intent);
    assert.ok(pt.length >= 5, `${intent}: ${pt.length} casos pt-BR (≥5)`);
    for (const idioma of IDIOMAS.slice(1)) {
      assert.ok(golden.casos.some((c) => c.idioma === idioma && c.intent === intent), `${intent} sem caso ${idioma}`);
    }
  }
});

for (const [rotulo, dir] of [['fixture', DADOS], ['pacote real', DADOS_REAIS]]) {
  test(`golden Q2 (${rotulo}): parse + resposta de cada caso, com fonte e números do pacote/cálculo`, { skip: !dir }, async () => {
    const porIdioma = new Map();
    for (const idioma of IDIOMAS) {
      definirIdioma(idioma);
      const store = await lojaNova(dir);
      porIdioma.set(idioma, { store, dic: new Dicionario(store, idioma), ab: new AnswerBuilder({ store, dic: new Dicionario(store, idioma) }) });
    }
    let avaliados = 0;
    const falhas = [];
    for (const c of golden.casos) {
      const { store, dic, ab } = porIdioma.get(c.idioma);
      definirIdioma(c.idioma);
      const p = parse(c.q, dic);
      if (p.intent !== c.intent) { falhas.push(`${c.idioma} "${c.q}": intenção ${p.intent} ≠ ${c.intent}`); continue; }
      if (c.elemento && !p.elementos.includes(c.elemento)) falhas.push(`${c.idioma} "${c.q}": elemento ${c.elemento} não reconhecido`);
      if (c.composto != null && (await temCid(store, c.composto)) && p.composto !== c.composto) {
        falhas.push(`${c.idioma} "${c.q}": composto ${p.composto} ≠ ${c.composto}`);
      }
      const r = await ab.construir(p);
      try { validar(r, c.q); } catch (e) { falhas.push(`${c.idioma} "${c.q}": ${e.message}`); continue; }
      if (c.resolvida) {
        if (!r.resolvida) falhas.push(`${c.idioma} "${c.q}": esperava resolvida, veio não resolvida (${(r.directAnswer ?? '').slice(0, 80)})`);
        else if (!(r.directAnswer ?? '').trim()) falhas.push(`${c.idioma} "${c.q}": directAnswer vazia`);
      }
      avaliados++;
    }
    assert.deepEqual(falhas, [], falhas.join('\n'));
    assert.ok(avaliados >= golden.casos.length * 0.9, `avaliados ${avaliados}/${golden.casos.length}`);
    definirIdioma('pt-BR');
  });
}

test('guardas de roteamento: definição continua CONCEITO; propriedade física não vira coligativas; balancear/concentração intactos', async () => {
  definirIdioma('pt-BR');
  const store = await lojaNova(DADOS);
  const dic = new Dicionario(store, 'pt-BR');
  const casos = [
    ['o que é meia-vida?', 'CONCEITO'], ['o que é energia de ativação?', 'CONCEITO'], ['como funciona uma pilha?', 'CONCEITO'],
    ['o que são propriedades coligativas?', 'CONCEITO'], ['o que é eletrólise?', 'CONCEITO'],
    ['ponto de ebulição da água', 'PROPRIEDADE'], ['ponto de fusão do ferro', 'PROPRIEDADE'],
    ['balancear N2 + H2 -> NH3', 'BALANCEAR'], ['massa molar do H2SO4', 'MASSA_MOLAR']
  ];
  for (const [q, intent] of casos) assert.equal(parse(q, dic).intent, intent, q);
});

test('tela Calculadoras: respostaCinetica/respostaEletroquimica/respostaColigativas com campos explícitos (fonte, passos, resultado)', async () => {
  definirIdioma('pt-BR');
  const store = await lojaNova(DADOS);
  const ab = new AnswerBuilder({ store, dic: new Dicionario(store, 'pt-BR') });
  const mv = ab.respostaCinetica({ modo: 'meia-vida', ordem: 1, k: 0.05 });
  validar(mv, 'meia-vida'); assert.ok(mv.resolvida); assert.match(mv.directAnswer, /13,86/);
  const arr = ab.respostaCinetica({ modo: 'arrhenius', A: 1e13, Ea: 75000, T: 298.15 });
  validar(arr, 'arrhenius'); assert.ok(arr.resolvida);
  const dp = ab.respostaCinetica({ modo: 'dois-pontos', k1: 1e-3, T1: 300, k2: 2e-3, T2: 310 });
  validar(dp, 'dois pontos'); assert.ok(dp.resolvida); assert.match(dp.directAnswer, /53,6/);
  const cel = ab.respostaEletroquimica({ modo: 'celula', a: 'Zn', b: 'Cu' });
  validar(cel, 'célula'); assert.ok(cel.resolvida); assert.match(cel.directAnswer, /1,099/);
  const ner = ab.respostaEletroquimica({ modo: 'nernst', E0: 1.10, n: 2, Q: 0.1, T: 298.15 });
  validar(ner, 'nernst'); assert.ok(ner.resolvida);
  const far = ab.respostaEletroquimica({ modo: 'faraday', M: 63.546, n: 2, I: 2, t: 1800 });
  validar(far, 'faraday'); assert.ok(far.resolvida); assert.match(far.directAnswer, /1,185/);
  const tb = ab.respostaColigativas({ efeito: 'tb', m: 0.5, i: 2 });
  validar(tb, 'ΔTb'); assert.ok(tb.resolvida); assert.match(tb.directAnswer, /0,512/);
  const tf = ab.respostaColigativas({ efeito: 'tf', m: 0.5, i: 3 });
  validar(tf, 'ΔTf'); assert.ok(tf.resolvida); assert.match(tf.directAnswer, /2,79/);
  const pi = ab.respostaColigativas({ efeito: 'pi', M: 0.1, T: 298.15, i: 1 });
  validar(pi, 'π'); assert.ok(pi.resolvida);
});

test('faltas e erros: sem dados a resposta NÃO inventa número (resolvida false, pede o dado, abre a calculadora)', async () => {
  definirIdioma('pt-BR');
  const store = await lojaNova(DADOS);
  const ab = new AnswerBuilder({ store, dic: new Dicionario(store, 'pt-BR') });
  const semModo = ab.respostaCinetica({ modo: null });
  assert.equal(semModo.resolvida, false); validar(semModo, 'cinética sem dados');
  const semN = ab.respostaEletroquimica({ modo: 'faraday', M: 63.546, I: 2, t: 1800 });
  assert.equal(semN.resolvida, false); validar(semN, 'faraday sem n');
  const semM = ab.respostaColigativas({ efeito: 'tb', i: 1 });
  assert.equal(semM.resolvida, false); validar(semM, 'coligativas sem molalidade');
  const ordemInvalida = ab.respostaCinetica({ modo: 'meia-vida', ordem: 3, k: 0.05 });
  assert.equal(ordemInvalida.resolvida, false); validar(ordemInvalida, 'ordem inválida');
  for (const r of [semModo, semN, semM]) assert.ok(r.acoes?.some((a) => /calculadoras/.test(a.rota ?? '')), 'ação para a calculadora');
});

test('i18n: a resposta das calculadoras Q2 sai no idioma ativo (es/de/fr), com fonte e sem lixo', async () => {
  const store = await lojaNova(DADOS);
  for (const idioma of ['es', 'de', 'fr']) {
    definirIdioma(idioma);
    const ab = new AnswerBuilder({ store, dic: new Dicionario(store, idioma) });
    const r = ab.respostaColigativas({ efeito: 'tb', m: 0.5, i: 2 });
    validar(r, `coligativas ${idioma}`);
    assert.ok(r.resolvida);
    const c = ab.respostaCinetica({ modo: 'meia-vida', ordem: 1, k: 0.05 });
    validar(c, `cinética ${idioma}`);
  }
  definirIdioma('pt-BR');
});
