// Motor determinístico da Reforma Tributária (EC 132/2023, LC 214/2025 e LC 227/2026).
// Inclui: transição anual 2026–2033 (com -0,1 p.p. na CBS em 2027–2028 conforme LC 214 art. 346),
// separação IBS-UF / IBS-Mun, Simples Nacional integrado vs híbrido, créditos B2B,
// comparativo Antes × Depois (por dentro ↔ por fora) e Cashback CadÚnico (CBS 2027+, IBS 2029+).

export const FATOR_IBS_ANO = {
  2026: 0.0,
  2027: 0.0,
  2028: 0.0,
  2029: 0.1,
  2030: 0.2,
  2031: 0.3,
  2032: 0.4,
  2033: 1.0,
};

export const FATOR_LEGADO_ICMS_ISS_ANO = {
  2026: 1.0,
  2027: 1.0,
  2028: 1.0,
  2029: 0.9,
  2030: 0.8,
  2031: 0.7,
  2032: 0.6,
  2033: 0.0,
};

export const ANOS_VALIDOS = Object.keys(FATOR_IBS_ANO).map(Number);

const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function numSeguro(val, padrao, min = 0, max = 1e12) {
  if (val === '' || val === null || val === undefined) return padrao;
  const n = Number(val);
  if (!Number.isFinite(n)) return padrao;
  return Math.min(max, Math.max(min, n));
}

/** Converte alíquota "por dentro" (ICMS/PIS/COFINS) em equivalente "por fora" (IBS/CBS). */
export function porDentroParaPorFora(aliqPorDentroPct) {
  const a = numSeguro(aliqPorDentroPct, 0, 0, 99.9) / 100;
  return r2((a / (1 - a)) * 100);
}

/** Converte alíquota "por fora" (IBS/CBS) em equivalente "por dentro". */
export function porForaParaPorDentro(aliqPorForaPct) {
  const a = numSeguro(aliqPorForaPct, 0, 0, 500) / 100;
  return r2((a / (1 + a)) * 100);
}

export function simularOperacao({
  valor = 1000,
  ano = 2033,
  cbsRefPct = 8.8,
  ibsRefPct = 17.7,
  reducaoPct = 0,
  isPct = 0,
  regime = 'regular',
  cadUnico = false,
  categoriaCashback = 'geral', // 'gas' | 'energia_agua' | 'geral'
  aliquotaIcmsIssLegadoPct = 0, // opcional para comparativo Antes x Depois
  aliquotaPisCofinsLegadoPct = 0, // opcional para comparativo Antes x Depois (extintos em 2027)
  aliquotaDasSimplesPct = 8.0, // faixa estimada do DAS quando regime === 'simples'
  parcelaIbsCbsNoDasPct = 35.0, // % do DAS correspondente a ICMS/ISS/PIS/COFINS (estimativa)
  percentualInsumosB2B = 0, // % do valor gasto em insumos com crédito pleno B2B
} = {}) {
  const base = numSeguro(valor, 0, 0);
  const anoVal = ANOS_VALIDOS.includes(Number(ano)) ? Number(ano) : 2033;
  const cbsRef = numSeguro(cbsRefPct, 8.8, 0, 60);
  const ibsRef = numSeguro(ibsRefPct, 17.7, 0, 60);
  const red = numSeguro(reducaoPct, 0, 0, 100);
  const fatorRed = 1 - red / 100;
  const isAliq = anoVal >= 2027 ? numSeguro(isPct, 0, 0, 200) : 0;
  const icmsIssLegado = numSeguro(aliquotaIcmsIssLegadoPct, 0, 0, 40);
  const pisCofinsLegado = numSeguro(aliquotaPisCofinsLegadoPct, 0, 0, 25);
  const insumosPct = numSeguro(percentualInsumosB2B, 0, 0, 100);

  let cbsAliq = 0;
  let ibsAliq = 0;
  let notaAno = '';

  if (anoVal === 2026) {
    cbsAliq = 0.9 * fatorRed;
    ibsAliq = 0.1 * fatorRed;
    notaAno = '2026 (ano-teste, LC 214 art. 343–348): destaque de 0,9% CBS + 0,1% IBS compensável com PIS/COFINS ou dispensado mediante cumprimento das obrigações acessórias.';
  } else if (anoVal === 2027 || anoVal === 2028) {
    // LC 214/2025 art. 346: em 2027 e 2028 a alíquota da CBS é reduzida em 0,1 p.p. para compensar o IBS estadual (0,05%) + municipal (0,05%).
    cbsAliq = Math.max(0, cbsRef - 0.1) * fatorRed;
    ibsAliq = 0.1 * fatorRed;
    notaAno = `${anoVal} (LC 214 art. 346): extinção de PIS/COFINS, entrada da CBS (referência menos 0,1 p.p.) + Imposto Seletivo + 0,1% IBS (0,05% UF + 0,05% Mun); ICMS e ISS seguem integrais (100%).`;
  } else if (anoVal >= 2029 && anoVal <= 2032) {
    const f = FATOR_IBS_ANO[anoVal];
    const icmsRem = Math.round(FATOR_LEGADO_ICMS_ISS_ANO[anoVal] * 100);
    cbsAliq = cbsRef * fatorRed;
    ibsAliq = ibsRef * f * fatorRed;
    notaAno = `${anoVal} (transição gradual): CBS integral, IBS em ${Math.round(f * 100)}% da alíquota de referência e ICMS/ISS remanescentes em ${icmsRem}%.`;
  } else {
    cbsAliq = cbsRef * fatorRed;
    ibsAliq = ibsRef * fatorRed;
    notaAno = '2033 (vigência plena): extinção definitiva de ICMS e ISS; IBS (UF + Mun) e CBS em 100% da alíquota efetiva (por fora).';
  }

  // Separação indicativa IBS-UF (aprox. 60%) e IBS-Mun (aprox. 40% em 2029+; em 2027–2028 é 0,05% + 0,05%)
  const ibsUfAliq = anoVal === 2027 || anoVal === 2028 ? 0.05 * fatorRed : ibsAliq * 0.6;
  const ibsMunAliq = anoVal === 2027 || anoVal === 2028 ? 0.05 * fatorRed : ibsAliq * 0.4;

  // LC 214/2025 art. 12: Imposto Seletivo integra a base de cálculo de IBS e CBS
  const valorIS = r2(base * (isAliq / 100));
  const baseIbsCbs = r2(base + valorIS);

  // Regime Regular vs Simples Nacional Integrado vs Simples Híbrido
  let valorCBS = r2(baseIbsCbs * (cbsAliq / 100));
  let valorIBS = r2(baseIbsCbs * (ibsAliq / 100));
  let dasIntegradoEstimado = 0;
  let creditoTransferidoComprador = r2(valorCBS + valorIBS);
  let notaRegime = '';

  if (regime === 'simples') {
    const dasPct = numSeguro(aliquotaDasSimplesPct, 8.0, 0, 35);
    const parcelaPct = numSeguro(parcelaIbsCbsNoDasPct, 35.0, 0, 100);
    dasIntegradoEstimado = r2(base * (dasPct / 100));
    if (anoVal === 2026 || red === 100) {
      valorCBS = 0;
      valorIBS = 0;
      creditoTransferidoComprador = 0;
      notaRegime = anoVal === 2026
        ? `Simples Nacional em 2026 (LC 214 art. 348): optantes pelo Simples estão dispensados das alíquotas-teste de 0,9% CBS / 0,1% IBS; segue apenas o DAS estimado (${dasPct}% = R$ ${dasIntegradoEstimado.toFixed(2)}).`
        : `Simples Nacional com redução de 100% (alíquota zero de IBS/CBS): parcela IBS/CBS zerada; demais tributos federais/previdenciários seguem no DAS (estimativa ${dasPct}%).`;
    } else {
      const parcelaConsumoNoDas = r2(dasIntegradoEstimado * (parcelaPct / 100) * fatorRed);
      valorCBS = r2(parcelaConsumoNoDas * 0.35);
      valorIBS = r2(parcelaConsumoNoDas * 0.65);
      creditoTransferidoComprador = parcelaConsumoNoDas;
      notaRegime = `Simples Nacional (recolhimento integrado no DAS — alíquota estimada ${dasPct}% = R$ ${dasIntegradoEstimado.toFixed(2)}): IBS/CBS estimados no DAS (${parcelaConsumoNoDas.toFixed(2)}) limitam o crédito transferido ao comprador B2B. Para transferir crédito integral, é possível optar pelo Regime Híbrido (LC 214 art. 41).`;
    }
  } else if (regime === 'simples_hibrido') {
    notaRegime = 'Simples Nacional Híbrido (LC 214 art. 41): IBS e CBS são apurados por fora no regime regular (gerando crédito integral para clientes B2B), enquanto IRPJ, CSLL, CPP e IPI permanecem no DAS.';
  } else {
    notaRegime = 'Regime Regular (Lucro Real / Presumido): IBS e CBS são calculados por fora com não cumulatividade plena (crédito financeiro amplo nas aquisições B2B).';
  }

  // Tributos legados remanescentes no ano da transição (quando informados para comparativo Antes x Depois)
  const fatorLegadoIcms = FATOR_LEGADO_ICMS_ISS_ANO[anoVal];
  const fatorLegadoPis = anoVal === 2026 ? 1.0 : 0.0;
  const valorLegadoRemanescente =
    regime === 'simples'
      ? 0
      : r2(base * ((icmsIssLegado * fatorLegadoIcms + pisCofinsLegado * fatorLegadoPis) / 100));

  // Crédito B2B sobre insumos (não cumulatividade plena no regime regular/híbrido)
  const creditoInsumosB2B =
    regime === 'simples' || insumosPct <= 0
      ? 0
      : r2(base * (insumosPct / 100) * ((cbsAliq + ibsAliq) / 100));

  const totalIbsCbs = r2(valorCBS + valorIBS);
  const totalTributosBruto = regime === 'simples'
    ? r2(dasIntegradoEstimado + valorIS)
    : r2(totalIbsCbs + valorIS + valorLegadoRemanescente);
  const totalTributosLiquido = r2(Math.max(0, totalTributosBruto - creditoInsumosB2B));
  const totalComTributos = regime === 'simples' ? base : r2(base + totalIbsCbs + valorIS);

  // Cashback CadÚnico (LC 214/2025 arts. 112–123): CBS começa em jan/2027; IBS começa em jan/2029!
  let cashbackCBS = 0;
  let cashbackIBS = 0;
  if (cadUnico && isAliq === 0) {
    if (anoVal >= 2027) {
      const pctCbs =
        categoriaCashback === 'gas' || categoriaCashback === 'energia_agua' || categoriaCashback === 'essencial'
          ? 1.0
          : 0.2;
      cashbackCBS = r2(valorCBS * pctCbs);
    }
    if (anoVal >= 2029) {
      cashbackIBS = r2(valorIBS * 0.2);
    }
  }
  const cashbackTotal = r2(cashbackCBS + cashbackIBS);

  // No Simples o recolhimento é dentro do DAS: a alíquota efetiva é valor ÷ base. Mostrar a de referência ao lado do valor do DAS
  // (ex.: "CBS 8,7%: R$ 9,80" sobre R$ 1.000) contradizia o próprio cálculo, na tela e na evidência enviada à IA.
  const noDas = regime === 'simples';
  const pctDaBase = (v) => (base > 0 ? (v / base) * 100 : 0);
  const cbsEf = noDas ? pctDaBase(valorCBS) : cbsAliq;
  const ibsEf = noDas ? pctDaBase(valorIBS) : ibsAliq;
  // Parte do estado e do município em reais, pela proporção exata (as alíquotas do retorno já vêm arredondadas). A soma fecha com o IBS.
  const valorIBSUf = r2(valorIBS * (!noDas && (anoVal === 2027 || anoVal === 2028) ? 0.5 : 0.6));

  return {
    base,
    ano: anoVal,
    regime,
    reducaoPct: red,
    cbsAliqEfetiva: r2(cbsEf),
    ibsAliqEfetiva: r2(ibsEf),
    ibsUfAliqEfetiva: r2(noDas ? ibsEf * 0.6 : ibsUfAliq),
    ibsMunAliqEfetiva: r2(noDas ? ibsEf * 0.4 : ibsMunAliq),
    aliquotaIbsCbsEfetiva: r2(cbsEf + ibsEf),
    aliquotaTotalEfetiva: r2(noDas ? pctDaBase(totalTributosBruto) : cbsAliq + ibsAliq + isAliq),
    isAliq,
    baseIbsCbs,
    valorCBS,
    valorIBS,
    valorIBSUf,
    valorIBSMun: r2(valorIBS - valorIBSUf),
    valorIS,
    valorLegadoRemanescente,
    creditoInsumosB2B,
    dasIntegradoEstimado,
    creditoTransferidoComprador,
    totalTributos: totalTributosBruto,
    totalTributosLiquido,
    totalComTributos,
    cashbackCBS,
    cashbackIBS,
    cashbackTotal,
    notaAno,
    notaRegime,
  };
}

/** Gera série comparativa completa 2026–2033 (Antes × Depois) para um cenário. */
export function compararTransicao(params = {}) {
  return ANOS_VALIDOS.map((ano) => simularOperacao({ ...params, ano }));
}

/** Compara os 3 regimes (Simples DAS × Simples Híbrido × Regime Regular) para os mesmos parâmetros. */
export function compararRegimes(params = {}) {
  return ['simples', 'simples_hibrido', 'regular'].map((regime) => simularOperacao({ ...params, regime }));
}

/** Gera memória de cálculo determinística passo a passo a partir de um resultado de simularOperacao(). */
export function memoriaCalculo(s) {
  if (!s || typeof s !== 'object') return [];
  const passos = [];
  if (s.valorIS > 0) {
    passos.push({
      id: 'is',
      formula: `${s.base.toFixed(2)} × ${s.isAliq}% = ${s.valorIS.toFixed(2)} → base IBS/CBS = ${s.baseIbsCbs.toFixed(2)}`,
      baseLegal: 'LC 214/2025, art. 12',
    });
  } else {
    passos.push({
      id: 'base',
      formula: `Base IBS/CBS = ${s.baseIbsCbs.toFixed(2)}${s.reducaoPct > 0 ? ` (redução legal de ${s.reducaoPct}%)` : ''}`,
      baseLegal: 'LC 214/2025, arts. 12 e 126–146',
    });
  }
  if (s.regime === 'simples') {
    passos.push({
      id: 'simples',
      formula: `DAS estimado = ${s.dasIntegradoEstimado.toFixed(2)} · CBS/IBS no DAS ≈ ${(s.valorCBS + s.valorIBS).toFixed(2)} · crédito B2B transferível = ${s.creditoTransferidoComprador.toFixed(2)}`,
      baseLegal: s.ano === 2026 ? 'LC 214/2025, art. 348' : 'LC 214/2025, art. 41',
    });
  } else {
    passos.push({
      id: 'cbs_ibs',
      formula: `CBS ${s.cbsAliqEfetiva}% = ${s.valorCBS.toFixed(2)} · IBS ${s.ibsAliqEfetiva}% (UF ${s.ibsUfAliqEfetiva}% + Mun ${s.ibsMunAliqEfetiva}%) = ${s.valorIBS.toFixed(2)}`,
      baseLegal: s.ano === 2027 || s.ano === 2028 ? 'LC 214/2025, art. 346 (-0,1 p.p. CBS)' : s.ano === 2026 ? 'LC 214/2025, arts. 343–348' : 'EC 132/2023 e LC 214/2025',
    });
    if (s.regime === 'simples_hibrido') {
      passos.push({
        id: 'hibrido',
        formula: `Crédito integral transferido ao comprador B2B = ${s.creditoTransferidoComprador.toFixed(2)}`,
        baseLegal: 'LC 214/2025, art. 41',
      });
    }
  }
  if (s.valorLegadoRemanescente > 0) {
    const rotLeg = s.ano === 2026 ? 'Tributos legados remanescentes (ICMS/ISS/PIS/COFINS — 100%)' : `ICMS/ISS remanescente (${Math.round((FATOR_LEGADO_ICMS_ISS_ANO[s.ano] ?? 0) * 100)}%)`;
    passos.push({
      id: 'legado',
      formula: `${rotLeg} = ${s.valorLegadoRemanescente.toFixed(2)}`,
      baseLegal: 'EC 132/2023 (ADCT, arts. 128–130)',
    });
  }
  if (s.creditoInsumosB2B > 0) {
    passos.push({
      id: 'credito',
      formula: `Crédito B2B insumos = -${s.creditoInsumosB2B.toFixed(2)} → carga líquida = ${s.totalTributosLiquido.toFixed(2)}`,
      baseLegal: 'LC 214/2025, arts. 47–57',
    });
  }
  if (s.cashbackTotal > 0) {
    passos.push({
      id: 'cashback',
      formula: `Devolução CadÚnico: CBS ${s.cashbackCBS.toFixed(2)} + IBS ${s.cashbackIBS.toFixed(2)} = -${s.cashbackTotal.toFixed(2)}`,
      baseLegal: 'LC 214/2025, arts. 112–123',
    });
  }
  return passos;
}
