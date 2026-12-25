# -*- coding: utf-8 -*-
"""
Respostas-alvo escritas e conferidas à mão, para fatos que mudaram depois da bancada de professores (ia/professores): a alíquota da CBS de
2027 (10,5% de referência, Resolução do Senado nº 61/2026), o IBS de 0,1% em 2027 e 2028, a parte de CBS e IBS dentro do DAS e a base da
queda do ICMS e do ISS de 2029 a 2032 (LC 214/2025, arts. 501 e 508).
Têm prioridade sobre a resposta do professor para a mesma pergunta e passam pelo mesmo verificador de produção. Só fatos que estão nos
trechos oficiais do pacote; nenhuma pergunta do gate.
"""
from conceitos_treino import exemplos as exemplos_de_conceitos
from fatos_da_lei_treino import exemplos as exemplos_de_fatos_da_lei
from transicao_treino import exemplos as exemplos_de_transicao

T = "[oficial-transicao-2026-2033-001]"
S = "[oficial-simples-nacional-mei-001]"

_REFERENCIA = {
    "pt-BR": f"A alíquota de referência já fixada é a da CBS para 2027: **10,5%**, pela Resolução do Senado nº 61/2026. Com a redução de 0,1 ponto percentual prevista na LC 214/2025, a CBS aplicada em 2027 é de **10,4%**. {T}\n\nPara o IBS, a alíquota é de 0,1% em 2027 e 2028. As alíquotas de referência dos anos seguintes ainda serão fixadas pelo Senado. {T}",
    "en": f"The reference rate already set is the CBS rate for 2027: **10.5%**, by Senate Resolution No. 61/2026. With the 0.1 percentage point reduction in LC 214/2025, the CBS actually applied in 2027 is **10.4%**. {T}\n\nThe IBS rate is 0.1% in 2027 and 2028. The Senate has yet to set the reference rates for the following years. {T}",
    "es": f"La tasa de referencia ya fijada es la de la CBS para 2027: **10,5%**, por la Resolución del Senado nº 61/2026. Con la reducción de 0,1 punto porcentual prevista en la LC 214/2025, la CBS aplicada en 2027 es del **10,4%**. {T}\n\nPara el IBS, la tasa es del 0,1% en 2027 y 2028. El Senado todavía debe fijar las tasas de referencia de los años siguientes. {T}",
    "de": f"Bereits festgelegt ist der Referenzsatz der CBS für 2027: **10,5 %**, durch die Senatsresolution Nr. 61/2026. Mit der in LC 214/2025 vorgesehenen Ermäßigung um 0,1 Prozentpunkte beträgt die CBS im Jahr 2027 **10,4 %**. {T}\n\nDie IBS liegt 2027 und 2028 bei 0,1 %. Die Referenzsätze für die folgenden Jahre muss der Senat noch festlegen. {T}",
    "fr": f"Le taux de référence déjà fixé est celui de la CBS pour 2027 : **10,5 %**, par la Résolution du Sénat nº 61/2026. Avec la réduction de 0,1 point de pourcentage prévue par la LC 214/2025, la CBS appliquée en 2027 est de **10,4 %**. {T}\n\nPour l’IBS, le taux est de 0,1 % en 2027 et 2028. Le Sénat doit encore fixer les taux de référence des années suivantes. {T}",
}
_CBS_2027 = {
    "pt-BR": f"Em 2027, a CBS é de **10,4%**: a alíquota de referência de 10,5%, fixada pela Resolução do Senado nº 61/2026, menos 0,1 ponto percentual. No mesmo ano, o IBS é de 0,1%. {T}",
    "en": f"In 2027 the CBS is **10.4%**: the 10.5% reference rate set by Senate Resolution No. 61/2026, minus 0.1 percentage point. In the same year, the IBS is 0.1%. {T}",
    "es": f"En 2027 la CBS es del **10,4%**: la alícuota de referencia del 10,5%, fijada por la Resolución del Senado nº 61/2026, menos 0,1 punto porcentual. En el mismo año, el IBS es del 0,1%. {T}",
    "de": f"Im Jahr 2027 beträgt die CBS **10,4 %**: der Referenzsatz von 10,5 % aus der Senatsresolution Nr. 61/2026 minus 0,1 Prozentpunkte. Die IBS liegt im selben Jahr bei 0,1 %. {T}",
    "fr": f"En 2027, la CBS est de **10,4 %** : le taux de référence de 10,5 %, fixé par la Résolution du Sénat nº 61/2026, moins 0,1 point de pourcentage. La même année, l’IBS est de 0,1 %. {T}",
}
_IBS_2027 = {
    "pt-BR": f"Em 2027 e 2028, o IBS é de **0,1%**. Ele só começa a crescer em 2029, quando passa a substituir o ICMS e o ISS aos poucos: 10% da alíquota cheia em 2029, 20% em 2030, 30% em 2031 e 40% em 2032. Em 2033 o novo sistema vale por inteiro. {T}",
    "en": f"In 2027 and 2028, the IBS is **0.1%**. It only starts to grow in 2029, when it gradually replaces ICMS and ISS: 10% of its full rate in 2029, 20% in 2030, 30% in 2031 and 40% in 2032. In 2033 the new system applies in full. {T}",
    "es": f"En 2027 y 2028, el IBS es del **0,1%**. Solo empieza a crecer en 2029, cuando sustituye poco a poco al ICMS y al ISS: 10% de su alícuota completa en 2029, 20% en 2030, 30% en 2031 y 40% en 2032. En 2033 el nuevo sistema se aplica por completo. {T}",
    "de": f"In den Jahren 2027 und 2028 beträgt die IBS **0,1 %**. Sie steigt erst ab 2029, wenn sie ICMS und ISS schrittweise ersetzt: 10 % ihres vollen Satzes im Jahr 2029, 20 % im Jahr 2030, 30 % im Jahr 2031 und 40 % im Jahr 2032. Ab 2033 gilt das neue System vollständig. {T}",
    "fr": f"En 2027 et 2028, l’IBS est de **0,1 %**. Il n’augmente qu’à partir de 2029, quand il remplace peu à peu l’ICMS et l’ISS : 10 % de son taux plein en 2029, 20 % en 2030, 30 % en 2031 et 40 % en 2032. En 2033, le nouveau système s’applique entièrement. {T}",
}
_MUDA_2027 = {
    "pt-BR": f"Em 2027 a reforma sai do teste e a parte federal passa a valer: {T}\n\n- **PIS e Cofins** são extintos.\n- **CBS** entra em vigor, com 10,4% (referência de 10,5% menos 0,1 ponto percentual).\n- **IBS** fica em 0,1%, em 2027 e 2028.\n- **Imposto Seletivo** começa a ser cobrado.\n- **IPI** tem alíquota zerada fora da Zona Franca de Manaus.\n\nICMS e ISS só começam a cair em 2029. {T}",
    "en": f"In 2027 the reform leaves the test phase and the federal part takes effect: {T}\n\n- **PIS and Cofins** are abolished.\n- **CBS** takes effect at 10.4% (the 10.5% reference rate minus 0.1 percentage point).\n- **IBS** stays at 0.1% in 2027 and 2028.\n- The **Selective Tax** starts to apply.\n- **IPI** drops to a zero rate outside the Manaus Free Trade Zone.\n\nICMS and ISS only start to fall in 2029. {T}",
    "es": f"En 2027 la reforma sale de la fase de prueba y entra en vigor la parte federal: {T}\n\n- **PIS y Cofins** se extinguen.\n- La **CBS** entra en vigor con un 10,4% (referencia del 10,5% menos 0,1 punto porcentual).\n- El **IBS** queda en el 0,1% en 2027 y 2028.\n- El **Impuesto Selectivo** empieza a cobrarse.\n- El **IPI** pasa a alícuota cero fuera de la Zona Franca de Manaus.\n\nEl ICMS y el ISS solo empiezan a bajar en 2029. {T}",
    "de": f"2027 endet die Testphase der Reform, und der Teil des Bundes tritt in Kraft: {T}\n\n- **PIS und Cofins** werden abgeschafft.\n- Die **CBS** gilt mit 10,4 % (Referenzsatz von 10,5 % minus 0,1 Prozentpunkte).\n- Die **IBS** bleibt 2027 und 2028 bei 0,1 %.\n- Die **Selektive Steuer** wird erstmals erhoben.\n- Der Satz der **IPI** sinkt außerhalb der Freihandelszone Manaus auf null.\n\nICMS und ISS sinken erst ab 2029. {T}",
    "fr": f"En 2027, la réforme sort de la phase de test et la partie fédérale entre en vigueur : {T}\n\n- **PIS et Cofins** sont supprimés.\n- La **CBS** s’applique à 10,4 % (taux de référence de 10,5 % moins 0,1 point de pourcentage).\n- L’**IBS** reste à 0,1 % en 2027 et 2028.\n- L’**impôt sélectif** commence à être perçu.\n- L’**IPI** passe à un taux nul hors de la zone franche de Manaus.\n\nL’ICMS et l’ISS ne commencent à baisser qu’en 2029. {T}",
}
_SIMPLES_2027 = {
    "pt-BR": f"Quem fica com tudo no DAS paga a CBS e o IBS dentro da própria guia, pelas tabelas da LC 123/2006. No comércio (Anexo I, 1ª faixa), em 2027 e 2028 a CBS é 15,33% do DAS e o IBS 0,17%. {S}\n\nTambém é possível pagar só esses dois tributos por fora, pelo regime regular. Nesse caso o cliente empresa recebe o crédito integral; com tudo no DAS, recebe só o que foi pago na guia. {S}",
    "en": f"Companies that keep everything inside the DAS pay CBS and IBS in that same monthly payment, using the tables of LC 123/2006. In retail (Annex I, first bracket), in 2027 and 2028 the CBS is 15.33% of the DAS and the IBS 0.17%. {S}\n\nThey can also choose to pay only these two taxes separately, under the regular regime. The business customer then gets the full credit; with everything in the DAS, only the amount paid there. {S}",
    "es": f"Quien mantiene todo en el DAS paga la CBS y el IBS dentro de la misma guía, con las tablas de la LC 123/2006. En el comercio (Anexo I, primer tramo), en 2027 y 2028 la CBS es el 15,33% del DAS y el IBS el 0,17%. {S}\n\nTambién se puede pagar solo esos dos tributos por fuera, en el régimen regular. En ese caso el cliente empresa recibe el crédito completo; con todo en el DAS, solo lo que se pagó en la guía. {S}",
    "de": f"Wer alles im DAS belässt, zahlt CBS und IBS mit derselben Monatszahlung nach den Tabellen der LC 123/2006. Im Handel (Anhang I, erste Stufe) macht die CBS 2027 und 2028 15,33 % des DAS aus und die IBS 0,17 %. {S}\n\nMan kann auch nur diese beiden Steuern getrennt nach der Regelbesteuerung zahlen. Dann erhält der Geschäftskunde die volle Gutschrift, sonst nur den im DAS gezahlten Betrag. {S}",
    "fr": f"Les entreprises qui gardent tout dans le DAS paient la CBS et l’IBS dans ce même paiement, selon les tableaux de la LC 123/2006. Dans le commerce (Annexe I, première tranche), en 2027 et 2028, la CBS représente 15,33 % du DAS et l’IBS 0,17 %. {S}\n\nElles peuvent aussi payer seulement ces deux impôts à part, au régime normal. Le client entreprise reçoit alors le crédit intégral ; avec tout dans le DAS, il ne reçoit que le montant payé. {S}",
}
_QUEDA_ICMS_ISS = {
    "pt-BR": f"O ICMS e o ISS caem aos poucos, sempre sobre as alíquotas de 31/12/2028, e não sobre as do ano anterior. A parte que continua sendo cobrada é: {T}\n\n- **2029:** 90%\n- **2030:** 80%\n- **2031:** 70%\n- **2032:** 60%\n\nEm 2033 os dois são extintos. No mesmo período, o IBS sobe de 10% para 40% da alíquota cheia. {T}",
    "en": f"ICMS and ISS fall step by step, always measured against the rates in force on December 31, 2028, not against the previous year. The share still charged is: {T}\n\n- **2029:** 90%\n- **2030:** 80%\n- **2031:** 70%\n- **2032:** 60%\n\nBoth are abolished in 2033. Over the same years, the IBS rises from 10% to 40% of its full rate. {T}",
    "es": f"El ICMS y el ISS bajan poco a poco, siempre sobre las alícuotas del 31/12/2028 y no sobre las del año anterior. La parte que se sigue cobrando es: {T}\n\n- **2029:** 90%\n- **2030:** 80%\n- **2031:** 70%\n- **2032:** 60%\n\nEn 2033 los dos se extinguen. En esos mismos años, el IBS sube del 10% al 40% de su alícuota completa. {T}",
    "de": f"ICMS und ISS sinken schrittweise, immer gemessen an den Sätzen vom 31. Dezember 2028 und nicht am Vorjahr. Erhoben werden noch: {T}\n\n- **2029:** 90 %\n- **2030:** 80 %\n- **2031:** 70 %\n- **2032:** 60 %\n\nIm Jahr 2033 entfallen beide. In denselben Jahren steigt die IBS von 10 % auf 40 % ihres vollen Satzes. {T}",
    "fr": f"L’ICMS et l’ISS baissent par étapes, toujours par rapport aux taux du 31 décembre 2028 et non à ceux de l’année précédente. La part encore perçue est de : {T}\n\n- **2029 :** 90 %\n- **2030 :** 80 %\n- **2031 :** 70 %\n- **2032 :** 60 %\n\nEn 2033, les deux sont supprimés. Pendant ces mêmes années, l’IBS monte de 10 % à 40 % de son taux plein. {T}",
}
_PERGUNTAS = [
    (_REFERENCIA, {
        "pt-BR": ["Qual a alíquota de referência do IBS e da CBS?", "O Senado já fixou a alíquota da CBS?", "A alíquota de referência da CBS já foi definida?"],
        "en": ["What is the IBS and CBS reference rate?", "Has the Senate already set the CBS reference rate?"],
        "es": ["¿Cuál es la tasa de referencia del IBS y la CBS?", "¿El Senado ya fijó la tasa de referencia de la CBS?"],
        "de": ["Wie hoch ist der Referenzsatz von IBS und CBS?", "Hat der Senat den Referenzsatz der CBS schon festgelegt?"],
        "fr": ["Quel est le taux de référence de l’IBS et de la CBS ?", "Le Sénat a-t-il déjà fixé le taux de référence de la CBS ?"]}),
    (_CBS_2027, {
        "pt-BR": ["Qual a alíquota da CBS em 2027?", "Quanto vai ser a CBS em 2027?", "Quantos por cento de CBS vou pagar em 2027?"],
        "en": ["What is the CBS rate in 2027?", "How much will the CBS be in 2027?"],
        "es": ["¿Cuál es la alícuota de la CBS en 2027?", "¿Cuánto será la CBS en 2027?"],
        "de": ["Wie hoch ist der CBS-Satz 2027?", "Wie viel Prozent beträgt die CBS im Jahr 2027?"],
        "fr": ["Quel est le taux de la CBS en 2027 ?", "Combien de pour cent sera la CBS en 2027 ?"]}),
    (_IBS_2027, {
        "pt-BR": ["Qual a alíquota do IBS em 2027 e 2028?", "O IBS já é cobrado por inteiro em 2027?"],
        "en": ["What is the IBS rate in 2027 and 2028?"], "es": ["¿Cuál es la alícuota del IBS en 2027 y 2028?"],
        "de": ["Wie hoch ist der IBS-Satz in den Jahren 2027 und 2028?"], "fr": ["Quel est le taux de l’IBS en 2027 et 2028 ?"]}),
    (_MUDA_2027, {
        "pt-BR": ["O que muda em 2027?", "O que muda na Reforma Tributária em 2027?", "O que acontece com os impostos em 2027?"],
        "en": ["What changes in 2027?", "Which taxes change in Brazil in 2027?"], "es": ["¿Qué cambia en 2027?", "¿Qué impuestos cambian en Brasil en 2027?"],
        "de": ["Was ändert sich 2027?", "Welche Steuern ändern sich 2027 in Brasilien?"], "fr": ["Qu’est-ce qui change en 2027 ?", "Quels impôts changent au Brésil en 2027 ?"]}),
    (_SIMPLES_2027, {
        "pt-BR": ["Quanto o Simples Nacional paga de CBS e IBS em 2027?", "Como fica a CBS dentro do DAS em 2027?"],
        "en": ["How much CBS and IBS does the Simples Nacional pay in 2027?"], "es": ["¿Cuánto paga el Simples Nacional de CBS e IBS en 2027?"],
        "de": ["Wie viel CBS und IBS zahlt man im Simples Nacional im Jahr 2027?"], "fr": ["Combien de CBS et d’IBS paie-t-on au Simples Nacional en 2027 ?"]}),
    (_QUEDA_ICMS_ISS, {
        "pt-BR": ["Como o ICMS e o ISS vão cair entre 2029 e 2032?", "A redução do ICMS a cada ano é sobre qual alíquota?"],
        "en": ["How do ICMS and ISS fall between 2029 and 2032?"], "es": ["¿Cómo bajan el ICMS y el ISS entre 2029 y 2032?"],
        "de": ["Wie sinken ICMS und ISS zwischen 2029 und 2032?"], "fr": ["Comment l’ICMS et l’ISS baissent-ils entre 2029 et 2032 ?"]}),
]

REVISADAS = [{"idioma": idi, "q": q, "alvo": alvos[idi]} for alvos, perguntas in _PERGUNTAS for idi, qs in perguntas.items() for q in qs]
REVISADAS += [{k: x[k] for k in ("idioma", "q", "alvo")} for x in exemplos_de_transicao()]
REVISADAS += exemplos_de_conceitos()
REVISADAS += exemplos_de_fatos_da_lei()
