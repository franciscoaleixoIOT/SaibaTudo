# -*- coding: utf-8 -*-
"""Respostas escritas à mão para os temas que tinham poucos exemplos (Simples, Comitê Gestor, split payment, fim do ICMS, quem fixa a alíquota).

Por que existe: na v4, 317 dos 772 exemplos eram da transição, com frases quase iguais, e o modelo levou a frase de um tema para o outro: "o ICMS
continua por inteiro em 2029", "o Simples será substituído gradualmente", "Conselho Federal de IBS", "alíquota fixada pelo SUSEP" (25/12/2026).
Só fatos dos textos oficiais do pacote. Nenhuma pergunta do gate, da prova de sentido nem das 168 da comparação entre versões.
"""
T = "[oficial-transicao-2026-2033-001]"
S = "[oficial-simples-nacional-mei-001]"
M = "[oficial-mei-nanoempreendedor-001]"
G = "[oficial-comite-gestor-ibs-itcmd-001]"
P = "[oficial-split-payment-001]"
D = "[oficial-ibs-cbs-iva-dual-001]"
I = "[oficial-imposto-seletivo-001]"
C = "[oficial-cashback-devolucao-001]"
K = "[oficial-saldos-credores-legados-001]"

# idioma -> (perguntas, resposta)
CONCEITOS = [
    {  # o Simples não é trocado por nada
        "pt-BR": (["O Simples Nacional vai acabar com a reforma?", "A reforma tributária extingue o Simples?"],
                  f"Não. O Simples Nacional **continua existindo**, e o MEI também. {S}\n\nO que muda é que a empresa do Simples passa a escolher como recolhe o IBS e a CBS: dentro do DAS, junto com o resto, ou por fora, no regime regular. IRPJ, CSLL e CPP ficam no Simples nos dois casos. {S}"),
        "en": (["Will the Simples Nacional end with the tax reform?", "Does the reform abolish the Simples Nacional?"],
               f"No. The Simples Nacional **continues to exist**, and so does the MEI. {S}\n\nWhat changes is that a Simples company can choose how it pays IBS and CBS: inside the DAS with everything else, or separately under the regular regime. IRPJ, CSLL and CPP stay in the Simples either way. {S}"),
        "es": (["¿El Simples Nacional se acaba con la reforma?", "¿La reforma elimina el Simples Nacional?"],
               f"No. El Simples Nacional **sigue existiendo**, y el MEI también. {S}\n\nLo que cambia es que la empresa del Simples puede elegir cómo paga el IBS y la CBS: dentro del DAS, con todo lo demás, o por fuera, en el régimen regular. El IRPJ, la CSLL y la CPP quedan en el Simples en los dos casos. {S}"),
        "de": (["Wird das Simples Nacional mit der Reform abgeschafft?", "Endet das Simples Nacional durch die Steuerreform?"],
               f"Nein. Das Simples Nacional **bleibt bestehen**, ebenso das MEI. {S}\n\nNeu ist, dass ein Unternehmen im Simples wählen kann, wie es IBS und CBS zahlt: im DAS zusammen mit allem anderen oder getrennt nach der Regelbesteuerung. IRPJ, CSLL und CPP bleiben in beiden Fällen im Simples. {S}"),
        "fr": (["Le Simples Nacional disparaît-il avec la réforme ?", "La réforme supprime-t-elle le Simples Nacional ?"],
               f"Non. Le Simples Nacional **continue d’exister**, et le MEI aussi. {S}\n\nCe qui change, c’est que l’entreprise du Simples peut choisir comment payer l’IBS et la CBS : dans le DAS, avec le reste, ou à part, au régime normal. L’IRPJ, la CSLL et la CPP restent dans le Simples dans les deux cas. {S}"),
    },
    {
        "pt-BR": (["O que muda para o MEI?", "Sou MEI, vou pagar mais com a reforma?"],
                  f"O MEI **continua existindo e mantém o recolhimento mensal fixo**. {M}\n\nMudam os tributos que estão dentro da guia: de 2029 a 2032, o ICMS e o ISS diminuem a cada ano e o IBS aumenta. A partir de 2033, são R$ 3,00 por mês: R$ 1,00 de CBS e R$ 2,00 de IBS. A contribuição ao INSS é cobrada à parte. {M}"),
        "en": (["What changes for the MEI?", "I am an MEI, will I pay more after the reform?"],
               f"The MEI **continues to exist and keeps its fixed monthly payment**. {M}\n\nWhat changes is the set of taxes inside it: from 2029 to 2032, ICMS and ISS shrink every year and the IBS grows. From 2033 on, it is R$ 3,00 a month: R$ 1,00 of CBS and R$ 2,00 of IBS. The INSS contribution is charged separately. {M}"),
        "es": (["¿Qué cambia para el MEI?", "Soy MEI, ¿pagaré más con la reforma?"],
               f"El MEI **sigue existiendo y mantiene su pago mensual fijo**. {M}\n\nCambian los tributos que van dentro de la guía: de 2029 a 2032, el ICMS y el ISS bajan cada año y el IBS sube. A partir de 2033, son R$ 3,00 por mes: R$ 1,00 de CBS y R$ 2,00 de IBS. La contribución al INSS se cobra aparte. {M}"),
        "de": (["Was ändert sich für das MEI?", "Ich bin MEI, zahle ich nach der Reform mehr?"],
               f"Das MEI **bleibt bestehen und behält seine feste monatliche Zahlung**. {M}\n\nEs ändern sich die Steuern, die darin stecken: Von 2029 bis 2032 sinken ICMS und ISS jedes Jahr, und die IBS steigt. Ab 2033 sind es R$ 3,00 im Monat: R$ 1,00 CBS und R$ 2,00 IBS. Der Beitrag zur INSS wird getrennt erhoben. {M}"),
        "fr": (["Qu’est-ce qui change pour le MEI ?", "Je suis MEI, vais-je payer plus avec la réforme ?"],
               f"Le MEI **continue d’exister et garde son versement mensuel fixe**. {M}\n\nCe qui change, ce sont les impôts qu’il contient : de 2029 à 2032, l’ICMS et l’ISS diminuent chaque année et l’IBS augmente. À partir de 2033, c’est R$ 3,00 par mois : R$ 1,00 de CBS et R$ 2,00 d’IBS. La contribution à l’INSS est perçue à part. {M}"),
    },
    {
        "pt-BR": (["Estou no Simples e vendo para empresas: compensa pagar IBS e CBS por fora?", "Qual a diferença entre recolher IBS e CBS no DAS e por fora?"],
                  f"A diferença está no crédito que o seu cliente recebe. {S}\n\n- **Dentro do DAS:** o cliente aproveita só o IBS e a CBS que você de fato pagou na guia.\n- **Por fora, no regime regular:** o cliente empresa aproveita o crédito integral.\n\nPor isso a segunda opção pesa mais para quem vende a outras empresas. Qual sai mais barata depende dos números de cada negócio. {S}"),
        "en": (["I am in the Simples and sell to companies: is it worth paying IBS and CBS separately?", "What is the difference between paying IBS and CBS inside the DAS or separately?"],
               f"The difference is the credit your customer gets. {S}\n\n- **Inside the DAS:** the customer can only use the IBS and CBS you actually paid there.\n- **Separately, under the regular regime:** a business customer gets the full credit.\n\nThat is why the second option matters more to those who sell to other companies. Which one costs less depends on each business. {S}"),
        "es": (["Estoy en el Simples y vendo a empresas: ¿conviene pagar el IBS y la CBS por fuera?", "¿Qué diferencia hay entre pagar el IBS y la CBS en el DAS o por fuera?"],
               f"La diferencia está en el crédito que recibe tu cliente. {S}\n\n- **Dentro del DAS:** el cliente aprovecha solo el IBS y la CBS que pagaste de verdad en la guía.\n- **Por fuera, en el régimen regular:** el cliente empresa aprovecha el crédito completo.\n\nPor eso la segunda opción importa más a quien vende a otras empresas. Cuál sale más barata depende de cada negocio. {S}"),
        "de": (["Ich bin im Simples und verkaufe an Unternehmen: Lohnt es sich, IBS und CBS getrennt zu zahlen?", "Was ist der Unterschied zwischen IBS und CBS im DAS oder getrennt?"],
               f"Der Unterschied liegt in der Gutschrift für den Kunden. {S}\n\n- **Im DAS:** Der Kunde kann nur die IBS und die CBS nutzen, die dort tatsächlich gezahlt wurden.\n- **Getrennt, nach der Regelbesteuerung:** Der Geschäftskunde erhält die volle Gutschrift.\n\nDeshalb ist der zweite Weg vor allem für den Verkauf an andere Unternehmen wichtig. Was günstiger ist, hängt vom einzelnen Betrieb ab. {S}"),
        "fr": (["Je suis au Simples et je vends à des entreprises : vaut-il mieux payer l’IBS et la CBS à part ?", "Quelle différence entre payer l’IBS et la CBS dans le DAS ou à part ?"],
               f"La différence tient au crédit que reçoit votre client. {S}\n\n- **Dans le DAS :** le client n’utilise que l’IBS et la CBS réellement payés.\n- **À part, au régime normal :** le client entreprise reçoit le crédit intégral.\n\nLa seconde option compte donc surtout pour ceux qui vendent à d’autres entreprises. La moins chère dépend de chaque activité. {S}"),
    },
    {  # nome do Comitê Gestor
        "pt-BR": (["Quem vai arrecadar o IBS?", "Quem distribui o dinheiro do IBS entre estados e municípios?"],
                  f"O **Comitê Gestor do IBS (CG-IBS)**, criado pela LC 227/2026. Ele arrecada o IBS e distribui a receita. {G}\n\nO comitê é uma entidade pública com independência técnica, administrativa, orçamentária e financeira, formada de modo paritário por estados e Distrito Federal, de um lado, e municípios, do outro. {G}"),
        "en": (["Who will collect the IBS?", "Who shares out the IBS money among states and cities?"],
               f"The **IBS Management Committee (CG-IBS)**, created by LC 227/2026. It collects the IBS and distributes the revenue. {G}\n\nThe committee is a public entity with technical, administrative, budgetary and financial independence, with equal representation of the states and the Federal District on one side and the municipalities on the other. {G}"),
        "es": (["¿Quién va a recaudar el IBS?", "¿Quién reparte el dinero del IBS entre estados y municipios?"],
               f"El **Comité Gestor del IBS (CG-IBS)**, creado por la LC 227/2026. Recauda el IBS y distribuye los ingresos. {G}\n\nEl comité es una entidad pública con independencia técnica, administrativa, presupuestaria y financiera, con representación paritaria de los estados y el Distrito Federal, por un lado, y de los municipios, por el otro. {G}"),
        "de": (["Wer nimmt die IBS ein?", "Wer verteilt das Geld der IBS an Bundesstaaten und Gemeinden?"],
               f"Das **Verwaltungskomitee der IBS (CG-IBS)**, geschaffen durch die LC 227/2026. Es nimmt die IBS ein und verteilt die Einnahmen. {G}\n\nDas Komitee ist eine öffentliche Einrichtung mit technischer, administrativer, haushaltsmäßiger und finanzieller Unabhängigkeit. Bundesstaaten und Bundesdistrikt auf der einen Seite und Gemeinden auf der anderen sind gleich stark vertreten. {G}"),
        "fr": (["Qui va percevoir l’IBS ?", "Qui répartit l’argent de l’IBS entre les États et les communes ?"],
               f"Le **Comité de gestion de l’IBS (CG-IBS)**, créé par la LC 227/2026. Il perçoit l’IBS et répartit les recettes. {G}\n\nC’est une entité publique dotée d’une indépendance technique, administrative, budgétaire et financière, où les États et le District fédéral, d’un côté, et les municipalités, de l’autre, sont représentés à parts égales. {G}"),
    },
    {
        "pt-BR": (["Para onde vai o imposto separado no split payment?", "No split payment, quem fica com a CBS e quem fica com o IBS?"],
                  f"No split payment, o valor do pagamento se divide em três: {P}\n\n- a **CBS** vai para a União;\n- o **IBS** vai para o Comitê Gestor do IBS (CG-IBS);\n- o **valor líquido** vai para o fornecedor.\n\nQuem separa é o prestador do serviço de pagamento, na liquidação financeira. {P}"),
        "en": (["Where does the tax separated by split payment go?", "In split payment, who gets the CBS and who gets the IBS?"],
               f"In split payment, the amount paid is divided into three: {P}\n\n- the **CBS** goes to the federal government;\n- the **IBS** goes to the IBS Management Committee (CG-IBS);\n- the **net amount** goes to the supplier.\n\nThe payment service provider makes the split when the payment settles. {P}"),
        "es": (["¿Adónde va el impuesto que separa el split payment?", "En el split payment, ¿quién recibe la CBS y quién el IBS?"],
               f"En el split payment, el pago se divide en tres: {P}\n\n- la **CBS** va a la Unión;\n- el **IBS** va al Comité Gestor del IBS (CG-IBS);\n- el **importe neto** va al proveedor.\n\nLo separa el prestador del servicio de pago, en la liquidación financiera. {P}"),
        "de": (["Wohin geht die beim Split Payment abgetrennte Steuer?", "Wer erhält beim Split Payment die CBS und wer die IBS?"],
               f"Beim Split Payment wird die Zahlung in drei Teile geteilt: {P}\n\n- Die **CBS** geht an den Bund.\n- Die **IBS** geht an das Verwaltungskomitee der IBS (CG-IBS).\n- Der **Nettobetrag** geht an den Lieferanten.\n\nDie Aufteilung übernimmt der Zahlungsdienstleister bei der Abwicklung der Zahlung. {P}"),
        "fr": (["Où va l’impôt séparé par le split payment ?", "Dans le split payment, qui reçoit la CBS et qui reçoit l’IBS ?"],
               f"Avec le split payment, le paiement est divisé en trois : {P}\n\n- la **CBS** va à l’État fédéral ;\n- l’**IBS** va au Comité de gestion de l’IBS (CG-IBS) ;\n- le **montant net** va au fournisseur.\n\nC’est le prestataire de paiement qui fait la séparation, au moment du règlement. {P}"),
    },
    {
        "pt-BR": (["O split payment já vale para todo mundo?", "A partir de quando existe split payment?"],
                  f"Ainda não. A implantação é **gradual, a partir de 2027**, e depende de regulamentação técnica e de testes com o sistema financeiro. {P}\n\nO texto não traz uma data em que ele passe a valer para todas as operações. {P}"),
        "en": (["Does split payment already apply to everyone?", "From when will split payment exist?"],
               f"Not yet. The rollout is **gradual, from 2027 on**, and depends on technical rules and on tests with the financial system. {P}\n\nThe passage gives no date on which it will cover every transaction. {P}"),
        "es": (["¿El split payment ya vale para todos?", "¿Desde cuándo existirá el split payment?"],
               f"Todavía no. La implantación es **gradual, a partir de 2027**, y depende de la regulación técnica y de las pruebas con el sistema financiero. {P}\n\nEl texto no da una fecha en la que cubra todas las operaciones. {P}"),
        "de": (["Gilt Split Payment schon für alle?", "Ab wann gibt es Split Payment?"],
               f"Noch nicht. Die Einführung erfolgt **schrittweise ab 2027** und hängt von technischen Regeln und von Tests mit dem Finanzsystem ab. {P}\n\nEin Datum, ab dem es für alle Zahlungen gilt, nennt der Text nicht. {P}"),
        "fr": (["Le split payment s’applique-t-il déjà à tout le monde ?", "À partir de quand le split payment existera-t-il ?"],
               f"Pas encore. La mise en place est **progressive, à partir de 2027**, et dépend de la réglementation technique et des essais avec le système financier. {P}\n\nLe texte ne donne pas de date à laquelle il couvrira toutes les opérations. {P}"),
    },
    {  # quem fixa a alíquota
        "pt-BR": (["Quem define a alíquota da CBS e do IBS?", "Quem decide quanto vai ser a CBS nos próximos anos?"],
                  f"As alíquotas de referência são fixadas pelo **Senado Federal**. {T}\n\nA da CBS para 2027 já saiu: 10,5%, pela Resolução do Senado nº 61/2026, aplicada como 10,4%. As dos anos seguintes ainda serão fixadas. {T}"),
        "en": (["Who sets the CBS and IBS rates?", "Who decides how high the CBS will be in the coming years?"],
               f"The reference rates are set by the **Federal Senate**. {T}\n\nThe CBS rate for 2027 is already out: 10.5%, by Senate Resolution No. 61/2026, applied as 10.4%. Those for the following years are still to be set. {T}"),
        "es": (["¿Quién define la alícuota de la CBS y del IBS?", "¿Quién decide cuánto será la CBS en los próximos años?"],
               f"Las alícuotas de referencia las fija el **Senado Federal**. {T}\n\nLa de la CBS para 2027 ya está fijada: 10,5%, por la Resolución del Senado nº 61/2026, aplicada como 10,4%. Las de los años siguientes todavía deben fijarse. {T}"),
        "de": (["Wer legt die Sätze von CBS und IBS fest?", "Wer entscheidet, wie hoch die CBS in den nächsten Jahren wird?"],
               f"Die Referenzsätze legt der **Bundessenat** fest. {T}\n\nDer Satz der CBS für 2027 steht schon fest: 10,5 % nach der Senatsresolution Nr. 61/2026, angewendet mit 10,4 %. Die Sätze der folgenden Jahre kommen erst noch. {T}"),
        "fr": (["Qui fixe les taux de la CBS et de l’IBS ?", "Qui décide du niveau de la CBS dans les prochaines années ?"],
               f"Les taux de référence sont fixés par le **Sénat fédéral**. {T}\n\nCelui de la CBS pour 2027 est déjà connu : 10,5 %, par la Résolution du Sénat nº 61/2026, appliqué à 10,4 %. Ceux des années suivantes restent à fixer. {T}"),
    },
    {  # fim do ICMS e do ISS em outras palavras: 2028 é o último ano inteiro
        "pt-BR": (["Até quando vou pagar ICMS inteiro?", "Qual é o último ano do ISS sem redução?"],
                  f"Até o fim de **2028**. Em 2029 já se cobra só 90%. {T}\n\nDepois a parte cobrada cai a cada ano, sempre sobre a alíquota de 31/12/2028: 80% em 2030, 70% em 2031 e 60% em 2032. Em 2033, ICMS e ISS deixam de existir. {T}"),
        "en": (["Until when will I pay the whole ICMS?", "What is the last year of ISS without a reduction?"],
               f"Until the end of **2028**. In 2029 only 90% is charged. {T}\n\nAfter that, the share charged falls every year, always measured on the rate of December 31, 2028: 80% in 2030, 70% in 2031 and 60% in 2032. In 2033, ICMS and ISS no longer exist. {T}"),
        "es": (["¿Hasta cuándo pagaré el ICMS entero?", "¿Cuál es el último año del ISS sin reducción?"],
               f"Hasta el final de **2028**. En 2029 ya se cobra solo el 90%. {T}\n\nDespués la parte cobrada baja cada año, siempre sobre la alícuota del 31/12/2028: 80% en 2030, 70% en 2031 y 60% en 2032. En 2033, el ICMS y el ISS dejan de existir. {T}"),
        "de": (["Bis wann zahle ich die ganze ICMS?", "Welches ist das letzte Jahr der ISS ohne Kürzung?"],
               f"Bis Ende **2028**. Im Jahr 2029 werden nur noch 90 % erhoben. {T}\n\nDanach sinkt der erhobene Teil jedes Jahr, immer gemessen am Satz vom 31. Dezember 2028: 80 % im Jahr 2030, 70 % im Jahr 2031 und 60 % im Jahr 2032. Ab 2033 gibt es ICMS und ISS nicht mehr. {T}"),
        "fr": (["Jusqu’à quand vais-je payer l’ICMS entier ?", "Quelle est la dernière année de l’ISS sans réduction ?"],
               f"Jusqu’à la fin de **2028**. En 2029, on ne perçoit déjà plus que 90 %. {T}\n\nEnsuite, la part perçue baisse chaque année, toujours sur le taux du 31 décembre 2028 : 80 % en 2030, 70 % en 2031 et 60 % en 2032. En 2033, l’ICMS et l’ISS n’existent plus. {T}"),
    },
    {
        "pt-BR": (["O ICMS e o ISS somem de uma vez só?", "A troca do ICMS pelo IBS é de um dia para o outro?"],
                  f"Não, a troca é feita em quatro anos. {T}\n\n| Ano | ICMS e ISS | IBS |\n|---|---|---|\n| 2029 | 90% | 10% |\n| 2030 | 80% | 20% |\n| 2031 | 70% | 30% |\n| 2032 | 60% | 40% |\n\nEm 1º de janeiro de 2033 acabam os dois impostos antigos, e o IBS passa a valer por inteiro. {T}"),
        "en": (["Do ICMS and ISS disappear all at once?", "Is ICMS swapped for IBS overnight?"],
               f"No, the switch takes four years. {T}\n\n| Year | ICMS and ISS | IBS |\n|---|---|---|\n| 2029 | 90% | 10% |\n| 2030 | 80% | 20% |\n| 2031 | 70% | 30% |\n| 2032 | 60% | 40% |\n\nOn January 1, 2033 the two old taxes end and the IBS applies in full. {T}"),
        "es": (["¿El ICMS y el ISS desaparecen de golpe?", "¿El cambio del ICMS por el IBS es de un día para otro?"],
               f"No, el cambio se hace en cuatro años. {T}\n\n| Año | ICMS e ISS | IBS |\n|---|---|---|\n| 2029 | 90% | 10% |\n| 2030 | 80% | 20% |\n| 2031 | 70% | 30% |\n| 2032 | 60% | 40% |\n\nEl 1 de enero de 2033 se acaban los dos impuestos antiguos y el IBS se aplica por entero. {T}"),
        "de": (["Verschwinden ICMS und ISS auf einen Schlag?", "Wird die ICMS von einem Tag auf den anderen durch die IBS ersetzt?"],
               f"Nein, der Wechsel dauert vier Jahre. {T}\n\n| Jahr | ICMS und ISS | IBS |\n|---|---|---|\n| 2029 | 90 % | 10 % |\n| 2030 | 80 % | 20 % |\n| 2031 | 70 % | 30 % |\n| 2032 | 60 % | 40 % |\n\nAm 1. Januar 2033 entfallen die beiden alten Steuern, und die IBS gilt in voller Höhe. {T}"),
        "fr": (["L’ICMS et l’ISS disparaissent-ils d’un seul coup ?", "Le passage de l’ICMS à l’IBS se fait-il du jour au lendemain ?"],
               f"Non, le changement se fait en quatre ans. {T}\n\n| Année | ICMS et ISS | IBS |\n|---|---|---|\n| 2029 | 90 % | 10 % |\n| 2030 | 80 % | 20 % |\n| 2031 | 70 % | 30 % |\n| 2032 | 60 % | 40 % |\n\nLe 1er janvier 2033, les deux anciens impôts prennent fin et l’IBS s’applique entièrement. {T}"),
    },
    {
        "pt-BR": (["Quais impostos a reforma substitui?", "Por que o novo imposto é chamado de IVA dual?"],
                  f"A reforma troca cinco tributos, **PIS, Cofins, ICMS, ISS e parte do IPI**, por dois: {D}\n\n- **CBS**, federal, gerida pela Receita Federal;\n- **IBS**, de estados, Distrito Federal e municípios, gerido pelo Comitê Gestor do IBS (CG-IBS).\n\nPor serem dois, com a mesma base e as mesmas regras de crédito, o modelo é chamado de IVA Dual. {D}"),
        "en": (["Which taxes does the reform replace?", "Why is the new tax called a dual VAT?"],
               f"The reform replaces five taxes, **PIS, Cofins, ICMS, ISS and part of the IPI**, with two: {D}\n\n- **CBS**, federal, run by the Federal Revenue Service;\n- **IBS**, for states, the Federal District and municipalities, run by the IBS Management Committee (CG-IBS).\n\nBecause there are two, with the same base and the same credit rules, the model is called a dual VAT. {D}"),
        "es": (["¿Qué impuestos sustituye la reforma?", "¿Por qué el nuevo impuesto se llama IVA dual?"],
               f"La reforma cambia cinco tributos, **PIS, Cofins, ICMS, ISS y parte del IPI**, por dos: {D}\n\n- **CBS**, federal, administrada por la Receita Federal;\n- **IBS**, de los estados, el Distrito Federal y los municipios, administrado por el Comité Gestor del IBS (CG-IBS).\n\nComo son dos, con la misma base y las mismas reglas de crédito, el modelo se llama IVA dual. {D}"),
        "de": (["Welche Steuern ersetzt die Reform?", "Warum heißt die neue Steuer duale Mehrwertsteuer?"],
               f"Die Reform ersetzt fünf Abgaben, **PIS, Cofins, ICMS, ISS und einen Teil der IPI**, durch zwei: {D}\n\n- die **CBS** des Bundes, verwaltet von der Bundessteuerbehörde;\n- die **IBS** der Bundesstaaten, des Bundesdistrikts und der Gemeinden, verwaltet vom Verwaltungskomitee der IBS (CG-IBS).\n\nWeil es zwei sind, mit derselben Bemessungsgrundlage und denselben Gutschriftregeln, spricht man von einer dualen Mehrwertsteuer. {D}"),
        "fr": (["Quels impôts la réforme remplace-t-elle ?", "Pourquoi parle-t-on de TVA duale ?"],
               f"La réforme remplace cinq prélèvements, **PIS, Cofins, ICMS, ISS et une partie de l’IPI**, par deux : {D}\n\n- la **CBS**, fédérale, gérée par l’administration fiscale fédérale ;\n- l’**IBS**, des États, du District fédéral et des municipalités, géré par le Comité de gestion de l’IBS (CG-IBS).\n\nComme ils sont deux, avec la même base et les mêmes règles de crédit, on parle de TVA duale. {D}"),
    },
    {
        "pt-BR": (["Quem tem direito ao cashback do imposto?", "Minha família pode receber imposto de volta?"],
                  f"Tem direito a família **inscrita no CadÚnico com renda mensal por pessoa de até meio salário mínimo**. {C}\n\nNas contas de luz, água, esgoto, gás encanado, telecomunicações e no botijão de 13 kg, voltam pelo menos 100% da CBS e 20% do IBS. Nos demais itens, pelo menos 20% de cada um. Produto com Imposto Seletivo fica fora. {C}"),
        "en": (["Who is entitled to the tax cashback?", "Can my family get tax money back?"],
               f"Families **registered in CadÚnico with a monthly income per person of up to half the minimum wage**. {C}\n\nOn electricity, water, sewage, piped gas, telecommunications and the 13 kg gas cylinder, at least 100% of the CBS and 20% of the IBS come back. On other items, at least 20% of each. Products under the Selective Tax are left out. {C}"),
        "es": (["¿Quién tiene derecho al cashback del impuesto?", "¿Mi familia puede recibir de vuelta el impuesto?"],
               f"Tienen derecho las familias **inscritas en el CadÚnico con un ingreso mensual por persona de hasta medio salario mínimo**. {C}\n\nEn luz, agua, alcantarillado, gas por tubería, telecomunicaciones y la garrafa de gas de 13 kg, vuelve al menos el 100% de la CBS y el 20% del IBS. En lo demás, al menos el 20% de cada uno. Los productos con Impuesto Selectivo quedan fuera. {C}"),
        "de": (["Wer hat Anspruch auf den Steuer-Cashback?", "Kann meine Familie Steuern zurückbekommen?"],
               f"Anspruch haben Familien, **die im CadÚnico eingetragen sind und pro Person höchstens den halben Mindestlohn im Monat haben**. {C}\n\nBei Strom, Wasser, Abwasser, Leitungsgas, Telekommunikation und der 13-kg-Gasflasche kommen mindestens 100 % der CBS und 20 % der IBS zurück, bei allem anderen mindestens je 20 %. Waren mit Selektiver Steuer sind ausgenommen. {C}"),
        "fr": (["Qui a droit au cashback de l’impôt ?", "Ma famille peut-elle récupérer une partie de l’impôt ?"],
               f"Les familles **inscrites au CadÚnico dont le revenu mensuel par personne ne dépasse pas un demi-salaire minimum**. {C}\n\nPour l’électricité, l’eau, l’assainissement, le gaz de ville, les télécommunications et la bouteille de gaz de 13 kg, au moins 100 % de la CBS et 20 % de l’IBS sont rendus ; pour le reste, au moins 20 % de chacun. Les produits soumis à l’impôt sélectif sont exclus. {C}"),
    },
    {
        "pt-BR": (["O que acontece com o crédito de ICMS que minha empresa acumulou?", "Perco meus créditos de PIS e Cofins com a reforma?"],
                  f"Os saldos acumulados não se perdem. {K}\n\n- **PIS e Cofins:** o saldo que existir na extinção, em 2027, pode ser compensado com a CBS ou ressarcido, conforme a lei.\n- **ICMS:** o saldo homologado que existir em 31/12/2032 é compensado com o IBS em até 240 parcelas mensais, corrigidas pelo IPCA. {K}"),
        "en": (["What happens to the ICMS credit my company has built up?", "Do I lose my PIS and Cofins credits with the reform?"],
               f"Accumulated balances are not lost. {K}\n\n- **PIS and Cofins:** the balance existing when they end, in 2027, can be offset against the CBS or refunded, as the law provides.\n- **ICMS:** the approved balance existing on December 31, 2032 is offset against the IBS in up to 240 monthly installments, adjusted by the IPCA. {K}"),
        "es": (["¿Qué pasa con el crédito de ICMS que acumuló mi empresa?", "¿Pierdo mis créditos de PIS y Cofins con la reforma?"],
               f"Los saldos acumulados no se pierden. {K}\n\n- **PIS y Cofins:** el saldo que exista cuando se extingan, en 2027, puede compensarse con la CBS o reembolsarse, según la ley.\n- **ICMS:** el saldo homologado que exista el 31/12/2032 se compensa con el IBS en hasta 240 cuotas mensuales, corregidas por el IPCA. {K}"),
        "de": (["Was wird aus dem ICMS-Guthaben meines Unternehmens?", "Verliere ich meine Guthaben aus PIS und Cofins durch die Reform?"],
               f"Aufgelaufene Guthaben gehen nicht verloren. {K}\n\n- **PIS und Cofins:** Das Guthaben, das bei ihrem Ende im Jahr 2027 besteht, kann nach den gesetzlichen Regeln mit der CBS verrechnet oder erstattet werden.\n- **ICMS:** Das anerkannte Guthaben vom 31. Dezember 2032 wird in bis zu 240 Monatsraten mit der IBS verrechnet und mit dem IPCA angepasst. {K}"),
        "fr": (["Que devient le crédit d’ICMS accumulé par mon entreprise ?", "Est-ce que je perds mes crédits de PIS et Cofins avec la réforme ?"],
               f"Les soldes accumulés ne sont pas perdus. {K}\n\n- **PIS et Cofins :** le solde existant à leur suppression, en 2027, peut être compensé avec la CBS ou remboursé, selon la loi.\n- **ICMS :** le solde homologué existant le 31 décembre 2032 est compensé avec l’IBS en 240 mensualités au plus, corrigées par l’IPCA. {K}"),
    },
    {
        "pt-BR": (["Para que serve o Imposto Seletivo?", "O Imposto Seletivo é cobrado mais de uma vez?"],
                  f"O Imposto Seletivo existe para **desestimular o consumo do que faz mal à saúde ou ao meio ambiente**. {I}\n\nÉ um tributo federal, cobrado uma única vez, na produção, na extração, na comercialização ou na importação. Entra em vigor em 2027. Exportações, energia elétrica e telecomunicações ficam fora. {I}"),
        "en": (["What is the Selective Tax for?", "Is the Selective Tax charged more than once?"],
               f"The Selective Tax exists to **discourage consumption of what harms health or the environment**. {I}\n\nIt is a federal tax charged only once, on production, extraction, sale or import. It takes effect in 2027. Exports, electricity and telecommunications are left out. {I}"),
        "es": (["¿Para qué sirve el Impuesto Selectivo?", "¿El Impuesto Selectivo se cobra más de una vez?"],
               f"El Impuesto Selectivo existe para **desalentar el consumo de lo que perjudica la salud o el medio ambiente**. {I}\n\nEs un tributo federal que se cobra una sola vez, en la producción, la extracción, la venta o la importación. Entra en vigor en 2027. Las exportaciones, la energía eléctrica y las telecomunicaciones quedan fuera. {I}"),
        "de": (["Wozu dient die Selektive Steuer?", "Wird die Selektive Steuer mehr als einmal erhoben?"],
               f"Die Selektive Steuer soll **den Verbrauch von Waren bremsen, die der Gesundheit oder der Umwelt schaden**. {I}\n\nSie ist eine Bundessteuer und wird nur einmal erhoben: bei Herstellung, Förderung, Verkauf oder Einfuhr. Sie gilt ab 2027. Ausfuhren, Strom und Telekommunikation sind ausgenommen. {I}"),
        "fr": (["À quoi sert l’impôt sélectif ?", "L’impôt sélectif est-il perçu plus d’une fois ?"],
               f"L’impôt sélectif sert à **décourager la consommation de ce qui nuit à la santé ou à l’environnement**. {I}\n\nC’est un impôt fédéral perçu une seule fois, à la production, à l’extraction, à la vente ou à l’importation. Il entre en vigueur en 2027. Les exportations, l’électricité et les télécommunications en sont exclues. {I}"),
    },
]


def exemplos() -> list:
    """[{idioma, q, alvo}] em ordem fixa."""
    return [{"idioma": idi, "q": q, "alvo": alvo} for tema in CONCEITOS for idi, (qs, alvo) in tema.items() for q in qs]
