// Afinações alternativas e a conta de tensão.
import test from 'node:test';
import assert from 'node:assert/strict';
import { interpretarAfinacao, predefinicao, textoDaAfinacao } from '../src/acordes/js/nucleo/afinacao.js';
import { interpretarCifra } from '../src/acordes/js/nucleo/cifra.js';
import { frequenciaDeMidi, mod12 } from '../src/acordes/js/nucleo/notas.js';
import { LIMITES, NEWTONS_POR_KGF, afinacoesParaAcorde, muDeCordaLisa, razaoDeTensao, tensaoNewtons, variacaoPercentual } from '../src/acordes/js/nucleo/tensao.js';

const buscar = (af, cifra, o) => afinacoesParaAcorde(predefinicao(af) ?? interpretarAfinacao(af), interpretarCifra(cifra), o);

test('física: a tensão cresce com o quadrado da frequência, 2^(n/6) por semitom', () => {
  assert.equal(razaoDeTensao(0), 1);
  assert.ok(Math.abs(razaoDeTensao(12) - 4) < 1e-12, 'uma oitava acima = 4 vezes a tensão');
  assert.ok(Math.abs(razaoDeTensao(-12) - 0.25) < 1e-12);
  assert.ok(Math.abs(variacaoPercentual(1) - 12.2462) < 1e-4);
  assert.ok(Math.abs(variacaoPercentual(2) - 25.9921) < 1e-4);
  assert.ok(Math.abs(variacaoPercentual(-1) - -10.9101) < 1e-4);
  assert.ok(Math.abs(variacaoPercentual(-2) - -20.6299) < 1e-4);
  assert.ok(Math.abs(variacaoPercentual(-4) - -37.0039) < 1e-4);
  // T = μ·(2·L·f)²: a razão pela fórmula completa é a mesma de razaoDeTensao
  const t = (midi) => tensaoNewtons({ muKgPorM: 0.0004, escalaMm: 650, frequenciaHz: frequenciaDeMidi(midi) });
  for (const n of [-4, -2, -1, 1, 2]) assert.ok(Math.abs(t(64 + n) / t(64) - razaoDeTensao(n)) < 1e-12, `n = ${n}`);
  // conta à mão: aço liso de 0,254 mm, ρ = 7850 kg/m³ → μ = 7850·π·(0,000254)²/4 = 3,9776e-4 kg/m; E4 = 329,628 Hz; L = 0,648 m
  // T = 3,9776e-4 · (2 · 0,648 · 329,628)² = 72,59 N = 7,40 kgf
  const mu = muDeCordaLisa(0.254, 7850);
  assert.ok(Math.abs(mu - 3.9776e-4) < 1e-8, `μ = ${mu}`);
  const newtons = tensaoNewtons({ muKgPorM: mu, escalaMm: 648, frequenciaHz: frequenciaDeMidi(64) });
  assert.ok(Math.abs(newtons - 72.59) < 0.05, `T = ${newtons.toFixed(3)} N`);
  assert.ok(Math.abs(newtons / NEWTONS_POR_KGF - 7.40) < 0.01);
});

test('dó menor nas cordas soltas do violão: nenhuma corda passa da tensão de referência e todas ficam no acorde', () => {
  const acorde = interpretarCifra('Cm');
  const r = buscar('violao', 'Cm');
  assert.ok(r.candidatas.length > 0);
  const ref = predefinicao('violao');
  for (const c of r.candidatas) {
    c.ordens.forEach((o, i) => {
      assert.ok(o.delta <= 0, 'padrão: nunca sobe');
      assert.ok(o.delta >= -LIMITES.descerMax, 'não desce além do limite');
      assert.ok(o.razao <= 1 && o.percentual <= 0, 'tensão nunca acima da referência');
      assert.equal(o.notas[0].midi, ref.ordens[i].notas[0].midi + o.delta);
      assert.ok(acorde.pcs.includes(mod12(o.notas[0].midi)), 'nota do acorde');
      assert.ok(Math.abs(o.razao - 2 ** (o.delta / 6)) < 1e-12);
    });
    assert.equal(c.total, c.ordens.reduce((s, o) => s + Math.abs(o.delta), 0));
  }
  const melhor = r.candidatas[0];
  assert.equal(textoDaAfinacao(melhor), 'Eb2 G2 C3 G3 G3 Eb4');
  assert.deepEqual(melhor.ordens.map((o) => o.delta), [-1, -2, -2, 0, -4, -1]);
  assert.deepEqual(melhor.faltam, []);
  assert.equal(melhor.tonicaNoBaixo, false);
  const comTonica = r.candidatas.find((c) => c.tonicaNoBaixo);
  assert.equal(textoDaAfinacao(comTonica), 'C2 G2 C3 G3 G3 Eb4', 'a opção com dó na 6ª corda também aparece');
  for (let i = 1; i < r.candidatas.length; i++) assert.ok(r.candidatas[i].custo >= r.candidatas[i - 1].custo);
});

test('permitir subir 1 semitom (+12,2 %) abre o dó menor aberto clássico; nunca passa do limite escolhido', () => {
  const r = buscar('violao', 'Cm', { subirMax: 1, max: 40 });
  assert.ok(r.candidatas.every((c) => c.ordens.every((o) => o.delta <= 1 && o.percentual < 12.25)));
  assert.ok(r.candidatas.some((c) => textoDaAfinacao(c) === 'C2 G2 C3 G3 C4 Eb4'));
  const teto = buscar('violao', 'Cm', { subirMax: 9, descerMax: 99 });
  assert.ok(teto.candidatas.every((c) => c.ordens.every((o) => o.delta <= LIMITES.subirTeto && o.delta >= -LIMITES.descerTeto)), 'os tetos valem mesmo se pedirem mais');
});

test('afinações abertas conhecidas saem em primeiro: ré aberto, sol aberto e DADGAD', () => {
  assert.equal(textoDaAfinacao(buscar('violao', 'D').candidatas[0]), 'D2 A2 D3 F#3 A3 D4');
  assert.equal(textoDaAfinacao(buscar('violao', 'G').candidatas[0]), 'D2 G2 D3 G3 B3 D4');
  assert.equal(textoDaAfinacao(buscar('violao', 'Dsus4').candidatas[0]), 'D2 A2 D3 G3 A3 D4');
  const g = buscar('violao-sol-aberto', 'G').candidatas[0];
  assert.deepEqual([g.total, g.igual, g.mediaPercentual], [0, true, 0], 'a referência que já forma o acorde não muda');
  assert.equal(buscar('cavaquinho', 'G').candidatas[0].igual, true);
});

test('cordas duplas andam juntas; ordem sem saída é informada; cobertura e tônica no baixo entram no custo', () => {
  const v = buscar('viola-cebolao-mi', 'D');
  assert.ok(v.candidatas.length > 0);
  for (const c of v.candidatas) for (const o of c.ordens) assert.equal(o.notas.length, 2);
  const ref = predefinicao('viola-cebolao-mi');
  v.candidatas[0].ordens.forEach((o, i) => assert.equal(o.notas[1].midi - o.notas[0].midi, ref.ordens[i].notas[1].midi - ref.ordens[i].notas[0].midi, 'o intervalo do par não muda'));
  const sem = buscar('violao', 'C#5', { descerMax: 0 });
  assert.deepEqual(sem.candidatas, []);
  assert.ok(sem.semSaida.length > 0);
  const c = buscar('violao', 'G', { max: 20 });
  const incompleta = c.candidatas.find((x) => x.faltam.length);
  assert.ok(incompleta && incompleta.custo === incompleta.total + 3 * incompleta.faltam.length + (incompleta.tonicaNoBaixo ? 0 : 2));
});
