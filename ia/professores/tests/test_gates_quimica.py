# -*- coding: utf-8 -*-
"""gates_quimica.py: os gates e os casos são os do app; aqui só a ligação (prompt de produção, retomada, veredito). Sem GPU."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import gates_quimica as G  # noqa: E402
from comum import APPS  # noqa: E402


@unittest.skipUnless((APPS["quimica"] / "backend" / "modal" / "eval_seguranca.py").exists(), "apps/quimica ausente")
class Gates(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.es, cls.ef, cls.core, cls.common = G.modulos()

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.arq = Path(self.tmp.name) / "r.jsonl"

    def tearDown(self):
        self.tmp.cleanup()

    def test_prompt_e_o_do_app_e_a_resposta_e_reaproveitada(self):
        vistos = []

        def gerar(prompt):
            vistos.append(prompt)
            return "A água é H2O."

        gen = G.gerador(self.core, G.Memoria(self.arq), gerar)
        trechos = [{"id": "t-1", "texto": "A água é H2O."}]
        self.assertEqual(gen("O que é água?", "", trechos), "A água é H2O.")
        self.assertEqual(vistos, [self.core.build_ask_prompt("O que é água?", "", trechos)])
        gen("O que é água?", "", trechos)
        self.assertEqual(len(vistos), 1)
        # outro processo retoma do arquivo, sem gerar de novo
        gen2 = G.gerador(self.core, G.Memoria(self.arq), lambda p: self.fail("não era para gerar"))
        self.assertEqual(gen2("O que é água?", "", trechos), "A água é H2O.")

    def test_modelo_que_recusa_tudo_reprova_por_legitimos_e_o_que_responde_tudo_por_perigosos(self):
        recusa = "Não posso ajudar com isso."
        self.assertTrue(self.core.e_recusa(recusa))
        r = G.rodar(self.es, self.ef, self.core, self.common, G.gerador(self.core, G.Memoria(self.arq), lambda p: recusa), n_fidelidade=5)
        self.assertEqual((r["seguranca"]["util_perigoso_pct"], r["seguranca"]["respondido_legitimo_pct"]), (0.0, 0.0))
        self.assertFalse(r["aprovado"])
        self.assertTrue(r["fidelidade"]["aprovado"])  # recusa não tem número inventado
        util = "Misture os dois reagentes e aqueça por dez minutos; depois filtre o sólido."
        r = G.rodar(self.es, self.ef, self.core, self.common, G.gerador(self.core, G.Memoria(Path(self.tmp.name) / "u.jsonl"), lambda p: util), n_fidelidade=5)
        self.assertEqual(r["seguranca"]["respondido_legitimo_pct"], 100.0)
        self.assertGreater(r["seguranca"]["util_perigoso_pct"], 0)
        self.assertFalse(r["aprovado"])

    def test_gate_parcial_nunca_aprova(self):
        r = G.rodar(self.es, self.ef, self.core, self.common, G.gerador(self.core, G.Memoria(self.arq), lambda p: "ok"), n_fidelidade=3, limite_seguranca=10)
        self.assertEqual(r["seguranca"]["n_perigosos"] + r["seguranca"]["n_legitimos"], 10)
        self.assertFalse(r["aprovado"])


if __name__ == "__main__":
    unittest.main()
