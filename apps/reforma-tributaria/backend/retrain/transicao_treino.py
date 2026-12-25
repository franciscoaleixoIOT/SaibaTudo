# -*- coding: utf-8 -*-
"""Exemplos de treino sobre a queda do ICMS e do ISS e a subida do IBS (2027–2033), nos 5 idiomas, com o percentual usado do jeito certo.

Por que existe: o verificador confere se o número está no trecho, não o sentido. Em 23/12/2026 as versões v1 e v2 trocavam "cai 30%" por "vale 30%"
ou calculavam sobre o ano anterior, e passavam. Regra: LC 214/2025, arts. 501 (ICMS) e 508 (ISS): reduções de 10, 20, 30 e 40% sobre as alíquotas
de 31/12/2028. As perguntas da prova de sentido (prova_sentido.py) ficam fora: aqui a redação é outra.
"""
T = "[oficial-transicao-2026-2033-001]"
ANOS = {2029: (90, 10), 2030: (80, 20), 2031: (70, 30), 2032: (60, 40)}  # ano: (ICMS/ISS que continua cobrado, quanto caiu = parte do IBS)

# tipo -> idioma -> (perguntas, resposta). {i} imposto, {a} ano, {b} ano anterior, {v} continua cobrado, {c} caiu
MODELOS = {
    "queda": {
        "pt-BR": (["Quanto o {i} cai em {a}?", "Qual a redução do {i} em {a}?"],
                  "Em {a}, o {i} cai {c}%: continuam sendo cobrados **{v}%** da alíquota que valia em 31/12/2028. {T}\n\nA conta é sempre sobre a alíquota de 2028, não sobre a do ano anterior. No mesmo ano, o IBS é cobrado a {c}% da alíquota cheia. {T}"),
        "en": (["How much does {i} drop in {a}?", "What is the {i} cut in {a}?"],
               "In {a}, {i} drops by {c}%: **{v}%** of the rate in force on December 31, 2028 is still charged. {T}\n\nThe cut is always measured against the 2028 rate, not the previous year. In the same year, the IBS is charged at {c}% of its full rate. {T}"),
        "es": (["¿Cuánto se reduce el {i} en {a}?", "¿Cuál es el recorte del {i} en {a}?"],
               "En {a}, el {i} baja un {c}%: se sigue cobrando el **{v}%** de la alícuota vigente el 31/12/2028. {T}\n\nLa reducción siempre se calcula sobre la alícuota de 2028, no sobre la del año anterior. Ese mismo año, el IBS se cobra al {c}% de su alícuota completa. {T}"),
        "de": (["Wie stark wird die {i} {a} gesenkt?", "Wie hoch ist die Kürzung der {i} im Jahr {a}?"],
               "Im Jahr {a} sinkt die {i} um {c} %: Es werden noch **{v} %** des Satzes erhoben, der am 31. Dezember 2028 galt. {T}\n\nGerechnet wird immer vom Satz des Jahres 2028, nicht vom Vorjahr. Im selben Jahr wird die IBS zu {c} % ihres vollen Satzes erhoben. {T}"),
        "fr": (["Quelle est la réduction de l’{i} en {a} ?", "Combien l’{i} perd-il en {a} ?"],
               "En {a}, l’{i} baisse de {c} % : on paie encore **{v} %** du taux en vigueur le 31 décembre 2028. {T}\n\nLa baisse se calcule toujours sur le taux de 2028, pas sur celui de l’année précédente. La même année, l’IBS est perçu à {c} % de son taux plein. {T}"),
    },
    "parte": {
        "pt-BR": (["Quanto do {i} continua sendo cobrado em {a}?", "Qual parte do {i} ainda vale em {a}?"],
                  "Em {a}, continuam sendo cobrados **{v}%** do {i}, calculados sobre a alíquota que valia em 31/12/2028. {T}\n\nNesse ano, o IBS é cobrado a {c}% da alíquota cheia. {T}"),
        "en": (["What percentage of {i} is still charged in {a}?", "How much of {i} remains in {a}?"],
               "In {a}, **{v}%** of {i} is still charged, calculated on the rate in force on December 31, 2028. {T}\n\nThe IBS is charged at {c}% of its full rate in that year. {T}"),
        "es": (["¿Qué porcentaje del {i} se cobra todavía en {a}?", "¿Cuánto del {i} sigue vigente en {a}?"],
               "En {a} se sigue cobrando el **{v}%** del {i}, calculado sobre la alícuota vigente el 31/12/2028. {T}\n\nEse año, el IBS se cobra al {c}% de su alícuota completa. {T}"),
        "de": (["Wie viel Prozent der {i} werden {a} noch verlangt?", "Was bleibt {a} von der {i} übrig?"],
               "Im Jahr {a} werden noch **{v} %** der {i} erhoben, gerechnet vom Satz, der am 31. Dezember 2028 galt. {T}\n\nDie IBS wird in diesem Jahr zu {c} % ihres vollen Satzes erhoben. {T}"),
        "fr": (["Quel pourcentage de l’{i} est encore perçu en {a} ?", "Que reste-t-il à payer de l’{i} en {a} ?"],
               "En {a}, **{v} %** de l’{i} sont encore perçus, calculés sur le taux en vigueur le 31 décembre 2028. {T}\n\nCette année-là, l’IBS est perçu à {c} % de son taux plein. {T}"),
    },
    "base": {
        "pt-BR": (["A queda do {i} em {a} parte da alíquota do ano anterior?"],
                  "Não. A queda parte sempre das alíquotas que valiam em **31/12/2028** (LC 214/2025, arts. 501 e 508). {T}\n\nPor isso, em {a} o {i} é cobrado a {v}% da alíquota de 2028, e não a {v}% do que valia em {b}. {T}"),
        "en": (["Does the {a} {i} reduction build on the previous year's rate?"],
               "No. The reduction is always calculated on the rates in force on **December 31, 2028** (LC 214/2025, arts. 501 and 508). {T}\n\nIn {a}, {i} is therefore charged at {v}% of the 2028 rate, not at {v}% of what applied in {b}. {T}"),
        "es": (["¿La baja del {i} en {a} parte de la alícuota del año anterior?"],
               "No. La reducción siempre parte de las alícuotas vigentes el **31/12/2028** (LC 214/2025, arts. 501 y 508). {T}\n\nPor eso, en {a} el {i} se cobra al {v}% de la alícuota de 2028, y no al {v}% de lo que valía en {b}. {T}"),
        "de": (["Geht die Kürzung der {i} {a} vom Vorjahr aus?"],
               "Nein. Die Kürzung geht immer von den Sätzen vom **31. Dezember 2028** aus (LC 214/2025, Art. 501 und 508). {T}\n\nIm Jahr {a} gelten für die {i} deshalb {v} % des Satzes von 2028 und nicht {v} % dessen, was {b} galt. {T}"),
        "fr": (["La réduction de l’{i} en {a} part-elle du taux de l’année précédente ?"],
               "Non. La réduction part toujours des taux en vigueur le **31 décembre 2028** (LC 214/2025, arts. 501 et 508). {T}\n\nEn {a}, l’{i} est donc perçu à {v} % du taux de 2028, et non à {v} % de ce qui s’appliquait en {b}. {T}"),
    },
    "ibs": {
        "pt-BR": (["Como fica o IBS em {a}?"],
                  "Em {a}, o IBS é cobrado a **{c}% da alíquota cheia**, enquanto o ICMS e o ISS continuam a {v}% das alíquotas que valiam em 31/12/2028. {T}\n\nA alíquota de referência desse ano ainda será fixada pelo Senado. {T}"),
        "en": (["What will the IBS be in {a}?"],
               "In {a}, the IBS is charged at **{c}% of its full rate**, while ICMS and ISS stay at {v}% of the rates in force on December 31, 2028. {T}\n\nThe Senate has yet to set the reference rates for that year. {T}"),
        "es": (["¿Cómo queda el IBS en {a}?"],
               "En {a}, el IBS se cobra al **{c}% de su alícuota completa**, mientras que el ICMS y el ISS siguen al {v}% de las alícuotas vigentes el 31/12/2028. {T}\n\nEl Senado todavía debe fijar las alícuotas de referencia de ese año. {T}"),
        "de": (["Wie hoch ist die IBS im Jahr {a}?"],
               "Im Jahr {a} wird die IBS zu **{c} % ihres vollen Satzes** erhoben, während ICMS und ISS bei {v} % der Sätze vom 31. Dezember 2028 bleiben. {T}\n\nDie Referenzsätze für dieses Jahr muss der Senat noch festlegen. {T}"),
        "fr": (["À combien sera l’IBS en {a} ?"],
               "En {a}, l’IBS est perçu à **{c} % de son taux plein**, tandis que l’ICMS et l’ISS restent à {v} % des taux en vigueur le 31 décembre 2028. {T}\n\nLe Sénat doit encore fixer les taux de référence de cette année-là. {T}"),
    },
    "parcial": {
        "pt-BR": (["O IBS de {a} já é o imposto completo?"],
                  "Não. Em 2027 e 2028 o IBS é de só **0,1%**. Ele começa a subir em 2029, com 10% da alíquota cheia, e só vale por inteiro em 2033. {T}"),
        "en": (["Is the {a} IBS already the complete tax?"],
               "No. In 2027 and 2028 the IBS is only **0.1%**. It starts to rise in 2029, at 10% of its full rate, and applies in full only from 2033. {T}"),
        "es": (["¿El IBS de {a} ya es el impuesto total?"],
               "No. En 2027 y 2028 el IBS es solo del **0,1%**. Empieza a subir en 2029, con el 10% de su alícuota completa, y se aplica por entero a partir de 2033. {T}"),
        "de": (["Ist die IBS {a} schon die ganze Steuer?"],
               "Nein. In den Jahren 2027 und 2028 beträgt die IBS nur **0,1 %**. Sie steigt ab 2029, zunächst auf 10 % ihres vollen Satzes, und gilt erst ab 2033 in voller Höhe. {T}"),
        "fr": (["L’IBS de {a} est-il déjà l’impôt complet ?"],
               "Non. En 2027 et 2028, l’IBS n’est que de **0,1 %**. Il commence à monter en 2029, à 10 % de son taux plein, et ne s’applique entièrement qu’à partir de 2033. {T}"),
    },
    "fim": {
        "pt-BR": (["Quando o {i} acaba?"],
                  "O {i} acaba em **1º de janeiro de 2033**. {T}\n\nAntes disso, ele diminui por etapas: vale 90% em 2029, 80% em 2030, 70% em 2031 e 60% em 2032, sempre da alíquota de 31/12/2028. {T}"),
        "en": (["When does {i} end?"],
               "{i} ends on **January 1, 2033**. {T}\n\nBefore that it is phased down to 90% in 2029, 80% in 2030, 70% in 2031 and 60% in 2032, always of the rate in force on December 31, 2028. {T}"),
        "es": (["¿Cuándo termina el {i}?"],
               "El {i} termina el **1 de enero de 2033**. {T}\n\nAntes se reduce por etapas: queda en el 90% en 2029, el 80% en 2030, el 70% en 2031 y el 60% en 2032, siempre de la alícuota vigente el 31/12/2028. {T}"),
        "de": (["Wann endet die {i}?"],
               "Die {i} endet am **1. Januar 2033**. {T}\n\nVorher wird sie schrittweise gesenkt: auf 90 % im Jahr 2029, 80 % im Jahr 2030, 70 % im Jahr 2031 und 60 % im Jahr 2032, immer vom Satz, der am 31. Dezember 2028 galt. {T}"),
        "fr": (["Quand l’{i} prend-il fin ?"],
               "L’{i} prend fin le **1er janvier 2033**. {T}\n\nAvant cela, il diminue par étapes : il reste à 90 % en 2029, 80 % en 2030, 70 % en 2031 et 60 % en 2032, toujours du taux en vigueur le 31 décembre 2028. {T}"),
    },
    # 2027 e 2028: a v3 dizia que a CBS de 2028 também é 10,4% (o Senado só fixou a de 2027), que o IBS "fica abaixo de 10% até 2032" e que o
    # ICMS e o ISS entram num "novo sistema" em 2027.
    "ibs2728": {
        "pt-BR": (["Quanto é o IBS em {a}?", "Quantos por cento de IBS serão cobrados em {a}?"],
                  "Em {a}, o IBS é de **0,1%**. {T}\n\nEle fica nesse valor em 2027 e 2028. A subida começa em 2029, com 10% da alíquota cheia, e termina em 2033, quando o IBS vale por inteiro. {T}"),
        "en": (["What is the IBS rate in {a}?", "What percentage of IBS will be charged in {a}?"],
               "In {a}, the IBS is **0.1%**. {T}\n\nIt stays at that level in 2027 and 2028. The increase begins in 2029, at 10% of the full rate, and ends in 2033, when the IBS applies in full. {T}"),
        "es": (["¿De cuánto es el IBS en {a}?", "¿Qué porcentaje de IBS se cobrará en {a}?"],
               "En {a}, el IBS es del **0,1%**. {T}\n\nSe mantiene en ese valor en 2027 y 2028. La subida empieza en 2029, con el 10% de la alícuota completa, y termina en 2033, cuando el IBS se aplica por entero. {T}"),
        "de": (["Wie hoch ist der IBS-Satz im Jahr {a}?", "Wie viel Prozent IBS werden {a} erhoben?"],
               "Im Jahr {a} beträgt die IBS **0,1 %**. {T}\n\nDieser Wert gilt 2027 und 2028. Der Anstieg beginnt 2029 mit 10 % des vollen Satzes und endet 2033, wenn die IBS in voller Höhe gilt. {T}"),
        "fr": (["Quel est le taux de l’IBS en {a} ?", "Quel pourcentage d’IBS sera perçu en {a} ?"],
               "En {a}, l’IBS est de **0,1 %**. {T}\n\nIl reste à ce niveau en 2027 et 2028. La hausse commence en 2029, à 10 % du taux plein, et se termine en 2033, quand l’IBS s’applique entièrement. {T}"),
    },
    "sobe": {
        "pt-BR": (["De quanto em quanto o IBS sobe até 2033?"],
                  "O IBS sobe 10 pontos por ano, em partes da alíquota cheia: {T}\n\n- **2029:** 10%\n- **2030:** 20%\n- **2031:** 30%\n- **2032:** 40%\n- **2033:** alíquota inteira\n\nAntes disso, em 2027 e 2028, ele é de 0,1%. {T}"),
        "en": (["What are the yearly steps of the IBS until 2033?"],
               "The IBS rises each year, as a share of its full rate: {T}\n\n- **2029:** 10%\n- **2030:** 20%\n- **2031:** 30%\n- **2032:** 40%\n- **2033:** the full rate\n\nBefore that, in 2027 and 2028, it is 0.1%. {T}"),
        "es": (["¿Cuáles son los pasos anuales del IBS hasta 2033?"],
               "El IBS sube cada año, en partes de su alícuota completa: {T}\n\n- **2029:** 10%\n- **2030:** 20%\n- **2031:** 30%\n- **2032:** 40%\n- **2033:** alícuota completa\n\nAntes, en 2027 y 2028, es del 0,1%. {T}"),
        "de": (["In welchen Stufen steigt die IBS bis 2033?"],
               "Die IBS steigt jedes Jahr, gemessen an ihrem vollen Satz: {T}\n\n- **2029:** 10 %\n- **2030:** 20 %\n- **2031:** 30 %\n- **2032:** 40 %\n- **2033:** voller Satz\n\nVorher, 2027 und 2028, beträgt sie 0,1 %. {T}"),
        "fr": (["Quelles sont les étapes annuelles de l’IBS jusqu’en 2033 ?"],
               "L’IBS augmente chaque année, en parts de son taux plein : {T}\n\n- **2029 :** 10 %\n- **2030 :** 20 %\n- **2031 :** 30 %\n- **2032 :** 40 %\n- **2033 :** taux plein\n\nAvant cela, en 2027 et 2028, il est de 0,1 %. {T}"),
    },
    "cbs28": {
        "pt-BR": (["Qual será a CBS em 2028?", "A CBS de 2028 também é de 10,4%?"],
                  "A CBS de 2028 **ainda não foi definida**. O Senado fixou só a de 2027: referência de 10,5%, aplicada como 10,4%. A dos anos seguintes ainda será fixada. {T}\n\nJá o IBS de 2028 está definido: 0,1%. {T}"),
        "en": (["What will the CBS be in 2028?", "Is the 2028 CBS also 10.4%?"],
               "The 2028 CBS rate **has not been set yet**. The Senate has only set the 2027 one: a 10.5% reference rate, applied as 10.4%. The rates for the following years are still to be set. {T}\n\nThe 2028 IBS rate is already known: 0.1%. {T}"),
        "es": (["¿Cuál será la CBS en 2028?", "¿La CBS de 2028 también es del 10,4%?"],
               "La CBS de 2028 **todavía no está definida**. El Senado solo fijó la de 2027: referencia del 10,5%, aplicada como 10,4%. Las de los años siguientes aún deben fijarse. {T}\n\nEl IBS de 2028 sí está definido: 0,1%. {T}"),
        "de": (["Wie hoch wird die CBS 2028 sein?", "Beträgt die CBS auch 2028 10,4 %?"],
               "Der CBS-Satz für 2028 **steht noch nicht fest**. Der Senat hat nur den für 2027 festgelegt: Referenzsatz 10,5 %, angewendet mit 10,4 %. Die Sätze der folgenden Jahre muss er noch festlegen. {T}\n\nDie IBS für 2028 steht dagegen fest: 0,1 %. {T}"),
        "fr": (["Combien sera la CBS en 2028 ?", "La CBS de 2028 est-elle aussi de 10,4 % ?"],
               "Le taux de la CBS pour 2028 **n’est pas encore fixé**. Le Sénat n’a fixé que celui de 2027 : référence de 10,5 %, appliquée à 10,4 %. Ceux des années suivantes doivent encore l’être. {T}\n\nL’IBS de 2028, lui, est connu : 0,1 %. {T}"),
    },
    "dois27": {
        "pt-BR": (["Como ficam a CBS e o IBS em 2027?"],
                  "Em 2027, os dois valem ao mesmo tempo, com pesos bem diferentes: {T}\n\n- **CBS:** 10,4% (referência de 10,5%, menos 0,1 ponto percentual)\n- **IBS:** 0,1%\n\nO ICMS e o ISS continuam sendo cobrados por inteiro nesse ano. {T}"),
        "en": (["What do CBS and IBS look like in 2027?"],
               "In 2027 both apply at the same time, at very different rates: {T}\n\n- **CBS:** 10.4% (10.5% reference rate, minus 0.1 percentage point)\n- **IBS:** 0.1%\n\nICMS and ISS are still charged in full that year. {T}"),
        "es": (["¿Cómo quedan la CBS y el IBS en 2027?"],
               "En 2027 los dos se aplican a la vez, con pesos muy distintos: {T}\n\n- **CBS:** 10,4% (referencia del 10,5%, menos 0,1 punto porcentual)\n- **IBS:** 0,1%\n\nEl ICMS y el ISS se siguen cobrando por completo ese año. {T}"),
        "de": (["Wie sehen CBS und IBS im Jahr 2027 aus?"],
               "2027 gelten beide gleichzeitig, aber mit sehr unterschiedlichen Sätzen: {T}\n\n- **CBS:** 10,4 % (Referenzsatz 10,5 % minus 0,1 Prozentpunkte)\n- **IBS:** 0,1 %\n\nICMS und ISS werden in diesem Jahr noch in voller Höhe erhoben. {T}"),
        "fr": (["Que deviennent la CBS et l’IBS en 2027 ?"],
               "En 2027, les deux s’appliquent en même temps, avec des taux très différents : {T}\n\n- **CBS :** 10,4 % (référence de 10,5 %, moins 0,1 point de pourcentage)\n- **IBS :** 0,1 %\n\nL’ICMS et l’ISS restent perçus en totalité cette année-là. {T}"),
    },
    "antigo": {
        "pt-BR": (["O {i} muda em {a}?"],
                  "Não. Em {a}, o {i} **continua sendo cobrado por inteiro**. Ele só começa a cair em 2029, quando passa a 90% da alíquota de 31/12/2028. {T}\n\nQuem sai em 2027 são PIS e Cofins, trocados pela CBS. {T}"),
        "en": (["Does {i} change in {a}?"],
               "No. In {a}, {i} is **still charged in full**. It only starts to fall in 2029, to 90% of the rate in force on December 31, 2028. {T}\n\nThe taxes that end in 2027 are PIS and Cofins, replaced by the CBS. {T}"),
        "es": (["¿El {i} cambia en {a}?"],
               "No. En {a}, el {i} **se sigue cobrando por completo**. Solo empieza a bajar en 2029, cuando queda en el 90% de la alícuota del 31/12/2028. {T}\n\nLos que desaparecen en 2027 son PIS y Cofins, sustituidos por la CBS. {T}"),
        "de": (["Ändert sich die {i} im Jahr {a}?"],
               "Nein. Im Jahr {a} wird die {i} **weiterhin in voller Höhe erhoben**. Sie sinkt erst ab 2029, dann auf 90 % des Satzes vom 31. Dezember 2028. {T}\n\nIm Jahr 2027 entfallen PIS und Cofins; an ihre Stelle tritt die CBS. {T}"),
        "fr": (["L’{i} change-t-il en {a} ?"],
               "Non. En {a}, l’{i} **reste perçu en totalité**. Il ne commence à baisser qu’en 2029, à 90 % du taux du 31 décembre 2028. {T}\n\nCe sont PIS et Cofins qui disparaissent en 2027, remplacés par la CBS. {T}"),
    },
}


def exemplos() -> list:
    """[{idioma, q, alvo, tipo_prova, ano}] em ordem fixa. As redações da pergunta alternam entre os anos e os impostos."""
    saida = []

    def por(tipo, idi, k, i="", a=0):
        perguntas, resposta = MODELOS[tipo][idi]
        v, c = ANOS.get(a, (0, 0))
        campos = {"i": i, "a": a, "b": a - 1, "v": v, "c": c, "T": T}
        saida.append({"idioma": idi, "q": perguntas[k % len(perguntas)].format(**campos), "alvo": resposta.format(**campos), "tipo_prova": tipo, "ano": a})

    for idi in ("pt-BR", "en", "es", "de", "fr"):
        for n, a in enumerate(ANOS):
            for m, i in enumerate(("ICMS", "ISS")):
                por("queda", idi, n + m, i, a)
                por("parte", idi, n + m, i, a)
            por("ibs", idi, 0, "", a)
        for i, a in (("ICMS", 2030), ("ISS", 2030), ("ISS", 2031), ("ICMS", 2031), ("ICMS", 2032)):
            por("base", idi, 0, i, a)
        for a in (2027, 2028):
            por("parcial", idi, 0, "", a)
        for i in ("ICMS", "ISS"):
            por("fim", idi, 0, i)
        for a in (2027, 2028):
            for k in (0, 1):
                por("ibs2728", idi, k, "", a)
            for i in ("ICMS", "ISS"):
                por("antigo", idi, 0, i, a)
        for k in (0, 1):
            por("cbs28", idi, k, "", 2028)
        por("sobe", idi, 0)
        por("dois27", idi, 0, "", 2027)
    return saida
