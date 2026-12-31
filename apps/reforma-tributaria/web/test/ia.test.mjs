// Pergunta à IA com o servidor dormindo: avisa, espera ligar e tenta uma única vez mais; nas outras falhas não insiste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { htmlRespostaIa, perguntarIa, renderTextoIa } from '../src/reforma-tributaria/js/ia.js';
import { IDIOMAS, catalogo, definirIdioma } from '../src/reforma-tributaria/js/i18n.js';

const BOA = { ok: true, answer: 'Em 2026...' };
const CAIU = { ok: false, error: 'upstream_failed' };

async function rodar({ asks, saude = [], demoraMs = 0, op = {} }) {
  let t = 0; let avisos = 0; let nAsk = 0; let nSaude = 0;
  const buscar = async (url, init) => {
    if (url.endsWith('/api/ask')) { t += demoraMs; const d = asks[Math.min(nAsk++, asks.length - 1)]; return new Response(JSON.stringify(d), { status: d.ok ? 200 : 502 }); }
    assert.equal(url, '/reforma-tributaria/api/health?ia=1');
    assert.equal(init, undefined, 'a espera não leva nada da pessoa');
    return new Response(JSON.stringify({ ia: saude[Math.min(nSaude++, saude.length - 1)] }));
  };
  const r = await perguntarIa({ q: 'x' }, { fetch: buscar, now: () => t, dormir: async (ms) => { t += ms; }, aoEsperar: () => { avisos += 1; }, ...op });
  return { ok: r.ok, avisos, nAsk, nSaude, t };
}

test('IA pronta responde na primeira, sem consultar a saúde', async () => {
  assert.deepEqual(await rodar({ asks: [BOA] }), { ok: true, avisos: 0, nAsk: 1, nSaude: 0, t: 0 });
});

test('dormindo: avisa uma vez, espera e pergunta de novo uma única vez', async () => {
  assert.deepEqual(await rodar({ asks: [CAIU, BOA], saude: ['ligando', 'ligando', 'pronta'] }), { ok: true, avisos: 1, nAsk: 2, nSaude: 3, t: 16_000 });
  assert.equal((await rodar({ asks: [CAIU], saude: ['ligando', 'pronta'] })).nAsk, 2, 'falhou de novo: não insiste');
});

test('CPF e CNPJ não saem do aparelho: nem na pergunta, nem na anterior', async () => {
  let corpo = '';
  const buscar = async (url, init) => { corpo = init.body; return new Response(JSON.stringify(BOA)); };
  await perguntarIa({ q: 'O CPF 123.456.789-09 tem cashback?', idioma: 'pt-BR', anterior: { q: 'e o CNPJ 12.345.678/0001-95?', trechoIds: ['a'] } }, { fetch: buscar });
  assert.deepEqual(JSON.parse(corpo), { q: 'O CPF *** tem cashback?', idioma: 'pt-BR', anterior: { q: 'e o CNPJ ***?', trechoIds: ['a'] } });
  await perguntarIa({ q: 'x' }, { fetch: buscar });
  assert.deepEqual(JSON.parse(corpo), { q: 'x' });
});

test('acordou durante a primeira tentativa (falha lenta): repete sem aviso; falha rápida não repete', async () => {
  assert.deepEqual(await rodar({ asks: [CAIU, BOA], saude: ['pronta'], demoraMs: 45_000 }), { ok: true, avisos: 0, nAsk: 2, nSaude: 1, t: 90_000 });
  assert.equal((await rodar({ asks: [CAIU, BOA], saude: ['pronta'], demoraMs: 500 })).nAsk, 1);
});

test('recusa, limite e IA desligada não esperam; quem nunca liga desiste em 3 minutos; pergunta trocada interrompe', async () => {
  for (const error of ['rejected', 'budget', 'rate_limited', 'seguranca_fiscal']) assert.deepEqual(await rodar({ asks: [{ ok: false, error }] }), { ok: false, avisos: 0, nAsk: 1, nSaude: 0, t: 0 });
  for (const ia of ['desligada', undefined]) assert.equal((await rodar({ asks: [CAIU], saude: [ia] })).nSaude, 1);
  const nunca = await rodar({ asks: [CAIU], saude: ['ligando'] });
  assert.ok(!nunca.ok && nunca.nAsk === 1 && nunca.t <= 180_000 && nunca.nSaude <= 24);
  assert.equal((await rodar({ asks: [CAIU], saude: ['ligando'], op: { continuar: () => false } })).nSaude, 0);
});

test('aviso de espera existe nos cinco idiomas, um texto por idioma', () => {
  const ids = IDIOMAS.map((x) => (typeof x === 'string' ? x : x.id ?? x.codigo));
  const textos = ids.map((id) => { definirIdioma(id); return catalogo().iaAcordando; });
  definirIdioma('pt-BR');
  assert.equal(textos.length, 5);
  assert.ok(textos.every((x) => typeof x === 'string' && x.length > 40));
  assert.equal(new Set(textos).size, 5);
});

test('texto da IA: escapa HTML, monta listas e só vira botão a citação conhecida', () => {
  const mapa = new Map([['calculo-simulador-oficial', { titulo: 'Conta' }]]);
  const h = renderTextoIa('**CBS** <b>x</b> [calculo-simulador-oficial] [inventado]\n- um\n- dois\n1. a', mapa);
  assert.ok(h.startsWith('<p><strong>CBS</strong> &lt;b&gt;x&lt;/b&gt; <button'));
  assert.ok(h.includes('data-trecho-id="calculo-simulador-oficial"') && h.includes('[inventado]') && !h.includes('data-trecho-id="inventado"'));
  assert.ok(h.endsWith('<ul><li>um</li><li>dois</li></ul><ol><li>a</li></ol>'));
  assert.ok(htmlRespostaIa({ answer: 'x', model: '<m>' }, { rotModo: 'Simples', aviso: 'a' }).includes('&lt;m&gt; · Simples'));
});

test('assistente e simulador desenham a resposta pela mesma função, que existe fora das duas telas', async () => {
  // o simulador chamava uma função declarada dentro da tela do assistente: toda resposta boa virava "indisponível"
  const app = await readFile(new URL('../src/reforma-tributaria/js/app.js', import.meta.url), 'utf8');
  assert.equal(app.match(/htmlRespostaIa\(d,/g).length, 2);
  assert.equal(app.match(/ligarCitacoes\(area,/g).length, 2);
  assert.ok(!app.includes('renderTextoIa'));
});
