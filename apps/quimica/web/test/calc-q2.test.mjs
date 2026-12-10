// Calculadoras Q2 (cinética, eletroquímica e coligativas): funções puras de js/calc/, os casos do contrato numérico
// compartilhado com o Android (contracts/calc_golden_cases.json → CalculadorasQ2Test.kt) e casos extras de validação.
// Nenhum número vem de modelo: entradas do teste, R/F/Kb/Kf do pacote (constantes.json e regras.json, citados).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { RAIZ, lerJson } from './support.mjs';
import { criarContexto } from '../src/quimica/js/calc/contexto.js';
import * as CIN from '../src/quimica/js/calc/cinetica.js';
import * as ELE from '../src/quimica/js/calc/eletroquimica.js';
import * as COL from '../src/quimica/js/calc/coligativas.js';

const contrato = JSON.parse(readFileSync(resolve(RAIZ, 'contracts/calc_golden_cases.json'), 'utf8'));
const MOD = { cinetica: CIN, eletroquimica: ELE, coligativas: COL };
const perto = (a, b, tol = contrato.tolerancia) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

function executar(caso) {
  const entrada = { ...caso.entrada };
  if (caso.funcao === 'iIdeal') {
    const cats = entrada.categorias ?? {};
    entrada.categoriaDe = (s) => cats[s] ?? null;
    delete entrada.categorias;
  }
  return MOD[caso.calc][caso.funcao](entrada);
}

test('contrato numérico Q2: todos os casos do golden compartilhado com o Android (paridade site × Kotlin)', () => {
  assert.ok(contrato.casos.length >= 50, `casos: ${contrato.casos.length}`);
  const falhas = [];
  for (const c of contrato.casos) {
    const r = executar(c);
    for (const [k, v] of Object.entries(c.esperado)) {
      const atual = r[k];
      const ok = typeof v === 'number' ? (typeof atual === 'number' && perto(atual, v)) : JSON.stringify(atual) === JSON.stringify(v);
      if (!ok) falhas.push(`${c.id}.${k}: esperado ${JSON.stringify(v)}, veio ${JSON.stringify(atual)}`);
    }
  }
  assert.deepEqual(falhas, [], falhas.join('\n'));
});

test('cinética: meia-vida de ordem 1 não depende de C0; leis integradas conferem nos tempos 0 e t½; Arrhenius dois pontos × direto', () => {
  const k = 0.05;
  const mv = CIN.meiaVida({ ordem: 1, k });
  assert.ok(perto(mv.t12, Math.LN2 / k));
  assert.deepEqual(CIN.meiaVida({ ordem: 1, k, C0: 99 }), mv, 'C0 irrelevante na ordem 1');
  for (const ordem of [0, 1, 2]) {
    const C0 = 0.8;
    const zero = CIN.concentracaoAposTempo({ ordem, k, C0, t: 0 });
    assert.ok(perto(zero.C, C0), `ordem ${ordem}: t=0 devolve C0`);
    const t12 = CIN.meiaVida({ ordem, k, C0 }).t12;
    const metade = CIN.concentracaoAposTempo({ ordem, k, C0, t: t12 });
    assert.ok(perto(metade.C, C0 / 2, 1e-8), `ordem ${ordem}: em t½, C = C0/2`);
    const volta = CIN.tempoParaConcentracao({ ordem, k, C0, C: C0 / 2 });
    assert.ok(perto(volta.t, t12, 1e-8), `ordem ${ordem}: tempo para C0/2 = t½`);
  }
  // Arrhenius: Ea dos dois pontos reproduz k2 pela forma direta
  const R = 8.314462618;
  const { Ea } = CIN.arrheniusDoisPontos({ k1: 1e-3, T1: 300, k2: 2e-3, T2: 310, R });
  const { k2 } = CIN.k2DeArrhenius({ k1: 1e-3, T1: 300, T2: 310, Ea, R });
  assert.ok(perto(k2, 2e-3, 1e-8));
  // k cresce com T (Ea > 0) e a meia-vida cai quando k dobra
  assert.ok(CIN.k2DeArrhenius({ k1: 1, T1: 300, T2: 310, Ea: 50000, R }).k2 > 1);
  assert.ok(perto(CIN.meiaVida({ ordem: 1, k: 0.1 }).t12, CIN.meiaVida({ ordem: 1, k: 0.05 }).t12 / 2));
});

test('eletroquímica: Nernst com Q=1 devolve E°; a 298,15 K o fator log10 ≈ 0,0592 V; célula espontânea × não espontânea; Faraday ida e volta', () => {
  const R = 8.314462618, F = 96485;
  const n1 = ELE.nernst({ E0: 0.34, n: 2, Q: 1, T: 298.15, R, F });
  assert.ok(perto(n1.E, 0.34));
  const f = ELE.fatorNernst({ T: 298.15, R, F });
  assert.ok(Math.abs(f.log10 - 0.0592) < 0.0001, `fator ${f.log10} ≈ 0,0592`);
  // forma log10 a 298,15 K: E = E° − (fator/n)·log10(Q)
  const Q = 0.01;
  const nl = ELE.nernst({ E0: 1.1, n: 2, Q, T: 298.15, R, F });
  assert.ok(perto(nl.E, 1.1 - (f.log10 / 2) * Math.log10(Q), 1e-8));
  const pot = lerJson('regras.json').serieReatividadeMetais.potenciais;
  const cel = ELE.potencialCelula({ catodo: 'Cu', anodo: 'Zn', potenciais: pot });
  assert.ok(cel.ok && cel.espontanea && perto(cel.E0cel, 1.0988, 1e-6));
  const inv = ELE.potencialCelula({ catodo: 'Zn', anodo: 'Cu', potenciais: pot });
  assert.ok(inv.ok && !inv.espontanea && perto(inv.E0cel, -cel.E0cel));
  const esp = ELE.eletrodosEspontaneos({ a: 'Al', b: 'Ag', potenciais: pot });
  assert.deepEqual([esp.catodo, esp.anodo], ['Ag', 'Al']);
  // Faraday: m → t → I fecha o ciclo; Q = I·t e mol de e⁻ = Q/F
  const base = { M: 63.546, n: 2, F };
  const r = ELE.faraday({ ...base, I: 2, t: 1800 });
  assert.ok(perto(r.Q, 3600));
  assert.ok(perto(r.m, (63.546 * 2 * 1800) / (2 * F)));
  const rt = ELE.faraday({ ...base, I: 2, m: r.m });
  assert.ok(perto(rt.t, 1800, 1e-8));
  const ri = ELE.faraday({ ...base, t: 1800, m: r.m });
  assert.ok(perto(ri.I, 2, 1e-8));
  assert.ok(perto(r.molEletrons, r.Q / F) && perto(r.mol, r.Q / (2 * F)));
});

test('coligativas: Kb/Kf do pacote (regras.coligativas.agua, citados); π = MRT·i em Pa; i ideal por fórmula com as categorias do pacote', () => {
  const regras = lerJson('regras.json');
  const agua = regras.coligativas?.agua;
  assert.ok(agua && agua.kbKkgMol === 0.512 && agua.kfKkgMol === 1.86, 'Kb/Kf da água no pacote');
  assert.ok(agua.fontes.every((f) => f.url && f.licenca === 'CC BY-SA 4.0'), 'fontes citadas com url e licença');
  assert.ok(regras.eletroquimica?.faradayCmol === 96485 && regras.eletroquimica.fonte?.url, 'F didático citado');
  const ctx = criarContexto({ elementos: lerJson('elementos.json'), constantes: lerJson('constantes.json'), regras });
  const R = ctx.gasR().valor;
  const dTb = COL.deltaTb({ kb: agua.kbKkgMol, m: 1, i: 2 });
  assert.ok(perto(dTb.dTb, 1.024));
  const dTf = COL.deltaTf({ kf: agua.kfKkgMol, m: 1, i: 2 });
  assert.ok(perto(dTf.dTf, 3.72));
  const pi = COL.pressaoOsmotica({ M: 1, T: 273.15, i: 1, R });
  assert.ok(perto(pi.piPa, R * 273.15 * 1000, 1e-8), 'π de 1 mol/L a 0 °C = R·T·1000 Pa');
  const categoriaDe = (s) => ctx.porSimbolo.get(s)?.categoria ?? null;
  assert.deepEqual(COL.iIdeal({ formula: 'NaCl', categoriaDe }), { ok: true, i: 2, origem: 'binariaIonica' });
  assert.deepEqual(COL.iIdeal({ formula: 'CaCl2', categoriaDe }), { ok: true, i: 3, origem: 'binariaIonica' });
  assert.deepEqual(COL.iIdeal({ formula: 'Fe2O3', categoriaDe }), { ok: true, i: 5, origem: 'binariaIonica' });
  assert.deepEqual(COL.iIdeal({ formula: 'CO2', categoriaDe }), { ok: true, i: 1, origem: 'molecular' });
  assert.equal(COL.iIdeal({ formula: 'NaOH', categoriaDe }).erro, 'naoBinaria', '3 elementos: i informado');
  assert.equal(COL.iIdeal({ formula: 'HCl', categoriaDe }).erro, 'naoBinaria', 'ácido forte: i informado');
  assert.equal(COL.iIdeal({ formula: 'XxCl', categoriaDe }).erro, 'formula');
  // crioscopia: M do soluto a partir do abaixamento
  const M = COL.massaMolarPorCrioscopia({ kf: agua.kfKkgMol, massaSolutoG: 6.84, massaSolventeKg: 0.1, dTf: 0.372, i: 1 });
  assert.ok(perto(M.M, 342, 1e-8));
});

test('validação: nenhuma entrada inválida produz número (ordem, k, T, Q, n, i, massas); erros com código estável', () => {
  assert.equal(CIN.meiaVida({ ordem: 1.5, k: 0.1 }).erro, 'ordem');
  assert.equal(CIN.meiaVida({ ordem: 2, k: 0.1 }).erro, 'C0');
  assert.equal(CIN.velocidade({ ordem: 1, k: 0.1, C: -1 }).erro, 'C');
  assert.equal(CIN.concentracaoAposTempo({ ordem: 1, k: 0.1, C0: 1, t: -5 }).erro, 't');
  assert.equal(CIN.arrhenius({ A: 0, Ea: 1000, T: 300, R: 8.314 }).erro, 'A');
  assert.equal(CIN.arrhenius({ A: 1e13, Ea: -1, T: 300, R: 8.314 }).erro, 'Ea');
  assert.equal(CIN.arrheniusDoisPontos({ k1: 1, T1: 300, k2: -2, T2: 310, R: 8.314 }).erro, 'k2');
  assert.equal(ELE.nernst({ E0: 1.1, n: 2.5, Q: 1, T: 298, R: 8.314, F: 96485 }).erro, 'n');
  assert.equal(ELE.potencialCelula({ catodo: 'Cu', anodo: 'Cu', potenciais: [] }).erro, 'eletrodos');
  assert.equal(ELE.faraday({ M: 63.5, n: 2, F: 96485, I: 2, t: 10, m: 1 }).erro, 'umaIncognita');
  assert.equal(ELE.faraday({ M: 0, n: 2, F: 96485, I: 2, t: 10 }).erro, 'M');
  assert.equal(COL.deltaTf({ kf: 1.86, m: 0, i: 1 }).erro, 'm');
  assert.equal(COL.deltaTb({ kb: 0.512, m: 1, i: 0.5 }).erro, 'i');
  assert.equal(COL.pressaoOsmotica({ M: 0.1, T: 298, i: 1, R: 0 }).erro, 'R');
  assert.equal(COL.molalidade({ n: 0.1, massaSolventeKg: 0 }).erro, 'massaSolvente');
  assert.equal(COL.molalidadeDeMassa({ massaG: 1, M: 0, massaSolventeKg: 1 }).erro, 'M');
  assert.equal(COL.massaMolarPorCrioscopia({ kf: 1.86, massaSolutoG: 1, massaSolventeKg: 1, dTf: 0, i: 1 }).erro, 'dTf');
});
