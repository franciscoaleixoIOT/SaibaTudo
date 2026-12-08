// Simulador determinístico de IBS, CBS, Imposto Seletivo (IS) e Cashback (EC 132/2023 + LC 214/2025).
// Fórmula "por fora" aderente às expressões oficiais da Calculadora MIT da Receita Federal (TRATAMENTO_TRIBUTARIO):
//   aliquotaEfetiva = aliquotaReferencia * (1 - reducaoPct / 100)
//   valorTributo    = baseCalculo * (aliquotaEfetiva / 100)

const FATOR_IBS_ANO = {
  2026: 0,    // ano-teste fixo 0,1%
  2027: 0,    // alíquota-teste 0,1%
  2028: 0,    // alíquota-teste 0,1%
  2029: 0.1,
  2030: 0.2,
  2031: 0.3,
  2032: 0.4,
  2033: 1.0,
};

function r2(x) {
  return Math.round((Number(x) + Number.EPSILON) * 100) / 100;
}

/**
 * Simula uma operação de consumo conforme ano de transição (2026-2033), alíquotas de referência,
 * percentual de redução legal (0%, 30%, 60%, 100%), Imposto Seletivo e regime (regular vs simples).
 */
export function simularOperacao({
  valor = 1000,
  ano = 2033,
  cbsRefPct = 8.8,
  ibsRefPct = 17.7,
  reducaoPct = 0,
  isPct = 0,
  regime = 'regular',
  cadUnico = false,
  categoriaCashback = 'geral', // 'essencial' (luz/agua/gas/telecom) | 'geral'
} = {}) {
  const base = Math.max(0, Number(valor) || 0);
  const anoVal = Math.min(2033, Math.max(2026, Math.round(Number(ano) || 2033)));
  const red = Math.min(100, Math.max(0, Number(reducaoPct) || 0));
  const fatorRed = 1 - red / 100;

  let cbsAliq = 0;
  let ibsAliq = 0;
  let notaAno = '';

  if (anoVal === 2026) {
    cbsAliq = 0.9 * fatorRed;
    ibsAliq = 0.1 * fatorRed;
    notaAno = 'Ano-teste (2026): 0,9% CBS + 0,1% IBS (compensáveis com PIS/Cofins ou dispensados mediante obrigações acessórias — LC 214/2025 art. 348).';
  } else if (anoVal === 2027 || anoVal === 2028) {
    cbsAliq = (Number(cbsRefPct) || 8.8) * fatorRed;
    ibsAliq = 0.1 * fatorRed;
    notaAno = `${anoVal}: CBS cheia (extinção de PIS/Cofins) + alíquota-teste do IBS (0,1%); ICMS e ISS permanecem em 100%.`;
  } else {
    const fIbs = FATOR_IBS_ANO[anoVal] ?? 1.0;
    cbsAliq = (Number(cbsRefPct) || 8.8) * fatorRed;
    ibsAliq = (Number(ibsRefPct) || 17.7) * fIbs * fatorRed;
    notaAno = anoVal === 2033
      ? 'Vigência plena (2033): ICMS e ISS extintos; CBS e IBS em 100%.'
      : `Transição ${anoVal}: CBS cheia + IBS em ${Math.round(fIbs * 100)}% (ICMS/ISS reduzidos para ${Math.round((1 - fIbs) * 100)}%).`;
  }

  const isAliq = anoVal >= 2027 ? Math.max(0, Number(isPct) || 0) : 0;
  const valorIS = r2(base * (isAliq / 100));
  // LC 214/2025 art. 12: o Imposto Seletivo integra a base de cálculo de IBS e CBS ("por fora" sobre base + IS)
  const baseIbsCbs = r2(base + valorIS);
  const valorCBS = r2(baseIbsCbs * (cbsAliq / 100));
  const valorIBS = r2(baseIbsCbs * (ibsAliq / 100));
  const totalTributos = r2(valorCBS + valorIBS + valorIS);
  const totalComTributos = r2(base + totalTributos);

  let cashbackCBS = 0;
  let cashbackIBS = 0;
  if (cadUnico && isAliq === 0) {
    const pctCbs = categoriaCashback === 'essencial' ? 1.0 : 0.2;
    const pctIbs = 0.2;
    cashbackCBS = r2(valorCBS * pctCbs);
    cashbackIBS = r2(valorIBS * pctIbs);
  }
  const cashbackTotal = r2(cashbackCBS + cashbackIBS);

  return {
    base,
    ano: anoVal,
    regime,
    reducaoPct: red,
    cbsAliqEfetiva: r2(cbsAliq),
    ibsAliqEfetiva: r2(ibsAliq),
    aliquotaTotalEfetiva: r2(cbsAliq + ibsAliq),
    isAliq,
    baseIbsCbs,
    valorCBS,
    valorIBS,
    valorIS,
    totalTributos,
    totalComTributos,
    cashbackCBS,
    cashbackIBS,
    cashbackTotal,
    notaAno,
    notaRegime: regime === 'simples'
      ? 'No Simples Nacional, o contribuinte pode recolher IBS/CBS dentro do DAS (transferindo crédito limitado ao pago no DAS) ou optar pelo regime regular por fora para transferir crédito integral (LC 214/2025 art. 41).'
      : 'No Regime Regular, IBS e CBS são calculados por fora com direito a crédito financeiro amplo na cadeia B2B (não cumulatividade plena).',
  };
}
