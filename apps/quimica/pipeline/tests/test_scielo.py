# -*- coding: utf-8 -*-
"""Testes offline do coletor SciELO via OpenAlex (Química Nova e Polímeros — estritamente CC BY 4.0)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import coleta_scielo as SC  # noqa: E402


class _FakeResp:
    def __init__(self, status, data):
        self.status = status
        self._data = data

    def json(self):
        return self._data


class _FakeHttp:
    def __init__(self, results):
        self.results = results

    def get(self, url, params=None, cabecalhos=None):
        return _FakeResp(200, {"results": self.results})


def _inv(texto):
    d = {}
    for i, w in enumerate(texto.split()):
        d.setdefault(w, []).append(i)
    return d


class ScieloTest(unittest.TestCase):
    def test_licenca_e_reconstrucao(self):
        self.assertTrue(SC._licenca_ok({"primary_location": {"license": "cc-by"}}))
        self.assertFalse(SC._licenca_ok({"primary_location": {"license": "cc-by-nc"}}))
        self.assertFalse(SC._licenca_ok({"primary_location": {"license": "cc-by-nd"}}))
        self.assertEqual(SC.reconstruir_abstract({"Química": [0], "analítica": [1], "moderna": [2]}), "Química analítica moderna")

    def test_coleta_filtra_licenca_ano_e_portugues(self):
        resumo_pt = (
            "Este artigo de revisão apresenta os princípios fundamentais da titulação potenciométrica "
            "e da espectrofotometria UV-Vis aplicadas para análise ambiental de águas naturais e soluções, "
            "discutindo propriedades químicas, limites de detecção e aplicações em laboratório."
        )
        works = [
            {
                "doi": "https://doi.org/10.21577/0100-4042.20230001",
                "title": "Titulação potenciométrica em análise ambiental",
                "publication_year": 2023,
                "primary_location": {"license": "cc-by"},
                "authorships": [{"author": {"display_name": "Maria Silva"}}],
                "abstract_inverted_index": _inv(resumo_pt),
                "keywords": [{"display_name": "titulação potenciométrica"}],
            },
            {
                "doi": "https://doi.org/10.21577/0100-4042.20230002",
                "title": "Artigo NC rejeitado",
                "publication_year": 2023,
                "primary_location": {"license": "cc-by-nc"},
                "abstract_inverted_index": _inv(resumo_pt),
            },
            {
                "doi": "https://doi.org/10.21577/0100-4042.20150001",
                "title": "Artigo antigo rejeitado",
                "publication_year": 2015,
                "primary_location": {"license": "cc-by"},
                "abstract_inverted_index": _inv(resumo_pt),
            },
        ]
        regs = SC.coletar_revista(_FakeHttp(works), SC.REVISTAS[0], "2026-12-07", maximo=5, log=lambda *_: None)
        self.assertEqual(len(regs), 1)
        r = regs[0]
        self.assertEqual(r["licenca"], "CC BY 4.0")
        self.assertEqual(r["idioma"], "pt")
        self.assertEqual(r["url"], "https://doi.org/10.21577/0100-4042.20230001")
        self.assertIn("Maria Silva", r["autores"])
        self.assertTrue(r["id"].startswith("scielo-qn-"))


if __name__ == "__main__":
    unittest.main()
