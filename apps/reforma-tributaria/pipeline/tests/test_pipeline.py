# -*- coding: utf-8 -*-
"""Testes do pipeline e da integridade/assinatura do pacote oficial da Reforma Tributária."""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import build as B  # noqa: E402
import regras as R  # noqa: E402
import sign as S  # noqa: E402


class PipelineReformaTest(unittest.TestCase):
    def test_regras_e_cronograma_2026_2033(self):
        reg = R.montar_regras("2026-12-07")
        anos = [x["ano"] for x in reg["cronogramaTransicao"]]
        self.assertEqual(anos, [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033])
        self.assertEqual(reg["aliquotaReferenciaEstimada"]["totalTravaPct"], 26.5)
        textos = R.montar_textos_oficiais("2026-12-07")
        self.assertGreaterEqual(len(textos), 10)
        self.assertTrue(all(t["licenca"] == "domínio público" for t in textos))

    def test_pacote_assinado_se_presente(self):
        if not (B.OUT_PADRAO / "manifest.json").exists():
            self.skipTest("pacote ainda não gerado")
        erros = B.validar(B.OUT_PADRAO)
        self.assertEqual(erros, [])
        self.assertTrue(S.verificar(B.OUT_PADRAO / "manifest.json", B.PUB_PADRAO))
        m = json.loads((B.OUT_PADRAO / "manifest.json").read_text(encoding="utf-8"))
        self.assertGreaterEqual(m["contagens"]["cClassTrib"], 150)
        self.assertGreaterEqual(m["contagens"]["ncmBeneficios"], 1000)


if __name__ == "__main__":
    unittest.main()
