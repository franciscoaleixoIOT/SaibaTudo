# -*- coding: utf-8 -*-
"""Regras oficiais estruturadas da Reforma Tributária do Consumo (EC 132/2023, LC 214/2025 e LC 227/2026)
e textos de referência oficiais ancorados nos dispositivos legais (domínio público — Lei 9.610/98 art. 8º, IV)."""


def montar_regras(hoje: str) -> dict:
    return {
        "versao": 1,
        "atualizadoEm": hoje,
        "marcosLegais": [
            {
                "id": "ec-132-2023",
                "titulo": "Emenda Constitucional nº 132/2023",
                "data": "2023-12-20",
                "resumo": "Altera o Sistema Tributário Nacional, cria o IVA Dual (IBS e CBS), o Imposto Seletivo (IS) e estabelece a transição de 2026 a 2033.",
                "url": "https://www.planalto.gov.br/ccivil_03/constituicao/emendas/emc/emc132.htm",
            },
            {
                "id": "lc-214-2025",
                "titulo": "Lei Complementar nº 214/2025",
                "data": "2025-01-16",
                "resumo": "Institui o IBS, a CBS e o Imposto Seletivo; regulamenta não cumulatividade plena, Cesta Básica Nacional (alíquota zero), reduções de 30%/60%/100%, Cashback, Split Payment e regimes específicos.",
                "url": "https://www.planalto.gov.br/ccivil_03/leis/lcp/Lcp214.htm",
            },
            {
                "id": "lc-227-2026",
                "titulo": "Lei Complementar nº 227/2026 (ex-PLP 108/2024)",
                "data": "2026-01-13",
                "resumo": "Institui o Comitê Gestor do IBS (CG-IBS), regulamenta o processo administrativo tributário do IBS, a distribuição de receitas e normas gerais do ITCMD progressivo.",
                "url": "https://www.planalto.gov.br/ccivil_03/leis/lcp/Lcp227.htm",
            },
            {
                "id": "portaria-cotec-342-2026",
                "titulo": "Portaria COTEC/RFB nº 342/2026",
                "data": "2026-11-12",
                "resumo": "Disponibiliza em código aberto (licença MIT no GitHub) a Calculadora Oficial de Tributos (Regime Regular e Simples Nacional) e o gerador de DANFSe.",
                "url": "https://github.com/ReceitaFederal/calculadora-rtc-regime-regular",
            },
        ],
        "cronogramaTransicao": [
            {
                "ano": 2026,
                "fase": "ANO_TESTE",
                "cbsTestePct": 0.9,
                "ibsTestePct": 0.1,
                "fatorIcmsIssPct": 100,
                "fatorIbsPct": 0,
                "pisCofinsExtinto": False,
                "impostoSeletivoAtivo": False,
                "resumo": "Ano-teste: alíquota de 0,9% de CBS e 0,1% de IBS (compensáveis com PIS/Cofins ou dispensadas de recolhimento mediante cumprimento das obrigações acessórias nos DF-e, conforme LC 214/2025 art. 348).",
            },
            {
                "ano": 2027,
                "fase": "ENTRADA_CBS_IS",
                "cbsTestePct": None,
                "ibsTestePct": 0.1,
                "fatorIcmsIssPct": 100,
                "fatorIbsPct": 0,
                "pisCofinsExtinto": True,
                "impostoSeletivoAtivo": True,
                "resumo": "Extinção de PIS e Cofins; entrada integral da CBS; início da cobrança do Imposto Seletivo (IS); redução a zero das alíquotas de IPI (exceto produtos concorrentes com a Zona Franca de Manaus); IBS em 0,05% estadual + 0,05% municipal.",
            },
            {
                "ano": 2028,
                "fase": "CONSOLIDACAO_CBS",
                "cbsTestePct": None,
                "ibsTestePct": 0.1,
                "fatorIcmsIssPct": 100,
                "fatorIbsPct": 0,
                "pisCofinsExtinto": True,
                "impostoSeletivoAtivo": True,
                "resumo": "Manutenção da CBS integral, Imposto Seletivo e alíquota-teste do IBS (0,05% estadual + 0,05% municipal) para calibragem federativa.",
            },
            {
                "ano": 2029,
                "fase": "TRANSICAO_IBS_10",
                "fatorIcmsIssPct": 90,
                "fatorIbsPct": 10,
                "pisCofinsExtinto": True,
                "impostoSeletivoAtivo": True,
                "resumo": "Início da migração gradual de ICMS e ISS para o IBS: ICMS/ISS caem para 90% e IBS sobe para 10% da alíquota cheia.",
            },
            {
                "ano": 2030,
                "fase": "TRANSICAO_IBS_20",
                "fatorIcmsIssPct": 80,
                "fatorIbsPct": 20,
                "pisCofinsExtinto": True,
                "impostoSeletivoAtivo": True,
                "resumo": "ICMS/ISS em 80% e IBS em 20% da alíquota cheia.",
            },
            {
                "ano": 2031,
                "fase": "TRANSICAO_IBS_30",
                "fatorIcmsIssPct": 70,
                "fatorIbsPct": 30,
                "pisCofinsExtinto": True,
                "impostoSeletivoAtivo": True,
                "resumo": "ICMS/ISS em 70% e IBS em 30% da alíquota cheia.",
            },
            {
                "ano": 2032,
                "fase": "TRANSICAO_IBS_40",
                "fatorIcmsIssPct": 60,
                "fatorIbsPct": 40,
                "pisCofinsExtinto": True,
                "impostoSeletivoAtivo": True,
                "resumo": "Último ano de convivência: ICMS/ISS em 60% e IBS em 40% da alíquota cheia.",
            },
            {
                "ano": 2033,
                "fase": "VIGENCIA_PLENA",
                "fatorIcmsIssPct": 0,
                "fatorIbsPct": 100,
                "pisCofinsExtinto": True,
                "impostoSeletivoAtivo": True,
                "resumo": "Vigência plena do novo sistema: extinção definitiva de ICMS e ISS; IBS e CBS em 100%.",
            },
        ],
        "aliquotaReferenciaEstimada": {
            "nota": "As alíquotas definitivas serão fixadas por resolução do Senado Federal (EC 132/2023 e LC 214/2025, trava de 26,5%). Para simulações didáticas do ano pleno, o simulador usa a referência técnica padrão (CBS 8,8% + IBS 17,7% = 26,5%) e permite ao usuário ajustar livremente.",
            "cbsPadraoPct": 8.8,
            "ibsPadraoPct": 17.7,
            "totalTravaPct": 26.5,
        },
        "cashback": {
            "baseLegal": "LC 214/2025, arts. 112 a 123",
            "elegibilidade": "Famílias inscritas no CadÚnico com renda familiar mensal per capita de até meio salário mínimo.",
            "percentuais": [
                {"categoria": "Energia elétrica, água, esgoto, gás encanado, botijão de gás (GLP 13 kg) e telecomunicações", "cbsPct": 100, "ibsPct": 20},
                {"categoria": "Demais bens e serviços (exceto produtos sujeitos ao Imposto Seletivo)", "cbsPct": 20, "ibsPct": 20},
            ],
        },
        "notasTecnicasDfe": [
            {"codigo": "NT 2025.002", "documento": "NF-e / NFC-e", "tema": "Novos grupos XML de IBS, CBS e IS, CST, cClassTrib e regras de validação para a Reforma Tributária.", "url": "https://www.nfe.fazenda.gov.br/portal/"},
            {"codigo": "NT 2026.010", "documento": "DANFE", "tema": "Adaptação do leiaute visual do DANFE para exibição de IBS e CBS.", "url": "https://www.nfe.fazenda.gov.br/portal/"},
            {"codigo": "NT 2026.011", "documento": "NF-e / NFC-e (Eventos)", "tema": "Novos eventos eletrônicos para controle de créditos, pagamentos antecipados e operações específicas do IBS/CBS.", "url": "https://www.nfe.fazenda.gov.br/portal/"},
            {"codigo": "NFS-e Nacional (DPS)", "documento": "NFS-e", "tema": "Adaptação da Declaração de Prestação de Serviços (DPS) e APIs nacionais para IBS e CBS.", "url": "https://www.gov.br/nfse/"},
        ],
    }


def montar_textos_oficiais(hoje: str) -> list:
    """Textos didáticos estruturados ancorados exclusivamente em EC 132/2023, LC 214/2025 e LC 227/2026."""
    base_url_214 = "https://www.planalto.gov.br/ccivil_03/leis/lcp/Lcp214.htm"
    base_url_227 = "https://www.planalto.gov.br/ccivil_03/leis/lcp/Lcp227.htm"
    base_url_132 = "https://www.planalto.gov.br/ccivil_03/constituicao/emendas/emc/emc132.htm"
    itens = [
        (
            "ibs-cbs-iva-dual",
            "IBS e CBS (IVA Dual Brasileiro)",
            ["ibs", "cbs", "iva dual", "imposto sobre bens e servicos", "contribuicao sobre bens e servicos", "nao cumulatividade"],
            "A Reforma Tributária do Consumo (EC 132/2023 e LC 214/2025) substitui cinco tributos (PIS, Cofins, ICMS, ISS e parcialmente o IPI) pelo IVA Dual composto pela CBS (Contribuição sobre Bens e Serviços, de competência federal, gerida pela Receita Federal) e pelo IBS (Imposto sobre Bens e Serviços, de competência compartilhada entre Estados, Distrito Federal e Municípios, gerido pelo Comitê Gestor do IBS — CG-IBS). Ambos seguem a mesma base ampla, cobrança no destino (onde ocorre o consumo), cálculo 'por fora' e não cumulatividade plena (o contribuinte aproveita crédito financeiro amplo sobre aquisições tributadas, exceto bens e serviços de uso e consumo pessoal).",
            base_url_214,
            "EC 132/2023; LC 214/2025",
        ),
        (
            "imposto-seletivo",
            "Imposto Seletivo (IS)",
            ["imposto seletivo", "is", "imposto do pecado", "bebidas", "cigarro", "veiculos", "extracao"],
            "O Imposto Seletivo (IS), instituído pela EC 132/2023 e regulamentado pela LC 214/2025 (arts. 409 a 438), é um tributo federal de caráter extrafiscal destinado a desestimular o consumo de bens e serviços prejudiciais à saúde ou ao meio ambiente. Incide uma única vez (monofásico) sobre produção, extração, comercialização ou importação de categorias previstas em lei — como veículos, embarcações e aeronaves, produtos fumígenos, bebidas alcoólicas, bebidas açucaradas, bens minerais extraídos e concursos de prognósticos/fantasy sport. Não incide sobre exportações nem sobre energia elétrica e telecomunicações. Entra em vigor em 2027.",
            base_url_214,
            "LC 214/2025, arts. 409–438",
        ),
        (
            "cesta-basica-aliquota-zero",
            "Cesta Básica Nacional de Alimentos (Alíquota Zero)",
            ["cesta basica", "aliquota zero", "anexo i", "alimentos", "arroz", "feijao", "carnes"],
            "A LC 214/2025 (art. 125 e Anexo I) estabelece redução de 100% (alíquota zero) de IBS e CBS para os itens da Cesta Básica Nacional de Alimentos, listados por NCM no Anexo I — incluindo arroz, feijão, carnes bovina, suína, ovina, caprina e de aves, peixes, leite fluido e em pó, manteiga, margarina, café, açúcar, farinhas, pão francês, óleo de soja, sal, frutas, hortaliças, ovos e queijos específicos. Além disso, o Anexo VII prevê redução de 60% para alimentos destinados ao consumo humano fora da Cesta Básica.",
            base_url_214,
            "LC 214/2025, art. 125 e Anexo I",
        ),
        (
            "reducoes-60-30-regimes",
            "Reduções de Alíquota (60% e 30%) e Regimes Diferenciados",
            ["reducao 60", "reducao 30", "saude", "educacao", "profissoes regulamentadas", "medicamentos", "transporte"],
            "A LC 214/2025 prevê regimes diferenciados com redução de 60% nas alíquotas de IBS e CBS para serviços de educação (Anexo II), serviços de saúde (Anexo III), dispositivos médicos e de acessibilidade (Anexos IV e V), medicamentos (Anexo XIV), alimentos do Anexo VII, produtos de higiene pessoal e limpeza específicos, produções artísticas/culturais/jornalísticas e insumos agropecuários (Anexo IX). Profissões intelectuais de natureza científica, literária ou artística submetidas a fiscalização por conselho profissional (como advogados, médicos, engenheiros, contadores, arquitetos e economistas) têm redução de 30% (art. 127). Há ainda regimes específicos para combustíveis (monofásico), serviços financeiros, planos de saúde, imóveis, hotelaria, bares/restaurantes, transporte coletivo e cooperativas.",
            base_url_214,
            "LC 214/2025, arts. 126–148 e Anexos",
        ),
        (
            "cashback-devolucao",
            "Cashback Tributário (Devolução Personalizada)",
            ["cashback", "devolucao", "cadunico", "baixa renda", "energia eletrica", "gas de cozinha"],
            "O Cashback da Reforma Tributária (LC 214/2025, arts. 112 a 123) devolve parte do IBS e da CBS pagos no consumo por famílias inscritas no CadÚnico com renda familiar mensal per capita de até meio salário mínimo. Os percentuais mínimos obrigatórios são: 100% da CBS e 20% do IBS sobre energia elétrica, água, esgoto, gás encanado, botijão de gás (GLP de 13 kg) e telecomunicações; e 20% da CBS e 20% do IBS sobre os demais bens e serviços (excluídos produtos sujeitos ao Imposto Seletivo). Estados e Municípios podem ampliar o percentual do IBS por lei própria.",
            base_url_214,
            "LC 214/2025, arts. 112–123",
        ),
        (
            "split-payment",
            "Split Payment (Recolhimento na Liquidação Financeira)",
            ["split payment", "pagamento dividido", "pix", "cartao", "liquidacao financeira", "credito"],
            "O Split Payment (LC 214/2025, arts. 31 a 35) é o mecanismo pelo qual os prestadores de serviços de pagamento (bancos, bandeiras de cartão, instituições de pagamento e Pix) segregam automaticamente os valores de IBS e CBS no momento da liquidação financeira da transação, direcionando o tributo diretamente aos cofres da União (CBS) e do CG-IBS (IBS) e o valor líquido ao fornecedor. Na modalidade inteligente, o sistema consulta a apuração assistida para descontar créditos já existentes do vendedor, evitando retenção excessiva de caixa. Sua implantação é gradual a partir de 2027, condicionada à regulamentação técnica e testes com o sistema financeiro.",
            base_url_214,
            "LC 214/2025, arts. 31–35",
        ),
        (
            "simples-nacional-mei",
            "Simples Nacional e MEI na Reforma Tributária",
            ["simples nacional", "mei", "microempresa", "epp", "regime hibrido", "credito simples"],
            "O Simples Nacional e o MEI continuam existindo na Reforma Tributária (EC 132/2023 e LC 214/2025). Empresas optantes pelo Simples Nacional podem escolher entre: (1) permanecer recolhendo IBS e CBS dentro da guia única (DAS), hipótese em que transferem ao cliente adquirente crédito correspondente apenas ao montante efetivamente pago no DAS; ou (2) optar pelo regime regular ('por fora') especificamente para IBS e CBS, recolhendo esses dois tributos separadamente e permitindo a transferência integral de créditos aos clientes B2B (mantendo IRPJ, CSLL, CPP etc. no Simples). O MEI mantém o recolhimento mensal fixo simplificado.",
            base_url_214,
            "LC 214/2025, art. 41 e LC 123/2006",
        ),
        (
            "comite-gestor-ibs-itcmd",
            "Comitê Gestor do IBS (CG-IBS) e ITCMD — LC 227/2026",
            ["cg-ibs", "cgibs", "comite gestor", "lc 227", "plp 108", "itcmd", "contencioso", "heranca", "doacao"],
            "A Lei Complementar nº 227/2026 (resultante do PLP 108/2024) instituiu oficialmente o Comitê Gestor do IBS (CG-IBS) como entidade pública sob regime especial, com independência técnica, administrativa, orçamentária e financeira, composta de forma paritária por representantes dos Estados/DF e dos Municípios. Compete ao CG-IBS arrecadar, distribuir a receita do IBS, editar o regulamento único (em conjunto com a Receita Federal para a CBS) e conduzir o processo administrativo tributário nacional do IBS. A LC 227/2026 também estabeleceu normas gerais nacionais para o ITCMD (Imposto sobre Transmissão Causa Mortis e Doação), tornando obrigatória a progressividade das alíquotas conforme o valor do quinhão ou doação e disciplinando transmissões com bens ou herdeiros no exterior.",
            base_url_227,
            "LC 227/2026",
        ),
        (
            "transicao-2026-2033",
            "Cronograma de Transição da Reforma Tributária (2026 a 2033)",
            ["transicao", "cronograma", "2026", "2027", "2029", "2033", "quando comeca", "aliquota teste"],
            "A transição para o novo modelo ocorre entre 2026 e 2033 (EC 132/2023 e LC 214/2025): em 2026 vigora o ano-teste com 0,9% de CBS e 0,1% de IBS (compensáveis com PIS/Cofins ou dispensados de recolhimento para quem cumprir as obrigações acessórias nos documentos fiscais eletrônicos). Em 2027, PIS e Cofins são extintos, entram em vigor a CBS integral e o Imposto Seletivo (IS), e o IPI tem alíquota zerada fora da Zona Franca de Manaus. Entre 2029 e 2032, ICMS e ISS são reduzidos progressivamente (90%, 80%, 70% e 60%) enquanto o IBS sobe na mesma proporção (10%, 20%, 30% e 40%). Em 1º de janeiro de 2033, ICMS e ISS são extintos definitivamente e o IVA Dual passa a vigorar integralmente.",
            base_url_132,
            "EC 132/2023; LC 214/2025",
        ),
        (
            "dfe-cst-cclasstrib-notas-tecnicas",
            "Notas Fiscais (NF-e, NFC-e, NFS-e), CST e cClassTrib",
            ["nfe", "nf-e", "nfce", "nfse", "nota fiscal", "nota tecnica", "cst", "cclasstrib", "danfe", "nt 2025.002", "nt 2026.010", "nt 2026.011"],
            "Para operacionalizar o IBS, a CBS e o IS nos Documentos Fiscais Eletrônicos (NF-e, NFC-e, NFS-e, CT-e, BP-e), os portais oficiais publicaram Notas Técnicas (como a NT 2025.002 para novos grupos XML de IBS/CBS/IS, NT 2026.010 para adequação do DANFE e NT 2026.011 para eventos eletrônicos) e adotaram dois códigos centrais mantidos pela Receita Federal: o CST (Código de Situação Tributária, de 3 dígitos, indicando tributação regular, alíquota zero, redução, diferimento, imunidade etc.) e o cClassTrib (Código de Classificação Tributária, de 6 dígitos, que liga cada operação ao dispositivo específico da LC 214/2025 e define alíquota efetiva e direito a crédito).",
            "https://github.com/ReceitaFederal/calculadora-rtc-regime-regular",
            "Portaria COTEC 342/2026; Portal NF-e (NTs 2025.002 / 2026.010 / 2026.011)",
        ),
    ]
    out = []
    for slug, titulo, kws, texto, url, ref in itens:
        out.append({
            "id": f"oficial-{slug}-001",
            "fonte": f"Legislação Oficial ({ref})",
            "licenca": "domínio público",
            "url": url,
            "titulo": titulo,
            "textoOriginal": texto,
            "textoPt": texto,
            "traducao": "não se aplica (original em português)",
            "idioma": "pt",
            "palavrasChave": kws,
            "referenciaLegal": ref,
            "fontes": [{"nome": f"{ref} — {titulo}", "url": url, "licenca": "domínio público", "acessadoEm": hoje}],
        })
    return out
