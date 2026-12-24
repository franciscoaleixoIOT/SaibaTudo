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

    def test_trecho_oficial_cabe_inteiro_no_servico_de_ia(self):
        """O serviço da IA corta cada trecho em 1.200 caracteres (montar_mensagens): texto maior chega sem o fim, sem ninguém perceber."""
        for t in R.montar_textos_oficiais("2026-12-07"):
            trecho = f"{t['titulo']} ({t.get('referenciaLegal') or ''}): {t['textoPt']}"
            self.assertLessEqual(len(trecho), 1200, t["id"])

    def test_queda_do_icms_e_do_iss_diz_sobre_qual_aliquota(self):
        """LC 214/2025, arts. 501 e 508: a redução é sobre as alíquotas de 31/12/2028, não sobre as do ano anterior. O texto traz só o
        percentual que continua cobrado: com "cai 30% (vale 70%)" lado a lado, a IA trocava um pelo outro (medido em 23/12/2026)."""
        t = next(x for x in R.montar_textos_oficiais("2026-12-07") if x["id"] == "oficial-transicao-2026-2033-001")["textoPt"]
        self.assertIn("31/12/2028, não sobre as do ano anterior (LC 214/2025, arts. 501 e 508)", t)
        for ano, vale, ibs in ((2029, 90, 10), (2030, 80, 20), (2031, 70, 30), (2032, 60, 40)):
            self.assertIn(f"em {ano}, ICMS e ISS a {vale}% e IBS a {ibs}%", t)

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
