# -*- coding: utf-8 -*-
"""Testes offline do coletor de livros abertos (catálogo, conferência de licença no PDF, extração e estrutura dos trechos).
pypdf é mockado: nenhum PDF real é baixado nem lido da rede."""
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import coleta_livros_abertos as LA  # noqa: E402
import fontes as F  # noqa: E402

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

    def test_seis_obras_aprovadas_com_campos_obrigatorios(self):
        self.assertEqual(set(self.por_id), {"unila-73", "unila-67", "usp-1584", "usp-625", "usp-1010", "educapes-203562"})
        for l in self.livros:
            for k in ("id", "titulo", "autor", "url", "licenca", "idioma", "pasta", "fonte"):
                self.assertIn(k, l, l["id"])
            self.assertTrue(l["url"].startswith("http"), l["id"])

    def test_licencas_aprovadas_sem_nc_nd(self):
        self.assertEqual([l["licenca"] for l in self.livros],
                         ["CC BY 4.0", "CC BY 4.0", "CC BY 4.0", "CC BY 4.0", "CC BY-SA 4.0", "CC BY 3.0 BR"])
        for l in self.livros:
            self.assertNotIn("NC", l["licenca"])
            self.assertNotIn("ND", l["licenca"])

    def test_pasta_sa_separada_e_educapes_com_trechos(self):
        self.assertEqual(self.por_id["usp-1010"]["pasta"], "cc-by-sa")
        self.assertEqual(self.por_id["usp-1010"]["fonte"], "livros-usp-sa")
        for lid in ("unila-73", "unila-67", "usp-1584", "usp-625", "educapes-203562"):
            self.assertEqual(self.por_id[lid]["pasta"], "cc-by")
            self.assertEqual(self.por_id[lid]["coleta"], "trechos")

    def test_fontes_registradas_com_politica(self):
        for l in self.livros:
            self.assertIn(l["fonte"], F.POR_ID, l["id"])
            self.assertEqual(F.POR_ID[l["fonte"]]["licenca"], l["licenca"], l["id"])
        for fid in ("livros-unila", "livros-usp-by", "livros-usp-sa", "educapes-203562"):
            f = F.POR_ID[fid]
            self.assertEqual(f["uso"], "textos")
            self.assertEqual((f["exibir"], f["dataset"], f["treino"]), ("sim", "sim", "sim"))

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
        for fora in ("CC BY 3.0 BR", "CC BY 3.0", "CC BY 2.5", "CC BY-SA 3.0", "CC BY-NC-SA 3.0 BR", "CC BY-NC 4.0"):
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
        self.livro = next(l for l in LA.ler_catalogo() if l["id"] == "unila-73")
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
            self.assertTrue(r["id"].startswith("unila-73-"))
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

    def _educapes(self, ficha):
        edu = next(l for l in LA.ler_catalogo() if l["id"] == "educapes-203562")
        url_pdf = "http://educapes.capes.gov.br/bitstream/handle/capes/203562/pratica.pdf?sequence=1"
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
        livro = next(l for l in LA.ler_catalogo() if l["id"] == "usp-625")
        html = '<html><a href="/portaldelivrosUSP/catalog/download/625/900/1234">PDF</a></html>'
        http = _FakeHttp({livro["url"]: _FakeResp(200, html.encode("utf-8"))})
        self.assertEqual(LA.descobrir_pdf(http, livro),
                         "https://www.livrosabertos.abcd.usp.br/portaldelivrosUSP/catalog/download/625/900/1234")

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
        livro = next(l for l in LA.ler_catalogo() if l["id"] == "usp-625")
        url_pdf = "https://www.livrosabertos.abcd.usp.br/portaldelivrosUSP/catalog/download/625/900/1234"
        html = f'<a href="{url_pdf}">PDF</a>'
        http = _FakeHttp({livro["url"]: _FakeResp(200, html.encode("utf-8")),
                          url_pdf: _FakeResp(200, b"%PDF-fake")})
        with mock.patch.object(LA, "PdfReader", _reader(PAGINAS, {"/Author": "Maria Silva"})):
            regs, stats = LA.coletar_livro(http, livro, "2026-12-10", log=lambda *_: None)
        self.assertEqual(stats["motivo"], "")
        self.assertTrue(regs)
        self.assertEqual(regs[0]["autores"], "Maria Silva")
        self.assertEqual(http.urls, [livro["url"], url_pdf])


if __name__ == "__main__":
    unittest.main()