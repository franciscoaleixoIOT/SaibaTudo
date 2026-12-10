// Cinética química: lei de velocidade integrada (ordens 0, 1 e 2), meia-vida, velocidade instantânea e Arrhenius
// (k = A·exp(-Ea/(R·T)); dois pontos: ln(k2/k1) = -Ea/R·(1/T2 - 1/T1)). Funções PURAS, sem texto: os números vêm das
// entradas (pergunta ou campos da calculadora) e R do pacote (constantes.json, CODATA). Unidades coerentes: concentração
// em mol/L, tempo em s, k na unidade da ordem (mol·L⁻¹·s⁻¹, s⁻¹, L·mol⁻¹·s⁻¹), Ea em J/mol, T em K, R em J·mol⁻¹·K⁻¹.
// Espelho no Android: domain/calc/Cinetica.kt; paridade conferida por contracts/calc_golden_cases.json.
const LN2 = Math.LN2;

const finito = (x) => typeof x === 'number' && Number.isFinite(x);
const positivo = (x) => finito(x) && x > 0;

/** Ordem da reação: 0, 1 ou 2 (inteiro). */
export function ordemValida(ordem) {
  return ordem === 0 || ordem === 1 || ordem === 2;
}

/**
 * Meia-vida: ordem 0 → C0/(2k); ordem 1 → ln2/k (independente de C0); ordem 2 → 1/(k·C0).
 * @param {{ordem: number, k: number, C0?: number}} e
 * @returns {{ok: true, ordem: number, t12: number} | {ok: false, erro: 'ordem'|'k'|'C0'}}
 */
export function meiaVida({ ordem, k, C0 = null }) {
  if (!ordemValida(ordem)) return { ok: false, erro: 'ordem' };
  if (!positivo(k)) return { ok: false, erro: 'k' };
  if (ordem !== 1 && !positivo(C0)) return { ok: false, erro: 'C0' };
  const t12 = ordem === 0 ? C0 / (2 * k) : ordem === 1 ? LN2 / k : 1 / (k * C0);
  return { ok: true, ordem, t12 };
}

/**
 * Velocidade instantânea: v = k·C^ordem (ordem 0: v = k).
 * @param {{ordem: number, k: number, C: number}} e
 * @returns {{ok: true, v: number} | {ok: false, erro: 'ordem'|'k'|'C'}}
 */
export function velocidade({ ordem, k, C }) {
  if (!ordemValida(ordem)) return { ok: false, erro: 'ordem' };
  if (!positivo(k)) return { ok: false, erro: 'k' };
  if (!finito(C) || C < 0) return { ok: false, erro: 'C' };
  return { ok: true, v: ordem === 0 ? k : ordem === 1 ? k * C : k * C * C };
}

/**
 * Lei integrada: concentração após o tempo t. Ordem 0: C = C0 − k·t; ordem 1: C = C0·exp(−k·t); ordem 2: C = 1/(1/C0 + k·t).
 * @param {{ordem: number, k: number, C0: number, t: number}} e
 * @returns {{ok: true, C: number} | {ok: false, erro: 'ordem'|'k'|'C0'|'t'|'tempoEsgota'}}
 */
export function concentracaoAposTempo({ ordem, k, C0, t }) {
  if (!ordemValida(ordem)) return { ok: false, erro: 'ordem' };
  if (!positivo(k)) return { ok: false, erro: 'k' };
  if (!positivo(C0)) return { ok: false, erro: 'C0' };
  if (!finito(t) || t < 0) return { ok: false, erro: 't' };
  if (ordem === 0) {
    const C = C0 - k * t;
    if (C < 0) return { ok: false, erro: 'tempoEsgota' };
    return { ok: true, C };
  }
  return { ok: true, C: ordem === 1 ? C0 * Math.exp(-k * t) : 1 / (1 / C0 + k * t) };
}

/**
 * Tempo para a concentração cair de C0 para C (C < C0): ordem 0: (C0−C)/k; ordem 1: ln(C0/C)/k; ordem 2: (1/C−1/C0)/k.
 * @param {{ordem: number, k: number, C0: number, C: number}} e
 * @returns {{ok: true, t: number} | {ok: false, erro: 'ordem'|'k'|'C0'|'C'|'CnaoDecresce'}}
 */
export function tempoParaConcentracao({ ordem, k, C0, C }) {
  if (!ordemValida(ordem)) return { ok: false, erro: 'ordem' };
  if (!positivo(k)) return { ok: false, erro: 'k' };
  if (!positivo(C0)) return { ok: false, erro: 'C0' };
  if (!positivo(C)) return { ok: false, erro: 'C' };
  if (!(C < C0)) return { ok: false, erro: 'CnaoDecresce' };
  const t = ordem === 0 ? (C0 - C) / k : ordem === 1 ? Math.log(C0 / C) / k : (1 / C - 1 / C0) / k;
  return { ok: true, t };
}

/**
 * Arrhenius: k = A·exp(−Ea/(R·T)). A na mesma unidade de k; Ea em J/mol; T em K; R em J·mol⁻¹·K⁻¹ (pacote).
 * @param {{A: number, Ea: number, T: number, R: number}} e
 * @returns {{ok: true, k: number, expoente: number} | {ok: false, erro: 'A'|'Ea'|'T'|'R'}}
 */
export function arrhenius({ A, Ea, T, R }) {
  if (!positivo(A)) return { ok: false, erro: 'A' };
  if (!finito(Ea) || Ea < 0) return { ok: false, erro: 'Ea' };
  if (!positivo(T)) return { ok: false, erro: 'T' };
  if (!positivo(R)) return { ok: false, erro: 'R' };
  const expoente = -Ea / (R * T);
  const k = A * Math.exp(expoente);
  if (!Number.isFinite(k)) return { ok: false, erro: 'Ea' };
  return { ok: true, k, expoente };
}

/**
 * Arrhenius por dois pontos: ln(k2/k1) = −Ea/R·(1/T2 − 1/T1) → Ea = R·ln(k2/k1)/(1/T1 − 1/T2), em J/mol.
 * @param {{k1: number, T1: number, k2: number, T2: number, R: number}} e
 * @returns {{ok: true, Ea: number} | {ok: false, erro: 'k1'|'k2'|'T1'|'T2'|'R'|'temperaturasIguais'}}
 */
export function arrheniusDoisPontos({ k1, T1, k2, T2, R }) {
  if (!positivo(k1)) return { ok: false, erro: 'k1' };
  if (!positivo(k2)) return { ok: false, erro: 'k2' };
  if (!positivo(T1)) return { ok: false, erro: 'T1' };
  if (!positivo(T2)) return { ok: false, erro: 'T2' };
  if (!positivo(R)) return { ok: false, erro: 'R' };
  if (T1 === T2) return { ok: false, erro: 'temperaturasIguais' };
  const Ea = (R * Math.log(k2 / k1)) / (1 / T1 - 1 / T2);
  return { ok: true, Ea };
}

/**
 * k2 a partir de k1, Ea e das duas temperaturas: k2 = k1·exp(−Ea/R·(1/T2 − 1/T1)).
 * @param {{k1: number, T1: number, T2: number, Ea: number, R: number}} e
 * @returns {{ok: true, k2: number} | {ok: false, erro: 'k1'|'T1'|'T2'|'Ea'|'R'}}
 */
export function k2DeArrhenius({ k1, T1, T2, Ea, R }) {
  if (!positivo(k1)) return { ok: false, erro: 'k1' };
  if (!positivo(T1)) return { ok: false, erro: 'T1' };
  if (!positivo(T2)) return { ok: false, erro: 'T2' };
  if (!finito(Ea)) return { ok: false, erro: 'Ea' };
  if (!positivo(R)) return { ok: false, erro: 'R' };
  const k2 = k1 * Math.exp((-Ea / R) * (1 / T2 - 1 / T1));
  if (!Number.isFinite(k2)) return { ok: false, erro: 'Ea' };
  return { ok: true, k2 };
}
