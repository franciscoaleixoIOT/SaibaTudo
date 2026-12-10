# -*- coding: utf-8 -*-
import json
import sys
import unittest
from pathlib import Path
from unittest import mock

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "pipeline"))

import coleta_wikimedia as WM  # noqa: E402
import quimica_util as Q  # noqa: E402

CORRIGIDOS = {
    "Voltametria": "Voltamperometria",
    "Clorofluorocarbono": "Clorofluorocarboneto",
    "Bifenila policlorada": "Bifenilpoliclorado",
    "Poluente orgânico persistente": "Poluentes orgânicos persistentes",
    "Dioxina": "Dibenzodioxinas policloradas",
    "Cadeia de transporte de elétrons": "Cadeia respiratória",
    "Leis de Fick": "Lei de Fick",
    "Fluência (materiais)": "Fluência",
    "Termofixo": "Termofixos",
    "Rearranjo molecular": "Reação de transposição",
    "Retrossíntese": "Análise retrossintética",
    "Ficha de informações de segurança de produtos químicos": "FISPQ",
}
AREAS_NOVAS = {"superior-analitica", "superior-materiais-energia", "superior-organica-avancada", "quimica-aplicada", "quimica-nuclear"}


class TestTitulosFixos(unittest.TestCase):
    def test_titulos_corrigidos(self):
        for errado, certo in CORRIGIDOS.items():
            self.assertIn(certo, WM.FIXOS_CONCEITOS)
            self.assertNotIn(errado, WM.FIXOS_CONCEITOS)
        self.assertEqual(WM.SOBRESCRITAS["ficha de seguranca"], ["FISPQ"])

    def test_sem_titulos_repetidos(self):
        slugs = [WM.slug(t) for t in WM.FIXOS_CONCEITOS]
        self.assertEqual(sorted({s for s in slugs if slugs.count(s) > 1}), [])


class TestBuscaDeReserva(unittest.TestCase):
    def test_so_aceita_resultado_de_quimica_com_todas_as_palavras(self):
        paginas = {
            "Banda": {"title": "Banda", "extract": "Conjunto musical."},
            "Série espectroquímica": {"title": "Série espectroquímica",
                                      "extract": "Em química, ordena cada ligante pelo desdobramento no composto."},
        }
        with mock.patch.object(WM, "pesquisar", return_value=list(paginas)), \
                mock.patch.object(WM, "paginas_intro", return_value=paginas):
            self.assertEqual(WM.buscar_artigo(None, "Série espectroquímica")["title"], "Série espectroquímica")
            self.assertIsNone(WM.buscar_artigo(None, "Catálise homogênea"))

    def test_sem_resultado(self):
        with mock.patch.object(WM, "pesquisar", return_value=[]):
            self.assertIsNone(WM.buscar_artigo(None, "Série de decaimento"))


class TestMapaDeTemas(unittest.TestCase):
    def setUp(self):
        self.mapa = json.loads((RAIZ / "dataset" / "topicos.json").read_text(encoding="utf-8"))

    def test_schema(self):
        areas = self.mapa["areas"]
        self.assertEqual(len({a["id"] for a in areas}), len(areas))
        temas = [t for a in areas for t in a["temas"]]
        self.assertEqual(len({t["id"] for t in temas}), len(temas))
        for a in areas:
            self.assertEqual(set(a), {"id", "nome", "nivel", "temas"}, a["id"])
            self.assertIn(a["nivel"], self.mapa["niveis"])
            self.assertTrue(a["temas"], a["id"])
        for t in temas:
            self.assertEqual(set(t), {"id", "nome", "chaves"}, t["id"])
            self.assertTrue(t["chaves"], t["id"])
            normalizadas = [Q.norm(c) for c in t["chaves"]]
            self.assertTrue(all(normalizadas), t["id"])
            self.assertEqual(len(set(normalizadas)), len(normalizadas), t["id"])

    def test_areas_novas_e_fora_de_escopo(self):
        self.assertLessEqual(AREAS_NOVAS, {a["id"] for a in self.mapa["areas"]})
        self.assertIn("rotas de síntese de explosivos/propelentes/pirotecnia", self.mapa["foraDeEscopo"])


if __name__ == "__main__":
    unittest.main()
