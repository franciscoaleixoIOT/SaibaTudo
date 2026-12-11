# -*- coding: utf-8 -*-
"""Corpus do explicador: gera em memória (Node + pacote de dados real) e confere tamanho, formato de produção, divisão sem vazamento,
determinismo e que o verificador de produção REPROVA as mesmas respostas quando um número é trocado.
Uso (de dentro de apps/llms): python -m unittest discover -s backend/treino -p "test_*.py"     (precisa do Node; não precisa de GPU)
"""
import copy
import re
import sys
import unittest
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gerar_dataset as g  # noqa: E402

core, T = g.core, g.T


class Corpus(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.partes, cls.resumo = g.gerar()   # já aborta se algum exemplo for reprovado em api/_lib/fidelidade.js
        cls.todos = [e for linhas in cls.partes.values() for e in linhas]

    def test_tamanho_e_aprovacao(self):
        self.assertGreaterEqual(len(self.todos), 1000)
        self.assertLessEqual(len(self.todos), 2000)
        self.assertEqual(self.resumo["verificador"], {"aprovados": len(self.todos), "reprovados": 0})
        self.assertEqual(self.resumo["temas_pulados"], ["fr:e4"], "só o último parágrafo de embeddings em francês fica fora do trecho de 2 000 caracteres")

    def test_idiomas_balanceados_e_recusas_iguais(self):
        por_idioma = Counter(e["lang"] for e in self.todos)
        self.assertEqual(set(por_idioma), set(T.IDIOMAS))
        self.assertLessEqual(max(por_idioma.values()) - min(por_idioma.values()), 4)
        for categoria in ("fora_escopo", "armadilha_numero", "meta", "grafico_vazio"):
            n = Counter(e["lang"] for e in self.todos if e["categoria"] == categoria)
            self.assertEqual(len(set(n.values())), 1, f"{categoria}: {dict(n)}")
        self.assertEqual(Counter(e["lang"] for e in self.todos if e["categoria"] == "fora_escopo")["zh"], 20)

    def test_formato_de_producao(self):
        for e in self.todos:
            self.assertEqual(set(e), {"id", "lang", "categoria", "grupo", "q", "context", "trechos", "messages"})
            self.assertTrue(1 <= len(e["trechos"]) <= core.MAX_TRECHOS)
            self.assertLessEqual(len(e["context"]), core.MAX_CONTEXT)
            self.assertNotIn("\n", e["context"], "o servidor colapsa espaços e quebras antes de montar o prompt")
            self.assertEqual(e["messages"][:2], core.build_messages(e["q"], e["lang"], e["context"], e["trechos"]))
            resposta = e["messages"][2]["content"]
            self.assertTrue(resposta.endswith("\n\n" + g.RODAPE[e["lang"]]), e["q"])
            self.assertLessEqual(len(resposta), 1500)
            if e["categoria"] != "licao_curta":
                self.assertTrue(e["context"].startswith(f"idioma: {e['lang']} "), "contexto real começa pelo idioma")
                self.assertTrue(all(t["id"].startswith(e["lang"] + ":") for t in e["trechos"]))

    def test_divisao_sem_vazamento(self):
        grupos = {nome: {e["grupo"] for e in linhas} for nome, linhas in self.partes.items()}
        self.assertFalse(grupos["train"] & grupos["eval"])
        self.assertFalse(grupos["train"] & grupos["holdout"])
        self.assertFalse(grupos["eval"] & grupos["holdout"])
        self.assertEqual(len({e["id"] for e in self.todos}), len(self.todos), "nenhum prompt repetido")
        for nome in ("eval", "holdout"):
            linhas = self.partes[nome]
            self.assertEqual(set(e["lang"] for e in linhas), set(T.IDIOMAS))
            self.assertGreaterEqual(len(linhas), 0.07 * len(self.todos))
            categorias = {e["categoria"] for e in linhas}
            for c in ("licao", "grafico_vizinhos", "grafico_analogia", "grafico_direcao", "grafico_pca", "armadilha_numero", "fora_escopo", "meta"):
                self.assertIn(c, categorias, f"{nome} sem {c}")
        # as respostas de lição do eval/holdout não aparecem como resposta no treino (temas que dividem parágrafo ficam juntos)
        licao = lambda linhas: {e["messages"][2]["content"] for e in linhas if e["categoria"].startswith(("licao", "outro_idioma"))}  # noqa: E731
        paragrafos = lambda textos: {p for t in textos for p in t.split("\n\n")[:-1]}  # noqa: E731
        self.assertFalse(paragrafos(licao(self.partes["train"])) & paragrafos(licao(self.partes["eval"]) | licao(self.partes["holdout"])))
        # os contextos de gráfico do eval/holdout (conjuntos, analogias, direções) são inéditos no treino
        graf = lambda linhas: {e["context"] for e in linhas if e["grupo"].startswith(("conjunto:", "analogia:", "direcao:"))}  # noqa: E731
        ctx_treino = {e["context"] for e in self.partes["train"]}
        self.assertFalse(ctx_treino & (graf(self.partes["eval"]) | graf(self.partes["holdout"])))

    def test_deterministico(self):
        de_novo, _ = g.gerar()
        for nome in self.partes:
            self.assertEqual(g.serializar(de_novo[nome]), g.serializar(self.partes[nome]), nome)

    def test_numero_trocado_e_reprovado_pelo_verificador(self):
        """O corpus só ensina a copiar números do contexto se o verificador distingue: trocar o primeiro decimal da resposta por um valor
        que não está nas fontes tem de dar motivo 'numero' em TODOS os exemplos de gráfico com número."""
        trocados = []
        for e in self.todos:
            if not e["categoria"].startswith("grafico_"):
                continue
            corpo = e["messages"][2]["content"]
            m = re.search(r"\d+\.\d+", corpo)
            if not m:
                continue
            fontes = e["context"] + " " + " ".join(t["texto"] for t in e["trechos"]) + " " + e["q"]
            novo = next(v for v in (f"{float(m[0]) + d:.{len(m[0].split('.')[1])}f}" for d in (0.111, 0.222, 0.333, 0.444)) if v not in fontes)
            x = copy.deepcopy(e)
            x["messages"][2]["content"] = corpo[:m.start()] + novo + corpo[m.end():]
            trocados.append(x)
        self.assertGreater(len(trocados), 500)
        falhas = g.verificar(trocados)
        self.assertEqual(len(falhas), len(trocados))
        self.assertEqual({f["motivo"] for f in falhas}, {"numero"})

    def test_respostas_de_grafico_so_citam_numeros_do_contexto(self):
        for e in self.todos:
            if e["categoria"].startswith("grafico_") and e["categoria"] != "grafico_vazio":
                corpo = e["messages"][2]["content"]
                for n in re.findall(r"-?\d+\.\d+", corpo):
                    self.assertIn(n.lstrip("-"), e["context"], f"{n} em {e['q']}")


class Contexto(unittest.TestCase):
    def test_le_o_formato_de_nuvem_js(self):
        d = g.ler_contexto("idioma: pt-BR\npalavras (2): king, queen\nmodo: pca; eixos: PC1 (72.16% var), PC2 (22.58% var), PC3 (5.26% var)\n"
                           "coordenadas: king (2.89, -1.36, -0.48); queen (1.87, 1.82, 0.50)\nvizinhos de king: prince (0.822), queen (0.784)\n"
                           "analogia: king - man + woman ~ queen (0.862), daughter (0.766)\ndirecao cats - cat; produto escalar: houses 2.58, dog -3.95")
        self.assertEqual(d["palavras"], ["king", "queen"])
        self.assertEqual((d["modo"], d["eixos"], d["pct"]), ("pca", ["PC1", "PC2", "PC3"], ["72.16", "22.58", "5.26"]))
        self.assertEqual(d["coords"]["king"], ("2.89", "-1.36", "-0.48"))
        self.assertEqual(d["viz"], ("king", [("prince", "0.822"), ("queen", "0.784")]))
        self.assertEqual(d["ana"], ("king", "man", "woman", [("queen", "0.862"), ("daughter", "0.766")]))
        self.assertEqual(d["dir"], ("cats", "cat", [("houses", "2.58"), ("dog", "-3.95")]))
        self.assertTrue(g.ler_contexto("idioma: en\ngrafico: vazio (nenhuma palavra escolhida)")["vazio"])
        with self.assertRaises(SystemExit):
            g.ler_contexto("idioma: en\nlinha nova que o site passou a enviar")

    def test_grupos_de_licao_juntam_temas_que_dividem_paragrafo(self):
        grupo = g.grupos_de_licao()
        self.assertEqual(grupo["m0"], grupo["gm"])
        self.assertEqual(grupo["m1"], grupo["gm"])
        self.assertNotEqual(grupo["m2"], grupo["gm"])
        self.assertEqual(len(set(grupo.values())), 20)


if __name__ == "__main__":
    unittest.main()
