# -*- coding: utf-8 -*-
"""Prova de sentido: o juiz acusa as trocas já vistas nas versões v1 e v2 e aceita os exemplos de treino da transição."""
import shutil
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import gerar_dataset as gd  # noqa: E402
import prova_sentido as ps  # noqa: E402
import transicao_treino as tt  # noqa: E402

TEM_NODE = shutil.which(gd.NODE) is not None
ERRADAS = [  # respostas reais, aprovadas pelo verificador de produção em 23/12/2026
    ("parte", 2031, "Im Jahr 2031 erhebt das ISS immer noch 30 % des Betrags aus dem Jahr 2028."),
    ("parte", 2032, "Em 2032, o ICMS será calculado sobre **40% da alíquota de referência de 31/12/2028**."),
    ("queda", 2030, "Em 2030, o ICMS é cobrado em 80%, ou 20% a menos que em 2029."),
    ("queda", 2030, "En 2030, l’ICMS et l’ISS sont perçus à 80 % du taux plein. Le taux plein est calculé sur le taux de référence de l’année précédente."),
    ("base", 2030, "Não. O corte do ICMS e do ISS em 2030 é de **80%**, calculado sobre as alíquotas de 31/12/2028, não sobre as de 2029."),
    ("base", 2030, "Ja, die Senkung des ICMS 2030 erfolgt auf der Steuersatz von 31. Dezember 2028."),
    ("ibs28", 2028, "Sim, o IBS será cobrado em 2028. Em 2027 e 2028, a alíquota do IBS será de 0,1%."),
    ("ibs28", 2028, "En 2028, l’IBS est encore à **0,1 %** : il ne passe à sa taux plein qu’en 2029."),
    ("cbs27", 2027, "La CBS tendrá una tasa del 10,5 % en 2027, pero con una reducción de un punto porcentual: **10,4 %**."),
    ("cbs27", 2027, "The CBS rate is 10.4% in 2027 and 2028. It starts in full in 2027 and applies to goods and services."),  # v3
    ("ibs28", 2028, "No. In 2027 and 2028 the IBS is only **0.1%**.\n\nThe CBS is 10.4% in those two years, after the 10.5% reference rate minus 0.1 percentage point."),
]
CERTAS = [
    ("queda", 2030, "En 2030, el ICMS y el ISS bajan un 20 % sobre la alícuota del 31/12/2028, lo que equivale a una alícuota del 80 % de la del 31/12/2028."),
    ("parte", 2031, "En 2031, le taux de l’ISS est de **70 %** du taux plein. Le taux de l’ICMS est également à 70 %, et celui de l’IBS s’élève à 30 %."),
    ("base", 2030, "No, the 2030 ICMS cut is not calculated on the 2029 rate. In 2030, ICMS and ISS are charged at 80% of the 2028 rate."),
    ("ibs28", 2028, "Não. Em 2028 o IBS é de 0,1%. Ele só começa a crescer em 2029, com 10% da alíquota cheia."),
    ("cbs27", 2027, "Em 2027, a CBS é de 10,4%: 10,5% menos 0,1 ponto percentual."),
    ("cbs27", 2027, "Em 2027, a CBS é de 10,4%. O IBS é de 0,1% em 2027 e 2028."),
]


class ProvaSentido(unittest.TestCase):
    def test_juiz_acusa_as_trocas_e_aceita_as_certas(self):
        for tipo, ano, r in ERRADAS:
            self.assertTrue(ps.julgar(tipo, ano, r), r)
        for tipo, ano, r in CERTAS:
            self.assertEqual(ps.julgar(tipo, ano, r), [], r)

    def test_exemplos_da_transicao_passam_no_juiz(self):
        ex = tt.exemplos()
        self.assertEqual({x["idioma"] for x in ex}, {"pt-BR", "en", "es", "de", "fr"})
        self.assertEqual(len({(x["idioma"], gd.normalizar(x["q"])) for x in ex}), len(ex))
        for x in ex:
            tipo = {"parcial": "ibs28", "ibs2728": "ibs28", "dois27": "cbs27", "cbs28": "ibs28"}.get(x["tipo_prova"], x["tipo_prova"])
            self.assertEqual(ps.julgar(tipo, x["ano"], x["alvo"]), [], x["q"])

    def test_resposta_de_professor_com_sentido_trocado_nao_treina(self):
        self.assertTrue(gd.troca_de_sentido("In 2029, ICMS and ISS are progressively reduced at rates of 90% [oficial-transicao-2026-2033-001]."))
        self.assertEqual(gd.troca_de_sentido("Em 2029, o ICMS e o ISS valem 90% das alíquotas de 31/12/2028 [oficial-transicao-2026-2033-001]."), [])

    def test_perguntas_da_prova_nunca_treinam(self):
        prova = {gd.chave_saco(q) for qs in ps.PERGUNTAS.values() for _, _, q in qs}
        self.assertEqual(len(prova), 30)
        self.assertTrue(prova <= gd.chaves_do_gate())
        for r in gd.REVISADAS:
            self.assertNotIn(gd.chave_saco(r["q"]), prova, r["q"])

    @unittest.skipUnless(TEM_NODE, "precisa do node")
    def test_as_30_perguntas_chegam_a_ia_com_o_trecho_da_transicao(self):
        self.assertEqual(len(ps.montar_casos()), 30)


if __name__ == "__main__":
    unittest.main()
