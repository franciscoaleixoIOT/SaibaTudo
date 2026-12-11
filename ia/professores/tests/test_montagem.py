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
