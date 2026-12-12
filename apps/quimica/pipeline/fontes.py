# -*- coding: utf-8 -*-
"""
Inventário das fontes efetivamente usadas pelo pacote (gera `fontes.json`, exibido em "Sobre os dados", e alimenta
`manifest.licencas`). Política: docs/FONTES_E_LICENCAS.md §5.

Campos: id, nome, mantenedor, url, licenca, uso (dados | textos | link), acessadoEm, atribuicao e a lista de permissão
(`exibir`, `dataset`, `treino`: sim | cond. | nao), que o CI deve checar (FONTES_E_LICENCAS §4.7.3). Fontes de texto trazem
`idioma` (código do projeto); há uma entrada por fonte E idioma (`wikipedia-pt`, `wikipedia-en`, ... — docs/I18N.md §4).
"""
import quimica_util as Q

NOME_WIKIPEDIA = {"pt-BR": "Wikipédia em português", "en": "Wikipedia (en)", "es": "Wikipedia (es)", "de": "Wikipedia (de)",
                  "fr": "Wikipedia (fr)"}
_WIKI_LANG = {"pt-BR": "pt", "en": "en", "es": "es", "de": "de", "fr": "fr"}


def _wikipedia(idioma):
    lang = _WIKI_LANG[idioma]
    return {"id": f"wikipedia-{lang}", "nome": NOME_WIKIPEDIA[idioma], "mantenedor": "Wikimedia Foundation",
            "url": f"https://{lang}.wikipedia.org/", "licenca": "CC BY-SA 4.0", "uso": "textos", "idioma": idioma,
            "atribuicao": "Introdução de cada artigo, com link permanente (oldid) e lista de autores no histórico do artigo; "
                          "derivados ficam sob CC BY-SA 4.0." + ("" if idioma == "pt-BR" else f" Texto no idioma do artigo ({idioma}), sem tradução."),
            "exibir": "sim", "dataset": "sim", "treino": "sim"}

FONTES = [
    {"id": "pubchem", "nome": "PubChem (NCBI/NLM)", "mantenedor": "National Library of Medicine / NCBI (EUA)",
     "url": "https://pubchem.ncbi.nlm.nih.gov/", "licenca": "domínio público (NCBI/NLM)", "uso": "dados",
     "atribuicao": "Source: National Library of Medicine (PubChem). Só campos calculados pelo próprio PubChem e identificadores: "
                   "fórmula, massa, massa exata, SMILES, InChIKey, IUPACName, XLogP, TPSA, contagens, carga. Elementos: PubChem "
                   "Periodic Table; a eletronegatividade é a escala de Pauling com os valores revisados (Allred, 1961).",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "codata", "nome": "CODATA 2022 (NIST)", "mantenedor": "NIST (EUA)",
     "url": "https://physics.nist.gov/cuu/Constants/", "licenca": "domínio público (NIST); valores de constantes são fatos físicos",
     "uso": "dados",
     "atribuicao": "Tiesinga, Mohr, Newell e Taylor (2024), The 2022 CODATA Recommended Values of the Fundamental Physical "
                   "Constants (Web Version 9.0), NIST.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "wikidata", "nome": "Wikidata", "mantenedor": "Wikimedia Foundation", "url": "https://www.wikidata.org/",
     "licenca": "CC0", "uso": "dados",
     "atribuicao": "Nomes em português, número CAS (identificador), fórmula convencional, descobridores, QID e ChEBI ID; "
                   "propriedades físicas medidas dos compostos (fusão, ebulição, densidade, solubilidade em água, pKa) e a 1ª energia de "
                   "ionização dos elementos, cada valor com a declaração do Wikidata e a referência que ela cita (fontesPorPropriedade).",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "clp-eurlex", "nome": "Regulamento (CE) n.º 1272/2008 (CLP) — EUR-Lex", "mantenedor": "União Europeia",
     "url": "https://eur-lex.europa.eu/legal-content/PT/TXT/?uri=CELEX:32008R1272",
     "licenca": "reutilização livre da legislação (EUR-Lex)", "uso": "dados",
     "atribuicao": "Frases H/EUH em português: Anexo III do Regulamento CLP (texto consolidado). Classificação harmonizada "
                   "(Anexo VI) lida via PubChem; classificações notificadas (ECHA C&L) e NITE-CMC não são usadas.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "chebi", "nome": "ChEBI", "mantenedor": "EMBL-EBI", "url": "https://www.ebi.ac.uk/chebi/",
     "licenca": "CC BY 4.0", "uso": "textos", "idioma": "en",
     "atribuicao": "Malik, A. et al. (2025). ChEBI: re-engineered for a sustainable future. Nucleic Acids Research. "
                   "Definições em inglês; quando há tradução automática conferida por regras (pipeline/traducoes/chebi.jsonl), "
                   "`textoPt` traz o português marcado `traducao: automatica` e o original fica em `textoOriginal`.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    _wikipedia("pt-BR"), _wikipedia("en"), _wikipedia("es"), _wikipedia("de"), _wikipedia("fr"),
    {"id": "wikibooks-pt", "nome": "Wikilivros (Wikibooks) em português", "mantenedor": "Wikimedia Foundation",
     "url": "https://pt.wikibooks.org/", "licenca": "CC BY-SA 4.0", "uso": "textos", "idioma": "pt-BR",
     "atribuicao": "Livros 'Introdução à Química', 'Química Orgânica', 'Química inorgânica', 'Química', 'Bioquímica' e "
                   "'Curso de termodinâmica', com link permanente (oldid); derivados ficam sob CC BY-SA 4.0.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "scielo-qn", "nome": "Química Nova (SBQ / SciELO)", "mantenedor": "Sociedade Brasileira de Química / SciELO",
     "url": "https://www.scielo.br/j/qn/", "licenca": "CC BY 4.0", "uso": "textos", "idioma": "pt-BR",
     "atribuicao": "Resumos de artigos em português (a partir do v. 40, sob licença explícita CC BY 4.0 verificada no registro), "
                   "com crédito aos autores, título, revista e link DOI oficial.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "scielo-polimeros", "nome": "Polímeros: Ciência e Tecnologia (ABPol / SciELO)", "mantenedor": "Associação Brasileira de Polímeros / SciELO",
     "url": "https://www.scielo.br/j/po/", "licenca": "CC BY 4.0", "uso": "textos", "idioma": "pt-BR",
     "atribuicao": "Resumos de artigos em português sob licença explícita CC BY 4.0 verificada no registro, "
                   "com crédito aos autores, título, revista e link DOI oficial.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "scielo-jbcs", "nome": "Journal of the Brazilian Chemical Society (SBQ / SciELO)",
     "mantenedor": "Sociedade Brasileira de Química / SciELO",
     "url": "https://www.scielo.br/j/jbchs/", "licenca": "CC BY 4.0", "uso": "textos", "idioma": "pt-BR",
     "atribuicao": "Resumos de artigos em português sob licença explícita CC BY 4.0 verificada no registro "
                   "(a revista é CC BY a partir do fascículo 26-9, 2015; a coleta usa só anos inteiros sob CC BY), "
                   "com crédito aos autores, título, revista e link DOI oficial.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "livros-usp-by", "nome": "Livros Abertos USP — Ensinando físico-química na prática (1584)",
     "mantenedor": "Universidade de São Paulo (portal de livros abertos, ABCD)",
     "url": "https://www.livrosabertos.abcd.usp.br/", "licenca": "CC BY 4.0", "uso": "textos", "idioma": "pt-BR",
     "atribuicao": "Trechos por seção com crédito, título, página e link da obra (1584: DOI 10.11606/9786587156101); "
                   "licença conferida na ficha catalográfica do PDF; o portal proíbe re-hospedar o PDF — só trechos com atribuição.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "livros-usp-sa", "nome": "Livros Abertos USP — Conservação da massa e energia em processos físicos e químicos (1010)",
     "mantenedor": "Universidade de São Paulo (portal de livros abertos, ABCD)",
     "url": "https://www.livrosabertos.abcd.usp.br/", "licenca": "CC BY-SA 4.0", "uso": "textos", "idioma": "pt-BR",
     "atribuicao": "Trechos por seção com crédito, título, página e link da obra; licença conferida na ficha catalográfica do PDF; "
                   "derivados (dataset) ficam sob CC BY-SA 4.0 em pasta separada (cc-by-sa); o PDF nunca é re-hospedado.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "educapes-203562", "nome": "eduCAPES — Prática Pedagógica em Química (UFPA, 2015)",
     "mantenedor": "CAPES / Universidade Federal do Pará",
     "url": "https://educapes.capes.gov.br/handle/capes/203562", "licenca": "CC BY 3.0 BR", "uso": "textos", "idioma": "pt-BR",
     "atribuicao": "Trechos por seção com crédito aos autores, título, página e link da obra, sob a licença ORIGINAL CC BY 3.0 BR "
                   "(versão anterior da CC BY, porte brasileiro; aprovada pelo mantenedor em 10/12/2026): o texto literal não é "
                   "relicenciado como 4.0. Licença conferida na ficha catalográfica dentro do PDF antes do uso; o PDF nunca é "
                   "re-hospedado. As demais obras do eduCAPES (CC BY-NC-SA 3.0 BR) seguem só como link.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    # ---- livros abertos internacionais (11/12/2026, FONTES_E_LICENCAS §6.2): trechos no idioma da obra, nunca traduzidos
    {"id": "livro-devoe-termodinamica", "nome": "Thermodynamics and Chemistry, 2nd ed. (Howard DeVoe, 2020)",
     "mantenedor": "Howard DeVoe (University of Maryland)",
     "url": "https://open.umn.edu/opentextbooks/textbooks/715", "licenca": "CC BY 4.0", "uso": "textos", "idioma": "en",
     "atribuicao": "Trechos de prosa por seção (sem equações), com crédito ao autor, título, página e link da obra; licença CC BY 4.0 "
                   "conferida na p. 3 do PDF antes do uso; texto em inglês, sem tradução; o PDF nunca é re-hospedado.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "bipm-si-en", "nome": "The International System of Units (SI) — SI Brochure, 9th edition (BIPM)",
     "mantenedor": "Bureau International des Poids et Mesures (BIPM)",
     "url": "https://www.bipm.org/en/publications/si-brochure", "licenca": "CC BY 4.0", "uso": "textos", "idioma": "en",
     "atribuicao": "Trechos do corpo da brochura (capítulos 1 a 5), com crédito ao BIPM, título, página e link; licença CC BY 4.0 "
                   "conferida na nota de direitos autorais do PDF; texto em inglês, sem tradução nem alteração.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "bipm-si-fr", "nome": "Le Système international d'unités (SI) — Brochure sur le SI, 9e édition (BIPM)",
     "mantenedor": "Bureau International des Poids et Mesures (BIPM)",
     "url": "https://www.bipm.org/fr/publications/si-brochure", "licenca": "CC BY 4.0", "uso": "textos", "idioma": "fr",
     "atribuicao": "Trechos do corpo da brochura em francês (capítulos 1 a 5), com crédito ao BIPM, título, página e link; licença "
                   "CC BY 4.0 conferida na nota de direitos autorais do PDF; texto em francês, sem tradução nem alteração.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "livros-tudelft", "nome": "TU Delft OPEN — Electrolysers, Fuel Cells and Batteries: Analytical Modelling (Haverkort, 2024)",
     "mantenedor": "TU Delft OPEN Publishing (Delft University of Technology)",
     "url": "https://books.open.tudelft.nl/home/catalog/book/176", "licenca": "CC BY 4.0", "uso": "textos", "idioma": "en",
     "atribuicao": "Trechos de prosa por seção (sem equações), com crédito ao autor, título, página e link da obra; licença CC BY 4.0 "
                   "conferida na página da obra e na p. 3 do PDF; conteúdo de terceiros (figuras) não entra; texto em inglês, sem tradução.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "livros-paadopt-sa", "nome": "PA-ADOPT — Chemistry Techniques and Explorations: An Introductory Chemistry Laboratory Manual (Albert, 2023)",
     "mantenedor": "PA-ADOPT (Pennsylvania Alliance for Design of Open Textbooks)",
     "url": "https://paadopt.org/bookshelf/chemistry-techniques-and-explorations-an-introductory-chemistry-laboratory-manual/",
     "licenca": "CC BY-SA 4.0", "uso": "textos", "idioma": "en",
     "atribuicao": "Trechos por seção com crédito ao autor, título, página e link da obra; licença CC BY-SA 4.0 conferida na página "
                   "da obra e na p. 2 do PDF; derivados (dataset) ficam sob CC BY-SA 4.0 em pasta separada (cc-by-sa); figuras de "
                   "terceiros não entram; texto em inglês, sem tradução.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "niosh-2007-107", "nome": "School Chemistry Laboratory Safety Guide (CPSC/NIOSH, 2006)",
     "mantenedor": "U.S. Consumer Product Safety Commission e CDC/NIOSH (EUA)",
     "url": "https://www.cdc.gov/niosh/docs/2007-107/", "licenca": "domínio público", "uso": "textos", "idioma": "en",
     "atribuicao": "DHHS (NIOSH) Publication No. 2007-107: \"This document is in the public domain and may be freely copied or "
                   "reprinted\" (p. 4 do PDF). Trechos literais do corpo do guia, em inglês, sem tradução nem alteração de conteúdo; "
                   "a menção não implica endosso da CPSC nem do NIOSH. Publicação de 2006 (anterior ao GHS).",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    # ---- livros abertos avaliados em 11/12/2026 que ficam SÓ COMO LINK (NC, derivado do OpenStax ou sinal contra IA no host)
    # ---- e as três obras rebaixadas em 11/12/2026: o PDF reserva todos os direitos (EDUNILA 73 e 67) ou não traz licença (USP 625)
    {"id": "link-unila-73", "nome": "Química geral no laboratório (Boroski, EDUNILA, 2022)",
     "mantenedor": "Editora da Universidade Federal da Integração Latino-Americana (EDUNILA)",
     "url": "https://editora.unila.edu.br/edunila/catalog/book/73",
     "licenca": "CC BY 4.0 só na página do catálogo; o PDF diz \"todos os direitos reservados\"", "uso": "link", "idioma": "pt-BR",
     "atribuicao": "Somente link: a ficha do PDF reserva todos os direitos (a CC BY 4.0 aparece só na página do catálogo); "
                   "nenhum trecho é copiado.",
     "exibir": "cond.", "dataset": "nao", "treino": "nao"},
    {"id": "link-unila-67", "nome": "Química analítica no laboratório (Boroski, EDUNILA, 2022)",
     "mantenedor": "Editora da Universidade Federal da Integração Latino-Americana (EDUNILA)",
     "url": "https://editora.unila.edu.br/edunila/catalog/book/67",
     "licenca": "CC BY 4.0 só na página do catálogo; o PDF diz \"todos os direitos reservados\"", "uso": "link", "idioma": "pt-BR",
     "atribuicao": "Somente link: a ficha do PDF reserva todos os direitos (a CC BY 4.0 aparece só na página do catálogo); "
                   "nenhum trecho é copiado.",
     "exibir": "cond.", "dataset": "nao", "treino": "nao"},
    {"id": "link-usp-625", "nome": "Livros Abertos USP — Métodos analíticos… águas residuárias (625)",
     "mantenedor": "Universidade de São Paulo (portal de livros abertos, ABCD)",
     "url": "https://www.livrosabertos.abcd.usp.br/portaldelivrosUSP/catalog/book/625",
     "licenca": "CC BY 4.0 só na página do portal; sem licença de reuso no PDF", "uso": "link", "idioma": "pt-BR",
     "atribuicao": "Somente link: o PDF não traz licença de reuso (a CC BY 4.0 aparece só na página do portal); "
                   "nenhum trecho é copiado.",
     "exibir": "cond.", "dataset": "nao", "treino": "nao"},
    {"id": "link-envtox-vu", "nome": "Environmental Toxicology, an open online textbook (VU Amsterdam / SURF, 2019)",
     "mantenedor": "Vrije Universiteit Amsterdam e parceiros (plataforma Wikiwijs)",
     "url": "https://maken.wikiwijs.nl/147644/Environmental_Toxicology__an_open_online_textbook",
     "licenca": "CC BY 4.0", "uso": "link", "idioma": "en",
     "atribuicao": "Somente link: nenhum trecho é copiado (o robots.txt do host barra robôs de IA no site inteiro).",
     "exibir": "cond.", "dataset": "nao", "treino": "nao"},
    {"id": "link-harvey-analytical", "nome": "Analytical Chemistry 2.1 (David T. Harvey, DePauw University)",
     "mantenedor": "DePauw University", "url": "https://scholarship.depauw.edu/chem_facpubs/8/",
     "licenca": "CC BY-NC-SA 4.0", "uso": "link", "idioma": "en",
     "atribuicao": "Somente link: licença não comercial (NC); nenhum trecho é copiado.",
     "exibir": "cond.", "dataset": "nao", "treino": "nao"},
    {"id": "link-soderberg-organic", "nome": "Organic Chemistry with a Biological Emphasis (Timothy Soderberg, University of Minnesota Morris)",
     "mantenedor": "University of Minnesota Morris", "url": "https://digitalcommons.morris.umn.edu/chem_facpubs/1/",
     "licenca": "CC BY-NC-SA 4.0", "uso": "link", "idioma": "en",
     "atribuicao": "Somente link: licença não comercial (NC); nenhum trecho é copiado.",
     "exibir": "cond.", "dataset": "nao", "treino": "nao"},
    {"id": "link-unlp-raices", "nome": "Las raíces de la química (EDULP, Libros de Cátedra — Universidad Nacional de La Plata)",
     "mantenedor": "Universidad Nacional de La Plata (SEDICI)", "url": "https://sedici.unlp.edu.ar/handle/10915/177709",
     "licenca": "CC BY-NC-SA 4.0", "uso": "link", "idioma": "es",
     "atribuicao": "Somente link: licença não comercial (NC); nenhum trecho é copiado.",
     "exibir": "cond.", "dataset": "nao", "treino": "nao"},
    {"id": "link-tru-bonding", "nome": "Chemical Bonding and Organic Chemistry (Thompson Rivers University, 2023)",
     "mantenedor": "Thompson Rivers University", "url": "https://openintrochemistry.pressbooks.tru.ca/",
     "licenca": "CC BY 4.0 (rótulo); capítulos derivados de OpenStax e de obra CC BY-NC-SA", "uso": "link", "idioma": "en",
     "atribuicao": "Somente link: capítulos adaptados do OpenStax Chemistry (só link por decisão do projeto) e de obra CC BY-NC-SA; "
                   "nenhum trecho é copiado.",
     "exibir": "cond.", "dataset": "nao", "treino": "nao"},
    {"id": "gutenberg-14474", "nome": "Project Gutenberg #14474 — The Chemical History of a Candle (Faraday, 1861)",
     "mantenedor": "Project Gutenberg", "url": "https://www.gutenberg.org/ebooks/14474", "licenca": "domínio público",
     "uso": "textos", "idioma": "en", "atribuicao": "Michael Faraday (1861), editado por William Crookes. Texto histórico em inglês; tradução "
                                    "automática para o português (`traducao: automatica`, original em `textoOriginal`) quando houver.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "wikipedia-en-dados", "nome": "Wikipedia (en) — páginas de dados de referência", "mantenedor": "Wikimedia Foundation",
     "url": "https://en.wikipedia.org/", "licenca": "CC BY-SA 4.0", "uso": "dados",
     "atribuicao": "Valores numéricos de regras.json (potenciais-padrão E° da série de reatividade, solubilidade e Kps de Ca(OH)₂, "
                   "Mg(OH)₂, Sr(OH)₂ e Ba(OH)₂, pKw por temperatura), cada um com o link permanente (oldid) da página lida e a "
                   "referência primária que ela cita (CRC Handbook; Bandura & Lvov 2006). Termoquímica padrão dos compostos "
                   "(entalpia de formação, energia de Gibbs de formação e entropia padrão a 298,15 K) lida do campo ΔfH⦵, ΔfG⦵ ou S⦵ do chembox "
                   "do artigo de cada composto, com o permalink (oldid) da revisão lida em fontesPorPropriedade; autores no histórico do artigo; "
                   "valores derivados ficam sob CC BY-SA 4.0.",
     "exibir": "sim", "dataset": "sim", "treino": "sim"},
    {"id": "icsc-oit", "nome": "ICSC — Fichas Internacionais de Segurança Química (OIT/OMS)", "mantenedor": "OIT/OMS (versão em português: ACT, Portugal)",
     "url": "https://chemicalsafety.ilo.org/dyn/icsc/showcard.home",
     "licenca": "sem licença de reuso declarada; © OIT/OMS e, na versão em português, © ACT", "uso": "link",
     "atribuicao": "Somente link de busca por CAS no site da OIT (campo icscBuscaUrl); nenhum conteúdo dos cartões é copiado.",
     "exibir": "cond.", "dataset": "nao", "treino": "nao"},
]
POR_ID = {f["id"]: f for f in FONTES}


def gerar(usadas=None, hoje=None):
    """Lista de fontes (cópia) com `acessadoEm`; `usadas` (conjunto de ids) filtra as que de fato entraram no pacote."""
    hoje = hoje or Q.hoje_iso()
    return [dict(f, acessadoEm=hoje) for f in FONTES if usadas is None or f["id"] in usadas]


def licencas(fontes):
    """Resumo para `manifest.licencas`: [{licenca, fontes: [ids]}] sem repetir licença."""
    por = {}
    for f in fontes:
        por.setdefault(f["licenca"], []).append(f["id"])
    return [{"licenca": lic, "fontes": ids} for lic, ids in por.items()]
