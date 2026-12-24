// Motor determinístico da Reforma Tributária (EC 132/2023, LC 214/2025 e LC 227/2026).
// Inclui: transição anual 2026–2033 (com -0,1 p.p. na CBS em 2027–2028 conforme LC 214 art. 347),
// separação IBS-UF / IBS-Mun, Simples Nacional integrado vs híbrido (tabelas oficiais em simples.js), créditos B2B,
// comparativo Antes × Depois (por dentro ↔ por fora) e Cashback CadÚnico (CBS 2027+, IBS 2029+).

import { calcularDas } from './simples.js';

/** Alíquotas de referência da CBS já fixadas pelo Senado; nos outros anos o simulador usa a estimativa editável. */
export const CBS_REFERENCIA_FIXADA = {
  2027: { pct: 10.5, ato: 'Resolução do Senado nº 61/2026' },
};
export const CBS_ESTIMADA_PCT = 8.8;
export const IBS_ESTIMADA_PCT = 17.7;

/** CBS de referência usada quando a pessoa não informa outra. 2028 ainda não foi fixada: segue a de 2027, último valor oficial. */
export function cbsReferenciaDoAno(ano) {
  const a = Number(ano);
  return CBS_REFERENCIA_FIXADA[a]?.pct ?? (a === 2028 ? CBS_REFERENCIA_FIXADA[2027].pct : CBS_ESTIMADA_PCT);
}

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

const pctBr = (n) => `${String(n).replace('.', ',')}%`;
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
  cbsRefPct = '', // vazio: a do ano (fixada pelo Senado ou estimativa)
  ibsRefPct = IBS_ESTIMADA_PCT,
  reducaoPct = 0,
  isPct = 0,
  regime = 'regular',
  cadUnico = false,
  categoriaCashback = 'geral', // 'gas' | 'energia_agua' | 'geral'
  aliquotaIcmsIssLegadoPct = 0, // opcional para comparativo Antes x Depois
  aliquotaPisCofinsLegadoPct = 0, // opcional para comparativo Antes x Depois (extintos em 2027)
  anexoSimples = 'I', // anexo da LC 123/2006 (I a V), só nos regimes do Simples
  receita12m = 180000, // receita bruta dos 12 meses anteriores (R$), só nos regimes do Simples
  percentualInsumosB2B = 0, // % do valor gasto em insumos com crédito pleno B2B
} = {}) {
  const base = numSeguro(valor, 0, 0);
  const anoVal = ANOS_VALIDOS.includes(Number(ano)) ? Number(ano) : 2033;
  const cbsRef = numSeguro(cbsRefPct, cbsReferenciaDoAno(anoVal), 0, 60);
  const ibsRef = numSeguro(ibsRefPct, IBS_ESTIMADA_PCT, 0, 60);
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
    notaAno = '2026 (ano-teste, LC 214 arts. 343 a 348): destaque de 0,9% CBS + 0,1% IBS (só estadual), compensável com PIS/COFINS ou dispensado mediante cumprimento das obrigações acessórias.';
  } else if (anoVal === 2027 || anoVal === 2028) {
    // LC 214/2025 art. 347: em 2027 e 2028 a alíquota da CBS é reduzida em 0,1 p.p.; o IBS é de 0,05% estadual + 0,05% municipal (art. 344).
    const fixada = CBS_REFERENCIA_FIXADA[anoVal];
    const origem = fixada?.pct === cbsRef ? fixada.ato : fixada ? `informada; a fixada é ${pctBr(fixada.pct)}` : 'ainda não fixada pelo Senado';
    cbsAliq = Math.max(0, cbsRef - 0.1) * fatorRed;
    ibsAliq = 0.1 * fatorRed;
    notaAno = `${anoVal} (LC 214 arts. 344 e 347): sem PIS/COFINS; CBS de referência ${pctBr(cbsRef)} (${origem}) menos 0,1 p.p.; IBS 0,1% (0,05% UF + 0,05% Mun); com Imposto Seletivo; ICMS e ISS integrais.`;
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

  // Parte do estado no IBS: 2026 é só estadual (art. 343); 2027–2028 é 0,05% + 0,05% (art. 344); de 2029 em diante a divisão é indicativa
  // (aprox. 60% UF e 40% Mun), porque as alíquotas de referência de cada um ainda não foram fixadas.
  const parteUf = anoVal === 2026 ? 1 : anoVal === 2027 || anoVal === 2028 ? 0.5 : 0.6;

  // LC 214/2025 art. 12: Imposto Seletivo integra a base de cálculo de IBS e CBS
  const valorIS = r2(base * (isAliq / 100));
  const noDas = regime === 'simples';
  const baseIbsCbs = noDas ? base : r2(base + valorIS); // no Simples o IS não compõe a receita bruta sobre a qual o DAS é calculado

  // Regime Regular vs Simples Nacional Integrado vs Simples Híbrido
  const hibrido = regime === 'simples_hibrido';
  const das = noDas || hibrido ? calcularDas({ valor: base, ano: anoVal, anexo: anexoSimples, receita12m }) : null;
  if (hibrido && anoVal === 2026) { cbsAliq = 0; ibsAliq = 0; } // LC 214/2025 art. 348, III, "c": alíquotas-teste não valem para optantes do Simples
  const valorCBS = noDas ? das.valorCBS : r2(baseIbsCbs * (cbsAliq / 100));
  const valorIBS = noDas ? das.valorIBS : r2(baseIbsCbs * (ibsAliq / 100));
  const creditoTransferidoComprador = r2(valorCBS + valorIBS);
  let notaRegime = '';
  if (das) {
    const limite = das.acimaDoLimite ? ' Conta limitada a R$ 3,6 milhões de receita: acima disso IBS, ICMS e ISS saem do DAS (LC 123, art. 13-A).' : '';
    if (anoVal === 2026) {
      notaAno = '2026 (ano-teste, LC 214 arts. 343 a 348): as alíquotas-teste (0,9% CBS + 0,1% IBS) valem para o regime regular.';
      notaRegime = `Simples Nacional em 2026 (LC 214 art. 348): as alíquotas-teste de CBS e IBS não se aplicam a optantes; segue apenas o DAS.${limite}`;
    } else if (noDas) {
      notaAno = `${anoVal}: a CBS e o IBS são pagos dentro do DAS, pelas tabelas da LC 123/2006 (redação da LC 214/2025); a alíquota de referência não se aplica.`;
      notaRegime = `Simples Nacional (tudo no DAS): o comprador B2B só aproveita o IBS e a CBS pagos no DAS; para crédito integral, há o Regime Híbrido (LC 214 art. 41).${red > 0 ? ' As tabelas do DAS não mudam com a redução legal do item.' : ''}${limite}`;
    } else {
      notaRegime = `Simples Nacional Híbrido (LC 214 art. 41): IBS e CBS por fora, com crédito integral para clientes B2B; os demais tributos ficam no DAS.${limite}`;
    }
  } else {
    notaRegime = 'Regime Regular (Lucro Real / Presumido): IBS e CBS por fora, com crédito amplo nas compras B2B. IRPJ, CSLL e folha não entram nesta conta.';
  }

  // Tributos legados remanescentes no ano da transição (quando informados para comparativo Antes x Depois)
  const fatorLegadoIcms = FATOR_LEGADO_ICMS_ISS_ANO[anoVal];
  const fatorLegadoPis = anoVal === 2026 ? 1.0 : 0.0;
  const valorLegadoRemanescente =
    das // no Simples, ICMS e ISS já estão dentro do DAS
      ? 0
      : r2(base * ((icmsIssLegado * fatorLegadoIcms + pisCofinsLegado * fatorLegadoPis) / 100));

  // Crédito B2B sobre insumos (não cumulatividade plena no regime regular/híbrido)
  const creditoInsumosB2B =
    noDas || insumosPct <= 0
      ? 0
      : r2(base * (insumosPct / 100) * ((cbsAliq + ibsAliq) / 100));

  const totalIbsCbs = r2(valorCBS + valorIBS);
  const totalTributosBruto = noDas
    ? r2(das.total + valorIS)
    : r2(totalIbsCbs + valorIS + valorLegadoRemanescente + (das?.restante || 0));
  const totalTributosLiquido = r2(Math.max(0, totalTributosBruto - creditoInsumosB2B));
  const totalComTributos = noDas ? r2(base + valorIS) : r2(base + totalIbsCbs + valorIS);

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
  const pctDaBase = (v) => (base > 0 ? (v / base) * 100 : 0);
  const cbsEf = noDas ? pctDaBase(valorCBS) : cbsAliq;
  const ibsEf = noDas ? pctDaBase(valorIBS) : ibsAliq;
  // Parte do estado e do município em reais, pela proporção exata (as alíquotas do retorno já vêm arredondadas). A soma fecha com o IBS.
  const valorIBSUf = r2(valorIBS * parteUf);

  return {
    base,
    ano: anoVal,
    regime,
    reducaoPct: red,
    cbsAliqEfetiva: r2(cbsEf),
    ibsAliqEfetiva: r2(ibsEf),
    ibsUfAliqEfetiva: r2(ibsEf * parteUf),
    ibsMunAliqEfetiva: r2(ibsEf * (1 - parteUf)),
    aliquotaIbsCbsEfetiva: r2(cbsEf + ibsEf),
    aliquotaTotalEfetiva: r2(base > 0 ? pctDaBase(totalTributosBruto) : cbsAliq + ibsAliq + isAliq), // valor ÷ base: com IS ou ICMS/ISS antigo, somar alíquotas não bate com o total
    isAliq,
    baseIbsCbs,
    valorCBS,
    valorIBS,
    valorIBSUf,
    valorIBSMun: r2(valorIBS - valorIBSUf),
    valorIS,
    valorLegadoRemanescente,
    creditoInsumosB2B,
    das,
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

const formulaDas = ({ base, das }) => `DAS = ${base.toFixed(2)} × ${das.efetivaPct}% (Anexo ${das.anexo}, ${das.faixa}ª faixa) = ${das.total.toFixed(2)}`;
const baseLegalDas = ({ ano, das }) => (ano === 2026 ? 'LC 214/2025, art. 348' : `LC 123/2006, art. 18 e Anexo ${das.anexo}`);

/** Gera memória de cálculo determinística passo a passo a partir de um resultado de simularOperacao(). */
export function memoriaCalculo(s) {
  if (!s || typeof s !== 'object') return [];
  const passos = [];
  if (s.valorIS > 0) {
    passos.push({
      id: 'is',
      formula: `${s.base.toFixed(2)} × ${s.isAliq}% = ${s.valorIS.toFixed(2)}${s.regime === 'simples' ? '' : ` → base IBS/CBS = ${s.baseIbsCbs.toFixed(2)}`}`,
      baseLegal: 'LC 214/2025, art. 12',
    });
  } else {
    passos.push({
      id: 'base',
      formula: `Base IBS/CBS = ${s.baseIbsCbs.toFixed(2)}${s.reducaoPct > 0 ? ` (redução legal de ${s.reducaoPct}%)` : ''}`,
      baseLegal: 'LC 214/2025, arts. 12 e 126–146',
    });
  }
  if (s.regime === 'simples' || (s.das && s.ano === 2026)) {
    passos.push({
      id: 'simples',
      formula: `${formulaDas(s)}${s.ano === 2026 ? '' : ` · CBS no DAS = ${s.valorCBS.toFixed(2)} · IBS no DAS = ${s.valorIBS.toFixed(2)} · crédito do comprador B2B = ${s.creditoTransferidoComprador.toFixed(2)}`}`,
      baseLegal: baseLegalDas(s),
    });
  } else {
    passos.push({
      id: 'cbs_ibs',
      formula: `CBS ${s.cbsAliqEfetiva}% = ${s.valorCBS.toFixed(2)} · IBS ${s.ibsAliqEfetiva}% (UF ${s.ibsUfAliqEfetiva}% + Mun ${s.ibsMunAliqEfetiva}%) = ${s.valorIBS.toFixed(2)}`,
      baseLegal: s.ano === 2027 || s.ano === 2028 ? 'LC 214/2025, arts. 344 e 347 (-0,1 p.p. CBS)' : s.ano === 2026 ? 'LC 214/2025, arts. 343–348' : 'EC 132/2023 e LC 214/2025',
    });
    if (s.regime === 'simples_hibrido') {
      passos.push({
        id: 'hibrido',
        formula: `${formulaDas(s)}, menos CBS e IBS do DAS = ${s.das.restante.toFixed(2)}`,
        baseLegal: baseLegalDas(s),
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
