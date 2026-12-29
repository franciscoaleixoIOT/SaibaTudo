// O texto oficial que responde à pergunta tem de chegar à IA, nos cinco idiomas (temas.js + selecionarTrechosAsk).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { responderLocal, selecionarTrechosAsk } from '../src/reforma-tributaria/js/answers.js';
import { textosDoTema } from '../src/reforma-tributaria/js/temas.js';
import { motivoSemIa } from '../src/reforma-tributaria/js/nlu.js';

const ler = (rel) => JSON.parse(readFileSync(new URL(`../../data/reforma-tributaria/${rel}`, import.meta.url), 'utf8'));
const dados = {
  regras: ler('regras.json'), csts: ler('tabelas/csts.json'), cClassTrib: ler('tabelas/cclasstrib.json'), anexos: ler('tabelas/anexos.json'),
  ncmBeneficios: ler('tabelas/ncm_beneficios.json'), impostoSeletivoNcm: ler('tabelas/imposto_seletivo_ncm.json'), nbsServicos: ler('tabelas/nbs_servicos.json'),
  novidades: ler('novidades.json'), textos: ler('textos/oficial/lote-001.json'), simplesNacional: ler('tabelas/simples_nacional.json'), dfe: ler('tabelas/dfe.json'),
};
const ids = (q, idioma) => {
  const r = responderLocal(q, dados, { idioma, hoje: new Date('2026-12-25T12:00:00Z') });
  return { r, ids: selecionarTrechosAsk(dados, r?.pergunta ?? q, r).map((t) => t.id) };
};

const PERGUNTAS = {
  'oficial-simples-nacional-mei-001': [
    ["pt-BR", "Tenho uma pequena empresa, preciso sair do Simples?"],
    ["en", "I run a small business, do I have to leave the Simples?"],
    ["es", "Tengo una pequeña empresa, ¿tengo que salir del Simples?"],
    ["de", "Ich habe ein kleines Unternehmen, muss ich das Simples verlassen?"],
    ["fr", "J’ai une petite entreprise, dois-je quitter le Simples ?"],
    ["pt-BR", "Minha padaria é do Simples, o que preciso decidir?"],
  ],
  'oficial-comite-gestor-ibs-itcmd-001': [
    ["pt-BR", "Quem recebe o dinheiro do novo imposto dos estados?"],
    ["pt-BR", "O imposto sobre herança muda?"],
    ["en", "Who manages the new state and city tax?"],
    ["en", "Does the inheritance tax change?"],
    ["es", "¿Quién administra el nuevo impuesto de los estados y municipios?"],
    ["es", "¿Cambia el impuesto sobre herencias?"],
    ["de", "Wer verwaltet die neue Steuer der Bundesstaaten und Gemeinden?"],
    ["de", "Ändert sich die Erbschaftsteuer?"],
    ["fr", "Qui gère le nouvel impôt des États et des communes ?"],
    ["fr", "L’impôt sur les successions change-t-il ?"],
    ["pt-BR", "Quem manda no IBS?"],
    ["en", "Who is in charge of the IBS?"],
    ["es", "¿Quién está a cargo del IBS?"],
    ["de", "Wer ist für die IBS zuständig?"],
    ["fr", "Qui est responsable de l’IBS ?"],
    ["pt-BR", "Que órgão reparte o IBS?"],
    ["en", "Which body splits the IBS?"],
    ["es", "¿Qué organismo reparte el IBS?"],
    ["de", "Welche Stelle verteilt die IBS?"],
    ["fr", "Quel organisme répartit l’IBS ?"],
  ],
  'oficial-split-payment-001': [
    ["pt-BR", "O banco vai descontar o imposto na hora da venda?"],
    ["en", "Will the bank withhold the tax at the time of sale?"],
    ["es", "¿El banco va a retener el impuesto en el momento de la venta?"],
    ["de", "Behält die Bank die Steuer beim Verkauf ein?"],
    ["fr", "La banque va-t-elle retenir l’impôt au moment de la vente ?"],
    ["pt-BR", "Pagamento por Pix já desconta o tributo sozinho?"],
    ["en", "Does an instant payment already deduct the tax?"],
    ["es", "¿El pago con Pix ya descuenta el tributo solo?"],
    ["de", "Zieht eine Pix-Zahlung die Steuer schon automatisch ab?"],
    ["fr", "Un paiement par Pix déduit-il déjà l’impôt ?"],
    ["pt-BR", "Meu cliente paga no cartão: o imposto já sai na hora?"],
    ["en", "My customer pays by card: is the tax taken right away?"],
    ["es", "Mi cliente paga con tarjeta: ¿el impuesto sale al instante?"],
    ["de", "Mein Kunde zahlt mit Karte: Geht die Steuer sofort ab?"],
    ["fr", "Mon client paie par carte : l’impôt part-il tout de suite ?"],
  ],
  'oficial-cashback-devolucao-001': [
    ["pt-BR", "Quem ganha pouco recebe imposto de volta?"],
    ["en", "Do poor families get part of the tax back?"],
    ["es", "¿Las familias pobres recuperan parte del impuesto?"],
    ["de", "Bekommen arme Familien einen Teil der Steuer zurück?"],
    ["fr", "Les familles pauvres récupèrent-elles une partie de l’impôt ?"],
    ["pt-BR", "Quem é do Bolsa Família tem dinheiro de volta?"],
    ["en", "Do low-income households get money back?"],
    ["es", "¿Los hogares de bajos ingresos reciben dinero de vuelta?"],
    ["de", "Erhalten Haushalte mit geringem Einkommen Geld zurück?"],
    ["fr", "Les ménages à faibles revenus récupèrent-ils de l’argent ?"],
    ["pt-BR", "Família carente recupera imposto da conta de luz?"],
    ["en", "Can struggling families recover tax on their power bill?"],
    ["es", "¿Las familias necesitadas recuperan el impuesto de la luz?"],
    ["de", "Können bedürftige Familien die Steuer auf Strom zurückholen?"],
    ["fr", "Les familles modestes récupèrent-elles l’impôt sur l’électricité ?"],
  ],
  'oficial-imposto-seletivo-001': [
    ["pt-BR", "Cigarro e bebida vão pagar um imposto a mais?"],
    ["en", "Will cigarettes and alcohol pay an extra tax?"],
    ["es", "¿El tabaco y el alcohol pagarán un impuesto adicional?"],
    ["de", "Gibt es auf Zigaretten und Alkohol eine zusätzliche Steuer?"],
    ["fr", "Le tabac et l’alcool paieront-ils un impôt en plus ?"],
    ["en", "Are sugary drinks taxed more?"],
    ["es", "¿Las bebidas azucaradas pagan más impuestos?"],
    ["de", "Werden zuckerhaltige Getränke höher besteuert?"],
    ["fr", "Les boissons sucrées sont-elles plus taxées ?"],
    ["pt-BR", "Cerveja vai ficar mais tributada?"],
    ["en", "Will beer be taxed more heavily?"],
    ["es", "¿La cerveza tendrá más impuestos?"],
    ["de", "Wird Bier stärker besteuert?"],
    ["fr", "La bière sera-t-elle plus taxée ?"],
  ],
  'oficial-saldos-credores-legados-001': [
    ["pt-BR", "Tenho crédito de ICMS guardado, o que faço com ele?"],
    ["en", "What can I do with my unused ICMS credits?"],
    ["es", "¿Qué hago con mis créditos de ICMS sin usar?"],
    ["de", "Was mache ich mit meinen ungenutzten ICMS-Guthaben?"],
    ["fr", "Que faire de mes crédits d’ICMS non utilisés ?"],
    ["pt-BR", "Sobrou crédito de Cofins, e agora?"],
    ["en", "I have leftover Cofins credit, now what?"],
    ["es", "Me sobró crédito de Cofins, ¿y ahora?"],
    ["de", "Ich habe noch Cofins-Guthaben, was nun?"],
    ["fr", "Il me reste du crédit de Cofins, que faire ?"],
  ],
  'oficial-mei-nanoempreendedor-001': [
    ["pt-BR", "Sou autônomo com MEI, muda minha guia?"],
    ["en", "Is the freelancer MEI scheme changing?"],
    ["es", "¿Cambia algo para el autónomo con MEI?"],
    ["de", "Ändert sich etwas für Selbstständige mit MEI?"],
    ["fr", "Quelque chose change-t-il pour l’indépendant avec MEI ?"],
    ["pt-BR", "Sou nanoempreendedor, pago IBS?"],
    ["pt-BR", "Quanto o MEI vai pagar em 2027?"],
  ],
  'oficial-saude-medicamentos-001': [
    ["pt-BR", "Escola e hospital pagam menos imposto?"],
    ["en", "Do schools and hospitals pay a lower rate?"],
    ["es", "¿Las escuelas y los hospitales pagan menos?"],
    ["de", "Zahlen Schulen und Krankenhäuser weniger?"],
    ["fr", "Les écoles et les hôpitaux paient-ils moins ?"],
    ["pt-BR", "Remédio fica mais barato com a reforma?"],
    ["en", "Will medicine be cheaper after the reform?"],
    ["es", "¿Los medicamentos serán más baratos con la reforma?"],
    ["de", "Werden Medikamente durch die Reform billiger?"],
    ["fr", "Les médicaments seront-ils moins chers avec la réforme ?"],
    ["pt-BR", "Consulta médica terá desconto no imposto?"],
    ["en", "Is there a tax discount for doctor visits?"],
    ["es", "¿Hay descuento de impuesto para consultas médicas?"],
    ["de", "Gibt es einen Steuernachlass für Arztbesuche?"],
    ["fr", "Y a-t-il une remise d’impôt pour les consultations médicales ?"],
    ["pt-BR", "Médico tem desconto de imposto?"],
    ["pt-BR", "Dentista paga menos imposto?"],
    ["pt-BR", "Quais remédios terão imposto zero?"],
    ["en", "Do doctors get a tax discount?"],
  ],
  'oficial-reducoes-60-30-regimes-001': [
    ["en", "Do farm inputs get a reduction?"],
    ["de", "Bekommen Landwirte eine Ermäßigung für Dünger?"],
    ["fr", "Quelle réduction d’impôt est prévue pour les intrants agricoles ?"],
    ["de", "Zahlen Privatschulen weniger Steuern?"],
    ["en", "Do universities get a tax cut?"],
    ["pt-BR", "Escola e hospital pagam menos imposto?"],
    ["en", "Do schools and hospitals pay a lower rate?"],
    ["es", "¿Las escuelas y los hospitales pagan menos?"],
    ["de", "Zahlen Schulen und Krankenhäuser weniger?"],
    ["fr", "Les écoles et les hôpitaux paient-ils moins ?"],
    ["pt-BR", "Advogado tem desconto de imposto?"],
    ["pt-BR", "Mensalidade da escola fica mais cara com a reforma?"],
    ["en", "Is there a tax discount for lawyers?"],
    ["es", "¿Los ingenieros pagan menos impuesto?"],
    ["de", "Zahlen Anwälte weniger Steuern?"],
    ["fr", "Y a-t-il une remise d’impôt pour les avocats ?"],
  ],
  'oficial-dfe-cst-cclasstrib-notas-tecnicas-001': [
    ["pt-BR", "O cupom fiscal da loja vai mudar?"],
    ["en", "Will the store receipt change?"],
    ["es", "¿Cambia el ticket de la tienda?"],
    ["de", "Ändert sich durch die Reform auch der Kassenbon im Laden?"],
    ["fr", "Le ticket de caisse va-t-il changer ?"],
    ["pt-BR", "Muda alguma coisa na nota fiscal?"],
    ["en", "Does the electronic invoice change?"],
    ["es", "¿Cambia la factura electrónica?"],
    ["de", "Ändert sich die elektronische Rechnung?"],
    ["fr", "La facture électronique change-t-elle ?"],
  ],
  'oficial-transicao-2026-2033-001': [
    ["pt-BR", "Em que ano os impostos antigos deixam de existir?"],
    ["en", "In which year do the old taxes stop existing?"],
    ["es", "¿En qué año dejan de existir los impuestos antiguos?"],
    ["de", "In welchem Jahr fallen die alten Steuern weg?"],
    ["fr", "En quelle année les anciens impôts disparaissent-ils ?"],
    ["pt-BR", "Quando a CBS começa a valer de verdade?"],
    ["pt-BR", "Vou parar de pagar ISS algum dia?"],
    ["en", "When does the CBS really start?"],
    ["en", "Will I ever stop paying ISS?"],
    ["es", "¿Cuándo empieza de verdad la CBS?"],
    ["es", "¿Dejaré de pagar el ISS algún día?"],
    ["de", "Wann startet die CBS wirklich?"],
    ["de", "Muss ich irgendwann keine ISS mehr zahlen?"],
    ["fr", "Quand la CBS commence-t-elle vraiment ?"],
    ["fr", "Est-ce que j’arrêterai un jour de payer l’ISS ?"],
    ["pt-BR", "O ICMS vai existir em 2035?"],
    ["en", "Is ISS still around in 2031?"],
    ["es", "¿El ISS seguirá existiendo en 2031?"],
    ["de", "Gibt es die ISS 2031 noch?"],
    ["fr", "L’ISS existera-t-il encore en 2031 ?"],
  ],
  'oficial-imoveis-001': [
    ["pt-BR", "Comprar casa vai ter mais imposto?"],
    ["pt-BR", "O aluguel vai aumentar com a reforma?"],
    ["en", "Is buying a house taxed differently?"],
    ["es", "¿Las viviendas tienen un régimen propio?"],
    ["de", "Gibt es für Immobilien eigene Regeln?"],
    ["fr", "L’achat d’un logement a-t-il des règles particulières ?"],
    ["pt-BR", "Vou vender minha casa, pago o imposto novo?"],
    ["de", "Steigt meine Miete durch die Reform?"],
    ["pt-BR", "Alugo dois apartamentos, vou pagar IBS?"],
    ["pt-BR", "Inquilino paga IBS?"],
    ["en", "I rent out two apartments, will I pay IBS?"],
    ["es", "Alquilo un piso, ¿tengo que pagar el IBS?"],
    ["de", "Ich vermiete eine Wohnung, muss ich IBS zahlen?"],
    ["fr", "Je loue deux appartements, vais-je payer l’IBS ?"],
  ],
  'oficial-regimes-especificos-001': [
    ["pt-BR", "Almoçar fora vai ficar mais caro?"],
    ["pt-BR", "Hotel e restaurante têm regra própria?"],
    ["pt-BR", "Passagem de ônibus paga imposto?"],
    ["en", "Do hotels and restaurants follow special rules?"],
    ["es", "¿Los restaurantes tienen un régimen especial?"],
    ["de", "Gibt es Sonderregeln für Hotels und Restaurants?"],
    ["fr", "Les hôtels et restaurants ont-ils un régime spécial ?"],
  ],
  'oficial-ibs-cbs-iva-dual-001': [
    ["pt-BR", "Quais tributos vão ser unificados?"],
    ["en", "Which old taxes are being merged?"],
    ["es", "¿Qué impuestos antiguos se unifican?"],
    ["de", "Welche alten Steuern werden zusammengelegt?"],
    ["fr", "Quels anciens impôts sont fusionnés ?"],
    ["pt-BR", "PIS e Cofins viram o quê?"],
    ["en", "What do PIS and Cofins turn into?"],
    ["es", "¿En qué se convierten el PIS y la Cofins?"],
    ["de", "Was wird aus PIS und Cofins?"],
    ["fr", "Que deviennent PIS et Cofins ?"],
    ["en", "Can a company deduct the tax it paid on purchases?"],
    ["es", "¿La empresa puede descontar el impuesto que pagó en sus compras?"],
    ["fr", "L’entreprise peut-elle déduire l’impôt payé sur ses achats ?"],
    ["de", "Geht die neue Steuer an den Ort des Verbrauchs?"],
  ],
};

test('o texto certo chega à IA nas perguntas de cada tema, nos cinco idiomas', () => {
  const faltam = [];
  for (const [esperado, perguntas] of Object.entries(PERGUNTAS)) for (const [idioma, q] of perguntas) {
    const x = ids(q, idioma);
    if (motivoSemIa(q, x.r?.intent)) continue; // resposta exata: não passa pela IA
    if (!x.ids.includes(esperado)) faltam.push(`${idioma} | ${q} | esperado ${esperado} | veio ${x.ids.join(', ')}`);
    assert.ok(x.ids.length <= 4, q);
  }
  assert.deepEqual(faltam, []);
});

test('pergunta fora do assunto não ganha texto por tema', () => {
  for (const q of ['Qual a capital da França?', 'Meu cartão foi clonado, o que faço?', 'Qual o melhor banco para abrir conta?', '¿Dónde queda el hospital más cercano?',
    'Wo ist die nächste Schule?', 'Où se trouve l’école la plus proche ?', 'My bank account was blocked, what now?', 'Qual o hotel mais barato em Natal?', 'Melhor restaurante de São Paulo?', 'Quel hôtel choisir à Paris ?', 'Where is the nearest fuel station?', 'QUAL O NOME DAS CAPITAIS?']) {
    assert.deepEqual(textosDoTema(q), [], q);
  }
});

test('médico, dentista e remédio respondem com o texto de saúde (60%), não com o das profissões de 30%', () => {
  for (const q of ['Médico tem desconto de imposto?', 'Consulta médica terá desconto no imposto?', 'Quais remédios terão imposto zero?', 'Anexo XIV da LC 214', 'Anexo III da LC 214']) {
    const { r, ids: enviados } = ids(q, 'pt-BR');
    assert.equal(r.trechoIds[0], 'oficial-saude-medicamentos-001', q);
    assert.ok(motivoSemIa(q, r.intent) || enviados.includes('oficial-saude-medicamentos-001'), q);
  }
  for (const [i, q] of [['fr', 'Les médicaments ont-ils un taux zéro ?'], ['pt-BR', 'Vacina paga imposto?'], ['de', 'Sind Medikamente steuerfrei?'], ['en', 'Are vaccines tax-free?'], ['es', '¿Las vacunas pagan impuesto?'],
    ['pt-BR', 'Cirurgia paga menos imposto com a reforma?'], ['pt-BR', 'Exame de laboratório tem desconto no imposto?'], ['en', 'Is there a tax cut for medical exams?'], ['de', 'Werden Medikamente gegen Diabetes besteuert?'],
    ['fr', 'Les médecins font-ils partie des professions à 30 % de réduction ?'], ['es', '¿Una cirugía paga menos impuesto con la reforma?']]) {
    const { r, ids: enviados } = ids(q, i);
    assert.equal(r.trechoIds[0], 'oficial-saude-medicamentos-001', q);
    assert.ok(!motivoSemIa(q, r.intent) && enviados.includes('oficial-saude-medicamentos-001'), q);
  }
  // serviço e produto médico seguem na busca das tabelas, que têm o registro exato
  for (const q of ['Serviços de clínica médica', 'dispositivos médicos', 'Serviços odontológicos', 'luva de cirurgia paga imposto?', 'cama hospitalar tem imposto?']) assert.notEqual(ids(q, 'pt-BR').r.trechoIds[0], 'oficial-saude-medicamentos-001', q);
  assert.match(ids('Anexo XIV da LC 214', 'pt-BR').r.titulo, /revogada pela LC 227\/2026/);
});

test('MEI e nanoempreendedor: valores fixos do Anexo XXIII na resposta local', () => {
  for (const q of ['Quanto o MEI vai pagar em 2027?', 'Sou nanoempreendedor, pago IBS?']) {
    const { r } = ids(q, 'pt-BR');
    assert.equal(r.trechoIds[0], 'oficial-mei-nanoempreendedor-001', q);
    const tabela = r.blocos.find((b) => b.tipo === 'kv' && /MEI/.test(b.titulo)).itens.map((x) => `${x.rotulo}: ${x.valor}`.replace(/\u00a0/g, ' '));
    assert.deepEqual(tabela, ['2027 e 2028: R$ 2,00 · R$ 6,00', '2029: R$ 2,10 · R$ 5,70', '2030: R$ 2,20 · R$ 5,40', '2031: R$ 2,30 · R$ 5,10', '2032: R$ 2,40 · R$ 4,80', 'A partir de 2033: R$ 3,00 · R$ 3,00']);
  }
  assert.equal(ids('O MEI pode optar pelo Simples híbrido?', 'pt-BR').r.trechoIds[0], 'oficial-simples-nacional-mei-001');
});
