// IA dormindo: o pedido avisa cedo, espera ela ligar e é repetido UMA vez; falha de verdade, cota e resposta reprovada não esperam.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPOS, pedirComEspera } from '../src/quimica/js/espera-ia.js';

/** Relógio de mentira: `passar` avança o tempo e executa na ordem certa o que estava agendado. */
function relogio() {
  let t = 0; const fila = [];
  const agendar = (ok, ms) => { const p = { em: t + ms, ok }; fila.push(p); return () => { if (fila.includes(p)) fila.splice(fila.indexOf(p), 1); }; };
  const dormir = (ms) => new Promise((ok) => agendar(ok, ms));
  const passar = async (ms) => {
    const fim = t + ms;
    for (;;) {
      await new Promise((r) => setImmediate(r));
      fila.sort((a, b) => a.em - b.em);
      if (!fila.length || fila[0].em > fim) break;
      const p = fila.shift(); t = p.em; p.ok();
    }
    t = fim; await new Promise((r) => setImmediate(r));
  };
  return { agendar, dormir, passar, now: () => t };
}

/** @param respostas lista de [quanto demora, resultado]; @param estados o que o health diz, por instante: [até quando, valor] */
function cenario(respostas, estados, extra = {}) {
  const r = relogio(); const eventos = []; let n = 0;
  const pedir = async () => { const [ms, res] = respostas[n++] ?? assert.fail('pediu vezes demais'); eventos.push(`pedido@${r.now() / 1000}`); await r.dormir(ms); return res; };
  const fetchFn = async (url, init) => {
    assert.equal(url, '/x/api/health?ia=1'); assert.equal(init.body, undefined); assert.equal(init.method, undefined);
    const v = estados.find(([ate]) => r.now() < ate)[1];
    if (v === 'queda') throw new TypeError('rede');
    if (typeof v === 'number') return new Response('', { status: v });
    return new Response(JSON.stringify(v === null ? { ok: true } : { ok: true, ia: v }), { status: 200 });
  };
  let fim; const p = pedirComEspera({ pedir, falha: (x) => x.falha ?? null, saude: '/x/api/health?ia=1', aoEsperar: () => eventos.push(`aviso@${r.now() / 1000}`), fetchFn, agendar: r.agendar, now: r.now, ...extra }).then((x) => { fim = x; eventos.push(`fim@${r.now() / 1000}`); });
  return { r, eventos, resultado: async (ms = 600_000) => { await r.passar(ms); await p; return fim; } };
}
const OK = { ok: true, texto: 'resposta' };
const TEMPO = { ok: false, falha: 'tempo' };
const REDE = { ok: false, falha: 'rede' };

test('dormindo: avisa aos 8 s, ainda no primeiro pedido, e repete uma vez quando a IA liga', async () => {
  const c = cenario([[41_000, TEMPO], [5_000, OK]], [[115_000, 'ligando'], [Infinity, 'pronta']]);
  assert.deepEqual(await c.resultado(), OK);
  assert.deepEqual(c.eventos, ['pedido@0', 'aviso@8', 'pedido@121', 'fim@126']);
});

test('resposta boa ou falha de verdade não espera nem repete', async () => {
  let c = cenario([[3_000, OK]], [[Infinity, 'ligando']]);
  assert.deepEqual(await c.resultado(), OK);
  assert.deepEqual(c.eventos, ['pedido@0', 'fim@3'], 'respondeu antes dos 8 s: nem olha o health');
  c = cenario([[2_000, { ok: false, erro: 'cota' }]], [[Infinity, 'ligando']]);
  assert.deepEqual(await c.resultado(), { ok: false, erro: 'cota' });
  assert.deepEqual(c.eventos, ['pedido@0', 'fim@2']);
  c = cenario([[2_000, REDE]], [[Infinity, 'pronta']]);
  assert.deepEqual(await c.resultado(), REDE);
  assert.deepEqual(c.eventos, ['pedido@0', 'fim@2'], 'IA pronta e falhou: o problema é outro');
});

test('demorou com a IA pronta: tenta mais uma vez, sem dizer que ela dormia', async () => {
  const c = cenario([[41_000, TEMPO], [5_000, OK]], [[Infinity, 'pronta']]);
  assert.deepEqual(await c.resultado(), OK);
  assert.deepEqual(c.eventos, ['pedido@0', 'pedido@41', 'fim@46']);
});

test('desliga a espera: IA desligada, site antigo, 3 consultas sem resposta ou 3 minutos', async () => {
  for (const [estado, ate] of [['desligada', 41], [null, 41], ['queda', 57], [504, 57], ['ligando', 217]]) {
    const c = cenario([[41_000, TEMPO]], [[Infinity, estado]]);
    assert.deepEqual(await c.resultado(), TEMPO, String(estado));
    assert.equal(c.eventos.at(-1), `fim@${ate}`, String(estado));
    assert.equal(c.eventos.filter((e) => e.startsWith('aviso')).length, estado === 'ligando' ? 1 : 0);
  }
  assert.ok(TEMPOS.ateMs <= 180_000);
});

test('um tropeço do health não encerra a espera', async () => {
  const c = cenario([[1_000, REDE], [5_000, OK]], [[2_000, 'ligando'], [12_000, 'queda'], [20_000, 504], [Infinity, 'pronta']]);
  assert.deepEqual(await c.resultado(), OK);
});

test('a pessoa saiu da tela: para de esperar e não repete o pedido', async () => {
  let naTela = true;
  const c = cenario([[41_000, TEMPO]], [[60_000, 'ligando'], [Infinity, 'pronta']], { continuar: () => naTela });
  await c.r.passar(50_000); naTela = false;
  assert.deepEqual(await c.resultado(), TEMPO);
});
