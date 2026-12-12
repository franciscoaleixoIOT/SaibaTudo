# -*- coding: utf-8 -*-
"""Testes offline do coletor de livros abertos (catálogo, conferência de licença no PDF, extração e estrutura dos trechos).
pypdf é mockado: nenhum PDF real é baixado nem lido da rede."""
import json
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import coleta_livros_abertos as LA  # noqa: E402
import fontes as F  # noqa: E402

FIXTURE = json.loads((Path(__file__).resolve().parent / "fixtures" / "livros_abertos" / "fichas_e_paginas.json").read_text(encoding="utf-8"))
TOPICOS = Path(__file__).resolve().parent.parent.parent / "dataset" / "topicos.json"
PT = ["usp-1584", "usp-1010", "educapes-203562"]
# rebaixadas para só link em 11/12/2026 (decisão do mantenedor): o PDF reserva todos os direitos (EDUNILA) ou não traz licença (USP 625)
REBAIXADAS = ["unila-73", "unila-67", "usp-625"]
INTERNACIONAIS = ["devoe-termodinamica-2e", "bipm-si9-en", "bipm-si9-fr", "tudelft-176", "paadopt-quimica-lab-2023", "niosh-2007-107"]
SO_LINK = ["envtox-vu-2019", "harvey-analytical-2-1", "soderberg-organic-bio", "unlp-raices-quimica", "tru-bonding-organic"]
ORDEM_DO_CATALOGO = ["unila-73", "unila-67", "usp-1584", "usp-625", "usp-1010", "educapes-203562"] + INTERNACIONAIS + SO_LINK
# obra sintética (não está no catálogo) para os testes de extração: português, CC BY 4.0, PDF com endereço direto
OBRA_PT = {"id": "obra-pt", "titulo": "Química geral no laboratório", "autor": "Boroski", "ano": 2022, "mantenedor": "Editora Exemplo",
           "url": "https://editora.exemplo.edu.br/catalog/book/73", "urlPdf": "https://editora.exemplo.edu.br/catalog/download/73/115/490",
           "licenca": "CC BY 4.0", "idioma": "pt-BR", "pasta": "cc-by", "fonte": "livros-exemplo", "coleta": "trechos"}
OBRA_PT_2 = dict(OBRA_PT, id="obra-pt-2", titulo="Química analítica no laboratório",
                 url="https://editora.exemplo.edu.br/catalog/book/67", urlPdf="https://editora.exemplo.edu.br/catalog/download/67/103/496")
# a mesma obra sem urlPdf: o link é descoberto na página da obra (portal OMP)
OBRA_DESCOBERTA = dict(OBRA_PT, id="obra-descoberta", autor=None, urlPdf=None,
                       url="https://www.livrosabertos.abcd.usp.br/portaldelivrosUSP/catalog/book/9999")
# o que as fichas reais dizem (FONTES_E_LICENCAS §6.2): EDUNILA 73 e 67, p. 4 do PDF
FICHA_RESERVADA = ("Ficha catalográfica\n\nBoroski\nQuímica geral no laboratório. — Foz do Iguaçu : EDUNILA, 2022.\nISBN 978-65-0000-000-0\n\n"
                   "Todos os direitos reservados. Nenhuma parte desta obra poderá ser reproduzida, arquivada ou transmitida por "
                   "qualquer meio sem prévia autorização por escrito da EDUNILA.")

FICHA_BY = ("Ficha catalográfica\n\nCatalogação na fonte\n\nBoroski\n"
            "Química geral no laboratório / Boroski. — Foz do Iguaçu : EDUNILA, 2022.\nISBN 978-65-0000-000-0\n\n"
            "Esta obra está licenciada sob uma licença Creative Commons Atribuição 4.0 Internacional (CC BY 4.0).")
FICHA_BY_SA = "Esta obra está licenciada sob uma licença Creative Commons Atribuição-ShareAlike 4.0 Internacional (CC BY-SA 4.0)."
FICHA_NC = "Esta obra está licenciada sob uma licença Creative Commons Atribuição-NãoComercial 4.0 Internacional (CC BY-NC 4.0)."
FICHA_ND = "Licença Creative Commons Atribuição-SemDerivações 4.0 Internacional (CC BY-ND 4.0)."
FICHA_ANTI_IA = ("Licença Creative Commons Atribuição 4.0 Internacional. This book may not be used in the training of "
                 "large language models without prior written permission.")
FICHA_30 = "Licença Creative Commons Atribuição 3.0 Brasil (CC BY 3.0)."

P1 = ("A química geral no laboratório começa com o reconhecimento dos materiais e das vidrarias. Antes de qualquer "
      "experimento, o estudante deve identificar os equipamentos de proteção individual, conhecer a localização dos "
      "dispositivos de segurança e ler os rótulos dos reagentes. A titulação é uma técnica quantitativa que permite "
      "determinar a concentração de uma solução a partir de uma reação completa com um padrão primário. Neste capítulo, "
      "apresentamos os conceitos de massa, volume, densidade e concentração, com exemplos resolvidos e propostas de "
      "atividades experimentais para o ensino de química.")
P2 = ("As medidas de massa e de volume devem ser registradas com o número correto de algarismos significativos, "
      "respeitando a precisão de cada instrumento. A balança analítica fornece massas com quatro casas decimais, "
      "enquanto a proveta graduada permite leituras de volume com menor precisão. A densidade de uma substância é a "
      "razão entre sua massa e seu volume e depende da temperatura. Ao preparar soluções, o estudante calcula a massa "
      "de soluto necessária, dissolve em água destilada e completa o volume no balão volumétrico, homogeneizando em seguida.")

PAGINAS = [
    "Química geral no laboratório\nBoroski\n2022",
    FICHA_BY,
    "1 Introdução\n\n" + P1,
    P2,
    "REFERÊNCIAS\n\nASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 14725. Rio de Janeiro, 2012.",
]


class _FakePagina:
    def __init__(self, texto):
        self._texto = texto

    def extract_text(self):
        return self._texto


class _FakeReader:
    def __init__(self, paginas, metadata=None):
        self.pages = [_FakePagina(t) for t in paginas]
        self.metadata = metadata or {}


class _FakeResp:
    def __init__(self, status, corpo):
        self.status = status
        self.corpo = corpo

    def texto(self, encoding=None):
        return self.corpo.decode("utf-8")


class _FakeHttp:
    def __init__(self, respostas):
        self.respostas = respostas
        self.urls = []

    def get(self, url, **kw):
        self.urls.append(url)
        if url not in self.respostas:
            raise AssertionError(f"URL inesperada: {url}")
        return self.respostas[url]


def _reader(paginas, metadata=None):
    return lambda corpo: _FakeReader(paginas, metadata)


class CatalogoTest(unittest.TestCase):
    def setUp(self):
        self.livros = LA.ler_catalogo()
        self.por_id = {l["id"]: l for l in self.livros}

    def test_obras_do_catalogo_com_campos_obrigatorios(self):
        self.assertEqual(list(self.por_id), ORDEM_DO_CATALOGO)
        self.assertEqual(sorted(self.por_id), sorted(PT + REBAIXADAS + INTERNACIONAIS + SO_LINK))
        for l in self.livros:
            for k in ("id", "titulo", "autor", "url", "licenca", "idioma", "pasta", "fonte", "coleta"):
                self.assertIn(k, l, l["id"])
            self.assertTrue(l["url"].startswith("http"), l["id"])
            self.assertIn(l["coleta"], ("trechos", "link"), l["id"])
            self.assertIn(l["idioma"], ("pt-BR", "en", "es", "de", "fr"), l["id"])

    def test_trechos_so_com_licenca_do_gate_e_link_para_o_resto(self):
        com_trechos = [l for l in self.livros if l["coleta"] == "trechos"]
        self.assertEqual([l["id"] for l in com_trechos], PT + INTERNACIONAIS)
        self.assertEqual([l["licenca"] for l in com_trechos],
                         ["CC BY 4.0", "CC BY-SA 4.0", "CC BY 3.0 BR",
                          "CC BY 4.0", "CC BY 4.0", "CC BY 4.0", "CC BY 4.0", "CC BY-SA 4.0", "domínio público"])
        for l in com_trechos:
            self.assertTrue(LA.no_gate(l), l["id"])
            self.assertNotRegex(l["licenca"], r"NC|ND", l["id"])
            self.assertNotRegex(f"{l['titulo']} {l['mantenedor']} {l['url']}", r"(?i)openstax|libretexts", l["id"])
        for l in self.livros:
            if l["coleta"] == "link":
                self.assertFalse(LA.no_gate(l), l["id"])
                self.assertIsNone(l.get("urlPdf"), l["id"])
        # toda obra NC/ND do catálogo é só link
        for l in self.livros:
            if "NC" in l["licenca"] or "ND" in l["licenca"]:
                self.assertEqual(l["coleta"], "link", l["id"])
        self.assertEqual([l["id"] for l in self.livros if l["coleta"] == "link"], REBAIXADAS + SO_LINK)

    def test_obras_com_pdf_reservado_ou_sem_licenca_sao_so_link(self):
        # decisão do mantenedor (11/12/2026): EDUNILA 73 e 67 (PDF com "todos os direitos reservados") e USP 625 (PDF sem licença)
        for lid in REBAIXADAS:
            l = self.por_id[lid]
            self.assertEqual(l["coleta"], "link", lid)
            self.assertTrue(LA.so_link(l), lid)
            self.assertFalse(LA.no_gate(l), lid)
            self.assertIsNone(l["urlPdf"], lid)   # nem o endereço do PDF fica no catálogo
            self.assertIsNone(l["pasta"], lid)    # sem pasta de dataset
            self.assertTrue(l["fonte"].startswith("link-"), lid)
            self.assertNotIn(l["licenca"], LA.LICENCAS_GATE, lid)  # o rótulo do portal não vale como licença da obra
            self.assertIn("11/12/2026", l["motivoLink"], lid)
            self.assertRegex(l["motivoLink"], r"(?i)só link", lid)
            self.assertRegex(l["motivoLink"], r"(?i)reserva todos os direitos|não traz licença", lid)
        for lid in ("unila-73", "unila-67"):
            self.assertIn("todos os direitos reservados", self.por_id[lid]["licenca"])
            self.assertIn("Todos os direitos reservados", self.por_id[lid]["licencaConferidaEm"])
        self.assertIn("sem licença", self.por_id["usp-625"]["licenca"])
        # a fonte de trechos que as obras ocupavam deixou de existir ou de citá-las
        self.assertNotIn("livros-unila", F.POR_ID)
        self.assertNotIn("625", F.POR_ID["livros-usp-by"]["nome"])
        self.assertEqual(self.por_id["usp-1584"]["fonte"], "livros-usp-by")
        # regra geral do catálogo: licença que não está no gate (nem é a exceção aprovada) nunca é "trechos"
        for l in self.livros:
            if l["licenca"] not in LA.LICENCAS_GATE and (l["id"], l["licenca"]) not in LA.EXCECOES_POR_OBRA:
                self.assertEqual(l["coleta"], "link", l["id"])

    def test_obras_novas_registram_onde_a_licenca_foi_conferida(self):
        for lid in INTERNACIONAIS + SO_LINK + REBAIXADAS:
            onde = self.por_id[lid].get("licencaConferidaEm") or ""
            self.assertIn("11/12/2026", onde, lid)
            self.assertRegex(onde, r"PDF|página|registro", lid)

    def test_pasta_por_licenca(self):
        pastas = {"CC BY 4.0": "cc-by", "CC BY 3.0 BR": "cc-by", "CC BY-SA 4.0": "cc-by-sa", "domínio público": "dominio-publico"}
        for l in self.livros:
            if l["coleta"] == "trechos":
                self.assertEqual(l["pasta"], pastas[l["licenca"]], l["id"])
            else:
                self.assertIsNone(l["pasta"], l["id"])
        self.assertEqual(self.por_id["usp-1010"]["fonte"], "livros-usp-sa")

    def test_fontes_registradas_com_politica_e_idioma(self):
        for l in self.livros:
            self.assertIn(l["fonte"], F.POR_ID, l["id"])
            f = F.POR_ID[l["fonte"]]
            self.assertEqual(f["licenca"], l["licenca"], l["id"])
            self.assertEqual(f["idioma"], l["idioma"], l["id"])  # uma fonte = um idioma: o lote vai para o idioma da obra
            if l["coleta"] == "trechos":
                self.assertEqual(f["uso"], "textos", l["id"])
                self.assertEqual((f["exibir"], f["dataset"], f["treino"]), ("sim", "sim", "sim"), l["id"])
            else:
                self.assertEqual(f["uso"], "link", l["id"])
                self.assertEqual((f["dataset"], f["treino"]), ("nao", "nao"), l["id"])
        self.assertEqual(LA.fontes_link(), sorted(self.por_id[i]["fonte"] for i in SO_LINK + REBAIXADAS))
        self.assertLessEqual({"link-unila-73", "link-unila-67", "link-usp-625"}, set(LA.fontes_link()))

    def test_temas_curados_existem_em_topicos(self):
        topicos = json.loads(TOPICOS.read_text(encoding="utf-8"))
        ids = {t["id"] for a in topicos["areas"] for t in a["temas"]}
        for lid in INTERNACIONAIS:
            temas = self.por_id[lid].get("temas")
            self.assertTrue(temas, lid)
            self.assertLessEqual(set(temas), ids, lid)

    def test_build_conhece_o_idioma_de_cada_fonte_de_livro(self):
        import build as B
        for l in self.livros:
            if l["coleta"] == "trechos":
                self.assertEqual(B.IDIOMA_DA_FONTE[l["fonte"]], l["idioma"], l["id"])
        self.assertIn("domínio público", B.LICENCAS_TEXTO_PERMITIDAS)
        self.assertLessEqual(LA.LICENCAS_GATE, B.LICENCAS_TEXTO_PERMITIDAS)  # o coletor nunca aceita o que o validador do build recusa

    def test_gates_aceitam_cc_by_3_br_so_como_licenca_original(self):
        # eduCAPES 203562 (aprovada em 10/12/2026): entra com a licença original; nenhuma outra versão/porte antigo de CC entra junto
        import build as B
        # a exceção vale para a obra, não para a licença: outra obra catalogada como "CC BY 3.0 BR" não passa
        self.assertEqual(LA.EXCECOES_POR_OBRA, {("educapes-203562", "CC BY 3.0 BR")})
        self.assertEqual(B.EXCECOES_LICENCA_POR_OBRA, {"CC BY 3.0 BR": "educapes-203562-"})
        outra = {"id": "educapes-999", "licenca": "CC BY 3.0 BR", "coleta": "trechos"}
        regs, stats = LA.coletar_livro(None, outra, "2026-12-10", log=lambda *a: None)
        self.assertEqual(regs, [])
        self.assertIn("fora do gate", stats["motivo"])
        for fora in ("CC BY 3.0 BR", "CC BY 3.0", "CC BY 2.5", "CC BY-SA 3.0", "CC BY-NC-SA 3.0 BR", "CC BY-NC 4.0", "CC BY-NC-SA 4.0",
                     "CC BY-ND 4.0", "todos os direitos reservados", ""):
            self.assertNotIn(fora, LA.LICENCAS_GATE)
            self.assertNotIn(fora, B.LICENCAS_TEXTO_PERMITIDAS)
        self.assertEqual([l["id"] for l in self.livros if l["licenca"] == "CC BY 3.0 BR"], ["educapes-203562"])


class LicencaTest(unittest.TestCase):
    def test_detectar_familia_e_versao(self):
        self.assertEqual(LA.detectar_licenca(FICHA_BY), "CC BY 4.0")
        self.assertEqual(LA.detectar_licenca(FICHA_BY_SA), "CC BY-SA 4.0")
        self.assertEqual(LA.detectar_licenca("Licença CC BY 4.0."), "CC BY 4.0")
        self.assertEqual(LA.detectar_licenca(FICHA_30), "CC BY 3.0")

    def test_rejeita_nc_nd_anti_ia_e_sem_licenca(self):
        self.assertIsNone(LA.detectar_licenca(FICHA_NC))
        self.assertIsNone(LA.detectar_licenca(FICHA_ND))
        self.assertIsNone(LA.detectar_licenca(FICHA_ANTI_IA))
        self.assertIsNone(LA.detectar_licenca("Texto de química sem licença alguma."))
        # por extenso, com hífen e sem a sigla
        self.assertIsNone(LA.detectar_licenca("Creative Commons Atribuição-NãoComercial 3.0 Brasil"))
        self.assertIsNone(LA.detectar_licenca("Creative Commons Atribuição-SemDerivações 3.0 Brasil"))

    def test_conferencia_na_ficha(self):
        paginas = [(1, "capa"), (2, FICHA_BY), (3, P1)]
        conf = LA.conferir_licenca(paginas, "CC BY 4.0")
        self.assertTrue(conf["ok"])
        self.assertEqual(conf["pagina"], 2)
        self.assertEqual(conf["detectada"], "CC BY 4.0")

    def test_conferencia_recusa_divergencia_nc_nd_e_ausencia(self):
        for ficha, esperada, trecho_motivo in (
            (FICHA_BY_SA, "CC BY 4.0", "difere"),
            (FICHA_BY, "CC BY-SA 4.0", "difere"),
            (FICHA_NC, "CC BY 4.0", "restritiva"),
            (FICHA_ND, "CC BY 4.0", "restritiva"),
            (FICHA_ANTI_IA, "CC BY 4.0", "restritiva"),
            (FICHA_30, "CC BY 4.0", "difere"),
        ):
            conf = LA.conferir_licenca([(1, "capa"), (2, ficha)], esperada)
            self.assertFalse(conf["ok"], ficha)
            self.assertIn(trecho_motivo, conf["motivo"])
        conf = LA.conferir_licenca([(1, P1), (2, P2)], "CC BY 4.0")
        self.assertFalse(conf["ok"])
        self.assertIn("não encontrada", conf["motivo"])
        self.assertIn("só link", conf["motivo"])
        self.assertIsNone(conf["pagina"])

    def test_todos_os_direitos_reservados_no_pdf_recusa_mesmo_com_catalogo_cc_by(self):
        # caso EDUNILA: a página do catálogo diz CC BY 4.0, a ficha do PDF (p. 4) reserva todos os direitos
        paginas = [(1, "capa"), (2, "folha de rosto"), (3, "expediente"), (4, FICHA_RESERVADA), (5, P1)]
        for esperada in ("CC BY 4.0", "CC BY-SA 4.0", "CC BY 3.0 BR"):
            conf = LA.conferir_licenca(paginas, esperada)
            self.assertFalse(conf["ok"], esperada)
            self.assertIsNone(conf["detectada"])
            self.assertEqual(conf["pagina"], 4)
            self.assertIn("todos os direitos reservados", conf["motivo"])
            self.assertIn("só link", conf["motivo"])
        for frase in ("All rights reserved.", "Todos los derechos reservados.", "Tous droits réservés.", "Alle Rechte vorbehalten."):
            conf = LA.conferir_licenca([(1, "capa"), (2, frase)], "CC BY 4.0")
            self.assertFalse(conf["ok"], frase)
            self.assertIn("direitos reservados", conf["motivo"], frase)

    def test_conferencia_so_nas_primeiras_paginas(self):
        paginas = [(i, "texto") for i in range(1, 20)] + [(20, FICHA_BY)]
        self.assertFalse(LA.conferir_licenca(paginas, "CC BY 4.0")["ok"])


class ExtracaoTest(unittest.TestCase):
    def test_secoes_agrupam_por_titulo_e_pulam_referencias(self):
        with mock.patch.object(LA, "PdfReader", _reader(PAGINAS)):
            paginas = LA.extrair_paginas(b"%PDF-fake")
        self.assertEqual([n for n, _ in paginas], [1, 2, 3, 4, 5])
        secoes = LA.secoes_do_pdf(paginas)
        nomes = [s["nome"] for s in secoes]
        self.assertIn("1 Introdução", nomes)
        self.assertNotIn("REFERÊNCIAS", nomes)
        intro = next(s for s in secoes if s["nome"] == "1 Introdução")
        self.assertEqual([p["numero"] for p in intro["paginas"]], [3, 4])
        self.assertEqual(intro["paginas"][0]["paragrafos"], [P1])

    def test_boilerplate_de_ficha_nao_vira_paragrafo(self):
        secoes = LA.secoes_do_pdf([(1, FICHA_BY)])
        for s in secoes:
            for pg in s["paginas"]:
                for p in pg["paragrafos"]:
                    self.assertNotIn("Creative Commons", p)
                    self.assertNotIn("ISBN", p)

    def test_trechos_com_faixa_e_paginas(self):
        secoes = LA.secoes_do_pdf([(3, "1 Introdução\n\n" + P1), (4, P2)])
        intro = next(s for s in secoes if s["nome"] == "1 Introdução")
        trechos = LA.trechos_da_secao(intro)
        self.assertEqual(len(trechos), 2)
        self.assertEqual([t["paginas"] for t in trechos], [[3], [4]])
        for t in trechos:
            self.assertTrue(400 <= len(t["texto"]) <= 1200)

    def test_trechos_curtos_de_paginas_vizinhas_se_mesclam(self):
        secao = {"nome": "Curta", "paginas": [{"numero": 5, "paragrafos": ["x" * 200]},
                                              {"numero": 6, "paragrafos": ["y" * 300]}]}
        trechos = LA.trechos_da_secao(secao)
        self.assertEqual(len(trechos), 1)
        self.assertEqual(trechos[0]["paginas"], [5, 6])
        self.assertEqual(len(trechos[0]["texto"]), 502)

    def test_paragrafo_minusculo_e_descartado(self):
        secao = {"nome": "Curta", "paginas": [{"numero": 1, "paragrafos": ["texto curto"]}]}
        self.assertEqual(LA.trechos_da_secao(secao), [])


class ColetaTest(unittest.TestCase):
    def setUp(self):
        self.livro = dict(OBRA_PT)
        self.http = _FakeHttp({self.livro["urlPdf"]: _FakeResp(200, b"%PDF-fake")})

    def test_fluxo_completo_estrutura_do_trecho(self):
        with mock.patch.object(LA, "PdfReader", _reader(PAGINAS)):
            regs, stats = LA.coletar_livro(self.http, self.livro, "2026-12-10", log=lambda *_: None)
        self.assertEqual(stats["motivo"], "")
        self.assertEqual(stats["licencaConferida"], "CC BY 4.0")
        self.assertEqual(len(regs), 2)
        for r in regs:
            for k in ("id", "fonte", "licenca", "url", "textoOriginal", "traducao", "fontes", "pagina", "paginas"):
                self.assertTrue(r.get(k) is not None and r.get(k) != "", k)
            self.assertEqual(r["licenca"], "CC BY 4.0")
            self.assertEqual(r["url"], self.livro["url"])
            self.assertEqual(r["tipo"], "livro")
            self.assertEqual(r["idioma"], "pt")
            self.assertEqual(r["textoPt"], r["textoOriginal"])
            self.assertTrue(r["id"].startswith("obra-pt-"))
            self.assertTrue(400 <= len(r["textoOriginal"]) <= 1200)
            self.assertEqual(r["fontes"][0]["licenca"], "CC BY 4.0")
            self.assertIn("Boroski", r["autores"])
        self.assertEqual([r["pagina"] for r in regs], [3, 4])

    def test_temas_casados_quando_topicos_fornecido(self):
        chaves = {"titulacao": ["t-titulacao"], "densidade": ["t-densidade"]}
        with mock.patch.object(LA, "PdfReader", _reader(PAGINAS)):
            regs, _ = LA.coletar_livro(self.http, self.livro, "2026-12-10", chaves_temas=chaves, log=lambda *_: None)
        self.assertIn("t-titulacao", regs[0]["temas"])
        self.assertIn("t-densidade", regs[0]["temas"])
        self.assertEqual(regs[1]["temas"], ["t-densidade"])

    def test_pdf_nc_recusado_mesmo_com_catalogo_by(self):
        paginas_nc = [PAGINAS[0], FICHA_NC] + PAGINAS[2:]
        with mock.patch.object(LA, "PdfReader", _reader(paginas_nc)):
            regs, stats = LA.coletar_livro(self.http, self.livro, "2026-12-10", log=lambda *_: None)
        self.assertEqual(regs, [])
        self.assertIn("restritiva", stats["motivo"])

    def test_sem_licenca_no_pdf_recusado(self):
        with mock.patch.object(LA, "PdfReader", _reader([P1, P2])):
            regs, stats = LA.coletar_livro(self.http, self.livro, "2026-12-10", log=lambda *_: None)
        self.assertEqual(regs, [])
        self.assertIn("não encontrada", stats["motivo"])
        self.assertIn("só link", stats["motivo"])

    def test_pdf_com_todos_os_direitos_reservados_nao_rende_trecho(self):
        # mesmo que alguém recoloque a obra como "trechos" com a licença do portal, o gate do PDF segura
        paginas = [PAGINAS[0], "folha de rosto", "expediente", FICHA_RESERVADA] + PAGINAS[2:]
        with mock.patch.object(LA, "PdfReader", _reader(paginas)):
            regs, stats = LA.coletar_livro(self.http, self.livro, "2026-12-11", log=lambda *_: None)
        self.assertEqual(regs, [])
        self.assertEqual(stats["trechos"], 0)
        self.assertIn("todos os direitos reservados", stats["motivo"])
        self.assertIn("só link", stats["motivo"])

    def test_obras_rebaixadas_nem_baixam(self):
        for lid in REBAIXADAS:
            livro = next(l for l in LA.ler_catalogo() if l["id"] == lid)
            http = _FakeHttp({})  # qualquer requisição levanta AssertionError
            with mock.patch.object(LA, "PdfReader", _reader(PAGINAS)):
                regs, stats = LA.coletar_livro(http, livro, "2026-12-11", log=lambda *_: None)
            self.assertEqual((regs, http.urls), ([], []), lid)
            self.assertIn("gate", stats["motivo"], lid)

    def _educapes(self, ficha):
        edu = next(l for l in LA.ler_catalogo() if l["id"] == "educapes-203562")
        url_pdf = "https://educapes.capes.gov.br/bitstream/handle/capes/203562/pratica.pdf?sequence=1"
        html = '<a href="/bitstream/handle/capes/203562/pratica.pdf?sequence=1">PDF</a>'
        http = _FakeHttp({edu["url"]: _FakeResp(200, html.encode("utf-8")), url_pdf: _FakeResp(200, b"%PDF-fake")})
        paginas = [PAGINAS[0], ficha] + PAGINAS[2:]
        with mock.patch.object(LA, "PdfReader", _reader(paginas)):
            regs, stats = LA.coletar_livro(http, edu, "2026-12-10", log=lambda *_: None)
        return edu, http, regs, stats

    def test_educapes_cc_by_3_br_conferida_no_pdf_mantem_a_licenca_original(self):
        edu, http, regs, stats = self._educapes(FICHA_30)
        self.assertEqual(stats["motivo"], "")
        self.assertEqual(stats["licencaConferida"], "CC BY 3.0")
        self.assertEqual(http.urls[0], edu["url"])  # urlPdf descoberta na página da obra (DSpace)
        self.assertEqual(len(regs), 2)
        for r in regs:
            self.assertEqual(r["licenca"], "CC BY 3.0 BR")
            self.assertEqual(r["fontes"][0]["licenca"], "CC BY 3.0 BR")
            self.assertEqual(r["url"], edu["url"])
            self.assertTrue(r["id"].startswith("educapes-203562-"))

    def test_educapes_com_outra_licenca_no_pdf_e_recusado(self):
        for ficha, trecho in ((FICHA_BY, "difere"), (FICHA_NC, "restritiva"),
                              ("Licença Creative Commons Atribuição-NãoComercial-CompartilhaIgual 3.0 Brasil (CC BY-NC-SA 3.0).", "restritiva")):
            _, _, regs, stats = self._educapes(ficha)
            self.assertEqual(regs, [], ficha)
            self.assertIn(trecho, stats["motivo"], ficha)

    def test_livro_marcado_como_link_nem_baixa(self):
        edu = dict(next(l for l in LA.ler_catalogo() if l["id"] == "educapes-203562"), coleta="link")
        http = _FakeHttp({})
        regs, stats = LA.coletar_livro(http, edu, "2026-12-10", log=lambda *_: None)
        self.assertEqual(regs, [])
        self.assertEqual(http.urls, [])
        self.assertIn("gate", stats["motivo"])

    def test_licenca_fora_do_gate_nem_baixa(self):
        livro = dict(self.livro, licenca="CC BY 3.0")
        http = _FakeHttp({})
        regs, stats = LA.coletar_livro(http, livro, "2026-12-10", log=lambda *_: None)
        self.assertEqual(regs, [])
        self.assertEqual(http.urls, [])
        self.assertIn("gate", stats["motivo"])

    def test_pypdf_indisponivel_reporta_e_nao_extrai(self):
        with mock.patch.object(LA, "PdfReader", None):
            regs, stats = LA.coletar_livro(self.http, self.livro, "2026-12-10", log=lambda *_: None)
        self.assertEqual(regs, [])
        self.assertIn("pypdf", stats["motivo"])
        self.assertEqual(self.http.urls, [])

    def test_http_erro_nao_derruba(self):
        http = _FakeHttp({self.livro["urlPdf"]: _FakeResp(404, b"")})
        with mock.patch.object(LA, "PdfReader", _reader(PAGINAS)):
            regs, stats = LA.coletar_livro(http, self.livro, "2026-12-10", log=lambda *_: None)
        self.assertEqual(regs, [])
        self.assertIn("404", stats["motivo"])


class DescobrirPdfTest(unittest.TestCase):
    def test_ojs_catalog_download(self):
        livro = dict(OBRA_DESCOBERTA)
        html = '<html><a href="/portaldelivrosUSP/catalog/download/9999/900/1234">PDF</a></html>'
        http = _FakeHttp({livro["url"]: _FakeResp(200, html.encode("utf-8"))})
        self.assertEqual(LA.descobrir_pdf(http, livro),
                         "https://www.livrosabertos.abcd.usp.br/portaldelivrosUSP/catalog/download/9999/900/1234")

    def test_dspace_bitstream(self):
        livro = {"url": "http://educapes.capes.gov.br/handle/capes/203562"}
        html = '<a href="/bitstream/handle/capes/203562/pratica.pdf?sequence=1">PDF</a>'
        http = _FakeHttp({livro["url"]: _FakeResp(200, html.encode("utf-8"))})
        self.assertEqual(LA.descobrir_pdf(http, livro),
                         "http://educapes.capes.gov.br/bitstream/handle/capes/203562/pratica.pdf?sequence=1")

    def test_sem_link_levanta(self):
        livro = {"url": "https://example.org/book/1"}
        http = _FakeHttp({livro["url"]: _FakeResp(200, b"<html>sem pdf</html>")})
        with self.assertRaises(RuntimeError):
            LA.descobrir_pdf(http, livro)

    def test_fluxo_com_descoberta_e_autor_dos_metadados(self):
        livro = dict(OBRA_DESCOBERTA)
        url_pdf = "https://www.livrosabertos.abcd.usp.br/portaldelivrosUSP/catalog/download/9999/900/1234"
        html = f'<a href="{url_pdf}">PDF</a>'
        http = _FakeHttp({livro["url"]: _FakeResp(200, html.encode("utf-8")),
                          url_pdf: _FakeResp(200, b"%PDF-fake")})
        with mock.patch.object(LA, "PdfReader", _reader(PAGINAS, {"/Author": "Maria Silva"})):
            regs, stats = LA.coletar_livro(http, livro, "2026-12-10", log=lambda *_: None)
        self.assertEqual(stats["motivo"], "")
        self.assertTrue(regs)
        self.assertEqual(regs[0]["autores"], "Maria Silva")
        self.assertEqual(http.urls, [livro["url"], url_pdf])


def _paginas_fixture(idioma, ficha):
    return [ficha if t == "FICHA" else t for t in FIXTURE["paginas"][idioma]]


class FichasReaisTest(unittest.TestCase):
    """A frase de licença de cada obra aprovada em 11/12/2026, como está na própria obra, passa na conferência com a licença catalogada."""

    def test_cada_ficha_real_confere_com_o_catalogo(self):
        por_id = {l["id"]: l for l in LA.ler_catalogo()}
        self.assertEqual(sorted(FIXTURE["fichas"]), sorted(INTERNACIONAIS))
        for lid, ficha in FIXTURE["fichas"].items():
            conf = LA.conferir_licenca([(1, "capa"), (2, ficha)], por_id[lid]["licenca"])
            self.assertTrue(conf["ok"], f"{lid}: {conf['motivo']}")
            self.assertEqual(conf["detectada"], por_id[lid]["licenca"], lid)
            self.assertEqual(conf["pagina"], 2, lid)

    def test_ficha_real_nao_passa_com_outra_licenca_catalogada(self):
        self.assertFalse(LA.conferir_licenca([(1, FIXTURE["fichas"]["paadopt-quimica-lab-2023"])], "CC BY 4.0")["ok"])
        self.assertFalse(LA.conferir_licenca([(1, FIXTURE["fichas"]["devoe-termodinamica-2e"])], "CC BY-SA 4.0")["ok"])
        self.assertFalse(LA.conferir_licenca([(1, FIXTURE["fichas"]["devoe-termodinamica-2e"])], "domínio público")["ok"])
        self.assertFalse(LA.conferir_licenca([(1, FIXTURE["fichas"]["niosh-2007-107"])], "CC BY 4.0")["ok"])


class DominioPublicoTest(unittest.TestCase):
    def test_so_a_declaracao_da_propria_obra_vale(self):
        self.assertTrue(LA.detectar_dominio_publico("This document is in the public domain and may be freely copied or reprinted."))
        self.assertTrue(LA.detectar_dominio_publico("Material contained in this publication is in the public domain."))
        self.assertTrue(LA.detectar_dominio_publico("Esta obra está em domínio público."))
        # menção solta (definição de REA, legenda de figura) não é declaração de licença
        self.assertFalse(LA.detectar_dominio_publico("materials that are open-source and in the public domain or that are licensed"))
        self.assertFalse(LA.detectar_dominio_publico("Figure 1.1 by NIH is marked with Public Domain Mark 1.0."))
        self.assertIsNone(LA.detectar_licenca("This document is in the public domain and may be freely copied or reprinted."))

    def test_conferencia_recusa_reserva_de_direitos_cc_e_ausencia(self):
        pd = "This document is in the public domain and may be freely copied or reprinted."
        self.assertTrue(LA.conferir_licenca([(1, "capa"), (4, pd)], "domínio público")["ok"])
        for paginas, trecho in (
            ([(1, pd), (2, "Copyright 2006. All rights reserved.")], "reservados"),
            ([(1, pd), (2, FICHA_BY)], "difere"),
            ([(1, pd), (2, FICHA_NC)], "restritiva"),
            ([(1, P1), (2, P2)], "não encontrada"),
            ([(i, "texto") for i in range(1, 12)] + [(12, pd)], "não encontrada"),
        ):
            conf = LA.conferir_licenca(paginas, "domínio público")
            self.assertFalse(conf["ok"], trecho)
            self.assertIn(trecho, conf["motivo"])

    def test_anti_ia_recusa_mesmo_sem_cc(self):
        txt = "This document is in the public domain. This book may not be used in the training of large language models."
        self.assertIn("restritiva", LA.conferir_licenca([(1, txt)], "domínio público")["motivo"])


class RobotsTest(unittest.TestCase):
    WIKIWIJS = "User-agent: *\nDisallow: /arrangement/*/export/\n\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /\n"
    PRESSBOOKS = "# sinais\nUser-agent: *\nContent-Signal: search=yes,ai-train=no,use=reference\nAllow: /\n"
    USP = "User-agent: *\nDisallow: cache/\n\nUser-agent: GPTBot\nDisallow: /cache/\nDisallow: /portaldelivrosUSP/search\n"
    OTL = "User-agent: *\nAllow: /\nCrawl-delay: 120\n\nUser-agent: bytespider\nDisallow: /\n"

    def test_sinal_contra_ia(self):
        self.assertIn("gptbot", LA.sinal_anti_ia(self.WIKIWIJS))
        self.assertIn("ai-train=no", LA.sinal_anti_ia(self.PRESSBOOKS))
        self.assertIn("gptbot", LA.sinal_anti_ia("User-agent: Googlebot\nUser-agent: GPTBot\nDisallow: /\n"))

    def test_regra_parcial_e_robo_abusivo_nao_sao_sinal(self):
        for txt in (self.USP, self.OTL, "", None, "User-agent: *\nDisallow:\n", "User-agent: GPTBot\nAllow: /\n\nUser-agent: Rover\nDisallow: /\n"):
            self.assertIsNone(LA.sinal_anti_ia(txt), txt)

    def _coletar(self, robots_txt, permitido=True):
        livro = dict(OBRA_PT)
        http = _FakeHttp({livro["urlPdf"]: _FakeResp(200, b"%PDF-fake"),
                          "https://editora.exemplo.edu.br/robots.txt": _FakeResp(200, robots_txt.encode("utf-8"))})
        robots = mock.Mock()
        robots.permitido.return_value = permitido
        with mock.patch.object(LA, "PdfReader", _reader(PAGINAS)):
            regs, stats = LA.coletar_livro(http, livro, "2026-12-11", log=lambda *_: None, robots=robots)
        return livro, http, regs, stats

    def test_host_com_sinal_contra_ia_nao_e_baixado(self):
        livro, http, regs, stats = self._coletar(self.WIKIWIJS)
        self.assertEqual(regs, [])
        self.assertIn("robôs de IA", stats["motivo"])
        self.assertNotIn(livro["urlPdf"], http.urls)

    def test_caminho_proibido_nao_e_baixado(self):
        livro, http, regs, stats = self._coletar("User-agent: *\nDisallow: /catalog/\n", permitido=False)
        self.assertEqual(regs, [])
        self.assertIn("não permite", stats["motivo"])
        self.assertEqual(http.urls, [])

    def test_host_sem_sinal_segue_para_a_licenca_do_pdf(self):
        livro, http, regs, stats = self._coletar(self.USP)
        self.assertEqual(stats["motivo"], "")
        self.assertEqual(len(regs), 2)
        self.assertEqual(http.urls, ["https://editora.exemplo.edu.br/robots.txt", livro["urlPdf"]])

    def test_robots_ilegivel_nao_bloqueia(self):
        livro = dict(OBRA_PT)
        http = mock.Mock()
        http.get.side_effect = OSError("sem rede")
        robots = mock.Mock()
        robots.permitido.return_value = True
        self.assertIsNone(LA.conferir_robots(http, robots, livro["urlPdf"]))
        self.assertIsNone(LA.conferir_robots(http, None, livro["urlPdf"]))


class ObraInternacionalTest(unittest.TestCase):
    """Fluxo completo por fixture (páginas sintéticas no formato do pypdf + ficha real): sem rede e sem pypdf."""

    def _coletar(self, lid, idioma, **extra):
        livro = dict(next(l for l in LA.ler_catalogo() if l["id"] == lid), urlPdf="https://example.org/obra.pdf", **extra)
        for k in ("paginaInicial", "paginaFinal"):
            if k not in extra:
                livro.pop(k, None)
        http = _FakeHttp({livro["urlPdf"]: _FakeResp(200, b"%PDF-fake")})
        with mock.patch.object(LA, "PdfReader", _reader(_paginas_fixture(idioma, FIXTURE["fichas"][lid]), {"/Author": "Autor do PDF"})):
            regs, stats = LA.coletar_livro(http, livro, "2026-12-11", log=lambda *_: None,
                                           chaves_temas={"unit": ["tema-errado"], "balance": ["tema-errado"]})
        return livro, regs, stats

    def test_obra_em_ingles_fica_em_ingles_sem_traducao(self):
        livro, regs, stats = self._coletar("bipm-si9-en", "en")
        self.assertEqual(stats["motivo"], "")
        self.assertEqual(stats["licencaConferida"], "CC BY 4.0")
        self.assertEqual(len(regs), 3)
        for r in regs:
            self.assertEqual(r["idioma"], "en")
            self.assertIsNone(r["textoPt"])
            self.assertIn("sem tradução", r["traducao"])
            self.assertNotEqual(r["traducao"], "pendente")  # "pendente" mandaria o trecho para a tradução automática
            self.assertEqual(r["licenca"], "CC BY 4.0")
            self.assertEqual(r["temas"], livro["temas"])  # temas curados do catálogo, não as chaves em português
            self.assertTrue(30 <= len(r["textoOriginal"]) <= 1600)
            self.assertTrue(r["id"].startswith("bipm-si9-en-"))
            self.assertEqual(r["url"], livro["url"])
        texto = " ".join(r["textoOriginal"] for r in regs)
        self.assertNotIn("•", texto)            # cabeçalho corrido "12 • Introduction" fora
        self.assertNotIn("Figure 1.1", texto)   # legenda de figura (licença de terceiro) fora
        self.assertIn("experiment, read", texto)  # hífen de fim de linha desfeito
        self.assertIn("significant", texto)     # ligadura "ﬁ" normalizada
        self.assertEqual(stats["temas"], sorted(livro["temas"]))

    def test_sumario_e_formula_corrompida_ficam_fora(self):
        _, regs, _ = self._coletar("devoe-termodinamica-2e", "en")
        texto = " ".join(r["textoOriginal"] for r in regs)
        self.assertEqual(len(regs), 2)
        self.assertNotIn("298:15", texto)
        self.assertNotIn(". . . .", texto)
        # a mesma obra sem o filtro de matemática deixaria o trecho passar: o filtro é o que barra
        _, sem_filtro, _ = self._coletar("devoe-termodinamica-2e", "en", filtroMatematica=False)
        self.assertEqual(len(sem_filtro), 3)

    def test_faixa_de_paginas_deixa_fora_a_metade_em_outro_idioma(self):
        _, regs, stats = self._coletar("bipm-si9-fr", "fr", paginaInicial=1, paginaFinal=3)
        self.assertEqual(stats["licencaConferida"], "CC BY 4.0")
        self.assertEqual([r["idioma"] for r in regs], ["fr"])
        self.assertIn("incertitude", regs[0]["textoOriginal"])
        self.assertNotIn("uncertainty", regs[0]["textoOriginal"])
        _, todos, _ = self._coletar("bipm-si9-fr", "fr")
        self.assertEqual(len(todos), 2)  # sem a faixa, a página em inglês entraria como se fosse francês

    def test_dominio_publico_e_cc_by_sa(self):
        _, regs, stats = self._coletar("niosh-2007-107", "en")
        self.assertEqual(stats["licencaConferida"], "domínio público")
        self.assertTrue(regs)
        self.assertEqual({r["licenca"] for r in regs}, {"domínio público"})
        _, regs, stats = self._coletar("paadopt-quimica-lab-2023", "en")
        self.assertEqual(stats["licencaConferida"], "CC BY-SA 4.0")
        self.assertEqual({r["fontes"][0]["licenca"] for r in regs}, {"CC BY-SA 4.0"})

    def test_ficha_trocada_recusa_a_obra(self):
        livro = dict(next(l for l in LA.ler_catalogo() if l["id"] == "bipm-si9-en"), urlPdf="https://example.org/obra.pdf")
        http = _FakeHttp({livro["urlPdf"]: _FakeResp(200, b"%PDF-fake")})
        for ficha, trecho in ((FICHA_NC, "restritiva"), (FICHA_ANTI_IA, "restritiva"), ("All rights reserved.", "não encontrada"),
                              (FIXTURE["fichas"]["paadopt-quimica-lab-2023"], "difere")):
            with mock.patch.object(LA, "PdfReader", _reader(_paginas_fixture("en", ficha))):
                regs, stats = LA.coletar_livro(http, livro, "2026-12-11", log=lambda *_: None)
            self.assertEqual(regs, [], ficha)
            self.assertIn(trecho, stats["motivo"], ficha)


class LimitesTest(unittest.TestCase):
    def _regs(self, n, com_tema=()):
        return [{"id": f"r{i:03d}", "temas": (["t"] if i in com_tema else [])} for i in range(n)]

    def test_teto_por_obra_espacado_e_deterministico(self):
        regs = self._regs(100)
        a = LA.escolher_trechos(regs, 10)
        self.assertEqual([r["id"] for r in a], [f"r{i:03d}" for i in range(0, 100, 10)])
        self.assertEqual(a, LA.escolher_trechos(regs, 10))
        self.assertEqual(LA.escolher_trechos(regs, None), regs)
        self.assertEqual(LA.escolher_trechos(regs, 500), regs)
        self.assertEqual(LA.escolher_trechos(regs, 0), [])

    def test_trechos_com_tema_tem_prioridade(self):
        regs = self._regs(50, com_tema={3, 17, 40})
        ids = [r["id"] for r in LA.escolher_trechos(regs, 5)]
        self.assertEqual(len(ids), 5)
        for i in ("r003", "r017", "r040"):
            self.assertIn(i, ids)
        self.assertEqual(ids, sorted(ids))

    def test_max_trechos_do_catalogo_vence_o_padrao_do_build(self):
        livro = dict(OBRA_PT, maxTrechos=1)
        http = _FakeHttp({livro["urlPdf"]: _FakeResp(200, b"%PDF-fake")})
        with mock.patch.object(LA, "PdfReader", _reader(PAGINAS)):
            regs, stats = LA.coletar_livro(http, livro, "2026-12-11", log=lambda *_: None, max_trechos=80)
        self.assertEqual(len(regs), 1)
        self.assertEqual((stats["trechos"], stats["trechosDisponiveis"]), (1, 2))

    def test_secoes_com_o_mesmo_titulo_nao_repetem_id(self):
        paginas = [(1, "1 Resumo\n\n" + P1), (2, "2 Outra\n\n" + P2), (3, "1 Resumo\n\n" + P2 + " Mais uma frase para diferenciar o trecho.")]
        livro = dict(OBRA_PT)
        regs = LA.registros_do_livro(livro, LA.secoes_do_pdf(paginas), "2026-12-11")
        ids = [r["id"] for r in regs]
        self.assertEqual(len(ids), 3)
        self.assertEqual(len(set(ids)), 3)

    def test_cabecalho_corrido_repetido_nao_abre_secao_nova(self):
        paginas = [(1, "CAPÍTULO 2 SISTEMAS\n" + P1), (2, "CAPÍTULO 2 SISTEMAS\n" + P2)]
        secoes = LA.secoes_do_pdf(paginas)
        self.assertEqual([s["nome"] for s in secoes], ["CAPÍTULO 2 SISTEMAS"])
        self.assertEqual([p["numero"] for p in secoes[0]["paginas"]], [1, 2])

    def test_prosa_ok(self):
        self.assertTrue(LA.prosa_ok(P1))
        self.assertFalse(LA.prosa_ok("1 Introdução . . . . . . . . . . 12 " * 8))
        self.assertFalse(LA.prosa_ok("12,5 13,7 18,2 25,0 31,4 44,1 0,5 0,7 1,2 2,5 " * 12))
        self.assertFalse(LA.prosa_ok(P1 + " Wewillconsiderasingleporouselectrodeandneglecttheactivation of it."))
        self.assertTrue(LA.prosa_ok(P1 + " Na proporção de 2:1 em volume."))
        # crédito de figura de terceiro com licença própria não entra como trecho da obra
        self.assertFalse(LA.prosa_ok(P1 + ' "Volumetric flask.jpg" by Fulano is licensed under CC BY-SA 3.0.'))
        self.assertFalse(LA.prosa_ok(P1 + " Na proporção de 2:1 em volume.", estrito=True))
        self.assertFalse(LA.prosa_ok(P1 + " Veja a Eq. (2.4) para o caso ideal.", estrito=True))

    def test_juntar_linhas_desfaz_hifen_e_mantem_enclise(self):
        self.assertEqual(LA.juntar_linhas(["Interna-", "tional License"]), "International License")
        self.assertEqual(LA.juntar_linhas(["utiliza-", "se a pipeta"]), "utiliza-se a pipeta")
        self.assertEqual(LA.juntar_linhas(["a ﬁeld of ﬂow ◆ ◆ ◆ ◆"]), "a field of flow")


class ColetarLivrosTest(unittest.TestCase):
    """coletar_livros (o que o build chama): uma obra que falha não derruba as outras; link nunca baixa."""

    def _catalogo(self, tmp, livros):
        arq = Path(tmp) / "catalogo.json"
        arq.write_text(json.dumps({"livros": livros}, ensure_ascii=False), encoding="utf-8")
        return arq

    def test_falha_de_uma_obra_nao_derruba_as_outras(self):
        import tempfile
        cat = {l["id"]: l for l in LA.ler_catalogo()}
        boa = dict(OBRA_PT)
        quebrada = dict(OBRA_PT_2)
        fora_do_ar = dict(cat["bipm-si9-en"])
        so_link = dict(cat["harvey-analytical-2-1"])
        http = _FakeHttp({boa["urlPdf"]: _FakeResp(200, b"%PDF-boa"), quebrada["urlPdf"]: _FakeResp(200, b"%PDF-quebrada"),
                          fora_do_ar["urlPdf"]: _FakeResp(404, b"")})

        def leitor(corpo):
            if b"quebrada" in corpo.getvalue():
                raise ValueError("PDF corrompido")
            return _FakeReader(PAGINAS)

        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(LA, "PdfReader", leitor):
            por_fonte, stats = LA.coletar_livros(http, "2026-12-11", catalogo=self._catalogo(tmp, [quebrada, fora_do_ar, so_link, boa]),
                                                 log=lambda *_: None)
        self.assertEqual(list(por_fonte), ["livros-exemplo"])
        self.assertEqual(len(por_fonte["livros-exemplo"]), 2)
        self.assertIn("ilegível", stats["obra-pt-2"]["motivo"])
        self.assertIn("404", stats["bipm-si9-en"]["motivo"])
        self.assertIn("só link", stats["harvey-analytical-2-1"]["motivo"])
        self.assertEqual(stats["obra-pt"]["trechos"], 2)
        self.assertNotIn(so_link["url"], http.urls)

    def test_catalogo_real_nao_toca_nas_obras_so_link(self):
        """Com o catálogo de verdade: as obras rebaixadas (EDUNILA 73 e 67, USP 625) e as demais só link não geram requisição nem
        trecho, e o motivo do rebaixamento vai para as stats do build."""
        cat = {l["id"]: l for l in LA.ler_catalogo()}

        class _Tudo404:
            def __init__(self):
                self.urls = []

            def get(self, url, **kw):
                self.urls.append(url)
                return _FakeResp(404, b"")

        http = _Tudo404()
        with mock.patch.object(LA, "PdfReader", _reader(PAGINAS)):
            por_fonte, stats = LA.coletar_livros(http, "2026-12-11", log=lambda *_: None)
        self.assertEqual(por_fonte, {})
        self.assertTrue(http.urls)  # as obras de trechos foram tentadas
        self.assertFalse([u for u in http.urls if "unila" in u or "/625" in u], http.urls)
        for lid in REBAIXADAS + SO_LINK:
            self.assertEqual(stats[lid]["trechos"], 0, lid)
            self.assertTrue(stats[lid]["motivo"].startswith("só link"), lid)
            self.assertNotIn(cat[lid]["url"], http.urls, lid)
        for lid in REBAIXADAS:
            self.assertIn("11/12/2026", stats[lid]["motivo"], lid)
        self.assertIn("reserva todos os direitos", stats["unila-73"]["motivo"])
        self.assertIn("não traz licença", stats["usp-625"]["motivo"])

    def test_erro_inesperado_na_extracao_vira_motivo(self):
        import tempfile
        boa = dict(OBRA_PT)
        http = _FakeHttp({boa["urlPdf"]: _FakeResp(200, b"%PDF-boa")})
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(LA, "PdfReader", _reader(PAGINAS)), \
                mock.patch.object(LA, "secoes_do_pdf", side_effect=RuntimeError("bug")):
            por_fonte, stats = LA.coletar_livros(http, "2026-12-11", catalogo=self._catalogo(tmp, [boa]), log=lambda *_: None)
        self.assertEqual(por_fonte, {})
        self.assertIn("erro na extração", stats["obra-pt"]["motivo"])

    def test_portal_que_so_mostra_o_visualizador_vira_download(self):
        livro = next(l for l in LA.ler_catalogo() if l["id"] == "usp-1010")
        html = ('<a href="https://livrosabertos.abcd.usp.br/portaldelivrosUSP/pt_BR/catalog/book/1010">obra</a>'
                '<a href="https://livrosabertos.abcd.usp.br/portaldelivrosUSP/pt_BR/catalog/view/1010/925/3409">PDF</a>')
        http = _FakeHttp({livro["url"]: _FakeResp(200, html.encode("utf-8"))})
        self.assertEqual(LA.descobrir_pdf(http, livro),
                         "https://livrosabertos.abcd.usp.br/portaldelivrosUSP/pt_BR/catalog/download/1010/925/3409")
        http = _FakeHttp({livro["url"]: _FakeResp(200, b'<a href="/sobre">sobre</a>')})
        with self.assertRaises(RuntimeError):
            LA.descobrir_pdf(http, livro)

    def test_padrao_pdf_escolhe_o_pdf_da_obra_na_pagina(self):
        livro = next(l for l in LA.ler_catalogo() if l["id"] == "paadopt-quimica-lab-2023")
        html = ('<a href="https://milneopentextbooks.org/wp-content/uploads/OpenSUNYTextbookReviewGuide.pdf">guia</a>'
                '<a href="https://paadopt.org/wp-content/uploads/2023/04/AlbertReview.pdf">parecer</a>'
                '<a href="https://paadopt.org/wp-content/uploads/2025/12/Chemistry-Techniques-DAlbert-20251118-1.pdf">PDF</a>')
        http = _FakeHttp({livro["url"]: _FakeResp(200, html.encode("utf-8"))})
        self.assertEqual(LA.descobrir_pdf(http, livro),
                         "https://paadopt.org/wp-content/uploads/2025/12/Chemistry-Techniques-DAlbert-20251118-1.pdf")


class ConflitoDeReservaTest(unittest.TestCase):
    """Gate endurecido em 12/12/2026: licença aberta + "todos os direitos reservados" nas primeiras páginas do mesmo PDF = só link,
    salvo exceção documentada no catálogo (`reservasAceitas`). Página do corpo com reserva de terceiro não rende trecho."""
    RESERVA = "Todos os direitos reservados. Nenhuma parte desta obra poderá ser reproduzida sem autorização da editora."
    MARCA = ("The publisher name and logo are registered trademarks, all rights reserved; the text of this book is licensed "
             "under the Creative Commons Attribution 4.0 International License.")

    def test_licenca_aberta_com_reserva_na_ficha_recusa(self):
        for paginas in ([(1, "capa"), (2, FICHA_BY + "\n" + self.RESERVA)],            # na mesma página
                        [(1, "capa"), (2, self.RESERVA), (3, FICHA_BY)],                # reserva antes da licença
                        [(1, "capa"), (2, FICHA_BY), (7, "© 2022 Editora. All rights reserved.")],  # reserva depois da licença
                        [(1, "capa"), (2, FICHA_BY), (3, "©2022Editora.AllRightsReserved.")]):     # palavras coladas pela extração
            conf = LA.conferir_licenca(paginas, "CC BY 4.0")
            self.assertFalse(conf["ok"], paginas)
            self.assertTrue(conf["conflito"])
            self.assertIn("conflito", conf["motivo"])
            self.assertIn("só link", conf["motivo"])
            self.assertEqual(conf["detectada"], "CC BY 4.0")
        self.assertEqual(LA.conferir_licenca([(1, "capa"), (2, self.RESERVA), (3, FICHA_BY)], "CC BY 4.0")["pagina"], 2)
        # o mesmo para as outras licenças do gate
        self.assertTrue(LA.conferir_licenca([(1, FICHA_BY_SA), (2, self.RESERVA)], "CC BY-SA 4.0")["conflito"])
        self.assertTrue(LA.conferir_licenca([(1, FICHA_30), (2, self.RESERVA)], "CC BY 3.0 BR")["conflito"])
        pd = "This document is in the public domain and may be freely copied or reprinted."
        self.assertTrue(LA.conferir_licenca([(1, pd), (5, "All rights reserved.")], "domínio público")["conflito"])
        self.assertTrue(LA.conferir_licenca([(1, "All rights reserved."), (5, pd)], "domínio público")["conflito"])

    def test_reserva_fora_das_primeiras_paginas_nao_e_conflito_de_ficha(self):
        paginas = [(1, "capa"), (2, FICHA_BY)] + [(i, "texto") for i in range(3, 9)] + [(9, self.RESERVA)]
        conf = LA.conferir_licenca(paginas, "CC BY 4.0")
        self.assertTrue(conf["ok"])
        self.assertNotIn("conflito", conf)

    def test_excecao_documentada_no_catalogo(self):
        paginas = [(1, "capa"), (2, self.MARCA)]
        self.assertTrue(LA.conferir_licenca(paginas, "CC BY 4.0")["conflito"])  # sem exceção: recusa
        aceita = [{"trecho": "The publisher name and logo are registered trademarks, all rights reserved",
                   "motivo": "reserva só de nome e logotipo; a mesma frase diz que o texto está sob CC BY 4.0"}]
        conf = LA.conferir_licenca(paginas, "CC BY 4.0", aceita)
        self.assertTrue(conf["ok"])
        self.assertEqual((conf["detectada"], conf["pagina"]), ("CC BY 4.0", 2))
        # caixa, pontuação e espaços do PDF não importam; outra reserva no mesmo PDF não é coberta
        colado = [(1, "capa"), (2, self.MARCA.upper().replace(" ", "  "))]
        self.assertTrue(LA.conferir_licenca(colado, "CC BY 4.0", aceita)["ok"])
        self.assertTrue(LA.conferir_licenca(paginas + [(3, self.RESERVA)], "CC BY 4.0", aceita)["conflito"])
        # exceção vaga não vale: o trecho tem de identificar a frase (20 letras ou mais) e estar junto da reserva
        for ruim in ([{"trecho": "all rights reserved"}], [{"trecho": "rights"}], [{"trecho": ""}], [{}], ["texto"], None,
                     [{"trecho": "uma frase que não está neste PDF de jeito nenhum"}]):
            self.assertTrue(LA.conferir_licenca(paginas, "CC BY 4.0", ruim)["conflito"], ruim)
        # a exceção não dispensa a licença nem cobre NC/ND
        self.assertFalse(LA.conferir_licenca([(1, self.MARCA.replace("Creative Commons", "Some"))], "CC BY 4.0", aceita)["ok"])
        self.assertIn("restritiva", LA.conferir_licenca([(1, FICHA_NC), (2, self.MARCA)], "CC BY 4.0", aceita)["motivo"])

    def test_coleta_recusa_conflito_e_aceita_excecao_do_catalogo(self):
        paginas = [PAGINAS[0], self.MARCA] + PAGINAS[2:]
        http = _FakeHttp({OBRA_PT["urlPdf"]: _FakeResp(200, b"%PDF-fake")})
        with mock.patch.object(LA, "PdfReader", _reader(paginas)):
            regs, stats = LA.coletar_livro(http, dict(OBRA_PT), "2026-12-12", log=lambda *_: None)
            self.assertEqual(regs, [])
            self.assertIn("conflito", stats["motivo"])
            livro = dict(OBRA_PT, reservasAceitas=[{"trecho": "name and logo are registered trademarks, all rights reserved",
                                                    "motivo": "reserva só da marca"}])
            regs, stats = LA.coletar_livro(http, livro, "2026-12-12", log=lambda *_: None)
        self.assertEqual(stats["motivo"], "")
        self.assertEqual(len(regs), 2)

    def test_pagina_do_corpo_com_reserva_de_terceiro_nao_rende_trecho(self):
        # caso CPSC/NIOSH 2007-107: p. 29 a 31 reproduzem material da Flinn Scientific com "All Rights Reserved"
        flinn = ("Suggested Shelf Storage Pattern\n\n" + P2 + "\n\n© 2006, Flinn Scientific, Inc. All Rights Reserved. Reproduction for "
                 "one-time use with permission from Flinn Scientific, Inc. No part of this material may be reproduced.")
        paginas = PAGINAS[:3] + [""] * 6 + [flinn, "2 Medidas\n\n" + P2] + PAGINAS[4:]  # a reserva fica na p. 10, fora da ficha
        http = _FakeHttp({OBRA_PT["urlPdf"]: _FakeResp(200, b"%PDF-fake")})
        avisos = []
        with mock.patch.object(LA, "PdfReader", _reader(paginas)):
            regs, stats = LA.coletar_livro(http, dict(OBRA_PT), "2026-12-12", log=avisos.append)
        self.assertEqual(stats["motivo"], "")  # a obra continua valendo: a reserva é de material de terceiro, fora da ficha
        self.assertEqual(stats["paginasComReservaDeTerceiros"], [10])
        self.assertEqual([r["pagina"] for r in regs], [3, 11])
        self.assertFalse([r for r in regs if "Flinn" in r["textoOriginal"] or "Shelf Storage" in r["textoOriginal"]])
        self.assertTrue(any("reserva de direitos de terceiros" in a for a in avisos))
        # sem a página reservada o resultado não muda em nada
        with mock.patch.object(LA, "PdfReader", _reader(PAGINAS)):
            _, limpo = LA.coletar_livro(http, dict(OBRA_PT), "2026-12-12", log=lambda *_: None)
        self.assertEqual(limpo["paginasComReservaDeTerceiros"], [])

    def test_fichas_reais_nao_tem_conflito_e_o_catalogo_registra_a_conferencia(self):
        por_id = {l["id"]: l for l in LA.ler_catalogo()}
        for lid, ficha in FIXTURE["fichas"].items():
            self.assertEqual(LA.reservas_de_direitos([(1, ficha)]), [], lid)
        for l in por_id.values():
            self.assertFalse(l.get("reservasAceitas"), l["id"])  # nenhuma obra precisa de exceção hoje (conferência de 12/12/2026)
            if l["coleta"] == "trechos":
                self.assertIn("12/12/2026", l["conflitoReservaConferidoEm"], l["id"])
        self.assertIn("Flinn Scientific", por_id["niosh-2007-107"]["conflitoReservaConferidoEm"])
        self.assertIn("não conferido", por_id["educapes-203562"]["conflitoReservaConferidoEm"])


class PdfVazioTest(unittest.TestCase):
    """eduCAPES 203562 (12/12/2026): o servidor responde HTTP 200 com 0 byte no arquivo do PDF."""

    def test_pdf_vazio_tem_motivo_proprio_e_nao_rende_trecho(self):
        edu = next(l for l in LA.ler_catalogo() if l["id"] == "educapes-203562")
        self.assertTrue(edu["url"].startswith("https://educapes.capes.gov.br/"))  # o site redireciona http para https
        self.assertEqual(F.POR_ID["educapes-203562"]["url"], edu["url"])
        self.assertEqual(edu["coleta"], "trechos")  # continua aprovada: entra sozinha quando o servidor entregar o arquivo
        url_pdf = "https://educapes.capes.gov.br/bitstream/capes/203562/2/Pr%c3%a1tica%20Pedag%c3%b3gica%20em%20Qu%c3%admica.pdf"
        html = '<a href="/bitstream/capes/203562/2/Pr%c3%a1tica%20Pedag%c3%b3gica%20em%20Qu%c3%admica.pdf">PDF</a>'
        http = _FakeHttp({edu["url"]: _FakeResp(200, html.encode("utf-8")), url_pdf: _FakeResp(200, b"")})
        with mock.patch.object(LA, "PdfReader", _reader(PAGINAS)):
            regs, stats = LA.coletar_livro(http, edu, "2026-12-12", log=lambda *_: None)
        self.assertEqual(regs, [])
        self.assertIn("PDF vazio", stats["motivo"])
        self.assertIn("0 byte", stats["motivo"])
        self.assertEqual(http.urls, [edu["url"], url_pdf])


if __name__ == "__main__":
    unittest.main()