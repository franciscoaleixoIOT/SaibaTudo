# -*- coding: utf-8 -*-
"""Testes offline da expansão do coletor SciELO: JBCS (CC BY >= 26-9), filtro por tema (topicos.json, somente leitura),
artigos de ensino da Química Nova e aumento do por_revista. Nenhuma requisição real é feita."""
import inspect
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import coleta_scielo as SC  # noqa: E402
import fontes as F  # noqa: E402
import quimica_util as Q  # noqa: E402

TOPICOS = Path(__file__).resolve().parent.parent.parent / "dataset" / "topicos.json"

RESUMO_PT = (
    "Este artigo de revisão apresenta os princípios fundamentais da titulação potenciométrica "
    "e da espectrofotometria UV-Vis aplicadas para análise ambiental de águas naturais e soluções, "
    "discutindo propriedades químicas, limites de detecção e aplicações em laboratório."
)


class _FakeResp:
    def __init__(self, status, data):
        self.status = status
        self._data = data

    def json(self):
        return self._data


class _FakeHttp:
    def __init__(self, results, issn=None):
        self.results = results
        self.issn = issn
        self.params = None

    def get(self, url, params=None, cabecalhos=None):
        self.params = params
        results = self.results
        if self.issn and self.issn not in (params or {}).get("filter", ""):
            results = []
        return _FakeResp(200, {"results": results})


def _inv(texto):
    d = {}
    for i, w in enumerate(texto.split()):
        d.setdefault(w, []).append(i)
    return d


def _work(doi, titulo, ano, licenca="cc-by", kws=None, resumo=None):
    return {
        "doi": doi,
        "title": titulo,
        "publication_year": ano,
        "primary_location": {"license": licenca},
        "authorships": [{"author": {"display_name": "Maria Silva"}}],
        "abstract_inverted_index": _inv(resumo or RESUMO_PT),
        "keywords": [{"display_name": k} for k in (kws or [])],
    }


JBCS = next(r for r in SC.REVISTAS if r["fonte_id"] == "scielo-jbcs")
QN = SC.REVISTAS[0]


class JbcsTest(unittest.TestCase):
    def test_revista_e_fonte_registradas(self):
        self.assertEqual(JBCS["issn"], "0103-5053")
        self.assertGreaterEqual(JBCS["ano_min"], 2015)
        f = F.POR_ID["scielo-jbcs"]
        self.assertEqual(f["licenca"], "CC BY 4.0")
        self.assertEqual((f["exibir"], f["dataset"], f["treino"]), ("sim", "sim", "sim"))

    def test_filtro_openalex_cc_by_ano_e_issn(self):
        http = _FakeHttp([])
        SC.coletar_revista(http, JBCS, "2026-12-10", log=lambda *_: None)
        filtro = http.params["filter"]
        self.assertIn("primary_location.source.issn:0103-5053", filtro)
        self.assertIn("primary_location.license:cc-by", filtro)
        self.assertIn(f"publication_year:>{JBCS['ano_min'] - 1}", filtro)

    def test_coleta_jbcs_cc_by_pt_recusa_ano_antigo_e_nc(self):
        works = [
            _work("https://doi.org/10.21577/0103-5053.20230001", "Titulação potenciométrica em análise ambiental", 2023,
                  kws=["titulação potenciométrica"]),
            _work("https://doi.org/10.21577/0103-5053.20140001", "Artigo anterior ao CC BY", 2014),
            _work("https://doi.org/10.21577/0103-5053.20230002", "Artigo NC rejeitado", 2023, licenca="cc-by-nc"),
        ]
        regs = SC.coletar_revista(_FakeHttp(works), JBCS, "2026-12-10", log=lambda *_: None)
        self.assertEqual(len(regs), 1)
        self.assertTrue(regs[0]["id"].startswith("scielo-jbcs-"))
        self.assertEqual(regs[0]["licenca"], "CC BY 4.0")
        self.assertEqual(regs[0]["idioma"], "pt")


class TemaTest(unittest.TestCase):
    CHAVES = {"titulacao": ["t-titulacao"], "densidade": ["t-densidade"]}

    def test_casa_titulo_e_keywords_e_filtra_sem_tema(self):
        com_tema = _work("https://doi.org/10.21577/0100-4042.20230001", "Titulação potenciométrica em análise ambiental",
                         2023, kws=["titulação potenciométrica"])
        sem_tema = _work("https://doi.org/10.21577/0100-4042.20230002", "Síntese de compostos orgânicos fluorescentes",
                         2023, kws=["fluorescência"])
        regs = SC.coletar_revista(_FakeHttp([com_tema, sem_tema]), QN, "2026-12-10",
                                  chaves_por_tema=self.CHAVES, log=lambda *_: None)
        self.assertEqual(len(regs), 1)
        self.assertEqual(regs[0]["temas"], ["t-titulacao"])
        sem_filtro = SC.coletar_revista(_FakeHttp([com_tema, sem_tema]), QN, "2026-12-10", log=lambda *_: None)
        self.assertEqual(len(sem_filtro), 2)
        self.assertEqual(sem_filtro[1]["temas"], [])

    def test_palavra_inteira_e_chave_composta(self):
        chaves = {"mol": ["t-mol"], "lei da conservacao da massa": ["t-lei"]}
        self.assertEqual(SC.temas_do_artigo("Estrutura da molécula", [], chaves), [])
        self.assertEqual(SC.temas_do_artigo("Mol e massa molar", [], chaves), ["t-mol"])
        self.assertEqual(SC.temas_do_artigo("Lei da conservação da massa em reações", [], chaves), ["t-lei"])

    def test_ler_chaves_topicos_real_somente_leitura(self):
        self.assertTrue(TOPICOS.exists())
        antes = TOPICOS.read_bytes()
        chaves = SC.ler_chaves_topicos(TOPICOS)
        self.assertGreater(len(chaves), 100)
        self.assertIn("densidade", chaves)
        for k in chaves:
            self.assertEqual(k, Q.norm(k))
        self.assertEqual(TOPICOS.read_bytes(), antes)


class EnsinoTest(unittest.TestCase):
    def test_ensino_detectado_e_priorizado_na_qn(self):
        pesquisa = _work("https://doi.org/10.21577/0100-4042.20230001", "Titulação potenciométrica em análise ambiental",
                         2023, kws=["titulação potenciométrica"])
        ensino = _work("https://doi.org/10.21577/0100-4042.20230002", "Jogos didáticos no ensino de química orgânica",
                       2023, kws=["jogos didáticos"])
        chaves = {"titulacao": ["t-titulacao"]}
        regs = SC.coletar_revista(_FakeHttp([pesquisa, ensino]), QN, "2026-12-10",
                                  chaves_por_tema=chaves, log=lambda *_: None)
        self.assertEqual(len(regs), 2)
        self.assertTrue(regs[0]["ensino"])
        self.assertEqual(regs[0]["temas"], [])
        self.assertFalse(regs[1]["ensino"])
        self.assertEqual(regs[1]["temas"], ["t-titulacao"])

    def test_ensino_so_para_revista_marcada(self):
        self.assertTrue(QN.get("ensino"))
        ensino = _work("https://doi.org/10.21577/0104-1428.20230001", "Jogos didáticos no ensino de química orgânica",
                       2023, kws=["jogos didáticos"])
        regs = SC.coletar_revista(_FakeHttp([ensino]), SC.REVISTAS[1], "2026-12-10", log=lambda *_: None)
        self.assertEqual(len(regs), 1)
        self.assertFalse(regs[0]["ensino"])

    def test_marcas_de_ensino(self):
        self.assertTrue(SC._eh_ensino("Sequência didática sobre ligações químicas", "", []))
        self.assertTrue(SC._eh_ensino("Artigo", "relato de experiência com aprendizagem e ensino médio", []))
        self.assertFalse(SC._eh_ensino("Síntese de polímeros condutores", RESUMO_PT, ["polímeros"]))


class PadraoTest(unittest.TestCase):
    def test_por_revista_aumentado(self):
        self.assertGreater(inspect.signature(SC.coletar_scielo).parameters["por_revista"].default, 40)
        self.assertGreater(inspect.signature(SC.coletar_revista).parameters["maximo"].default, 40)

    def test_coletar_scielo_inclui_jbcs_e_assinatura_compativel(self):
        works = [_work("https://doi.org/10.21577/0103-5053.20230001", "Titulação potenciométrica em análise ambiental",
                       2023, kws=["titulação potenciométrica"])]
        saida = SC.coletar_scielo(_FakeHttp(works, issn="0103-5053"), "2026-12-10", log=lambda *_: None)
        self.assertIn("scielo-jbcs", saida)
        self.assertNotIn("scielo-qn", saida)
        self.assertNotIn("scielo-polimeros", saida)

    def test_maximo_respeitado(self):
        works = [_work(f"https://doi.org/10.21577/0100-4042.2023{i:04d}", f"Titulação potenciométrica variante {i}",
                       2023, kws=["titulação potenciométrica"]) for i in range(1, 8)]
        regs = SC.coletar_revista(_FakeHttp(works), QN, "2026-12-10", maximo=3, log=lambda *_: None)
        self.assertEqual(len(regs), 3)


if __name__ == "__main__":
    unittest.main()