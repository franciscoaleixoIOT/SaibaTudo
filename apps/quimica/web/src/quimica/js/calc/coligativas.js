// Propriedades coligativas: ΔTb = Kb·m·i (ebulioscopia), ΔTf = Kf·m·i (crioscopia), π = M·R·T·i (osmometria) e o fator
// de van't Hoff i. Kb e Kf da água vêm do pacote (regras.coligativas.agua, com citação); R do pacote (constantes.json,
// CODATA). Funções PURAS, sem texto. Unidades: m em mol/kg, Kb/Kf em K·kg/mol, M em mol/L, T em K, R em J·mol⁻¹·K⁻¹,
// π em Pa (M·1000 mol/m³ × R × T × i), massas em g, solvente em kg. O i ideal de um composto binário iônico é a soma
// dos átomos (dissociação completa, hipótese didática); compostos de 3+ elementos exigem i informado.
// Espelho no Android: domain/calc/Coligativas.kt; paridade conferida por contracts/calc_golden_cases.json.
import { ErroFormula, SIMBOLOS_SET, parseFormula } from './formula.js';
import { CATEGORIAS_METAL } from './nox.js';

const finito = (x) => typeof x === 'number' && Number.isFinite(x);
const positivo = (x) => finito(x) && x > 0;
const fatorIValido = (i) => finito(i) && i >= 1;

/**
 * Ebulioscopia: ΔTb = Kb·m·i (elevação do ponto de ebulição, em K).
 * @param {{kb: number, m: number, i?: number}} e
 * @returns {{ok: true, dTb: number} | {ok: false, erro: 'kb'|'m'|'i'}}
 */
export function deltaTb({ kb, m, i = 1 }) {
  if (!positivo(kb)) return { ok: false, erro: 'kb' };
  if (!positivo(m)) return { ok: false, erro: 'm' };
  if (!fatorIValido(i)) return { ok: false, erro: 'i' };
  return { ok: true, dTb: kb * m * i };
}

/**
 * Crioscopia: ΔTf = Kf·m·i (abaixamento do ponto de fusão, módulo, em K).
 * @param {{kf: number, m: number, i?: number}} e
 * @returns {{ok: true, dTf: number} | {ok: false, erro: 'kf'|'m'|'i'}}
 */
export function deltaTf({ kf, m, i = 1 }) {
  if (!positivo(kf)) return { ok: false, erro: 'kf' };
  if (!positivo(m)) return { ok: false, erro: 'm' };
  if (!fatorIValido(i)) return { ok: false, erro: 'i' };
  return { ok: true, dTf: kf * m * i };
}

/**
 * Pressão osmótica: π = M·R·T·i, com M em mol/L (×1000 → mol/m³) e π em Pa.
 * @param {{M: number, T: number, i?: number, R: number}} e
 * @returns {{ok: true, piPa: number} | {ok: false, erro: 'M'|'T'|'i'|'R'}}
 */
export function pressaoOsmotica({ M, T, i = 1, R }) {
  if (!positivo(M)) return { ok: false, erro: 'M' };
  if (!positivo(T)) return { ok: false, erro: 'T' };
  if (!fatorIValido(i)) return { ok: false, erro: 'i' };
  if (!positivo(R)) return { ok: false, erro: 'R' };
  return { ok: true, piPa: M * 1000 * R * T * i };
}

/**
 * Molalidade: m = n/(massa do solvente em kg).
 * @param {{n: number, massaSolventeKg: number}} e
 * @returns {{ok: true, m: number} | {ok: false, erro: 'n'|'massaSolvente'}}
 */
export function molalidade({ n, massaSolventeKg }) {
  if (!positivo(n)) return { ok: false, erro: 'n' };
  if (!positivo(massaSolventeKg)) return { ok: false, erro: 'massaSolvente' };
  return { ok: true, m: n / massaSolventeKg };
}

/**
 * Molalidade a partir da massa do soluto: n = massa/M; m = n/(kg de solvente).
 * @param {{massaG: number, M: number, massaSolventeKg: number}} e
 * @returns {{ok: true, m: number, n: number} | {ok: false, erro: 'massa'|'M'|'massaSolvente'}}
 */
export function molalidadeDeMassa({ massaG, M, massaSolventeKg }) {
  if (!positivo(massaG)) return { ok: false, erro: 'massa' };
  if (!positivo(M)) return { ok: false, erro: 'M' };
  if (!positivo(massaSolventeKg)) return { ok: false, erro: 'massaSolvente' };
  const n = massaG / M;
  return { ok: true, m: n / massaSolventeKg, n };
}

/**
 * Massa molar do soluto por crioscopia: M = Kf·massaSoluto/(ΔTf·kgSolvente·i), em g/mol.
 * @param {{kf: number, massaSolutoG: number, massaSolventeKg: number, dTf: number, i?: number}} e
 * @returns {{ok: true, M: number} | {ok: false, erro: 'kf'|'massa'|'massaSolvente'|'dTf'|'i'}}
 */
export function massaMolarPorCrioscopia({ kf, massaSolutoG, massaSolventeKg, dTf, i = 1 }) {
  if (!positivo(kf)) return { ok: false, erro: 'kf' };
  if (!positivo(massaSolutoG)) return { ok: false, erro: 'massa' };
  if (!positivo(massaSolventeKg)) return { ok: false, erro: 'massaSolvente' };
  if (!positivo(dTf)) return { ok: false, erro: 'dTf' };
  if (!fatorIValido(i)) return { ok: false, erro: 'i' };
  return { ok: true, M: (kf * massaSolutoG) / (dTf * massaSolventeKg * i) };
}

/**
 * Fator de van't Hoff IDEAL de um composto binário: metal + não metal → soma dos átomos (dissociação completa,
 * hipótese didática dita na resposta); não metal + não metal → 1 (molecular). Os haletos de hidrogênio (HCl, HBr, HI)
 * são ácidos fortes e ionizam: ficam sem i ideal (informe i). Fórmulas de 3+ elementos, hidratos e substâncias simples
 * também não têm i ideal por esta regra.
 * @param {{formula: string, categoriaDe: (s: string) => string|null, simbolos?: Set<string>}} e
 * @returns {{ok: true, i: number, origem: 'binariaIonica'|'molecular'} | {ok: false, erro: 'formula'|'hidrato'|'naoBinaria'|'semCategoria', mensagem?: string, faltam?: string[]}}
 */
export function iIdeal({ formula, categoriaDe, simbolos = SIMBOLOS_SET }) {
  const bruto = String(formula ?? '').trim();
  if (!bruto) return { ok: false, erro: 'formula' };
  if (/[·•]/.test(bruto) || /\.\d*[A-Z(]/.test(bruto)) return { ok: false, erro: 'hidrato' };
  let f;
  try { f = parseFormula(bruto, { simbolos }); } catch (e) {
    if (e instanceof ErroFormula) return { ok: false, erro: 'formula', mensagem: e.message };
    throw e;
  }
  if (f.carga) return { ok: false, erro: 'naoBinaria' };
  const els = [...f.atomos.keys()];
  if (els.length !== 2) return { ok: false, erro: 'naoBinaria' };
  const classes = els.map((s) => {
    const cat = categoriaDe?.(s) ?? null;
    return cat ? (cat === 'gas_nobre' ? 'gasNobre' : CATEGORIAS_METAL.has(cat) ? 'metal' : 'naoMetal') : null;
  });
  const faltam = els.filter((_, k) => !classes[k]);
  if (faltam.length) return { ok: false, erro: 'semCategoria', faltam };
  if (classes.includes('gasNobre') || classes.every((c) => c === 'metal')) return { ok: false, erro: 'naoBinaria' };
  if (classes.includes('metal')) {
    const i = [...f.atomos.values()].reduce((a, b) => a + b, 0);
    return { ok: true, i, origem: 'binariaIonica' };
  }
  const halogenio = els.find((s) => ['Cl', 'Br', 'I'].includes(s));
  if (els.includes('H') && halogenio && f.atomos.get('H') === 1 && f.atomos.get(halogenio) === 1) return { ok: false, erro: 'naoBinaria' };
  return { ok: true, i: 1, origem: 'molecular' };
}
