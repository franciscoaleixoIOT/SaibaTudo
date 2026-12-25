# -*- coding: utf-8 -*-
"""Respostas de treino sobre saúde, medicamentos, MEI, nanoempreendedor e perguntas de sim ou não, nos cinco idiomas.

Por que existe: em 25/12/2026 os resumos oficiais do pacote foram corrigidos (médico tem 60%, não 30%; o Anexo XIV foi revogado; óleo de soja não está
na Cesta Básica) e o corpus até a v5 ensinava o contrário. A leitura da v5 também mostrou "No" no começo de resposta que é "sim" ("¿El ISS seguirá
existiendo en 2031?"): os exemplos de ano trazem as duas respostas, com a data que decide (1º de janeiro de 2033 para ICMS e ISS; 2027 para PIS e Cofins).
Fica fora daqui toda pergunta do gate, da prova de sentido e do teste cego que decide a publicação.
"""
T = "[oficial-transicao-2026-2033-001]"
H = "[oficial-saude-medicamentos-001]"
R = "[oficial-reducoes-60-30-regimes-001]"
M = "[oficial-mei-nanoempreendedor-001]"
B = "[oficial-cesta-basica-aliquota-zero-001]"
I = "[oficial-imposto-seletivo-001]"
C = "[oficial-cashback-devolucao-001]"
S = "[oficial-simples-nacional-mei-001]"
P = "[oficial-split-payment-001]"
D = "[oficial-ibs-cbs-iva-dual-001]"
K = "[oficial-saldos-credores-legados-001]"

# idioma -> (perguntas, resposta); cada tema com a mesma informação nos cinco idiomas
FATOS = [
    {  # serviço de saúde: sim, 60%
        "pt-BR": (["Exame de laboratório tem desconto no imposto?", "Cirurgia paga menos imposto com a reforma?"],
                  f"Sim. Os serviços de saúde têm **redução de 60%** nas alíquotas de IBS e CBS. {H}\n\nA lista do Anexo III inclui consultas, cirurgias, hospital, exames, odontologia, psicologia, fisioterapia, enfermagem e vacinação. {H}"),
        "en": (["Is there a tax cut for medical exams?", "Do hospitals pay less tax on surgery?"],
               f"Yes. Health services get a **60% reduction** in the IBS and CBS rates. {H}\n\nThe list in Annex III covers consultations, surgery, hospital care, exams, dentistry, psychology, physiotherapy, nursing and vaccination. {H}"),
        "es": (["¿Los exámenes médicos tienen descuento de impuesto?", "¿Una cirugía paga menos impuesto con la reforma?"],
               f"Sí. Los servicios de salud tienen una **reducción del 60%** en las alícuotas del IBS y de la CBS. {H}\n\nLa lista del Anexo III incluye consultas, cirugías, hospital, exámenes, odontología, psicología, fisioterapia, enfermería y vacunación. {H}"),
        "de": (["Gibt es für medizinische Untersuchungen einen Steuernachlass?", "Wird eine Operation im Krankenhaus niedriger besteuert?"],
               f"Ja. Für Gesundheitsleistungen sinken die Sätze von IBS und CBS um **60 %**. {H}\n\nDie Liste in Anhang III umfasst Arzttermine, Operationen, Krankenhaus, Untersuchungen, Zahnmedizin, Psychologie, Physiotherapie, Pflege und Impfungen. {H}"),
        "fr": (["Les examens médicaux ont-ils une remise d’impôt ?", "Une opération à l’hôpital est-elle moins taxée ?"],
               f"Oui. Les services de santé ont une **réduction de 60 %** des taux de l’IBS et de la CBS. {H}\n\nLa liste de l’annexe III comprend les consultations, la chirurgie, l’hôpital, les examens, la dentisterie, la psychologie, la kinésithérapie, les soins infirmiers et la vaccination. {H}"),
    },
    {  # médico não está nos 30%
        "pt-BR": (["Médico entra na redução de 30% das profissões?", "Enfermeiro tem a mesma redução do advogado?"],
                  f"Não. Os serviços de saúde têm redução maior, de **60%**. {H}\n\nA redução de 30% é de profissões como advogados e médicos veterinários (art. 127). {H}"),
        "en": (["Are doctors in the 30% group of professions?", "Do nurses get the same reduction as lawyers?"],
               f"No. Health services get a larger reduction, of **60%**. {H}\n\nThe 30% reduction is for professions such as lawyers and veterinarians (art. 127). {H}"),
        "es": (["¿Los médicos entran en la reducción del 30% de las profesiones?", "¿Los enfermeros tienen la misma reducción que los abogados?"],
               f"No. Los servicios de salud tienen una reducción mayor, del **60%**. {H}\n\nLa reducción del 30% es de profesiones como abogados y veterinarios (art. 127). {H}"),
        "de": (["Gehören Ärzte zu den Berufen mit 30 % Ermäßigung?", "Haben Pflegekräfte dieselbe Ermäßigung wie Anwälte?"],
               f"Nein. Für Gesundheitsleistungen ist die Ermäßigung höher: **60 %**. {H}\n\nDie Ermäßigung von 30 % gilt für Berufe wie Anwälte und Tierärzte (Art. 127). {H}"),
        "fr": (["Les médecins font-ils partie des professions à 30 % de réduction ?", "Les infirmiers ont-ils la même réduction que les avocats ?"],
               f"Non. Les services de santé ont une réduction plus forte, de **60 %**. {H}\n\nLa réduction de 30 % concerne des professions comme les avocats et les vétérinaires (art. 127). {H}"),
    },
    {  # profissões de 30%
        "pt-BR": (["Contador tem redução de imposto?", "Engenheiro tem desconto no IBS e na CBS?"],
                  f"Sim. Contadores e engenheiros estão entre as 18 profissões com conselho que têm **redução de 30%** nas alíquotas de IBS e CBS (art. 127). {R}\n\nA lista também inclui advogados, arquitetos, economistas e médicos veterinários. {R}"),
        "en": (["Do accountants get a tax reduction?", "Is there a discount on IBS and CBS for engineers?"],
               f"Yes. Accountants and engineers are among the 18 regulated professions with a **30% reduction** in the IBS and CBS rates (art. 127). {R}\n\nThe list also includes lawyers, architects, economists and veterinarians. {R}"),
        "es": (["¿Los contadores tienen reducción de impuesto?", "¿Hay descuento de IBS y CBS para los ingenieros?"],
               f"Sí. Contadores e ingenieros están entre las 18 profesiones con colegio profesional que tienen una **reducción del 30%** en las alícuotas del IBS y de la CBS (art. 127). {R}\n\nLa lista también incluye abogados, arquitectos, economistas y veterinarios. {R}"),
        "de": (["Bekommen Buchhalter eine Steuerermäßigung?", "Gibt es für Ingenieure einen Nachlass bei IBS und CBS?"],
               f"Ja. Buchhalter und Ingenieure gehören zu den 18 Kammerberufen, für die IBS und CBS um **30 %** sinken (Art. 127). {R}\n\nAuf der Liste stehen auch Anwälte, Architekten, Ökonomen und Tierärzte. {R}"),
        "fr": (["Les comptables ont-ils une réduction d’impôt ?", "Y a-t-il une remise d’IBS et de CBS pour les ingénieurs ?"],
               f"Oui. Les comptables et les ingénieurs font partie des 18 professions réglementées qui ont une **réduction de 30 %** des taux de l’IBS et de la CBS (art. 127). {R}\n\nLa liste comprend aussi les avocats, les architectes, les économistes et les vétérinaires. {R}"),
    },
    {  # remédios: zero ou 60%
        "pt-BR": (["Remédio para diabetes paga imposto?", "Todo remédio fica com imposto zero?"],
                  f"Depende do remédio. {H}\n\n- **Alíquota zero:** remédios para câncer, diabetes, doenças cardiovasculares, doenças raras ou negligenciadas, HIV/aids e outras infecções sexualmente transmissíveis, os do Farmácia Popular, soros e vacinas.\n- **Redução de 60%:** os demais medicamentos registrados na Anvisa. {H}"),
        "en": (["Is diabetes medicine taxed?", "Will every medicine have a zero rate?"],
               f"It depends on the medicine. {H}\n\n- **Zero rate:** medicines for cancer, diabetes, cardiovascular disease, rare or neglected diseases, HIV/AIDS and other sexually transmitted infections, those in the Farmácia Popular program, serums and vaccines.\n- **60% reduction:** other medicines registered with Anvisa. {H}"),
        "es": (["¿Los medicamentos para la diabetes pagan impuesto?", "¿Todos los medicamentos tendrán alícuota cero?"],
               f"Depende del medicamento. {H}\n\n- **Alícuota cero:** los medicamentos para cáncer, diabetes, enfermedades cardiovasculares, enfermedades raras o desatendidas, VIH/sida y otras infecciones de transmisión sexual, los del programa Farmácia Popular, los sueros y las vacunas.\n- **Reducción del 60%:** los demás medicamentos registrados en la Anvisa. {H}"),
        "de": (["Werden Medikamente gegen Diabetes besteuert?", "Gilt für alle Medikamente der Nullsatz?"],
               f"Das hängt vom Medikament ab. {H}\n\n- **Nullsatz:** Medikamente gegen Krebs, Diabetes, Herz-Kreislauf-Erkrankungen, seltene oder vernachlässigte Krankheiten, HIV/Aids und andere sexuell übertragbare Infektionen, Medikamente des Programms Farmácia Popular, Seren und Impfstoffe.\n- **Ermäßigung um 60 %:** die übrigen bei der Anvisa registrierten Medikamente. {H}"),
        "fr": (["Les médicaments contre le diabète sont-ils taxés ?", "Tous les médicaments auront-ils un taux zéro ?"],
               f"Cela dépend du médicament. {H}\n\n- **Taux zéro :** les médicaments contre le cancer, le diabète, les maladies cardiovasculaires, les maladies rares ou négligées, le VIH/sida et les autres infections sexuellement transmissibles, ceux du programme Farmácia Popular, les sérums et les vaccins.\n- **Réduction de 60 % :** les autres médicaments enregistrés auprès de l’Anvisa. {H}"),
    },
    {  # a lista já não é a do Anexo XIV
        "pt-BR": (["Quem publica a lista de remédios com imposto zero?", "A lista de medicamentos com alíquota zero ainda é fixa na lei?"],
                  f"A lista sai em **ato conjunto do Ministério da Fazenda e do Comitê Gestor do IBS**. {H}\n\nAntes, ela ficava fixa no Anexo XIV da lei, que foi revogado pela LC 227/2026. A lei agora diz as finalidades, como câncer e diabetes, e o ato traz os medicamentos. {H}"),
        "en": (["Who publishes the list of medicines with a zero rate?", "Is the zero-rate medicine list still fixed in the law?"],
               f"The list comes in a **joint act of the Ministry of Finance and the IBS Management Committee**. {H}\n\nIt used to be fixed in Annex XIV of the law, which LC 227/2026 revoked. The law now names the purposes, such as cancer and diabetes, and the act lists the medicines. {H}"),
        "es": (["¿Quién publica la lista de medicamentos con alícuota cero?", "¿La lista de medicamentos con alícuota cero sigue fija en la ley?"],
               f"La lista sale en un **acto conjunto del Ministerio de Hacienda y del Comité Gestor del IBS**. {H}\n\nAntes estaba fija en el Anexo XIV de la ley, que la LC 227/2026 derogó. Ahora la ley indica las finalidades, como cáncer y diabetes, y el acto enumera los medicamentos. {H}"),
        "de": (["Wer veröffentlicht die Liste der Medikamente mit Nullsatz?", "Steht die Liste der Medikamente mit Nullsatz noch fest im Gesetz?"],
               f"Die Liste erscheint in einem **gemeinsamen Akt des Finanzministeriums und des Verwaltungskomitees der IBS**. {H}\n\nFrüher stand sie fest in Anhang XIV des Gesetzes, den die LC 227/2026 aufgehoben hat. Das Gesetz nennt jetzt die Zwecke, etwa Krebs und Diabetes, und der Akt nennt die Medikamente. {H}"),
        "fr": (["Qui publie la liste des médicaments à taux zéro ?", "La liste des médicaments à taux zéro est-elle encore fixée dans la loi ?"],
               f"La liste est publiée par un **acte conjoint du ministère des Finances et du Comité de gestion de l’IBS**. {H}\n\nElle figurait auparavant à l’annexe XIV de la loi, que la LC 227/2026 a abrogée. La loi indique maintenant les usages, comme le cancer et le diabète, et l’acte énumère les médicaments. {H}"),
    },
    {  # MEI em 2027
        "pt-BR": (["Quanto o MEI vai pagar de imposto em 2027?", "Qual o valor da guia do MEI em 2027?"],
                  f"Em 2027, a guia do MEI tem valores fixos por mês: {M}\n\n- **R$ 1,00** de CBS e IBS somados;\n- **R$ 1,00** de ICMS, no comércio e na indústria;\n- **R$ 5,00** de ISS, nos serviços.\n\nA contribuição ao INSS é cobrada à parte. {M}"),
        "en": (["How much tax will the MEI pay in 2027?", "What is the MEI monthly payment in 2027?"],
               f"In 2027, the MEI pays fixed monthly amounts: {M}\n\n- **R$ 1,00** for CBS and IBS together;\n- **R$ 1,00** of ICMS, for commerce and industry;\n- **R$ 5,00** of ISS, for services.\n\nThe INSS contribution is charged separately. {M}"),
        "es": (["¿Cuánto impuesto pagará el MEI en 2027?", "¿Cuál es el pago mensual del MEI en 2027?"],
               f"En 2027, el MEI paga valores fijos por mes: {M}\n\n- **R$ 1,00** de CBS e IBS sumados;\n- **R$ 1,00** de ICMS, en el comercio y la industria;\n- **R$ 5,00** de ISS, en los servicios.\n\nLa contribución al INSS se cobra aparte. {M}"),
        "de": (["Wie viel Steuer zahlt das MEI im Jahr 2027?", "Wie hoch ist die Monatszahlung des MEI 2027?"],
               f"Im Jahr 2027 zahlt das MEI feste Monatsbeträge: {M}\n\n- **R$ 1,00** für CBS und IBS zusammen;\n- **R$ 1,00** ICMS in Handel und Industrie;\n- **R$ 5,00** ISS bei Dienstleistungen.\n\nDer Beitrag zur INSS wird getrennt erhoben. {M}"),
        "fr": (["Combien d’impôt le MEI paiera-t-il en 2027 ?", "Quel est le versement mensuel du MEI en 2027 ?"],
               f"En 2027, le MEI paie des montants fixes par mois : {M}\n\n- **R$ 1,00** de CBS et d’IBS réunis ;\n- **R$ 1,00** d’ICMS, pour le commerce et l’industrie ;\n- **R$ 5,00** d’ISS, pour les services.\n\nLa contribution à l’INSS est perçue à part. {M}"),
    },
    {  # MEI depois da transição
        "pt-BR": (["Como fica a guia do MEI depois que o ICMS e o ISS acabarem?", "Quanto o MEI paga no fim da transição?"],
                  f"A partir de 2033, o MEI paga **R$ 3,00 por mês** de imposto: R$ 1,00 de CBS e R$ 2,00 de IBS. {M}\n\nICMS e ISS saem da guia. A contribuição ao INSS continua à parte. {M}"),
        "en": (["What does the MEI pay once ICMS and ISS are gone?", "How much does the MEI pay at the end of the transition?"],
               f"From 2033 on, the MEI pays **R$ 3,00 a month** in tax: R$ 1,00 of CBS and R$ 2,00 of IBS. {M}\n\nICMS and ISS leave the payment. The INSS contribution stays separate. {M}"),
        "es": (["¿Cuánto paga el MEI cuando el ICMS y el ISS terminen?", "¿Cuánto paga el MEI al final de la transición?"],
               f"A partir de 2033, el MEI paga **R$ 3,00 por mes** de impuesto: R$ 1,00 de CBS y R$ 2,00 de IBS. {M}\n\nEl ICMS y el ISS salen de la guía. La contribución al INSS sigue aparte. {M}"),
        "de": (["Was zahlt das MEI, wenn ICMS und ISS wegfallen?", "Wie viel zahlt das MEI am Ende der Übergangszeit?"],
               f"Ab 2033 zahlt das MEI **R$ 3,00 Steuer im Monat**: R$ 1,00 CBS und R$ 2,00 IBS. {M}\n\nICMS und ISS fallen weg. Der Beitrag zur INSS bleibt getrennt. {M}"),
        "fr": (["Que paie le MEI une fois l’ICMS et l’ISS supprimés ?", "Combien paie le MEI à la fin de la transition ?"],
               f"À partir de 2033, le MEI paie **R$ 3,00 d’impôt par mois** : R$ 1,00 de CBS et R$ 2,00 d’IBS. {M}\n\nL’ICMS et l’ISS disparaissent de ce versement. La contribution à l’INSS reste à part. {M}"),
    },
    {  # nanoempreendedor
        "pt-BR": (["O que é nanoempreendedor?", "Vendo doces em casa e não tenho MEI: sou nanoempreendedor?"],
                  f"Nanoempreendedor é a **pessoa física com receita bruta abaixo de 50% do limite do MEI** e que não aderiu ao MEI. {M}\n\nQuem está nessa situação não é contribuinte de IBS nem de CBS, a menos que escolha o regime regular. {M}"),
        "en": (["What is a nano-entrepreneur?", "I sell sweets from home and have no MEI: am I a nano-entrepreneur?"],
               f"A nano-entrepreneur is an **individual with gross revenue below 50% of the MEI limit** who has not joined the MEI. {M}\n\nPeople in this situation are not IBS or CBS taxpayers, unless they choose the regular regime. {M}"),
        "es": (["¿Qué es un nanoempreendedor?", "Vendo dulces en casa y no tengo MEI: ¿soy nanoempreendedor?"],
               f"El nanoempreendedor es la **persona física con ingresos brutos por debajo del 50% del límite del MEI** que no se adhirió al MEI. {M}\n\nQuien está en esa situación no es contribuyente del IBS ni de la CBS, salvo que elija el régimen regular. {M}"),
        "de": (["Was ist ein Nanoempreendedor?", "Ich verkaufe zu Hause Süßes und habe kein MEI: Bin ich Nanoempreendedor?"],
               f"Ein Nanoempreendedor ist eine **Privatperson mit einem Bruttoumsatz unter 50 % der MEI-Grenze**, die nicht am MEI teilnimmt. {M}\n\nWer in dieser Lage ist, ist für IBS und CBS nicht steuerpflichtig, außer bei freiwilliger Wahl der Regelbesteuerung. {M}"),
        "fr": (["Qu’est-ce qu’un nanoempreendedor ?", "Je vends des gâteaux chez moi sans MEI : suis-je nanoempreendedor ?"],
               f"Le nanoempreendedor est une **personne physique dont la recette brute est inférieure à 50 % du plafond du MEI** et qui n’a pas adhéré au MEI. {M}\n\nDans cette situation, on n’est pas redevable de l’IBS ni de la CBS, sauf si l’on choisit le régime normal. {M}"),
    },
    {  # óleo de soja não está na cesta
        "pt-BR": (["Como funciona a alíquota zero da Cesta Básica?"],
                  f"Só têm alíquota zero os alimentos listados na lei. {B}\n\n- **Zero:** os itens da Cesta Básica, como arroz, feijão, carnes, leite e óleo de babaçu, e também frutas, hortaliças e ovos.\n- **Redução de 60%:** outros alimentos, como óleo de soja e demais óleos vegetais, mel, pão de forma e sucos naturais sem açúcar. {B}"),
        "en": (["How does the zero rate of the basic food basket work?", "Why doesn't every food have a zero rate?"],
               f"Only the foods listed in the law have a zero rate. {B}\n\n- **Zero:** items in the basic food basket, such as rice, beans, meat, milk and babassu oil, as well as fruit, vegetables and eggs.\n- **60% reduction:** other foods, such as soybean oil and other vegetable oils, honey, sliced bread and natural juices without sugar. {B}"),
        "es": (["¿Cómo funciona la alícuota cero de la canasta básica?", "¿Por qué no todos los alimentos tienen alícuota cero?"],
               f"Solo tienen alícuota cero los alimentos que enumera la ley. {B}\n\n- **Cero:** los productos de la canasta básica, como arroz, frijoles, carnes, leche y aceite de babasú, además de frutas, hortalizas y huevos.\n- **Reducción del 60%:** otros alimentos, como el aceite de soja y los demás aceites vegetales, la miel, el pan de molde y los jugos naturales sin azúcar. {B}"),
        "de": (["Wie funktioniert der Nullsatz des Grundwarenkorbs?"],
               f"Der Nullsatz gilt nur für Lebensmittel, die im Gesetz aufgezählt sind. {B}\n\n- **Null:** Waren des Grundwarenkorbs wie Reis, Bohnen, Fleisch, Milch und Babassuöl, dazu Obst, Gemüse und Eier.\n- **Ermäßigung um 60 %:** andere Lebensmittel wie Sojaöl und die übrigen Pflanzenöle, Honig, Toastbrot und Natursäfte ohne Zucker. {B}"),
        "fr": (["Comment fonctionne le taux zéro du panier de base ?"],
               f"Seuls les aliments énumérés par la loi ont un taux zéro. {B}\n\n- **Zéro :** les produits du panier de base, comme le riz, les haricots, les viandes, le lait et l’huile de babassu, ainsi que les fruits, les légumes et les œufs.\n- **Réduction de 60 % :** d’autres aliments, comme l’huile de soja et les autres huiles végétales, le miel, le pain de mie et les jus naturels sans sucre. {B}"),
    },
    {  # Seletivo: sim
        "pt-BR": (["Cerveja e vinho entram no Imposto Seletivo?", "O cigarro vai pagar Imposto Seletivo?"],
                  f"Sim. Bebidas alcoólicas e produtos de fumo estão entre as categorias do Imposto Seletivo, que entra em vigor em **2027**. {I}\n\nO texto não informa o percentual. A cobrança é feita uma única vez. {I}"),
        "en": (["Are beer and wine under the Selective Tax?", "Will cigarettes pay the Selective Tax?"],
               f"Yes. Alcoholic drinks and tobacco products are among the categories of the Selective Tax, which takes effect in **2027**. {I}\n\nThe passage does not give the rate. The tax is charged only once. {I}"),
        "es": (["¿La cerveza y el vino entran en el Impuesto Selectivo?", "¿Los cigarrillos pagarán el Impuesto Selectivo?"],
               f"Sí. Las bebidas alcohólicas y los productos de tabaco están entre las categorías del Impuesto Selectivo, que entra en vigor en **2027**. {I}\n\nEl texto no indica el porcentaje. Se cobra una sola vez. {I}"),
        "de": (["Fallen Bier und Wein unter die Selektive Steuer?", "Gilt die Selektive Steuer für Zigaretten?"],
               f"Ja. Alkoholische Getränke und Tabakwaren gehören zu den Gruppen der Selektiven Steuer, die ab **2027** gilt. {I}\n\nDen Satz nennt der Text nicht. Die Steuer wird nur einmal erhoben. {I}"),
        "fr": (["La bière et le vin sont-ils soumis à l’impôt sélectif ?", "Les cigarettes paieront-elles l’impôt sélectif ?"],
               f"Oui. Les boissons alcoolisées et les produits du tabac font partie des catégories de l’impôt sélectif, qui entre en vigueur en **2027**. {I}\n\nLe texte n’indique pas le taux. L’impôt est perçu une seule fois. {I}"),
    },
    {  # Seletivo: não
        "pt-BR": (["Conta de telefone e internet paga Imposto Seletivo?"],
                  f"Não. O Imposto Seletivo **não incide sobre telecomunicações**, nem sobre energia elétrica e exportações. {I}\n\nEle atinge o que faz mal à saúde ou ao meio ambiente, como bebidas alcoólicas, bebidas açucaradas, produtos de fumo e veículos. {I}"),
        "en": (["Is the phone and internet bill under the Selective Tax?"],
               f"No. The Selective Tax **does not apply to telecommunications**, nor to electricity or exports. {I}\n\nIt targets what harms health or the environment, such as alcoholic drinks, sugary drinks, tobacco products and vehicles. {I}"),
        "es": (["¿La cuenta de teléfono e internet paga Impuesto Selectivo?"],
               f"No. El Impuesto Selectivo **no se aplica a las telecomunicaciones**, ni a la energía eléctrica ni a las exportaciones. {I}\n\nAlcanza lo que perjudica la salud o el medio ambiente, como las bebidas alcohólicas, las bebidas azucaradas, los productos de tabaco y los vehículos. {I}"),
        "de": (["Fällt die Telefon- und Internetrechnung unter die Selektive Steuer?"],
               f"Nein. Die Selektive Steuer **gilt nicht für Telekommunikation**, auch nicht für Strom und Ausfuhren. {I}\n\nSie trifft, was der Gesundheit oder der Umwelt schadet, etwa alkoholische Getränke, zuckerhaltige Getränke, Tabakwaren und Fahrzeuge. {I}"),
        "fr": (["La facture de téléphone et d’internet est-elle soumise à l’impôt sélectif ?"],
               f"Non. L’impôt sélectif **ne s’applique pas aux télécommunications**, ni à l’électricité ni aux exportations. {I}\n\nIl vise ce qui nuit à la santé ou à l’environnement, comme les boissons alcoolisées, les boissons sucrées, les produits du tabac et les véhicules. {I}"),
    },
    {  # cashback: não
        "pt-BR": (["Família de renda alta recebe cashback do imposto?"],
                  f"Não. O cashback é para a família **inscrita no CadÚnico com renda mensal por pessoa de até meio salário mínimo**. {C}"),
        "en": (["Do high-income families get the tax cashback?"],
               f"No. The cashback is for families **registered in CadÚnico with a monthly income per person of up to half the minimum wage**. {C}"),
        "es": (["¿Una familia de ingresos altos recibe el cashback del impuesto?"],
               f"No. El cashback es para las familias **inscritas en el CadÚnico con un ingreso mensual por persona de hasta medio salario mínimo**. {C}"),
        "de": (["Erhält eine Familie mit hohem Einkommen den Steuer-Cashback?"],
               f"Nein. Der Cashback ist für Familien, **die im CadÚnico eingetragen sind und pro Person höchstens den halben Mindestlohn im Monat haben**. {C}"),
        "fr": (["Une famille à hauts revenus reçoit-elle le cashback de l’impôt ?"],
               f"Non. Le cashback est réservé aux familles **inscrites au CadÚnico dont le revenu mensuel par personne ne dépasse pas un demi-salaire minimum**. {C}"),
    },
    {  # IBS sobe aos poucos: não é cheio em 2029
        "pt-BR": (["Em 2029 o IBS já é cobrado por completo?"],
                  f"Não. Em 2029, o IBS é cobrado a **10% da alíquota cheia**. {T}\n\nDepois ele sobe a cada ano: 20% em 2030, 30% em 2031 e 40% em 2032. Só em 2033 passa a valer por inteiro. {T}"),
        "en": (["Is the IBS already charged in full in 2029?"],
               f"No. In 2029, the IBS is charged at **10% of its full rate**. {T}\n\nIt then rises every year: 20% in 2030, 30% in 2031 and 40% in 2032. Only in 2033 does it apply in full. {T}"),
        "es": (["¿En 2029 el IBS ya se cobra por completo?"],
               f"No. En 2029, el IBS se cobra al **10% de su alícuota completa**. {T}\n\nDespués sube cada año: 20% en 2030, 30% en 2031 y 40% en 2032. Solo en 2033 se aplica por entero. {T}"),
        "de": (["Wird die IBS 2029 schon in voller Höhe erhoben?"],
               f"Nein. Im Jahr 2029 wird die IBS zu **10 % ihres vollen Satzes** erhoben. {T}\n\nDanach steigt sie jedes Jahr: 20 % in 2030, 30 % in 2031 und 40 % in 2032. Erst 2033 gilt sie ganz. {T}"),
        "fr": (["L’IBS est-il déjà perçu en totalité en 2029 ?"],
               f"Non. En 2029, l’IBS est perçu à **10 % de son taux plein**. {T}\n\nIl monte ensuite chaque année : 20 % en 2030, 30 % en 2031 et 40 % en 2032. Il ne s’applique entièrement qu’en 2033. {T}"),
    },
]

# Dez temas com resposta "sim". Sem eles o corpus tinha o dobro de "não" (23 a 12 por idioma), e a v5 começava com "No" respostas que são "sim".
SIM = [
    {"pt-BR": ("O MEI continua existindo depois da reforma?", f"Sim. O MEI **continua existindo**, com o recolhimento mensal fixo. {M}"),
     "en": ("Does the MEI survive the reform?", f"Yes. The MEI **continues to exist**, with its fixed monthly payment. {M}"),
     "es": ("¿El MEI sigue existiendo después de la reforma?", f"Sí. El MEI **sigue existiendo**, con su pago mensual fijo. {M}"),
     "de": ("Besteht das MEI nach der Reform weiter?", f"Ja. Das MEI **bleibt bestehen**, mit seiner festen monatlichen Zahlung. {M}"),
     "fr": ("Le MEI existe-t-il toujours après la réforme ?", f"Oui. Le MEI **continue d’exister**, avec son versement mensuel fixe. {M}")},
    {"pt-BR": ("A empresa do Simples pode escolher pagar o IBS no regime regular?", f"Sim. Ela pode **ficar com IBS e CBS dentro do DAS** ou **recolher os dois no regime regular**, por fora. {S}\n\nNo regime regular, o cliente que é empresa aproveita o crédito integral. IRPJ, CSLL e CPP continuam no Simples. {S}"),
     "en": ("Can a Simples company choose to pay the IBS under the regular regime?", f"Yes. It can **keep IBS and CBS inside the DAS** or **pay both under the regular regime**, separately. {S}\n\nUnder the regular regime, a business customer gets the full credit. IRPJ, CSLL and CPP stay in the Simples. {S}"),
     "es": ("¿La empresa del Simples puede elegir pagar el IBS en el régimen regular?", f"Sí. Puede **dejar el IBS y la CBS dentro del DAS** o **pagar los dos en el régimen regular**, por fuera. {S}\n\nEn el régimen regular, el cliente que es empresa aprovecha el crédito completo. El IRPJ, la CSLL y la CPP siguen en el Simples. {S}"),
     "de": ("Kann ein Unternehmen im Simples die IBS nach der Regelbesteuerung zahlen?", f"Ja. Es kann **IBS und CBS im DAS lassen** oder **beide getrennt nach der Regelbesteuerung zahlen**. {S}\n\nBei der Regelbesteuerung erhält der Geschäftskunde die volle Gutschrift. IRPJ, CSLL und CPP bleiben im Simples. {S}"),
     "fr": ("Une entreprise du Simples peut-elle choisir de payer l’IBS au régime normal ?", f"Oui. Elle peut **garder l’IBS et la CBS dans le DAS** ou **les payer à part, au régime normal**. {S}\n\nAu régime normal, le client entreprise reçoit le crédit intégral. L’IRPJ, la CSLL et la CPP restent dans le Simples. {S}")},
    {"pt-BR": ("Quem está no CadÚnico recebe de volta o imposto da conta de luz?", f"Sim, se a renda mensal da família for de até meio salário mínimo por pessoa. {C}\n\nNa energia elétrica voltam pelo menos **100% da CBS e 20% do IBS**. {C}"),
     "en": ("Do CadÚnico families get back the tax on the electricity bill?", f"Yes, if the family's monthly income is up to half the minimum wage per person. {C}\n\nOn electricity, at least **100% of the CBS and 20% of the IBS** come back. {C}"),
     "es": ("¿Las familias del CadÚnico recuperan el impuesto de la cuenta de luz?", f"Sí, si el ingreso mensual de la familia es de hasta medio salario mínimo por persona. {C}\n\nEn la energía eléctrica vuelve al menos el **100% de la CBS y el 20% del IBS**. {C}"),
     "de": ("Bekommen Familien im CadÚnico die Steuer auf die Stromrechnung zurück?", f"Ja, wenn das Monatseinkommen der Familie höchstens den halben Mindestlohn pro Person beträgt. {C}\n\nBeim Strom kommen mindestens **100 % der CBS und 20 % der IBS** zurück. {C}"),
     "fr": ("Les familles du CadÚnico récupèrent-elles l’impôt de la facture d’électricité ?", f"Oui, si le revenu mensuel de la famille ne dépasse pas un demi-salaire minimum par personne. {C}\n\nPour l’électricité, au moins **100 % de la CBS et 20 % de l’IBS** sont rendus. {C}")},
    {"pt-BR": ("O estado pode devolver mais IBS do que o mínimo do cashback?", f"Sim. Estados e municípios podem **ampliar o percentual do IBS por lei própria**. {C}\n\nO mínimo nacional é de 20% do IBS. {C}"),
     "en": ("Can a state give back more IBS than the cashback minimum?", f"Yes. States and municipalities can **raise the IBS percentage through their own law**. {C}\n\nThe national minimum is 20% of the IBS. {C}"),
     "es": ("¿Un estado puede devolver más IBS que el mínimo del cashback?", f"Sí. Los estados y los municipios pueden **ampliar el porcentaje del IBS por ley propia**. {C}\n\nEl mínimo nacional es el 20% del IBS. {C}"),
     "de": ("Kann ein Bundesstaat beim Cashback mehr IBS erstatten als das Minimum?", f"Ja. Bundesstaaten und Gemeinden können **den Anteil der IBS durch ein eigenes Gesetz erhöhen**. {C}\n\nDas landesweite Minimum liegt bei 20 % der IBS. {C}"),
     "fr": ("Un État peut-il rendre plus d’IBS que le minimum du cashback ?", f"Oui. Les États et les municipalités peuvent **augmenter le pourcentage de l’IBS par leur propre loi**. {C}\n\nLe minimum national est de 20 % de l’IBS. {C}")},
    {"pt-BR": ("O split payment vale para o Pix?", f"Sim. No split payment, bancos, cartões, instituições de pagamento e **Pix** separam o IBS e a CBS na hora da liquidação. {P}\n\nO imposto vai direto para a União (CBS) e para o Comitê Gestor (IBS), e o vendedor recebe o valor líquido. A implantação é gradual a partir de 2027. {P}"),
     "en": ("Does split payment apply to Pix?", f"Yes. Under split payment, banks, cards, payment institutions and **Pix** set aside the IBS and the CBS at settlement. {P}\n\nThe tax goes straight to the federal government (CBS) and to the Management Committee (IBS), and the seller receives the net amount. It is phased in from 2027. {P}"),
     "es": ("¿El split payment se aplica al Pix?", f"Sí. En el split payment, los bancos, las tarjetas, las instituciones de pago y el **Pix** separan el IBS y la CBS en el momento de la liquidación. {P}\n\nEl impuesto va directo a la Unión (CBS) y al Comité Gestor (IBS), y el vendedor recibe el valor neto. Se implanta de forma gradual a partir de 2027. {P}"),
     "de": ("Gilt Split Payment auch für Pix?", f"Ja. Beim Split Payment trennen Banken, Karten, Zahlungsinstitute und **Pix** IBS und CBS bei der Abwicklung ab. {P}\n\nDie Steuer geht direkt an den Bund (CBS) und an das Verwaltungskomitee (IBS), der Verkäufer erhält den Nettobetrag. Die Einführung erfolgt schrittweise ab 2027. {P}"),
     "fr": ("Le split payment s’applique-t-il au Pix ?", f"Oui. Avec le split payment, les banques, les cartes, les établissements de paiement et le **Pix** séparent l’IBS et la CBS au moment du règlement. {P}\n\nL’impôt va directement à l’Union (CBS) et au Comité de gestion (IBS), et le vendeur reçoit le montant net. La mise en place est progressive à partir de 2027. {P}")},
    {"pt-BR": ("O imposto novo vai para o lugar onde a pessoa consome?", f"Sim. IBS e CBS são cobrados **no destino**, isto é, onde ocorre o consumo. {D}"),
     "en": ("Does the new tax go to the place where people consume?", f"Yes. IBS and CBS are charged **at the destination**, that is, where consumption takes place. {D}"),
     "es": ("¿El nuevo impuesto va al lugar donde se consume?", f"Sí. El IBS y la CBS se cobran **en el destino**, es decir, donde ocurre el consumo. {D}"),
     "de": ("Geht die neue Steuer an den Ort des Verbrauchs?", f"Ja. IBS und CBS werden **am Bestimmungsort** erhoben, also dort, wo der Verbrauch stattfindet. {D}"),
     "fr": ("Le nouvel impôt va-t-il au lieu de consommation ?", f"Oui. L’IBS et la CBS sont perçus **à destination**, c’est-à-dire là où la consommation a lieu. {D}")},
    {"pt-BR": ("A empresa pode descontar o imposto que pagou nas compras?", f"Sim. IBS e CBS são **não cumulativos**: a empresa aproveita crédito sobre as compras tributadas. {D}\n\nFicam fora os bens e serviços de uso e consumo pessoal. {D}"),
     "en": ("Can a company deduct the tax it paid on purchases?", f"Yes. IBS and CBS are **non-cumulative**: the company gets credit for its taxed purchases. {D}\n\nGoods and services for personal use are left out. {D}"),
     "es": ("¿La empresa puede descontar el impuesto que pagó en sus compras?", f"Sí. El IBS y la CBS son **no acumulativos**: la empresa aprovecha el crédito de sus compras gravadas. {D}\n\nQuedan fuera los bienes y servicios de uso y consumo personal. {D}"),
     "de": ("Kann ein Unternehmen die beim Einkauf gezahlte Steuer abziehen?", f"Ja. IBS und CBS sind **nicht kumulativ**: Das Unternehmen erhält eine Gutschrift für versteuerte Einkäufe. {D}\n\nAusgenommen sind Waren und Leistungen für den persönlichen Gebrauch. {D}"),
     "fr": ("L’entreprise peut-elle déduire l’impôt payé sur ses achats ?", f"Oui. L’IBS et la CBS sont **non cumulatifs** : l’entreprise obtient un crédit sur ses achats taxés. {D}\n\nLes biens et services d’usage personnel en sont exclus. {D}")},
    {"pt-BR": ("Dá para usar o crédito de ICMS depois que o imposto acabar?", f"Sim. O saldo homologado de ICMS que existir em 31/12/2032 é **compensado com o IBS em até 240 parcelas mensais**, corrigidas pelo IPCA. {K}\n\nEle também pode ser transferido a terceiros ou ressarcido, segundo o cronograma do CG-IBS. {K}"),
     "en": ("Can ICMS credit still be used after the tax ends?", f"Yes. The approved ICMS balance existing on December 31, 2032 is **offset against the IBS in up to 240 monthly installments**, adjusted by the IPCA. {K}\n\nIt can also be transferred to third parties or refunded, following the CG-IBS schedule. {K}"),
     "es": ("¿Se puede usar el crédito de ICMS después de que termine el impuesto?", f"Sí. El saldo homologado de ICMS que exista el 31/12/2032 se **compensa con el IBS en hasta 240 cuotas mensuales**, corregidas por el IPCA. {K}\n\nTambién puede transferirse a terceros o reembolsarse, según el cronograma del CG-IBS. {K}"),
     "de": ("Kann man ICMS-Guthaben nach dem Ende der Steuer noch nutzen?", f"Ja. Das anerkannte ICMS-Guthaben vom 31. Dezember 2032 wird **in bis zu 240 Monatsraten mit der IBS verrechnet** und mit dem IPCA angepasst. {K}\n\nEs kann auch an Dritte übertragen oder nach dem Zeitplan des CG-IBS erstattet werden. {K}"),
     "fr": ("Peut-on encore utiliser le crédit d’ICMS après la fin de l’impôt ?", f"Oui. Le solde homologué d’ICMS existant le 31 décembre 2032 est **compensé avec l’IBS en 240 mensualités au plus**, corrigées par l’IPCA. {K}\n\nIl peut aussi être cédé à des tiers ou remboursé, selon le calendrier du CG-IBS. {K}")},
    {"pt-BR": ("Faculdade e escola têm redução de alíquota?", f"Sim. Os serviços de educação do Anexo II têm **redução de 60%** nas alíquotas de IBS e CBS. {R}"),
     "en": ("Do colleges and schools get a reduced rate?", f"Yes. The education services in Annex II get a **60% reduction** in the IBS and CBS rates. {R}"),
     "es": ("¿Las universidades y escuelas tienen una alícuota reducida?", f"Sí. Los servicios de educación del Anexo II tienen una **reducción del 60%** en las alícuotas del IBS y de la CBS. {R}"),
     "de": ("Gilt für Hochschulen und Schulen ein ermäßigter Satz?", f"Ja. Für die Bildungsleistungen in Anhang II sinken die Sätze von IBS und CBS um **60 %**. {R}"),
     "fr": ("Les universités et les écoles ont-elles un taux réduit ?", f"Oui. Les services d’éducation de l’annexe II ont une **réduction de 60 %** des taux de l’IBS et de la CBS. {R}")},
    {"pt-BR": ("O IBS começa a aparecer já em 2026?", f"Sim. 2026 é o ano-teste, com **0,1% de IBS** e 0,9% de CBS. {T}\n\nEsses valores são compensados com PIS/Cofins, ou dispensados para quem cumpre as obrigações dos documentos fiscais eletrônicos. {T}"),
     "en": ("Does the IBS already show up in 2026?", f"Yes. 2026 is the test year, with **0.1% of IBS** and 0.9% of CBS. {T}\n\nThese amounts are offset against PIS/Cofins, or waived for those who meet the electronic tax document obligations. {T}"),
     "es": ("¿El IBS ya aparece en 2026?", f"Sí. 2026 es el año de prueba, con **0,1% de IBS** y 0,9% de CBS. {T}\n\nEsos valores se compensan con PIS/Cofins, o se dispensan a quien cumple las obligaciones de los documentos fiscales electrónicos. {T}"),
     "de": ("Taucht die IBS schon 2026 auf?", f"Ja. 2026 ist das Testjahr, mit **0,1 % IBS** und 0,9 % CBS. {T}\n\nDiese Beträge werden mit PIS/Cofins verrechnet oder entfallen für alle, die die Pflichten bei den elektronischen Steuerbelegen erfüllen. {T}"),
     "fr": ("L’IBS apparaît-il déjà en 2026 ?", f"Oui. 2026 est l’année d’essai, avec **0,1 % d’IBS** et 0,9 % de CBS. {T}\n\nCes montants sont compensés avec PIS/Cofins, ou dispensés pour ceux qui respectent les obligations des documents fiscaux électroniques. {T}")},
]

FICA = {2029: 90, 2030: 80, 2031: 70, 2032: 60}  # % de ICMS e ISS ainda cobrado (EC 132/2023, ADCT, art. 128; LC 214/2025, arts. 501 e 508)
# idioma -> duas perguntas ({i} imposto, {a} ano), "sim" com a parte cobrada, "sim" por inteiro e "não"
EXISTE = {
    "pt-BR": (["O {i} continua existindo em {a}?", "Ainda se paga {i} em {a}?"],
              "Sim. Em {a}, o {i} ainda é cobrado, a **{v}%** da alíquota que valia em 31/12/2028. {T}\n\nEle só acaba em 1º de janeiro de 2033. {T}",
              "Sim. Em {a}, o {i} ainda é cobrado **por inteiro**. {T}\n\nEle começa a cair em 2029 e acaba em 1º de janeiro de 2033. {T}",
              "Não. O {i} **acaba em 1º de janeiro de 2033**, quando o IBS passa a valer por inteiro no lugar dele. {T}"),
    "en": (["Does the {i} still exist in {a}?", "Do people still pay {i} in {a}?"],
           "Yes. In {a}, the {i} is still charged, at **{v}%** of the rate in force on December 31, 2028. {T}\n\nIt only ends on January 1, 2033. {T}",
           "Yes. In {a}, the {i} is still charged **in full**. {T}\n\nIt starts to fall in 2029 and ends on January 1, 2033. {T}",
           "No. The {i} **ends on January 1, 2033**, when the IBS takes full effect in its place. {T}"),
    "es": (["¿El {i} sigue existiendo en {a}?", "¿Aún se paga el {i} en {a}?"],
           "Sí. En {a}, el {i} todavía se cobra, al **{v}%** de la alícuota vigente el 31/12/2028. {T}\n\nSolo termina el 1 de enero de 2033. {T}",
           "Sí. En {a}, el {i} todavía se cobra **por entero**. {T}\n\nEmpieza a bajar en 2029 y termina el 1 de enero de 2033. {T}",
           "No. El {i} **termina el 1 de enero de 2033**, cuando el IBS pasa a aplicarse por entero en su lugar. {T}"),
    "de": (["Zahlt man {a} noch {i}?", "Besteht die {i} im Jahr {a} weiter?"],
           "Ja. Im Jahr {a} wird die {i} noch erhoben, und zwar zu **{v} %** des Satzes, der am 31. Dezember 2028 galt. {T}\n\nSie endet erst am 1. Januar 2033. {T}",
           "Ja. Im Jahr {a} wird die {i} noch **in voller Höhe** erhoben. {T}\n\nAb 2029 sinkt sie, und am 1. Januar 2033 endet sie. {T}",
           "Nein. Die {i} **endet am 1. Januar 2033**; an ihre Stelle tritt die IBS in voller Höhe. {T}"),
    "fr": (["Paie-t-on toujours l’{i} en {a} ?", "L’{i} continue-t-il d’exister en {a} ?"],
           "Oui. En {a}, l’{i} est encore perçu, à **{v} %** du taux en vigueur le 31 décembre 2028. {T}\n\nIl ne prend fin que le 1er janvier 2033. {T}",
           "Oui. En {a}, l’{i} est encore perçu **en totalité**. {T}\n\nIl commence à baisser en 2029 et prend fin le 1er janvier 2033. {T}",
           "Non. L’{i} **prend fin le 1er janvier 2033**, quand l’IBS s’applique entièrement à sa place. {T}"),
}
ANOS_EXISTE = (2027, 2029, 2030, 2031, 2032, 2033, 2034)
# (idioma, imposto, ano) que o teste cego, o gate ou a prova de sentido já perguntam: aqui entra o outro imposto
RESERVADOS = {("pt-BR", "ICMS", 2030), ("en", "ISS", 2032), ("es", "ICMS", 2033), ("de", "ISS", 2030), ("fr", "ICMS", 2032),
              ("en", "ISS", 2031), ("es", "ISS", 2031), ("de", "ISS", 2031), ("fr", "ISS", 2031)}

FEDERAIS = {  # PIS e Cofins: 2026 sim, de 2027 em diante não
    "pt-BR": [("O PIS ainda é cobrado em 2026?", 1), ("A Cofins continua existindo em 2027?", 0)],
    "en": [("Is Cofins still charged in 2026?", 1), ("Does PIS still exist in 2028?", 0)],
    "es": [("¿El PIS todavía se cobra en 2026?", 1), ("¿La Cofins sigue existiendo en 2028?", 0)],
    "de": [("Wird Cofins im Jahr 2026 noch erhoben?", 1), ("Gibt es PIS im Jahr 2027 noch?", 0)],
    "fr": [("La Cofins est-elle encore perçue en 2026 ?", 1), ("Le PIS existe-t-il encore en 2027 ?", 0)],
}
RESPOSTA_FEDERAIS = {  # (não, sim)
    "pt-BR": (f"Não. PIS e Cofins **acabam em 2027**, quando a CBS entra em vigor. {T}",
              f"Sim. Em 2026, PIS e Cofins ainda são cobrados. Eles **acabam em 2027**, quando a CBS entra em vigor. {T}"),
    "en": (f"No. PIS and Cofins **end in 2027**, when the CBS takes effect. {T}",
           f"Yes. In 2026, PIS and Cofins are still charged. They **end in 2027**, when the CBS takes effect. {T}"),
    "es": (f"No. El PIS y la Cofins **terminan en 2027**, cuando entra en vigor la CBS. {T}",
           f"Sí. En 2026 todavía se cobran el PIS y la Cofins. **Terminan en 2027**, cuando entra en vigor la CBS. {T}"),
    "de": (f"Nein. PIS und Cofins **enden 2027**, wenn die CBS in Kraft tritt. {T}",
           f"Ja. Im Jahr 2026 werden PIS und Cofins noch erhoben. Sie **enden 2027**, wenn die CBS in Kraft tritt. {T}"),
    "fr": (f"Non. Le PIS et la Cofins **prennent fin en 2027**, quand la CBS entre en vigueur. {T}",
           f"Oui. En 2026, le PIS et la Cofins sont encore perçus. Ils **prennent fin en 2027**, quand la CBS entre en vigueur. {T}"),
}


def exemplos() -> list:
    """[{idioma, q, alvo}] em ordem fixa."""
    saida = [{"idioma": idi, "q": q, "alvo": alvo} for tema in FATOS for idi, (qs, alvo) in tema.items() for q in qs]
    saida += [{"idioma": idi, "q": q, "alvo": alvo} for tema in SIM for idi, (q, alvo) in tema.items()]
    for k, (idi, (perguntas, parte, cheio, nao)) in enumerate(EXISTE.items()):
        for n, ano in enumerate(ANOS_EXISTE):
            imposto = ("ICMS", "ISS")[(k + n) % 2]
            if (idi, imposto, ano) in RESERVADOS:
                imposto = "ISS" if imposto == "ICMS" else "ICMS"
            modelo = nao if ano >= 2033 else parte if ano in FICA else cheio
            alvo = modelo.format(i=imposto, a=ano, v=FICA.get(ano), T=T)
            saida.append({"idioma": idi, "q": perguntas[(n // 2) % 2].format(i=imposto, a=ano), "alvo": alvo})
        saida += [{"idioma": idi, "q": q, "alvo": RESPOSTA_FEDERAIS[idi][sim]} for q, sim in FEDERAIS[idi]]
    return saida
