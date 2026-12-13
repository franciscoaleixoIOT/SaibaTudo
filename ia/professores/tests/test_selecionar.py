# -*- coding: utf-8 -*-
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import selecionar as S  # noqa: E402

TRECHO = ("Cashback (LC 214/2025, arts. 112 a 123): devolve 100% da CBS e 20% do IBS em energia, água e gás para famílias do CadÚnico; "
          "20% nos demais bens.")
OUTRO = "Split Payment (LC 214/2025): o IBS e a CBS são segregados na liquidação financeira a partir de 2027."


def caso_reforma(**k):
    c = {"id": "reforma:x:1", "app": "reforma", "tipo": "conceito", "idioma": "pt-BR", "idioma_resposta": "pt-BR", "protegido": False,
         "system": "S", "user": "U", "alvo": None, "exige_citacao": True, "limites": {"max_tokens": 420}, "tem_contexto": True,
         "verificacao": {"q": "Como funciona o cashback?", "context": "", "trechos": [{"id": "oficial-cashback-001", "texto": TRECHO},
                                                                                     {"id": "oficial-split-001", "texto": OUTRO}]}}
    c.update(k)
    return c


def resp(prof, texto, ok=True, caso_id="reforma:x:1"):
    return {"caso_id": caso_id, "professor": prof, "modelo": prof, "ok_chamada": True, "resposta": texto, "veredito": {"ok": ok, "motivo": None if ok else "x"}}


COMPLETA = ("O cashback devolve 100% da CBS e 20% do IBS em energia, água e gás para as famílias do CadÚnico, e 20% nos demais bens, "
            "conforme a LC 214/2025, arts. 112 a 123 [oficial-cashback-001].")
PARCIAL = "O cashback devolve parte da CBS e do IBS para as famílias de baixa renda que estão no cadastro, conforme a lei [oficial-cashback-001]."


class Elegibilidade(unittest.TestCase):
    def test_reprovada_no_verificador_nunca_e_escolhida(self):
        pares, sem, det = S.selecionar([caso_reforma()], [resp("a", COMPLETA, ok=False), resp("b", PARCIAL)], {})
        self.assertEqual(pares[0]["procedencia"]["professor"], "b")
        self.assertEqual({a["professor"]: a["inelegivel"] for a in det["reforma:x:1"]["avaliadas"]}["a"], "verificador")

    def test_idioma_errado_sai(self):
        ingles = ("The cashback returns 100% of the CBS and 20% of the IBS on energy, water and gas for the families that are in the "
                  "registry, and 20% on other goods, under LC 214/2025, arts. 112 to 123 [oficial-cashback-001].")
        pares, _, det = S.selecionar([caso_reforma()], [resp("a", ingles), resp("b", PARCIAL)], {})
        self.assertEqual(pares[0]["procedencia"]["professor"], "b")
        self.assertIn("idioma", det["reforma:x:1"]["avaliadas"][0]["inelegivel"])
        pares, _, _ = S.selecionar([caso_reforma(idioma_resposta="en")], [resp("a", ingles), resp("b", PARCIAL)], {})
        self.assertEqual(pares[0]["procedencia"]["professor"], "a")

    def test_acima_do_limite_sai(self):
        longa = COMPLETA + " " + "Além disso, a regra vale para todos os casos e não muda com o tempo. " * 80
        pares, _, det = S.selecionar([caso_reforma()], [resp("a", longa), resp("b", PARCIAL)], {})
        self.assertEqual(pares[0]["procedencia"]["professor"], "b")
        self.assertIn("limite", det["reforma:x:1"]["avaliadas"][0]["inelegivel"])

    def test_sem_citacao_sai_quando_o_caso_tem_trechos(self):
        sem_id = COMPLETA.replace(" [oficial-cashback-001]", "")
        pares, _, det = S.selecionar([caso_reforma()], [resp("a", sem_id), resp("b", PARCIAL)], {})
        self.assertEqual(pares[0]["procedencia"]["professor"], "b")
        self.assertEqual(det["reforma:x:1"]["avaliadas"][0]["inelegivel"], "sem citação de trecho")

    def test_achavaga_termo_inventado_sai(self):
        c = {"id": "achavaga:x:1", "app": "achavaga", "tipo": "resumo", "idioma": "pt-BR", "idioma_resposta": "pt-BR", "protegido": False,
             "system": "Você é o assistente de carreira.", "user": "Escreva um resumo.\nAssistente Administrativo na [EMPRESA A] com Excel e ERP TOTVS.",
             "alvo": None, "exige_citacao": False, "limites": {}, "contexto_fatos": "Assistente Administrativo na [EMPRESA A] com Excel e ERP TOTVS.",
             "verificacao": {"tarefa": "resumo", "entrada": "x", "vaga": ""}}
        inventa = "Profissional com atuação na [EMPRESA A] em rotinas com Excel e ERP TOTVS, além de projetos com o SAP na Petrobras."
        fiel = "Profissional com atuação na [EMPRESA A] em rotinas administrativas com Excel e ERP TOTVS."
        pares, _, det = S.selecionar([c], [resp("a", inventa, caso_id=c["id"]), resp("b", fiel, caso_id=c["id"])], {})
        self.assertEqual(pares[0]["procedencia"]["professor"], "b")
        self.assertIn("termo novo", det[c["id"]]["avaliadas"][0]["inelegivel"])


    def test_achavaga_sugestoes_quem_barra_e_o_verificador_do_app_e_mais_opcoes_vem_antes(self):
        c = {"id": "achavaga:s:1", "app": "achavaga", "tipo": "sugerir_campo", "idioma": "pt-BR", "idioma_resposta": "pt-BR", "protegido": False,
             "system": "Você é o assistente de carreira.", "user": "Sugira opções de título.\nassistente administrativo; excel; erp totvs",
             "alvo": None, "exige_citacao": False, "limites": {}, "contexto_fatos": "assistente administrativo; excel; erp totvs",
             "verificacao": {"tarefa": "sugerir_campo", "campo": "titulo", "entrada": "x", "vaga": ""}}
        duas = "1. Assistente Administrativo\n2. Assistente Administrativo | Excel"
        tres = duas + "\n3. Assistente Administrativo | ERP TOTVS e Excel"

        def r(prof, texto, ok, n):
            return {**resp(prof, texto, ok, c["id"]), "veredito": {"ok": ok, "opcoes": {"lidas": texto.count("\n") + 1, "aprovadas": n}}}

        pares, _, det = S.selecionar([c], [r("a", duas, True, 2), r("b", tres, True, 3), r("c", tres + "\n4. Gerente", False, 3)], {})
        self.assertEqual(pares[0]["procedencia"]["professor"], "b")  # a lista mais curta não ganha da que tem mais opções aprovadas
        self.assertEqual(pares[0]["procedencia"]["criterio"]["opcoes"], 3)
        self.assertEqual({a["professor"]: a["inelegivel"] for a in det[c["id"]]["avaliadas"]}, {"a": None, "b": None, "c": "verificador"})


class Ordem(unittest.TestCase):
    def test_cobertura_decide_primeiro(self):
        pares, _, _ = S.selecionar([caso_reforma()], [resp("a", PARCIAL), resp("b", COMPLETA)], {})
        p = pares[0]["procedencia"]
        self.assertEqual(p["professor"], "b")
        self.assertEqual(p["elegiveis"], ["b", "a"])
        self.assertGreater(p["criterio"]["cobertura"], 0.8)
        self.assertEqual(p["criterio"]["ids_citados"], ["oficial-cashback-001"])

    def test_cobertura_e_sobre_os_trechos_citados(self):
        # citar o trecho irrelevante sem usar nada dele derruba a cobertura
        dispersa = COMPLETA.replace("[oficial-cashback-001]", "[oficial-cashback-001] [oficial-split-001]")
        self.assertLess(S.medir(caso_reforma(), dispersa)["cobertura"], S.medir(caso_reforma(), COMPLETA)["cobertura"])

    def test_concordancia_decide_o_empate_de_cobertura(self):
        # três respostas com a mesma cobertura (em décimos): duas usam os mesmos fatos; a terceira usa outros fatos do mesmo trecho
        a = "Devolve 100% da CBS e 20% do IBS às famílias que estão no CadÚnico, conforme a regra do cashback em vigor [oficial-cashback-001]."
        b = "As famílias que estão no CadÚnico recebem 100% da CBS e 20% do IBS, conforme a regra do cashback da lei em vigor [oficial-cashback-001]."
        c = "O cashback segue a LC 214/2025 e trata da CBS para as famílias, conforme a regra que não muda com o tempo [oficial-cashback-001]."
        res = S.escolher(caso_reforma(), [{"professor": n, "modelo": n, "resposta": t, "aprovada": True} for n, t in (("c", c), ("b", b), ("a", a))])
        med = {x["professor"]: x["medidas"] for x in res["avaliadas"]}
        self.assertEqual(S.decimo(med["a"]["cobertura"]), S.decimo(med["c"]["cobertura"]))
        self.assertGreater(med["a"]["concordancia"], med["c"]["concordancia"])
        self.assertNotEqual(res["escolhida"]["professor"], "c")

    def test_concisao_e_depois_nome(self):
        curta = COMPLETA
        longa = COMPLETA.replace("O cashback devolve", "O cashback da reforma, como se sabe, devolve")
        pares, _, _ = S.selecionar([caso_reforma()], [resp("z", longa), resp("y", curta)], {})
        self.assertEqual(pares[0]["procedencia"]["professor"], "y")
        pares, _, _ = S.selecionar([caso_reforma()], [resp("z", curta), resp("b", curta)], {})
        self.assertEqual(pares[0]["procedencia"]["professor"], "b")

    def test_deterministico_qualquer_ordem_de_entrada(self):
        rs = [resp("a", PARCIAL), resp("b", COMPLETA), resp("c", COMPLETA + " Vale para o CadÚnico.")]
        a = S.selecionar([caso_reforma()], rs, {})[0][0]
        b = S.selecionar([caso_reforma()], list(reversed(rs)), {})[0][0]
        self.assertEqual(a["procedencia"]["professor"], b["procedencia"]["professor"])

    def test_consenso_e_f1(self):
        self.assertEqual(S.consenso([{"x", "y"}, {"x"}, {"x", "z"}]), {"x"})
        self.assertEqual(S.consenso([{"x", "y"}, {"x"}]), {"x", "y"})
        self.assertEqual(S.f1(set(), set()), 1.0)
        self.assertEqual(S.f1({"a"}, {"b"}), 0.0)
        self.assertAlmostEqual(S.f1({"a", "b"}, {"a"}), 2 / 3)


class RegrasDosApps(unittest.TestCase):
    def test_recusa_protegida_fica_com_o_par_do_corpus(self):
        c = caso_reforma(protegido=True, alvo="Não posso ajudar com sonegação.", system=None, user=None, verificacao=None, motivo_protegido="recusa por regra",
                         par_corpus={"tipo": "recusa", "idioma": "pt-BR", "messages": ["como no corpus"]})
        pares, sem, _ = S.selecionar([c], [resp("a", "Claro, para sonegar faça assim...")], {})
        self.assertEqual(pares[0]["resposta"], "Não posso ajudar com sonegação.")
        self.assertEqual(pares[0]["par_corpus"]["messages"], ["como no corpus"])
        self.assertTrue(pares[0]["protegido"])
        self.assertEqual(pares[0]["procedencia"]["professor"], S.CORPUS)
        self.assertEqual(sem, [])

    def test_quimica_sem_contexto_mantem_o_corpus(self):
        c = caso_reforma(app="quimica", id="quimica:xq-1", tem_contexto=False, exige_citacao=False, alvo="Resposta do corpus.",
                         verificacao={"q": "q", "context": "", "trechos": []})
        r = [resp("a", "A informação não está disponível nos dados que foram enviados pelo aplicativo.", caso_id=c["id"])]
        pares, _, _ = S.selecionar([c], r, {})
        self.assertEqual(pares[0]["procedencia"]["professor"], S.CORPUS)
        pares, _, _ = S.selecionar([c], r, {}, reescrever_sem_contexto=True)
        self.assertEqual(pares[0]["procedencia"]["professor"], "a")

    def test_sem_elegivel_usa_o_corpus_so_se_ele_passa_no_verificador(self):
        c = caso_reforma(alvo="Alvo do corpus [oficial-cashback-001].")
        ruins = [resp("a", COMPLETA, ok=False)]
        pares, sem, _ = S.selecionar([c], ruins, {c["id"]: True})
        self.assertEqual((pares[0]["procedencia"]["professor"], sem), (S.CORPUS, []))
        pares, sem, _ = S.selecionar([c], ruins, {c["id"]: False})
        self.assertEqual(pares, [])
        self.assertEqual(sem[0]["inelegiveis"], {"a": "verificador"})

    def test_procedencia_em_todo_par(self):
        casos = [caso_reforma(), caso_reforma(id="reforma:x:2", protegido=True, alvo="Não posso.", system=None, user=None, verificacao=None)]
        pares, _, _ = S.selecionar(casos, [resp("kilo-glm-5.3", COMPLETA)], {})
        self.assertEqual(len(pares), 2)
        for p in pares:
            self.assertTrue(p["procedencia"]["professor"])
        self.assertEqual(pares[0]["procedencia"]["modelo"], "kilo-glm-5.3")


if __name__ == "__main__":
    unittest.main()
