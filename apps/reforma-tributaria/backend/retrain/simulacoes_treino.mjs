// Exemplos de treino do botão "Explicar esta simulação com IA": o corpo sai do handler REAL de api/ask.js (fetch capturado, nada sai da
// máquina) e a resposta-alvo é escrita só com o que está no cálculo enviado. Os números vêm de simularOperacao; o texto, das frases abaixo.
// Quem aprova é o verificador de produção (gerar_dataset.py chama verificar_producao.mjs, como nos outros tipos).
//
// Uso (de dentro de apps/reforma-tributaria):  node backend/retrain/simulacoes_treino.mjs [--n 260] [--semente 2026]
// Saída (stdout, JSON): [{ q, idioma, modo, perfil, simulacao, enviado, alvo }]
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const importar = (rel) => import(pathToFileURL(path.join(APP, rel)).href);
const arg = (nome, padrao) => { const i = process.argv.indexOf(nome); return i >= 0 ? Number(process.argv[i + 1]) : padrao; };
const N = arg('--n', 260);

for (const k of ['HF_ASK_SPACE_URL', 'HF_TOKEN', 'MODAL_ASK_KEY', 'MODAL_ASK_SECRET', 'MODAL_ASK_BEARER']) delete process.env[k];
process.env.ASK_ENABLED = '1';
process.env.MODAL_ASK_URL = 'http://gerador-dataset.invalid/ask';
let capturado = null;
globalThis.fetch = async (_url, init = {}) => {
  try { capturado = JSON.parse(init.body); } catch { capturado = null; }
  return new Response(JSON.stringify({ ok: false, error: 'gerador_dataset' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
const { criarAskHandler } = await importar('api/ask.js');
const { catalogo, fmtMoeda } = await importar('web/src/reforma-tributaria/js/i18n.js');
const { CBS_REFERENCIA_FIXADA, FATOR_IBS_ANO, FATOR_LEGADO_ICMS_ISS_ANO, cbsReferenciaDoAno, compararRegimes, simularOperacao } = await importar('web/src/reforma-tributaria/js/simulador.js');

// ---- sorteio com semente: o mesmo corpus a cada rodada ----
let estado = arg('--semente', 2026) >>> 0;
const rnd = () => { estado = (estado + 0x6d2b79f5) >>> 0; let t = estado; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const um = (l) => l[Math.floor(rnd() * l.length)];
const chance = (p) => rnd() < p;

const CITA = '[calculo-simulador-oficial]';
const n2 = (v, loc) => Number(v).toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DINHEIRO = {
  'pt-BR': (v) => `R$ ${n2(v, 'pt-BR')}`, es: (v) => `R$ ${n2(v, 'pt-BR')}`, de: (v) => `R$ ${n2(v, 'pt-BR')}`,
  en: (v) => `R$ ${n2(v, 'en-US')}`, fr: (v) => `R$ ${n2(v, 'pt-BR').replaceAll('.', ' ')}`,
};
const PCT = { 'pt-BR': (v) => `${String(v).replace('.', ',')}%`, es: (v) => `${String(v).replace('.', ',')}%`, en: (v) => `${v}%`, de: (v) => `${String(v).replace('.', ',')} %`, fr: (v) => `${String(v).replace('.', ',')} %` };

// Frases por idioma. d = números já formatados do cálculo. Cada item pode ter mais de uma redação.
const F = {
  'pt-BR': {
    regime: { regular: 'regime regular', simples: 'Simples Nacional, com tudo no DAS', simples_hibrido: 'Simples Nacional Híbrido' },
    curto: { regular: 'regime regular (sem IRPJ, CSLL e folha)', simples: 'Simples com tudo no DAS', simples_hibrido: 'Simples Híbrido' },
    abre: [(d) => `Numa venda de ${d.base} em ${d.ano}, no ${d.reg}, os tributos calculados somam ${d.tot} (${d.totP}).`, (d) => `Esta simulação mostra uma operação de ${d.base} em ${d.ano}, no ${d.reg}: o total de tributos é de ${d.tot}, ou ${d.totP} do valor.`],
    zero: (d) => `Com a redução legal de 100%, a alíquota de CBS e IBS é zero nesta operação de ${d.base} em ${d.ano}.`,
    is: (d) => `**Imposto Seletivo (${d.isP}):** ${d.is}. Ele entra na base, e a CBS e o IBS passam a ser calculados sobre ${d.baseIbs}.`,
    isDas: (d) => `**Imposto Seletivo (${d.isP}):** ${d.is}, cobrado fora do DAS`,
    anoDas: (d) => `Em ${d.ano}, a CBS e o IBS são pagos dentro do DAS, pelas tabelas do Simples: a alíquota de referência não se aplica.`,
    cbSoCbs: (d) => `**Cashback do CadÚnico:** ${d.cb} de volta, só de CBS`,
    lei: (t) => t.replaceAll(' e ', ' e ').replaceAll('Anexo', 'Anexo'),
    cbs: [(d) => `**CBS (federal), ${d.cbsP}:** ${d.cbs}`, (d) => `**CBS, a parte da União:** ${d.cbsP}, ou ${d.cbs}`],
    ibs: [(d) => `**IBS (estados e municípios), ${d.ibsP}:** ${d.ibs}`, (d) => `**IBS, a parte dos estados e municípios:** ${d.ibsP}, ou ${d.ibs}`],
    divide26: 'em 2026, todo do estado', divide: (d) => `${d.uf} do estado e ${d.mun} do município`, indicativa: 'divisão indicativa',
    das: (d) => `**DAS (Anexo ${d.anexo}, ${d.faixa}ª faixa):** alíquota efetiva de ${d.dasP}, ou ${d.das}`,
    dentro: 'A CBS e o IBS acima já estão dentro do DAS: não são cobrados à parte.',
    resto: (d) => `**DAS sem CBS e IBS:** ${d.resto}, porque esses dois tributos são pagos por fora`,
    leg: (d) => `**ICMS/ISS que ainda restam no ano:** ${d.leg}`,
    ins: (d) => `**Crédito das compras:** ${d.ins}, que reduz a carga para ${d.liq}`,
    op: (d) => `**Total da operação:** ${d.op}`, cred: (d) => `**Crédito para o comprador que é empresa:** ${d.cred}`,
    semCred: '**Crédito para o comprador que é empresa:** não há, porque não há CBS nem IBS nesta conta',
    cb: (d) => `**Cashback do CadÚnico:** ${d.cb} de volta (${d.cbC} de CBS e ${d.cbI} de IBS)`,
    ano: {
      2026: 'O ano de 2026 é de teste: 0,9% de CBS e 0,1% de IBS, valores compensáveis com PIS/COFINS ou dispensados para quem cumpre as obrigações acessórias.',
      simples26: 'Em 2026, as alíquotas-teste de CBS e IBS não se aplicam a quem é optante do Simples. Por isso só o DAS aparece na conta.',
      t27: (d) => `Em ${d.ano} não há mais PIS/COFINS. A CBS é a de referência, ${d.ref}, menos 0,1 ponto percentual, e o IBS é de 0,1%. O ICMS e o ISS seguem integrais.`,
      t29: (d) => `Em ${d.ano} a CBS já é integral, o IBS está em ${d.fI} da alíquota de referência e o ICMS e o ISS ainda valem ${d.fL}.`,
      2033: 'Em 2033 o novo sistema está completo: ICMS e ISS deixam de existir, e a CBS e o IBS valem por inteiro.',
    },
    ref: { fixada: (d) => `A referência de ${d.ref} foi fixada pela Resolução do Senado nº 61/2026.`, informada: (d) => `A referência de ${d.ref} foi informada na simulação; a fixada pelo Senado é de ${d.fix}.`, aberta: (d) => `A referência de ${d.ref} ainda não foi fixada pelo Senado para ${d.ano}: o valor pode mudar.` },
    red: (d) => `A redução legal de ${d.red} já está aplicada nas alíquotas.`, redDas: 'As tabelas do DAS não mudam com a redução legal do item.',
    comp: (d) => `No mesmo ano, a conta seria: ${d.outros.map((o) => `${o.nome}, ${o.liq}, com crédito de ${o.cred} para o comprador`).join('; ')}.`,
    hib: 'No regime híbrido, a CBS e o IBS são pagos por fora e o cliente empresa aproveita o crédito integral (LC 214/2025, art. 41).',
    limita: 'No Simples, o cliente empresa só aproveita a CBS e o IBS pagos no DAS. Para o crédito integral existe o regime híbrido (LC 214/2025, art. 41).',
    fora: 'IRPJ, CSLL e folha não entram nesta conta.', limite: 'A conta para em R$ 3,6 milhões de receita: acima disso, IBS, ICMS e ISS saem do DAS (LC 123, art. 13-A).',
    passos: 'Passo a passo:', apuracao: '**Apuração**', creditos: '**Créditos**', legal: '**Base legal**', atencao: '**Pontos de atenção**', base: (d) => `**Base de cálculo:** ${d.base}`,
  },
  en: {
    regime: { regular: 'regular regime', simples: 'Simples Nacional, with everything inside the DAS', simples_hibrido: 'hybrid Simples Nacional' },
    curto: { regular: 'regular regime (without IRPJ, CSLL and payroll)', simples: 'Simples fully inside the DAS', simples_hibrido: 'hybrid Simples' },
    abre: [(d) => `For a sale of ${d.base} in ${d.ano} under the ${d.reg}, the taxes add up to ${d.tot} (${d.totP}).`, (d) => `This simulation covers a ${d.base} transaction in ${d.ano} under the ${d.reg}: total taxes are ${d.tot}, or ${d.totP} of the amount.`],
    zero: (d) => `With the 100% legal reduction, the CBS and IBS rate is zero for this ${d.base} transaction in ${d.ano}.`,
    is: (d) => `**Selective Tax (${d.isP}):** ${d.is}. It is part of the base, so CBS and IBS are calculated on ${d.baseIbs}.`,
    isDas: (d) => `**Selective Tax (${d.isP}):** ${d.is}, charged outside the DAS`,
    anoDas: (d) => `In ${d.ano}, CBS and IBS are paid inside the DAS, using the Simples tables: the reference rate does not apply.`,
    cbSoCbs: (d) => `**CadÚnico cashback:** ${d.cb} returned, CBS only`,
    lei: (t) => t.replaceAll(' e ', ' and ').replaceAll('Anexo', 'Annex'),
    cbs: [(d) => `**CBS (federal), ${d.cbsP}:** ${d.cbs}`, (d) => `**CBS, the federal share:** ${d.cbsP}, or ${d.cbs}`],
    ibs: [(d) => `**IBS (states and municipalities), ${d.ibsP}:** ${d.ibs}`, (d) => `**IBS, the state and municipal share:** ${d.ibsP}, or ${d.ibs}`],
    divide26: 'all of it goes to the state in 2026', divide: (d) => `${d.uf} for the state and ${d.mun} for the municipality`, indicativa: 'indicative split',
    das: (d) => `**DAS (Annex ${d.anexo}, bracket ${d.faixa}):** effective rate of ${d.dasP}, or ${d.das}`,
    dentro: 'The CBS and IBS above are already inside the DAS: they are not charged separately.',
    resto: (d) => `**DAS without CBS and IBS:** ${d.resto}, because those two taxes are paid outside it`,
    leg: (d) => `**ICMS/ISS still due that year:** ${d.leg}`,
    ins: (d) => `**Credit from purchases:** ${d.ins}, which lowers the burden to ${d.liq}`,
    op: (d) => `**Transaction total:** ${d.op}`, cred: (d) => `**Credit for a business buyer:** ${d.cred}`,
    semCred: '**Credit for a business buyer:** none, because there is no CBS or IBS in this calculation',
    cb: (d) => `**CadÚnico cashback:** ${d.cb} returned (${d.cbC} of CBS and ${d.cbI} of IBS)`,
    ano: {
      2026: 'The year 2026 is a test year: 0.9% CBS and 0.1% IBS, which can be offset against PIS/COFINS or waived for those who meet the reporting obligations.',
      simples26: 'In 2026, the CBS and IBS test rates do not apply to companies in the Simples. That is why only the DAS appears here.',
      t27: (d) => `In ${d.ano} PIS/COFINS no longer exist. CBS is the reference rate, ${d.ref}, minus 0.1 percentage point, and IBS is 0.1%. ICMS and ISS still apply in full.`,
      t29: (d) => `In ${d.ano} CBS applies in full, IBS is at ${d.fI} of its reference rate, and ICMS and ISS still apply at ${d.fL}.`,
      2033: 'In 2033 the new system is complete: ICMS and ISS no longer exist, and CBS and IBS apply in full.',
    },
    ref: { fixada: (d) => `The ${d.ref} reference rate was set by Senate Resolution No. 61/2026.`, informada: (d) => `The ${d.ref} reference rate was entered in the simulation; the one set by the Senate is ${d.fix}.`, aberta: (d) => `The Senate has not yet set the reference rate for ${d.ano}: the ${d.ref} used here may change.` },
    red: (d) => `The ${d.red} legal reduction is already applied to the rates.`, redDas: 'The DAS tables do not change with the legal reduction of the item.',
    comp: (d) => `In the same year, the result would be: ${d.outros.map((o) => `${o.nome}, ${o.liq}, with a credit of ${o.cred} for the buyer`).join('; ')}.`,
    hib: 'Under the hybrid option, CBS and IBS are paid outside the DAS and a business customer gets the full credit (LC 214/2025, art. 41).',
    limita: 'Under the Simples, a business customer can only use the CBS and IBS paid inside the DAS. The hybrid option gives the full credit (LC 214/2025, art. 41).',
    fora: 'IRPJ, CSLL and payroll taxes are not part of this calculation.', limite: 'The calculation stops at R$ 3.6 million of revenue: above that, IBS, ICMS and ISS leave the DAS (LC 123, art. 13-A).',
    passos: 'Step by step:', apuracao: '**Calculation**', creditos: '**Credits**', legal: '**Legal basis**', atencao: '**Points to watch**', base: (d) => `**Tax base:** ${d.base}`,
  },
  es: {
    regime: { regular: 'régimen regular', simples: 'Simples Nacional, con todo dentro del DAS', simples_hibrido: 'Simples Nacional Híbrido' },
    curto: { regular: 'régimen regular (sin IRPJ, CSLL ni nómina)', simples: 'Simples con todo en el DAS', simples_hibrido: 'Simples Híbrido' },
    abre: [(d) => `En una venta de ${d.base} en ${d.ano}, en el ${d.reg}, los tributos calculados suman ${d.tot} (${d.totP}).`, (d) => `Esta simulación muestra una operación de ${d.base} en ${d.ano}, en el ${d.reg}: el total de tributos es de ${d.tot}, o ${d.totP} del valor.`],
    zero: (d) => `Con la reducción legal del 100%, la alícuota de CBS e IBS es cero en esta operación de ${d.base} en ${d.ano}.`,
    is: (d) => `**Impuesto Selectivo (${d.isP}):** ${d.is}. Entra en la base, y la CBS y el IBS se calculan sobre ${d.baseIbs}.`,
    isDas: (d) => `**Impuesto Selectivo (${d.isP}):** ${d.is}, cobrado fuera del DAS`,
    anoDas: (d) => `En ${d.ano}, la CBS y el IBS se pagan dentro del DAS, con las tablas del Simples: la alícuota de referencia no se aplica.`,
    cbSoCbs: (d) => `**Cashback del CadÚnico:** ${d.cb} de vuelta, solo de CBS`,
    lei: (t) => t.replaceAll(' e ', ' y ').replaceAll('Anexo', 'Anexo'),
    cbs: [(d) => `**CBS (federal), ${d.cbsP}:** ${d.cbs}`, (d) => `**CBS, la parte federal:** ${d.cbsP}, o ${d.cbs}`],
    ibs: [(d) => `**IBS (estados y municipios), ${d.ibsP}:** ${d.ibs}`, (d) => `**IBS, la parte de los estados y municipios:** ${d.ibsP}, o ${d.ibs}`],
    divide26: 'en 2026, todo del estado', divide: (d) => `${d.uf} del estado y ${d.mun} del municipio`, indicativa: 'división indicativa',
    das: (d) => `**DAS (Anexo ${d.anexo}, tramo ${d.faixa}):** alícuota efectiva de ${d.dasP}, o ${d.das}`,
    dentro: 'La CBS y el IBS de arriba ya están dentro del DAS: no se cobran aparte.',
    resto: (d) => `**DAS sin CBS ni IBS:** ${d.resto}, porque esos dos tributos se pagan por fuera`,
    leg: (d) => `**ICMS/ISS que todavía quedan en el año:** ${d.leg}`,
    ins: (d) => `**Crédito de las compras:** ${d.ins}, que reduce la carga a ${d.liq}`,
    op: (d) => `**Total de la operación:** ${d.op}`, cred: (d) => `**Crédito para el comprador que es empresa:** ${d.cred}`,
    semCred: '**Crédito para el comprador que es empresa:** no hay, porque no hay CBS ni IBS en esta cuenta',
    cb: (d) => `**Cashback del CadÚnico:** ${d.cb} de vuelta (${d.cbC} de CBS y ${d.cbI} de IBS)`,
    ano: {
      2026: 'El año 2026 es de prueba: 0,9% de CBS y 0,1% de IBS, valores compensables con PIS/COFINS o dispensados para quien cumple las obligaciones accesorias.',
      simples26: 'En 2026, las alícuotas de prueba de CBS e IBS no se aplican a las empresas del Simples. Por eso solo aparece el DAS.',
      t27: (d) => `En ${d.ano} ya no existen PIS/COFINS. La CBS es la de referencia, ${d.ref}, menos 0,1 punto porcentual, y el IBS es del 0,1%. El ICMS y el ISS siguen completos.`,
      t29: (d) => `En ${d.ano} la CBS ya es completa, el IBS está en el ${d.fI} de la alícuota de referencia y el ICMS y el ISS todavía valen el ${d.fL}.`,
      2033: 'En 2033 el nuevo sistema está completo: el ICMS y el ISS dejan de existir, y la CBS y el IBS valen por entero.',
    },
    ref: { fixada: (d) => `La referencia del ${d.ref} fue fijada por la Resolución del Senado nº 61/2026.`, informada: (d) => `La referencia del ${d.ref} fue informada en la simulación; la fijada por el Senado es del ${d.fix}.`, aberta: (d) => `El Senado todavía no fijó la referencia para ${d.ano}: el ${d.ref} usado aquí puede cambiar.` },
    red: (d) => `La reducción legal del ${d.red} ya está aplicada en las alícuotas.`, redDas: 'Las tablas del DAS no cambian con la reducción legal del producto.',
    comp: (d) => `En el mismo año, la cuenta sería: ${d.outros.map((o) => `${o.nome}, ${o.liq}, con crédito de ${o.cred} para el comprador`).join('; ')}.`,
    hib: 'En el régimen híbrido, la CBS y el IBS se pagan por fuera y el cliente empresa aprovecha el crédito completo (LC 214/2025, art. 41).',
    limita: 'En el Simples, el cliente empresa solo aprovecha la CBS y el IBS pagados en el DAS. Para el crédito completo existe el régimen híbrido (LC 214/2025, art. 41).',
    fora: 'IRPJ, CSLL y nómina no entran en esta cuenta.', limite: 'La cuenta se detiene en R$ 3,6 millones de ingresos: por encima, el IBS, el ICMS y el ISS salen del DAS (LC 123, art. 13-A).',
    passos: 'Paso a paso:', apuracao: '**Cálculo**', creditos: '**Créditos**', legal: '**Base legal**', atencao: '**Puntos de atención**', base: (d) => `**Base de cálculo:** ${d.base}`,
  },
  de: {
    regime: { regular: 'in der Regelbesteuerung', simples: 'im Simples Nacional, mit allem im DAS', simples_hibrido: 'im hybriden Simples Nacional' },
    curto: { regular: 'Regelbesteuerung (ohne IRPJ, CSLL und Lohnabgaben)', simples: 'Simples mit allem im DAS', simples_hibrido: 'hybrides Simples' },
    abre: [(d) => `Bei einem Verkauf über ${d.base} im Jahr ${d.ano} ${d.reg} ergeben die Steuern zusammen ${d.tot} (${d.totP}).`, (d) => `Diese Simulation zeigt einen Umsatz von ${d.base} im Jahr ${d.ano} ${d.reg}: Die Steuern betragen insgesamt ${d.tot}, also ${d.totP} des Betrags.`],
    zero: (d) => `Mit der gesetzlichen Ermäßigung von 100 % ist der Satz von CBS und IBS für diesen Umsatz von ${d.base} im Jahr ${d.ano} null.`,
    is: (d) => `**Selektive Steuer (${d.isP}):** ${d.is}. Sie gehört zur Bemessungsgrundlage, und CBS und IBS werden auf ${d.baseIbs} berechnet.`,
    isDas: (d) => `**Selektive Steuer (${d.isP}):** ${d.is}, außerhalb des DAS erhoben`,
    anoDas: (d) => `Im Jahr ${d.ano} werden CBS und IBS im DAS nach den Simples-Tabellen gezahlt: Der Referenzsatz gilt hier nicht.`,
    cbSoCbs: (d) => `**Cashback für CadÚnico-Familien:** ${d.cb} zurück, nur CBS`,
    lei: (t) => t.replaceAll(' e ', ' und ').replaceAll('Anexo', 'Anhang'),
    cbs: [(d) => `**CBS (Bund), ${d.cbsP}:** ${d.cbs}`, (d) => `**CBS, der Anteil des Bundes:** ${d.cbsP}, also ${d.cbs}`],
    ibs: [(d) => `**IBS (Bundesstaaten und Gemeinden), ${d.ibsP}:** ${d.ibs}`, (d) => `**IBS, der Anteil der Bundesstaaten und Gemeinden:** ${d.ibsP}, also ${d.ibs}`],
    divide26: 'im Jahr 2026 ganz für den Bundesstaat', divide: (d) => `${d.uf} für den Bundesstaat und ${d.mun} für die Gemeinde`, indicativa: 'Aufteilung nur als Anhaltspunkt',
    das: (d) => `**DAS (Anhang ${d.anexo}, Stufe ${d.faixa}):** effektiver Satz von ${d.dasP}, also ${d.das}`,
    dentro: 'CBS und IBS sind bereits im DAS enthalten und werden nicht zusätzlich erhoben.',
    resto: (d) => `**DAS ohne CBS und IBS:** ${d.resto}, weil diese beiden Steuern außerhalb gezahlt werden`,
    leg: (d) => `**ICMS/ISS, die in dem Jahr noch anfallen:** ${d.leg}`,
    ins: (d) => `**Vorsteuer aus Einkäufen:** ${d.ins}, die Last sinkt damit auf ${d.liq}`,
    op: (d) => `**Gesamtbetrag des Umsatzes:** ${d.op}`, cred: (d) => `**Gutschrift für den Käufer, wenn er ein Unternehmen ist:** ${d.cred}`,
    semCred: '**Gutschrift für den Käufer:** keine, weil in dieser Rechnung weder CBS noch IBS anfällt',
    cb: (d) => `**Cashback für CadÚnico-Familien:** ${d.cb} zurück (${d.cbC} CBS und ${d.cbI} IBS)`,
    ano: {
      2026: 'Das Jahr 2026 ist ein Testjahr: 0,9 % CBS und 0,1 % IBS. Die Beträge können mit PIS/COFINS verrechnet werden oder entfallen, wenn die Meldepflichten erfüllt sind.',
      simples26: 'Im Jahr 2026 gelten die Testsätze von CBS und IBS nicht für Unternehmen im Simples. Deshalb steht hier nur das DAS.',
      t27: (d) => `Im Jahr ${d.ano} gibt es PIS/COFINS nicht mehr. Die CBS ist der Referenzsatz von ${d.ref} minus 0,1 Prozentpunkte, und die IBS beträgt 0,1 %. ICMS und ISS gelten weiter in voller Höhe.`,
      t29: (d) => `Im Jahr ${d.ano} gilt die CBS voll, die IBS liegt bei ${d.fI} des Referenzsatzes, und ICMS und ISS gelten noch zu ${d.fL}.`,
      2033: 'Im Jahr 2033 ist das neue System vollständig: ICMS und ISS gibt es nicht mehr, und CBS und IBS gelten in voller Höhe.',
    },
    ref: { fixada: (d) => `Der Referenzsatz von ${d.ref} wurde mit der Senatsresolution Nr. 61/2026 festgelegt.`, informada: (d) => `Der Referenzsatz von ${d.ref} wurde in der Simulation eingegeben; der vom Senat festgelegte Satz ist ${d.fix}.`, aberta: (d) => `Der Senat hat den Referenzsatz für ${d.ano} noch nicht festgelegt: Die hier verwendeten ${d.ref} können sich ändern.` },
    red: (d) => `Die gesetzliche Ermäßigung von ${d.red} ist in den Sätzen schon berücksichtigt.`, redDas: 'Die DAS-Tabellen ändern sich durch die gesetzliche Ermäßigung des Produkts nicht.',
    comp: (d) => `Im selben Jahr wäre das Ergebnis: ${d.outros.map((o) => `${o.nome}, ${o.liq}, mit einer Gutschrift von ${o.cred} für den Käufer`).join('; ')}.`,
    hib: 'Bei der hybriden Option werden CBS und IBS außerhalb des DAS gezahlt, und ein Geschäftskunde erhält die volle Gutschrift (LC 214/2025, Art. 41).',
    limita: 'Im Simples kann ein Geschäftskunde nur die im DAS gezahlte CBS und IBS nutzen. Die volle Gutschrift gibt es mit der hybriden Option (LC 214/2025, Art. 41).',
    fora: 'IRPJ, CSLL und Lohnabgaben sind in dieser Rechnung nicht enthalten.', limite: 'Die Rechnung endet bei R$ 3,6 Millionen Umsatz: Darüber fallen IBS, ICMS und ISS aus dem DAS (LC 123, Art. 13-A).',
    passos: 'Schritt für Schritt:', apuracao: '**Berechnung**', creditos: '**Gutschriften**', legal: '**Rechtsgrundlage**', atencao: '**Zu beachten**', base: (d) => `**Bemessungsgrundlage:** ${d.base}`,
  },
  fr: {
    regime: { regular: 'régime normal', simples: 'Simples Nacional, avec tout dans le DAS', simples_hibrido: 'Simples Nacional hybride' },
    curto: { regular: 'régime normal (sans IRPJ, CSLL ni charges sur salaires)', simples: 'Simples avec tout dans le DAS', simples_hibrido: 'Simples hybride' },
    abre: [(d) => `Pour une vente de ${d.base} en ${d.ano}, dans le ${d.reg}, les impôts calculés s’élèvent à ${d.tot} (${d.totP}).`, (d) => `Cette simulation porte sur une opération de ${d.base} en ${d.ano}, dans le ${d.reg} : le total des impôts est de ${d.tot}, soit ${d.totP} du montant.`],
    zero: (d) => `Avec la réduction légale de 100 %, le taux de CBS et d’IBS est nul pour cette opération de ${d.base} en ${d.ano}.`,
    is: (d) => `**Impôt sélectif (${d.isP}) :** ${d.is}. Il entre dans la base, et la CBS et l’IBS sont calculés sur ${d.baseIbs}.`,
    isDas: (d) => `**Impôt sélectif (${d.isP}) :** ${d.is}, perçu hors du DAS`,
    anoDas: (d) => `En ${d.ano}, la CBS et l’IBS sont payés dans le DAS, selon les tableaux du Simples : le taux de référence ne s’applique pas.`,
    cbSoCbs: (d) => `**Cashback du CadÚnico :** ${d.cb} remboursés, CBS uniquement`,
    lei: (t) => t.replaceAll(' e ', ' et ').replaceAll('Anexo', 'Annexe'),
    cbs: [(d) => `**CBS (fédérale), ${d.cbsP} :** ${d.cbs}`, (d) => `**CBS, la part fédérale :** ${d.cbsP}, soit ${d.cbs}`],
    ibs: [(d) => `**IBS (États et municipalités), ${d.ibsP} :** ${d.ibs}`, (d) => `**IBS, la part des États et des municipalités :** ${d.ibsP}, soit ${d.ibs}`],
    divide26: 'en 2026, entièrement pour l’État', divide: (d) => `${d.uf} pour l’État et ${d.mun} pour la municipalité`, indicativa: 'répartition indicative',
    das: (d) => `**DAS (Annexe ${d.anexo}, tranche ${d.faixa}) :** taux effectif de ${d.dasP}, soit ${d.das}`,
    dentro: 'La CBS et l’IBS ci-dessus sont déjà dans le DAS : ils ne sont pas facturés à part.',
    resto: (d) => `**DAS sans CBS ni IBS :** ${d.resto}, car ces deux impôts sont payés à part`,
    leg: (d) => `**ICMS/ISS encore dus cette année-là :** ${d.leg}`,
    ins: (d) => `**Crédit sur les achats :** ${d.ins}, ce qui ramène la charge à ${d.liq}`,
    op: (d) => `**Total de l’opération :** ${d.op}`, cred: (d) => `**Crédit pour l’acheteur qui est une entreprise :** ${d.cred}`,
    semCred: '**Crédit pour l’acheteur qui est une entreprise :** aucun, car il n’y a ni CBS ni IBS dans ce calcul',
    cb: (d) => `**Cashback du CadÚnico :** ${d.cb} remboursés (${d.cbC} de CBS et ${d.cbI} d’IBS)`,
    ano: {
      2026: 'L’année 2026 est une année de test : 0,9 % de CBS et 0,1 % d’IBS, montants compensables avec PIS/COFINS ou dispensés pour ceux qui respectent les obligations déclaratives.',
      simples26: 'En 2026, les taux de test de la CBS et de l’IBS ne s’appliquent pas aux entreprises du Simples. C’est pourquoi seul le DAS apparaît ici.',
      t27: (d) => `En ${d.ano}, PIS/COFINS n’existent plus. La CBS est le taux de référence, ${d.ref}, moins 0,1 point de pourcentage, et l’IBS est de 0,1 %. L’ICMS et l’ISS restent dus en entier.`,
      t29: (d) => `En ${d.ano}, la CBS s’applique en entier, l’IBS est à ${d.fI} de son taux de référence, et l’ICMS et l’ISS valent encore ${d.fL}.`,
      2033: 'En 2033, le nouveau système est complet : l’ICMS et l’ISS n’existent plus, et la CBS et l’IBS s’appliquent en entier.',
    },
    ref: { fixada: (d) => `Le taux de référence de ${d.ref} a été fixé par la Résolution du Sénat nº 61/2026.`, informada: (d) => `Le taux de référence de ${d.ref} a été saisi dans la simulation ; celui fixé par le Sénat est de ${d.fix}.`, aberta: (d) => `Le Sénat n’a pas encore fixé le taux de référence pour ${d.ano} : les ${d.ref} utilisés ici peuvent changer.` },
    red: (d) => `La réduction légale de ${d.red} est déjà appliquée aux taux.`, redDas: 'Les tableaux du DAS ne changent pas avec la réduction légale du produit.',
    comp: (d) => `La même année, le calcul donnerait : ${d.outros.map((o) => `${o.nome}, ${o.liq}, avec un crédit de ${o.cred} pour l’acheteur`).join(' ; ')}.`,
    hib: 'Dans le régime hybride, la CBS et l’IBS sont payés hors du DAS et le client entreprise bénéficie du crédit intégral (LC 214/2025, art. 41).',
    limita: 'Dans le Simples, le client entreprise ne récupère que la CBS et l’IBS payés dans le DAS. Le régime hybride donne le crédit intégral (LC 214/2025, art. 41).',
    fora: 'L’IRPJ, la CSLL et les charges sur salaires n’entrent pas dans ce calcul.', limite: 'Le calcul s’arrête à R$ 3,6 millions de chiffre d’affaires : au-delà, l’IBS, l’ICMS et l’ISS sortent du DAS (LC 123, art. 13-A).',
    passos: 'Étape par étape :', apuracao: '**Calcul**', creditos: '**Crédits**', legal: '**Base légale**', atencao: '**Points d’attention**', base: (d) => `**Base de calcul :** ${d.base}`,
  },
};

/** Resposta-alvo de uma simulação: só números do cálculo enviado, no idioma, no modo e no perfil pedidos. */
export function escreverAlvo({ s, params, idioma, modo, perfil, evidencia }) {
  const f = F[idioma]; const m = DINHEIRO[idioma]; const p = PCT[idioma];
  const simples = s.regime === 'simples'; const hibrido = s.regime === 'simples_hibrido'; const sem = s.valorCBS + s.valorIBS === 0;
  const refUsada = params.cbsRefPct === '' ? cbsReferenciaDoAno(s.ano) : Number(params.cbsRefPct);
  const fixada = CBS_REFERENCIA_FIXADA[s.ano]?.pct;
  const temOutros = evidencia.includes('Outros regimes no mesmo ano');
  const d = {
    base: m(s.base), ano: s.ano, reg: f.regime[s.regime], tot: m(s.totalTributos), totP: p(s.aliquotaTotalEfetiva), baseIbs: m(s.baseIbsCbs), is: m(s.valorIS), isP: p(s.isAliq),
    cbs: m(s.valorCBS), cbsP: p(s.cbsAliqEfetiva), ibs: m(s.valorIBS), ibsP: p(s.ibsAliqEfetiva), uf: m(s.valorIBSUf), mun: m(s.valorIBSMun), leg: m(s.valorLegadoRemanescente), ins: m(s.creditoInsumosB2B),
    liq: m(s.totalTributosLiquido), op: m(s.totalComTributos), cred: m(s.creditoTransferidoComprador), cb: m(s.cashbackTotal), cbC: m(s.cashbackCBS), cbI: m(s.cashbackIBS), red: p(s.reducaoPct),
    das: s.das && m(s.das.total), dasP: s.das && p(s.das.efetivaPct), anexo: s.das?.anexo, faixa: s.das?.faixa, resto: s.das && m(s.das.restante), ref: p(refUsada), fix: fixada && p(fixada),
    fI: p(Math.round((FATOR_IBS_ANO[s.ano] ?? 0) * 100)), fL: p(Math.round((FATOR_LEGADO_ICMS_ISS_ANO[s.ano] ?? 0) * 100)),
    outros: temOutros ? compararRegimes(params).filter((x) => x.regime !== s.regime).map((x) => ({ nome: f.curto[x.regime], liq: m(x.totalTributosLiquido), cred: m(x.creditoTransferidoComprador) })) : [],
  };
  const divisao = simples || sem ? '' : s.ano === 2026 ? ` (${f.divide26})` : modo === 'simples' ? '' : ` (${f.divide(d)}${s.ano >= 2029 ? `; ${f.indicativa}` : ''})`;
  const tributos = [
    ...(s.valorIS > 0 ? [simples ? f.isDas(d) : f.is(d)] : []), ...(sem ? [] : [um(f.cbs)(d), um(f.ibs)(d) + divisao]), ...(s.das ? [f.das(d)] : []),
    ...(hibrido && s.ano > 2026 ? [f.resto(d)] : []), ...(s.valorLegadoRemanescente > 0 ? [f.leg(d)] : []),
  ];
  const credito = sem ? f.semCred : f.cred(d);
  const notaAno = s.das && s.ano === 2026 ? f.ano.simples26 : simples ? f.anoDas(d) : s.ano === 2026 ? f.ano[2026] : s.ano <= 2028 ? f.ano.t27(d) : s.ano <= 2032 ? f.ano.t29(d) : f.ano[2033];
  const notaRef = !simples && (s.ano === 2027 || s.ano === 2028) ? (fixada && refUsada === fixada ? f.ref.fixada(d) : fixada ? f.ref.informada(d) : f.ref.aberta(d)) : '';
  const notaRed = s.reducaoPct > 0 && !sem ? (simples ? f.redDas : f.red(d)) : '';
  const notaRegime = s.das ? (s.ano === 2026 ? '' : hibrido ? f.hib : f.limita) : f.fora;
  const limite = s.das?.acimaDoLimite ? f.limite : '';
  const abre = sem && s.reducaoPct === 100 && !s.das ? f.zero(d) : um(f.abre)(d);
  const lista = (l, num) => l.filter(Boolean).map((x, i) => (num ? `${i + 1}. ${x}` : `- ${x}`)).join('\n');
  const frase = (...l) => l.filter(Boolean).join(' ');
  const empresa = ['empresa', 'simples', 'contador', 'mei'].includes(perfil) || s.das;
  if (modo === 'simples') {
    return [`${abre} ${CITA}`, lista([...tributos, s.creditoInsumosB2B > 0 && f.ins(d), s.cashbackTotal > 0 && (s.cashbackIBS > 0 ? f.cb(d) : f.cbSoCbs(d)), f.op(d), empresa && perfil !== 'consumidor' && !sem && credito]),
      `${frase(simples && !sem ? f.dentro : notaAno, limite)} ${CITA}`].join('\n\n');
  }
  if (modo === 'tecnico') {
    const leis = evidencia.match(/^Base legal: (.+)$/m)?.[1];
    return [`${abre} ${CITA}`, `${f.apuracao}\n${lista([f.base(d), ...tributos, f.op(d)])}`,
      `${f.creditos}\n${lista([credito, s.creditoInsumosB2B > 0 && f.ins(d), s.cashbackTotal > 0 && (s.cashbackIBS > 0 ? f.cb(d) : f.cbSoCbs(d))])}`,
      leis && `${f.legal}\n${lista([f.lei(leis.replace(/ \(-0,1 p\.p\. CBS\)/, ''))])}`,
      `${f.atencao}\n${lista([notaRef || notaAno, notaRed, frase(notaRegime, limite)])} ${CITA}`].filter(Boolean).join('\n\n');
  }
  return [`${abre} ${CITA}`, `${f.passos}\n${lista([f.base(d), ...tributos, s.creditoInsumosB2B > 0 && f.ins(d), s.cashbackTotal > 0 && (s.cashbackIBS > 0 ? f.cb(d) : f.cbSoCbs(d)), f.op(d), credito], true)}`,
    `${frase(notaAno, notaRef, notaRed)}`, `${frase(d.outros.length && s.das && s.ano > 2026 ? f.comp(d) : notaRegime, limite)} ${CITA}`].filter((x) => x.trim() !== CITA).join('\n\n');
}

function sortear() {
  const idioma = um(['pt-BR', 'pt-BR', 'pt-BR', 'en', 'es', 'de', 'fr']);
  const perfil = um(['geral', 'geral', 'consumidor', 'mei', 'simples', 'empresa', 'contador']);
  const regime = perfil === 'consumidor' ? 'regular' : perfil === 'mei' ? 'simples' : perfil === 'simples' ? um(['simples', 'simples_hibrido']) : um(['regular', 'regular', 'simples', 'simples_hibrido']);
  const ano = um([2026, 2027, 2027, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2033]);
  const simulacao = {
    valor: um(['100', '250', '899.9', '1000', '1500', '2350.75', '5000', '10000', '10000', '18750', '42300.5', '100000', '350000']), ano: String(ano),
    reducaoPct: um(['0', '0', '0', '0', '30', '60', '100']), regime, cbsRefPct: chance(0.8) ? '' : um(['8.8', '9.3', '9.7', '11.3']), ibsRefPct: chance(0.85) ? '17.7' : um(['16.5', '18.2']),
    isPct: chance(0.12) ? um(['5', '10', '25']) : '0', percentualInsumosB2B: regime !== 'simples' && chance(0.3) ? um(['20', '40', '55']) : '0', aliquotaIcmsIssLegadoPct: regime === 'regular' && chance(0.2) ? um(['5', '12', '18']) : '0',
    cadUnico: perfil === 'consumidor' ? chance(0.7) : chance(0.05), categoriaCashback: um(['geral', 'gas', 'energia_agua']),
    ...(regime === 'regular' ? {} : { anexoSimples: um(['I', 'I', 'II', 'III', 'III', 'IV', 'V']), receita12m: um(['180000', '180000', '95000', '360000', '540000', '1200000', '3000000', '4200000']) }),
  };
  return { idioma, perfil, simulacao, modo: um(['simples', 'detalhado', 'tecnico']) };
}

async function principal() {
  const saida = []; const vistos = new Set();
  for (let tentativa = 0; saida.length < N && tentativa < N * 10; tentativa++) {
    const { idioma, perfil, simulacao, modo } = sortear();
    const chave = JSON.stringify([idioma, perfil, simulacao, modo]);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    const s = simularOperacao(simulacao);
    const c = catalogo(idioma);
    const rot = { simples: c.sim.simples, simples_hibrido: c.sim.simplesHibrido, regular: c.sim.regular }[s.regime];
    const q = `Explique esta simulação de ${fmtMoeda(s.base, idioma)} em ${s.ano} (${rot})`; // a mesma frase do botão em app.js (rodarSimIa)
    capturado = null;
    const res = { codigo: 0, setHeader() {}, status(n) { this.codigo = n; return this; }, json() {}, end() {} };
    await criarAskHandler()({ method: 'POST', body: { v: 1, tipo: 'simulacao', q, simulacao, idioma, modo, perfil } }, res);
    if (!capturado) throw new Error(`a API não enviou a simulação ao modelo (HTTP ${res.codigo}): ${chave}`);
    saida.push({ q, idioma, modo, perfil, simulacao, enviado: capturado, alvo: escreverAlvo({ s, params: simulacao, idioma, modo, perfil, evidencia: capturado.trechos[0].texto }) });
  }
  process.stdout.write(JSON.stringify(saida));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await principal();
