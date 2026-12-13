# -*- coding: utf-8 -*-
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import metricas as M  # noqa: E402


class Idioma(unittest.TestCase):
    AMOSTRAS = {
        "pt-BR": "Em 2026 vigora o ano-teste, com uma alíquota de CBS e outra de IBS, que não são cobradas de quem cumpre as obrigações.",
        "en": "In 2026 the test year applies, with a CBS rate and an IBS rate that are not charged to taxpayers who comply with the rules.",
        "es": "En 2026 rige el año de prueba, con una alícuota de CBS y otra de IBS, pero los contribuyentes que cumplen no las pagan.",
        "de": "Im Jahr 2026 gilt das Testjahr mit einem CBS-Satz und einem IBS-Satz, die für Steuerpflichtige nicht erhoben werden.",
        "fr": "En 2026, l'année test s'applique avec un taux de CBS et un taux d'IBS qui ne sont pas perçus pour les contribuables.",
    }

    def test_cinco_idiomas(self):
        for idioma, texto in self.AMOSTRAS.items():
            self.assertEqual(M.idioma_de(texto), idioma, texto)

    def test_resposta_no_idioma_errado_reprova(self):
        ok, detectado = M.idioma_ok(self.AMOSTRAS["pt-BR"], "de")
        self.assertFalse(ok)
        self.assertEqual(detectado, "pt-BR")

    def test_texto_curto_fica_indefinido_e_nao_reprova(self):
        self.assertIsNone(M.idioma_de("CBS 0,9% [oficial-x-001]"))
        self.assertEqual(M.idioma_ok("CBS 0,9% [oficial-x-001]", "fr"), (True, None))

    def test_citacao_literal_em_outro_idioma_nao_conta(self):
        texto = ("The official data classifies this product under the treatment 'Fornecimento dos insumos agropecuários e aquícolas "
                 "que não são tributados em uma operação com os produtos' and it is the rule that applies to your client.")
        self.assertEqual(M.idioma_de(texto), "en")


class Fatos(unittest.TestCase):
    CTX = "[oficial-cashback-001] Cashback (LC 214/2025, arts. 112 a 123): 100% da CBS e 20% do IBS; redução de 60,0% no NCM 53050090."

    def test_classes_de_fato(self):
        f = M.fatos_do_contexto(self.CTX)
        for esperado in ("n:100", "n:20", "n:60", "n:214", "n:2025", "n:53050090", "s:cbs", "s:ibs", "s:ncm", "s:lc", "i:oficial-cashback-001"):
            self.assertIn(esperado, f)
        self.assertNotIn("n:001", f)  # número de dentro do id não é fato

    def test_numero_comparado_por_valor(self):
        usados = M.fatos_usados("A redução é de 60 % e o cashback devolve 100% da CBS [oficial-cashback-001].", M.fatos_do_contexto(self.CTX))
        self.assertTrue({"n:60", "n:100", "s:cbs", "i:oficial-cashback-001"} <= usados)
        self.assertNotIn("n:20", usados)
        self.assertNotIn("s:ibs", usados)

    def test_sigla_nao_casa_dentro_de_palavra(self):
        self.assertEqual(M.fatos_usados("os ibsen e as cbsx", {"s:ibs", "s:cbs"}), set())

    def test_termos_proprios_do_curriculo(self):
        f = M.fatos_do_contexto('{"skills": [{"name": "Excel"}, {"name": "ERP TOTVS"}], "name": "[EMPRESA A]"}', com_proprios=True)
        self.assertTrue({"p:excel", "p:totvs", "s:erp"} <= f)


class TermosNovos(unittest.TestCase):
    PERMITIDO = "Reescreva no formato STAR (Situação, Ação, Resultado).\nAssistente Administrativo na [EMPRESA A] com Excel e ERP TOTVS."

    def test_nada_novo(self):
        self.assertEqual(M.termos_novos("Organizei o controle de contratos no ERP TOTVS e em Excel na [EMPRESA A]. Situação: rotina.", self.PERMITIDO), [])

    def test_empresa_e_ferramenta_inventadas(self):
        self.assertEqual(M.termos_novos("Liderei a migração para o SAP na Petrobras usando Excel.", self.PERMITIDO), ["petrobras", "sap"])

    def test_inicio_de_frase_e_item_de_lista_nao_contam(self):
        self.assertEqual(M.termos_novos("Destaque o Excel. Reordene as experiências.\n- Inclua o ERP TOTVS\n1. Revise o texto", self.PERMITIDO), [])

    def test_maiuscula_de_formato_nao_e_termo_novo(self):
        # falso positivo sistemático do piloto (88 de 240 respostas barradas): negrito, rótulo, título, pergunta em espanhol, saudação
        for texto in (
            "- **Formação:** Assistente Administrativo.\n- **Competências:** Excel e ERP TOTVS.",
            "1. **¿Cómo organizarías el control de contratos en Excel?**\n   Evalúa organización.",
            "### Lacunas Reais Frente À Vaga\n\n**Resumo sugerido**\nUse o Excel.",
            "Dear Hiring Team,\n\nI am interested in the role and I use Excel daily.",
            "2. (Comportamental) Conte sobre uma situação com o ERP TOTVS.\n→ Avalia organização.",
            "| Requisito | Situação |\n| Excel | ✅ Sim |",
            "**Lacunas** : Nenhuma além do que a vaga pede. “Reordene as experiências.”",
        ):
            self.assertEqual(M.termos_novos(texto, self.PERMITIDO), [], texto)

    def test_ferramenta_inventada_continua_barrada_com_marcacao(self):
        self.assertEqual(M.termos_novos("- **Ferramentas:** domínio de Word, Excel, **PowerPoint** e Outlook.", self.PERMITIDO), ["outlook", "powerpoint", "word"])
        self.assertEqual(M.termos_novos("Dear Hiring Team,\n\nI led the migration to Salesforce (and Docker) at Acme.", self.PERMITIDO), ["acme", "docker", "salesforce"])
        self.assertEqual(M.termos_novos("### Plano\n1. Cite sua vivência em Scrum/Kanban e a certificação PMP.", self.PERMITIDO), ["kanban", "pmp", "scrum"])


class Limite(unittest.TestCase):
    def test_teto_de_tokens(self):
        ok, motivo, med = M.dentro_do_limite("palavra " * 2000, {"max_tokens": 400})
        self.assertFalse(ok)
        self.assertIn("400 tokens", motivo)
        self.assertGreater(med["tokens"], 400)
        self.assertTrue(M.dentro_do_limite("Uma resposta curta.", {"max_tokens": 400})[0])

    def test_faixa_de_palavras_com_tolerancia(self):
        lim = {"min_palavras": 35, "max_palavras": 75}
        self.assertTrue(M.dentro_do_limite("palavra " * 50, lim)[0])
        self.assertTrue(M.dentro_do_limite("palavra " * 80, lim)[0])    # 75 + 10 % = 82,5
        self.assertFalse(M.dentro_do_limite("palavra " * 90, lim)[0])
        self.assertTrue(M.dentro_do_limite("palavra " * 32, lim)[0])    # 35 - 10 % = 31,5
        self.assertFalse(M.dentro_do_limite("palavra " * 20, lim)[0])

    def test_sem_limite(self):
        self.assertTrue(M.dentro_do_limite("qualquer coisa", {})[0])


if __name__ == "__main__":
    unittest.main()
