# -*- coding: utf-8 -*-
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import exportar_casos as X  # noqa: E402
import montar_treino as T  # noqa: E402
from comum import APPS, amostra_estratificada  # noqa: E402


class Amostra(unittest.TestCase):
    ITENS = [{"id": f"{t}-{i}-{k}", "tipo": t, "idioma": i} for t in ("conceito", "ncm", "recusa") for i in ("pt-BR", "en", "de") for k in range(5)]

    def test_rodizio_cobre_todos_os_estratos_e_e_estavel(self):
        a = amostra_estratificada(self.ITENS, 9, lambda c: (c["tipo"], c["idioma"]))
        self.assertEqual(len({(c["tipo"], c["idioma"]) for c in a}), 9)
        b = amostra_estratificada(list(reversed(self.ITENS)), 9, lambda c: (c["tipo"], c["idioma"]))
        self.assertEqual([c["id"] for c in a], [c["id"] for c in b])

    def test_teto_de_protegidos(self):
        sel = X.escolher(self.ITENS, 12, 2)
        self.assertEqual(len(sel), 12)
        self.assertEqual(sum(1 for c in sel if c["tipo"] == "recusa"), 2)
        self.assertEqual({c["idioma"] for c in sel if c["tipo"] != "recusa"}, {"pt-BR", "en", "de"})

    def test_pede_mais_do_que_existe(self):
        self.assertEqual(len(amostra_estratificada(self.ITENS[:3], 10, lambda c: c["tipo"])), 3)


def par(app, cid, **k):
    p = {"caso_id": cid, "app": app, "tipo": "t", "idioma": "pt-BR", "system": "S", "user": "U", "resposta": "R",
         "procedencia": {"professor": "claude-opus", "modelo": "opus"}, "verificacao": {"tarefa": "resumo", "entrada": "E", "vaga": ""}}
    p.update(k)
    return p


class Treino(unittest.TestCase):
    def test_reforma_no_formato_do_treinador_e_procedencia_fora_do_texto(self):
        recusa = {"tipo": "recusa", "idioma": "es", "messages": [{"role": "system", "content": "S antigo"}, {"role": "user", "content": "U antigo"},
                                                               {"role": "assistant", "content": "No puedo ayudar."}]}
        pares = [par("reforma", f"reforma:t:{i}") for i in range(40)]
        pares.append(par("reforma", "reforma:recusa:x", system=None, user=None, protegido=True, par_corpus=recusa, resposta="No puedo ayudar.",
                         procedencia={"professor": "corpus_atual"}))
        pares.append(par("reforma", "reforma:benchmark:y", so_avaliacao=True))
        pares.append(par("reforma", "reforma:recusa:sem-linha", system=None, user=None, protegido=True, par_corpus=None))
        r = T.montar("reforma", pares)
        self.assertEqual(len(r["train"]) + len(r["eval"]), 41)
        self.assertIn(recusa, r["train"] + r["eval"])  # a recusa do corpus entra byte a byte, no formato do gerador do app
        self.assertEqual(sorted(f["caso_id"] for f in r["fora"]), ["reforma:benchmark:y", "reforma:recusa:sem-linha"])
        r = T.montar("reforma", pares[:40] + pares[41:])
        self.assertTrue(r["eval"])
        linha = r["train"][0]
        self.assertEqual(set(linha), {"tipo", "idioma", "messages"})
        self.assertEqual([m["role"] for m in linha["messages"]], ["system", "user", "assistant"])
        self.assertNotIn("claude", str(r["train"]) + str(r["eval"]))
        self.assertEqual(T.instrucoes(r["train"])[0], {"instruction": "S", "input": "U", "output": "R", "tipo": "t", "idioma": "pt-BR"})
        self.assertEqual(len(r["procedencia"]), 40)
        self.assertEqual({p["professor"] for p in r["procedencia"]}, {"claude-opus"})
        self.assertEqual(len(r["fora"]), 2)

    def test_divisao_treino_eval_e_estavel(self):
        self.assertEqual(T.eh_eval("reforma:t:7"), T.eh_eval("reforma:t:7"))
        n = sum(T.eh_eval(f"caso:{i}") for i in range(2000))
        self.assertTrue(200 < n < 400)  # ~15 %

    def test_achavaga_no_formato_do_treinador(self):
        r = T.montar("achavaga", [par("achavaga", "achavaga:resumo:pt-BR:1")])
        linha = (r["train"] + r["eval"])[0]
        self.assertEqual(set(linha), {"lang", "tarefa", "entrada", "vaga", "messages"})
        self.assertEqual((linha["lang"], linha["tarefa"], linha["entrada"]), ("pt-BR", "resumo", "E"))

    def test_achavaga_peso_guarda_e_avaliacao_do_app(self):
        base = par("achavaga", "achavaga:resumo:en:1")
        sugestao = {**par("achavaga", "achavaga:sugerir_campo:en:2"), "peso": 2}
        sugestao["verificacao"] = {**sugestao["verificacao"], "tarefa": "sugerir_campo", "campo": "titulo", "objetivo": {"cargo": "Analista"}}
        linha_do_app = {"lang": "pt-BR", "tarefa": "resumo", "entrada": "G", "vaga": "", "messages": [{"role": "assistant", "content": "[preencher: nº]"}]}
        guarda = {**par("achavaga", "achavaga:resumo:pt-BR:3"), "peso": 3, "protegido": True, "par_corpus": linha_do_app}
        reservado = {**par("achavaga", "achavaga:resumo:pt-BR:4"), "so_avaliacao": True}
        r = T.montar("achavaga", [base, sugestao, guarda, reservado])
        self.assertEqual(r["eval"], [])  # a avaliação é o eval.jsonl do gerador do app: nada é separado aqui por hash
        self.assertEqual(len(r["train"]), 1 + 2 + 3)
        self.assertEqual(r["train"].count(linha_do_app), 3)  # a guarda entra como o app a escreveu, repetida pelo peso
        campos = [l for l in r["train"] if l.get("campo")]
        self.assertEqual((len(campos), campos[0]["campo"], campos[0]["objetivo"]), (2, "titulo", {"cargo": "Analista"}))
        self.assertEqual([f["caso_id"] for f in r["fora"]], ["achavaga:resumo:pt-BR:4"])
        self.assertEqual(len(r["procedencia"]), len(r["train"]))


@unittest.skipUnless((APPS["quimica"] / "dataset" / "qa").exists(), "apps/quimica/dataset ausente")
class ComplementoQuimica(unittest.TestCase):
    def test_so_recusas_e_sem_contexto_do_corpus_e_nunca_o_holdout(self):
        import casos_quimica
        itens, _ = casos_quimica.candidatos()
        por_id = {i["id"]: i for i in itens}
        comp = T.complemento_quimica(set())
        self.assertTrue(comp)
        for c in comp:
            it = por_id[c["caso_id"]]
            self.assertNotEqual(it["lado"], "holdout")
            self.assertTrue(it["tipo"] == "recusa" or not (it["context"] or it["trechos"]))
            self.assertEqual(c["linha"], it["par_corpus"])  # intacto: a linha do gerador do app
        recusas = {i["id"] for i in itens if i["tipo"] == "recusa" and i["lado"] != "holdout"}
        self.assertTrue(recusas <= {c["caso_id"] for c in comp})
        um = comp[0]["caso_id"]
        self.assertNotIn(um, {c["caso_id"] for c in T.complemento_quimica({um})})


class AmostraFina(unittest.TestCase):
    def test_cotas_por_tipo_e_idioma_e_rodizio_por_molde_e_tema(self):
        itens = [{"id": f"c{i}", "tipo": "conceito", "idioma": "pt-BR", "molde": f"m{i % 3}", "tema": f"t{i % 40}"} for i in range(4000)]
        itens += [{"id": f"s{i}", "tipo": "seguranca", "idioma": "pt-BR", "molde": f"r{i % 5}", "tema": ""} for i in range(5000)]
        itens += [{"id": f"x{l}{i}", "tipo": "seguranca", "idioma": l, "molde": f"e{i % 6}", "tema": ""} for l in ("en", "es") for i in range(130)]
        sel = X.amostra_fina(itens, 1000)
        self.assertEqual(len(sel), len({i["id"] for i in sel}))
        self.assertEqual(len(sel), 1000)
        cont = {}
        for i in sel:
            cont[(i["tipo"], i["idioma"])] = cont.get((i["tipo"], i["idioma"]), 0) + 1
        self.assertIn(cont[("conceito", "pt-BR")], (530, 531))  # a sobra de arredondamento volta pelo rodízio geral
        self.assertIn(cont[("seguranca", "pt-BR")], (255, 256))
        self.assertTrue(100 <= cont[("seguranca", "en")] <= 110 and 100 <= cont[("seguranca", "es")] <= 110)
        self.assertEqual(len({i["tema"] for i in sel if i["tipo"] == "conceito"}), 40)  # nenhum tema some
        self.assertEqual([i["id"] for i in X.amostra_fina(itens, 1000)], [i["id"] for i in sel])  # determinística

    @unittest.skipUnless((APPS["quimica"] / "backend" / "modal" / "ask_core.py").exists(), "apps/quimica ausente")
    def test_quimica_usa_o_nucleo_vivo_e_recusa_prompt_defasado(self):
        import casos_quimica
        core = casos_quimica.carregar_modulos()[2]
        ver = {"q": "O que é a água?", "context": "", "trechos": [{"id": "wikipedia-pt-agua-001", "texto": "A água é H2O."}]}
        user = core.build_user_message("O que é a água?", "", ver["trechos"])
        bom = par("quimica", "quimica:co-1", system=core.ASK_SYSTEM_PROMPT, user=user, verificacao=ver, resposta="A água é H2O [wikipedia-pt-agua-001].")
        r = T.montar("quimica", [bom])
        linha = r["train"][0]
        self.assertEqual(linha["text"], core.build_ask_training_text("O que é a água?", "", ver["trechos"], bom["resposta"]))
        self.assertEqual((linha["id"], linha["instruction"], linha["input"]), ("co-1", core.ASK_SYSTEM_PROMPT, user))
        self.assertEqual(r["eval"], [])  # na Química o holdout é o do app (por hash), não este
        with self.assertRaises(RuntimeError):
            T.montar("quimica", [dict(bom, user="formato antigo")])
        linha_app = {"instruction": "I", "input": "TRECHOS: (nenhum)\n\nPERGUNTA: como fazer X?", "output": "Não posso ajudar.", "text": "T", "id": "re-1", "tipo": "recusa", "nivel": "medio"}
        r = T.montar("quimica", [par("quimica", "quimica:re-1", system=None, user=None, protegido=True, par_corpus=linha_app, procedencia={"professor": "corpus_atual"}),
                                 dict(bom, caso_id="quimica:co-9", so_avaliacao=True)])
        self.assertEqual(r["train"], [linha_app])  # recusa de segurança: a linha do gerador do app, sem tocar
        self.assertEqual([f["caso_id"] for f in r["fora"]], ["quimica:co-9"])


if __name__ == "__main__":
    unittest.main()
