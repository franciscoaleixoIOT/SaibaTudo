// Eletroquímica: equação de Nernst (E = E° − (RT/(nF))·lnQ; a 298,15 K o fator RT·ln10/F ≈ 0,0592 V dá a forma
// E = E° − (0,0592/n)·logQ), potencial-padrão de célula (E°cátodo − E°ânodo, com os E° da série de reatividade do
// pacote, regras.serieReatividadeMetais.potenciais) e eletrólise/Faraday (Q = I·t; m = M·I·t/(n·F)). Funções PURAS,
// sem texto: R e F vêm do pacote (constantes.json/regras.json, CODATA) e os E° do pacote — nenhum valor inventado.
// Unidades: E em V, T em K, R em J·mol⁻¹·K⁻¹, F em C/mol, I em A, t em s, M em g/mol, m em g, Q em C.
// Espelho no Android: domain/calc/Eletroquimica.kt; paridade conferida por contracts/calc_golden_cases.json.
const finito = (x) => typeof x === 'number' && Number.isFinite(x);
const positivo = (x) => finito(x) && x > 0;
const inteiroPositivo = (x) => Number.isInteger(x) && x >= 1;

/**
 * Fatores de Nernst a uma temperatura: RT/F (ln) e RT·ln10/F (log10), em V.
 * @param {{T: number, R: number, F: number}} e
 * @returns {{ok: true, ln: number, log10: number} | {ok: false, erro: 'T'|'R'|'F'}}
 */
export function fatorNernst({ T, R, F }) {
  if (!positivo(T)) return { ok: false, erro: 'T' };
  if (!positivo(R)) return { ok: false, erro: 'R' };
  if (!positivo(F)) return { ok: false, erro: 'F' };
  return { ok: true, ln: (R * T) / F, log10: (R * T * Math.LN10) / F };
}

/**
 * Equação de Nernst: E = E° − (RT/(nF))·lnQ. Devolve também o termo subtraído e o fator da forma log10.
 * @param {{E0: number, n: number, Q: number, T: number, R: number, F: number}} e
 * @returns {{ok: true, E: number, termo: number, fatorLog10: number} | {ok: false, erro: 'E0'|'n'|'Q'|'T'|'R'|'F'}}
 */
export function nernst({ E0, n, Q, T, R, F }) {
  if (!finito(E0)) return { ok: false, erro: 'E0' };
  if (!inteiroPositivo(n)) return { ok: false, erro: 'n' };
  if (!positivo(Q)) return { ok: false, erro: 'Q' };
  const f = fatorNernst({ T, R, F });
  if (!f.ok) return f;
  const termo = (f.ln / n) * Math.log(Q);
  return { ok: true, E: E0 - termo, termo, fatorLog10: f.log10 };
}

/** Potencial-padrão de um par da série de reatividade do pacote ({simbolo, par, E0V}), ou null. */
export function potencialDe(potenciais, simbolo) {
  return (potenciais ?? []).find((p) => p?.simbolo === simbolo) ?? null;
}

/**
 * Potencial-padrão da célula: E°cel = E°(cátodo, redução) − E°(ânodo, redução). E° > 0 → espontânea (pilha).
 * @param {{catodo: string, anodo: string, potenciais: {simbolo: string, par: string, E0V: number}[]}} e
 * @returns {{ok: true, E0cel: number, catodo: object, anodo: object, espontanea: boolean} | {ok: false, erro: 'eletrodos'|'semPotencial', faltam?: string[]}}
 */
export function potencialCelula({ catodo, anodo, potenciais }) {
  if (!catodo || !anodo || catodo === anodo) return { ok: false, erro: 'eletrodos' };
  const pc = potencialDe(potenciais, catodo);
  const pa = potencialDe(potenciais, anodo);
  const faltam = [[catodo, pc], [anodo, pa]].filter(([, p]) => !p).map(([s]) => s);
  if (faltam.length) return { ok: false, erro: 'semPotencial', faltam };
  const E0cel = pc.E0V - pa.E0V;
  return { ok: true, E0cel, catodo: pc, anodo: pa, espontanea: E0cel > 0 };
}

/**
 * Dois eletrodos citados sem papéis: o de MAIOR E° é o cátodo (redução) e o de menor E° é o ânodo — a célula espontânea.
 * @param {{a: string, b: string, potenciais: object[]}} e
 * @returns {{ok: true, catodo: string, anodo: string} | {ok: false, erro: 'eletrodos'|'semPotencial'|'iguais', faltam?: string[]}}
 */
export function eletrodosEspontaneos({ a, b, potenciais }) {
  if (!a || !b || a === b) return { ok: false, erro: 'eletrodos' };
  const pa = potencialDe(potenciais, a);
  const pb = potencialDe(potenciais, b);
  const faltam = [[a, pa], [b, pb]].filter(([, p]) => !p).map(([s]) => s);
  if (faltam.length) return { ok: false, erro: 'semPotencial', faltam };
  if (pa.E0V === pb.E0V) return { ok: false, erro: 'iguais' };
  return pa.E0V > pb.E0V ? { ok: true, catodo: a, anodo: b } : { ok: true, catodo: b, anodo: a };
}

/**
 * Eletrólise (Faraday): Q = I·t; m = M·I·t/(n·F); mol de e⁻ = Q/F; mol de substância = Q/(n·F).
 * Informe exatamente UMA incógnita entre m, I e t (as outras duas dadas): m ausente → depositada; I ausente → corrente; t ausente → tempo.
 * @param {{M: number, n: number, F: number, I?: number, t?: number, m?: number}} e
 * @returns {{ok: true, Q: number, m: number, I: number, t: number, molEletrons: number, mol: number} | {ok: false, erro: 'M'|'n'|'F'|'I'|'t'|'m'|'umaIncognita'}}
 */
export function faraday({ M, n, F, I = null, t = null, m = null }) {
  if (!positivo(M)) return { ok: false, erro: 'M' };
  if (!inteiroPositivo(n)) return { ok: false, erro: 'n' };
  if (!positivo(F)) return { ok: false, erro: 'F' };
  const dados = { I, t, m };
  const faltam = Object.keys(dados).filter((k) => dados[k] == null);
  if (faltam.length !== 1) return { ok: false, erro: 'umaIncognita' };
  for (const k of Object.keys(dados)) if (dados[k] != null && !positivo(dados[k])) return { ok: false, erro: k };
  const inc = faltam[0];
  let r;
  if (inc === 'm') r = { I, t, m: (M * I * t) / (n * F) };
  else if (inc === 'I') r = { I: (m * n * F) / (M * t), t, m };
  else r = { I, t: (m * n * F) / (M * I), m };
  const Q = r.I * r.t;
  return { ok: true, Q, m: r.m, I: r.I, t: r.t, molEletrons: Q / F, mol: Q / (n * F) };
}
