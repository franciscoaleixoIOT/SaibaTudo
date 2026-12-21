// Motor de rubato (CauxRubato): andamento constante e variável em som sintetizado, Tempo Map MIDI, CC de 14 bits e moduleinfo.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PADROES_RUBATO, analisarRubato, batidasDoSampleRubato, codificarBpmFlCc, decodificarBpmFlCc, gerarSampleRubatoSintetico, gerarTempoMapMid, inspecionarManifestoVst3 } from '../src/acordes/js/nucleo/audio/rubato.js';

const TAXA = 22050;
const amostra = gerarSampleRubatoSintetico(TAXA);
const res = analisarRubato(amostra, TAXA);

test('120 BPM constante: erro menor que 2 BPM', () => {
  const z = new Float32Array(TAXA * 30);
  for (let b = 0; 0.3 + b * 0.5 < 28.5; b++) { const i0 = Math.round((0.3 + b * 0.5) * TAXA); for (let k = 0; k < 3000; k++) z[i0 + k] += 0.5 * Math.sin((2 * Math.PI * 440 * k) / TAXA) * Math.exp(-k / TAXA / 0.1); }
  const r = analisarRubato(z, TAXA);
  assert.ok(Math.abs(r.bpmMedio - 120) < 2, `médio ${r.bpmMedio}`);
  assert.ok(r.bpmMinDet > 118 && r.bpmMaxDet < 122, `${r.bpmMinDet}..${r.bpmMaxDet}`);
  assert.equal(r.fermatas.length, 0);
});

test('rubato extremo: cai de ~120 a ~72 sem pulo de oitava, acha a fermata e volta a ~116', () => {
  const bpmEm = (s) => res.pontos[Math.round(s / 0.25)].bpm;
  assert.ok(Math.abs(bpmEm(2) - 120) < 4, `início ${bpmEm(2)}`);
  assert.ok(res.bpmMinDet > 66 && res.bpmMinDet < 78, `mínimo ${res.bpmMinDet}`);
  assert.ok(res.bpmMaxDet < 126, `máximo ${res.bpmMaxDet}`);
  assert.ok(Math.abs(bpmEm(34) - 116) < 6, `fim ${bpmEm(34)}`);
  for (let i = 1; i < res.pontos.length; i++) assert.ok(Math.abs(res.pontos[i].bpm - res.pontos[i - 1].bpm) < 12, `salto em ${res.pontos[i].tempoS}`);
  const { fermata } = batidasDoSampleRubato();
  assert.equal(res.fermatas.length, 1);
  assert.ok(Math.abs(res.fermatas[0][0] - fermata[0]) < 0.4 && Math.abs(res.fermatas[0][1] - fermata[1]) < 0.4);
  assert.ok(res.pontos.some((p) => p.emFermata));
  assert.ok(Math.abs(res.batidasS.length - batidasDoSampleRubato().batidas.length) <= 3);
});

test('entradas inválidas e opções saneadas não quebram', () => {
  assert.deepEqual(analisarRubato(new Float32Array(10), TAXA).pontos, []);
  assert.deepEqual(analisarRubato(null, TAXA).batidasS, []);
  assert.equal(PADROES_RUBATO.bpmMin, 35);
  const r = analisarRubato(amostra, TAXA, { bpmMin: 'x', bpmMax: 10, sensibilidade: 9, travaOitava: NaN, limiarFermataS: -1 });
  assert.ok(r.pontos.length > 0 && r.pontos.every((p) => Number.isFinite(p.bpm)));
});

test('CC 16/48 de 14 bits: ida e volta', () => {
  for (const bpm of [20, 35, 72, 120, 187.3, 300]) {
    const { msb, lsb } = codificarBpmFlCc(bpm);
    assert.ok(msb >= 0 && msb <= 127 && lsb >= 0 && lsb <= 127);
    assert.ok(Math.abs(decodificarBpmFlCc(msb, lsb) - bpm) < 0.02, `${bpm}`);
  }
  assert.deepEqual(codificarBpmFlCc(1000), { msb: 127, lsb: 127 });
  assert.deepEqual(codificarBpmFlCc(0), { msb: 0, lsb: 0 });
});

test('Tempo Map: SMF Format 0 válido com FF 51 03 e FF 2F 00', () => {
  const mid = gerarTempoMapMid(res.pontos, 480);
  const txt = (a, b) => String.fromCharCode(...mid.slice(a, b));
  assert.equal(txt(0, 4), 'MThd');
  const dv = new DataView(mid.buffer, mid.byteOffset);
  assert.equal(dv.getUint32(4), 6); assert.equal(dv.getUint16(8), 0); assert.equal(dv.getUint16(10), 1); assert.equal(dv.getUint16(12), 480);
  assert.equal(txt(14, 18), 'MTrk');
  assert.equal(dv.getUint32(18), mid.length - 22);
  assert.deepEqual([...mid.slice(-3)], [0xff, 0x2f, 0x00]);
  let n = 0;
  for (let i = 22; i < mid.length - 3; i++) if (mid[i] === 0xff && mid[i + 1] === 0x51 && mid[i + 2] === 0x03) { n++; const us = (mid[i + 3] << 16) | (mid[i + 4] << 8) | mid[i + 5]; assert.ok(us >= 200000 && us <= 3000000); }
  assert.ok(n > 5, `${n} eventos`);
  assert.ok(gerarTempoMapMid([]).length > 22);
});

test('moduleinfo.json: válido e inválido', () => {
  const ok = inspecionarManifestoVst3(JSON.stringify({ Name: 'CauxRubato', Version: '0.1.0', 'Factory Info': { Vendor: 'Caux' }, Classes: [{ CID: 'x', Category: 'Audio Module Class', Name: 'CauxRubato', 'Sub Categories': ['Instrument', 'Fx'] }] }));
  assert.equal(ok.ok, true);
  assert.equal(ok.nome, 'CauxRubato'); assert.equal(ok.fabricante, 'Caux'); assert.equal(ok.ehInstrumento, true); assert.deepEqual(ok.avisos, []);
  const fx = inspecionarManifestoVst3('{"Name":"A","Classes":[{"Category":"Audio Module Class","Name":"A","Sub Categories":["Fx"]}]}');
  assert.deepEqual(fx.avisos, ['semInstrumento']);
  assert.deepEqual(inspecionarManifestoVst3('{"Name":"A","Classes":[]}').avisos, ['semClasses']);
  for (const [entrada, erro] of [['', 'vazio'], ['{x', 'json'], ['[1]', 'formato'], ['{"a":1}', 'formato'], [null, 'vazio'], ['x'.repeat(500000), 'grande']]) assert.equal(inspecionarManifestoVst3(entrada).erro, erro);
  assert.ok(!inspecionarManifestoVst3('{"Name":"<b>a</b>","Classes":[]}').nome.includes('<'));
});
