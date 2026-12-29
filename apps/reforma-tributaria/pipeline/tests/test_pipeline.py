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

    def test_reducoes_conferidas_no_texto_da_lei(self):
        """Conferido em 25/12/2026 no texto atualizado da LC 214/2025 (site da Câmara). O resumo dizia "médicos" na redução de 30% (o art. 127, XIII,
        é de médicos veterinários; serviço de saúde tem 60%, art. 130), óleo de soja na cesta básica (é o de babaçu; soja está no Anexo VII, 60%)
        e medicamentos no Anexo XIV, revogado pela LC 227/2026."""
        t = {x["id"]: x["textoPt"] for x in R.montar_textos_oficiais("2026-12-07")}
        trinta = t["oficial-reducoes-60-30-regimes-001"].split("A redução de 30%")[1].split(" Há ainda")[0]
        self.assertIn("médicos veterinários", trinta)
        self.assertNotRegex(trinta, r"médicos(?! veterinários)|dentistas|psicólogos")
        zero, sessenta = t["oficial-cesta-basica-aliquota-zero-001"].split("Já o Anexo VII")
        self.assertNotIn("soja", zero)
        self.assertIn("óleo de soja", sessenta)
        self.assertIn("revogou a lista fixa do Anexo XIV", t["oficial-saude-medicamentos-001"])
        for i, texto in t.items():
            if "XIV" in texto:
                self.assertIn("revogou", texto, i)

    def test_regimes_especificos_conferidos_no_texto_da_lei(self):
        """Conferido em 26/12/2026 no texto atualizado da LC 214/2025: arts. 251, 260, 261, 273, 275, 281, 286 e 289. O percentual também está na tabela cClassTrib."""
        t = " ".join(x["textoPt"] for x in R.montar_textos_oficiais("2026-12-07") if x["id"] in ("oficial-regimes-especificos-001", "oficial-imoveis-001"))
        for trecho in ("lanchonetes têm redução de 40% (art. 275)", "parques temáticos têm redução de 40% (art. 281)", "redução de 40% (art. 286)",
                       "têm redução de 50%; o aluguel tem redução de 70% (art. 261)", "alugou mais de 3 imóveis e também recebeu mais de R$ 240.000,00", "R$ 600,00 por mês por imóvel (art. 260)", "vendeu mais de 3 imóveis comprados há menos de 5 anos (art. 251)"):
            self.assertIn(trecho, t)

    def test_descricao_generica_leva_o_nome_do_grupo(self):
        """A tabela oficial chama a 1507.90 só de "- Outros"; quem busca "óleo de soja" precisa do nome da posição 1507."""
        from coleta_rfb_mit import grupo_da_ncm
        d = {"1507": "Óleo de soja e respectivas <i>frações</i>.", "150790": "- Outros", "15071000": "- Óleo em bruto", "15179010": "Misturas", "9999": "x " * 200, "99990000": "Outras"}
        self.assertEqual(grupo_da_ncm("150790", d), "Óleo de soja e respectivas frações")
        self.assertEqual(grupo_da_ncm("15071000", d), "Óleo de soja e respectivas frações")
        self.assertIsNone(grupo_da_ncm("15179010", d))  # descrição que se entende sozinha
        self.assertIsNone(grupo_da_ncm("1507", d))
        self.assertLessEqual(len(grupo_da_ncm("99990000", d)), 161)

    def test_mei_soma_do_anexo_xxiii(self):
        """LC 214/2025, Anexo XXIII: total de cada linha da tabela oficial."""
        v = R.montar_regras("2026-12-07")["meiValoresFixos"]["valores"]
        self.assertEqual([round(x["icms"] + x["iss"] + x["cbs"] + x["ibs"], 2) for x in v], [7.0, 6.6, 6.2, 5.8, 5.4, 3.0])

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
