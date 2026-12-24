// Simples Nacional: alíquotas e partilha oficiais dos Anexos I a V da LC 123/2006, na redação dos Anexos XVIII a XXII da LC 214/2025
// (com a LC 227/2026). Texto conferido na norma atualizada da Câmara dos Deputados em 23/12/2026:
// https://www2.camara.leg.br/legin/fed/leicom/2025/leicomplementar-214-16-janeiro-2025-796905-normaatualizada-pl.html
// Só as faixas 1 a 5 (receita de 12 meses até R$ 3,6 milhões): acima disso o IBS, o ICMS e o ISS saem do DAS (LC 123/2006, art. 13-A).

/** Limite da receita bruta em 12 meses de cada faixa (R$). */
export const FAIXAS_SIMPLES = [180000, 360000, 720000, 1800000, 3600000];
export const RECEITA_MAX_SIMPLES = 3600000;

/**
 * nominal/deduzir: alíquota (%) e parcela a deduzir (R$) por faixa. cbs/ibs: % do DAS por faixa, pela vigência (2027 vale também em 2028).
 * tetoIss (5ª faixa): [alíquota efetiva a partir da qual vale o teto, ISS fixo, % da CBS e % do IBS sobre o que passa do ISS fixo].
 */
export const ANEXOS_SIMPLES = {
  I: {
    anexoLc214: 'XVIII',
    nominal: [4, 7.3, 9.5, 10.7, 14.3],
    deduzir: [0, 5940, 13860, 22500, 87300],
    cbs: { 2027: [15.33, 15.33, 15.33, 15.33, 15.33], 2029: [15.5, 15.5, 15.5, 15.5, 15.5], 2030: [15.5, 15.5, 15.5, 15.5, 15.5], 2031: [15.5, 15.5, 15.5, 15.5, 15.5], 2032: [15.5, 15.5, 15.5, 15.5, 15.5], 2033: [15.5, 15.5, 15.5, 15.5, 15.5] },
    ibs: { 2027: [0.17, 0.17, 0.17, 0.17, 0.17], 2029: [3.4, 3.4, 3.35, 3.35, 3.35], 2030: [6.8, 6.8, 6.7, 6.7, 6.7], 2031: [10.2, 10.2, 10.05, 10.05, 10.05], 2032: [13.6, 13.6, 13.4, 13.4, 13.4], 2033: [34, 34, 33.5, 33.5, 33.5] },
  },
  II: {
    anexoLc214: 'XIX',
    nominal: [4.5, 7.8, 10, 11.2, 14.7],
    deduzir: [0, 5940, 13860, 22500, 85500],
    cbs: { 2027: [13.85, 13.85, 13.85, 13.85, 13.85], 2029: [14, 14, 14, 14, 14], 2030: [14, 14, 14, 14, 14], 2031: [14, 14, 14, 14, 14], 2032: [14, 14, 14, 14, 14], 2033: [14, 14, 14, 14, 14] },
    ibs: { 2027: [0.15, 0.15, 0.15, 0.15, 0.15], 2029: [3.2, 3.2, 3.2, 3.2, 3.2], 2030: [6.4, 6.4, 6.4, 6.4, 6.4], 2031: [9.6, 9.6, 9.6, 9.6, 9.6], 2032: [12.8, 12.8, 12.8, 12.8, 12.8], 2033: [32, 32, 32, 32, 32] },
  },
  III: {
    anexoLc214: 'XX',
    nominal: [6, 11.2, 13.5, 16, 21],
    deduzir: [0, 9360, 17640, 35640, 125640],
    cbs: { 2027: [15.43, 16.91, 16.41, 16.41, 15.43], 2029: [15.6, 17.1, 16.6, 16.6, 15.6], 2030: [15.6, 17.1, 16.6, 16.6, 15.6], 2031: [15.6, 17.1, 16.6, 16.6, 15.6], 2032: [15.6, 17.1, 16.6, 16.6, 15.6], 2033: [15.6, 17.1, 16.6, 16.6, 15.6] },
    ibs: { 2027: [0.17, 0.19, 0.19, 0.19, 0.17], 2029: [3.35, 3.2, 3.25, 3.25, 3.35], 2030: [6.7, 6.4, 6.5, 6.5, 6.7], 2031: [10.05, 9.6, 9.75, 9.75, 10.05], 2032: [13.4, 12.8, 13, 13, 13.4], 2033: [33.5, 32, 32.5, 32.5, 33.5] },
    tetoIss: { 2027: [14.93, 5, 23.2, 0.26], 2029: [14.9254, 4.5, 22.33, 4.8], 2030: [14.9254, 4, 21.31, 9.15], 2031: [14.9254, 3.5, 20.38, 13.13], 2032: [14.9254, 3, 19.52, 16.77] },
  },
  IV: {
    anexoLc214: 'XXI',
    nominal: [4.5, 9, 10.2, 14, 22],
    deduzir: [0, 8100, 12420, 39780, 183780],
    cbs: { 2027: [21.26, 24.73, 23.74, 22.75, 21.76], 2029: [21.5, 25, 24, 23, 22], 2030: [21.5, 25, 24, 23, 22], 2031: [21.5, 25, 24, 23, 22], 2032: [21.5, 25, 24, 23, 22], 2033: [21.5, 25, 24, 23, 22] },
    ibs: { 2027: [0.24, 0.27, 0.26, 0.25, 0.24], 2029: [4.45, 4, 4, 4, 4], 2030: [8.9, 8, 8, 8, 8], 2031: [13.35, 12, 12, 12, 12], 2032: [17.8, 16, 16, 16, 16], 2033: [44.5, 40, 40, 40, 40] },
    tetoIss: { 2027: [12.5, 5, 36.27, 0.4], 2029: [12.5, 4.5, 34.38, 6.25], 2030: [12.5, 4, 32.35, 11.76], 2031: [12.5, 3.5, 30.56, 16.67], 2032: [12.5, 3, 28.95, 21.05] },
  },
  V: {
    anexoLc214: 'XXII',
    nominal: [15.5, 18, 19.5, 20.5, 23],
    deduzir: [0, 4500, 9900, 17100, 62100],
    cbs: { 2027: [16.96, 16.96, 17.95, 18.94, 16.96], 2029: [17.15, 17.15, 18.15, 19.15, 17.15], 2030: [17.15, 17.15, 18.15, 19.15, 17.15], 2031: [17.15, 17.15, 18.15, 19.15, 17.15], 2032: [17.15, 17.15, 18.15, 19.15, 17.15], 2033: [17.15, 17.15, 18.15, 19.15, 17.15] },
    ibs: { 2027: [0.19, 0.19, 0.2, 0.21, 0.19], 2029: [1.4, 1.7, 1.9, 2.1, 2.35], 2030: [2.8, 3.4, 3.8, 4.2, 4.7], 2031: [4.2, 5.1, 5.7, 6.3, 7.05], 2032: [5.6, 6.8, 7.6, 8.4, 9.4], 2033: [14, 17, 19, 21, 23.5] },
  },
};

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/**
 * DAS de uma venda: alíquota efetiva = (receita de 12 meses × alíquota nominal − parcela a deduzir) ÷ receita de 12 meses (LC 123/2006, art. 18, § 1º-A).
 * Em 2026 não há CBS nem IBS no DAS (LC 214/2025, art. 348, III, "c").
 */
export function calcularDas({ valor, ano, anexo = 'I', receita12m = 180000 }) {
  const id = Object.hasOwn(ANEXOS_SIMPLES, String(anexo).toUpperCase()) ? String(anexo).toUpperCase() : 'I';
  const a = ANEXOS_SIMPLES[id];
  const informada = Number(receita12m);
  const pedida = Number.isFinite(informada) && informada > 0 ? informada : 180000;
  const receita = Math.min(pedida, RECEITA_MAX_SIMPLES);
  const i = FAIXAS_SIMPLES.findIndex((limite) => receita <= limite);
  const efetiva = (receita * (a.nominal[i] / 100) - a.deduzir[i]) / receita * 100;
  const vigencia = ano >= 2027 ? (ano === 2028 ? 2027 : Math.min(2033, ano)) : null;
  let cbsPct = 0; // alíquota efetiva sobre a venda, em %
  let ibsPct = 0;
  if (vigencia) {
    const teto = i === 4 ? a.tetoIss?.[vigencia] : null;
    if (teto && efetiva > teto[0]) {
      cbsPct = ((efetiva - teto[1]) * teto[2]) / 100;
      ibsPct = ((efetiva - teto[1]) * teto[3]) / 100;
    } else {
      cbsPct = (efetiva * a.cbs[vigencia][i]) / 100;
      ibsPct = (efetiva * a.ibs[vigencia][i]) / 100;
    }
  }
  const total = r2((valor * efetiva) / 100);
  const valorCBS = r2((valor * cbsPct) / 100);
  const valorIBS = r2((valor * ibsPct) / 100);
  return { anexo: id, faixa: i + 1, receita12m: receita, acimaDoLimite: pedida > RECEITA_MAX_SIMPLES, efetivaPct: r2(efetiva), total, valorCBS, valorIBS, restante: r2(total - valorCBS - valorIBS) };
}
