# -*- coding: utf-8 -*-
"""Reserva do explicador no Modal, sem `modal` nem GPU: leitura do pedido, teto diário e os parâmetros de custo de ask_app.py (lidos do
código-fonte, porque o pacote `modal` não é dependência dos testes).
Uso: python -m unittest discover -s backend/modal -p "test_*.py"
"""
import ast
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "hf_space_llms"))
import ask_core as core  # noqa: E402
import reserva_core as reserva  # noqa: E402


class Teto(unittest.TestCase):
    def test_ler_teto(self):
        self.assertEqual(reserva.ler_teto({}), 40)
        self.assertEqual(reserva.ler_teto({"ASK_MODAL_DAILY_CAP": " 12 "}), 12)
        self.assertEqual(reserva.ler_teto({"ASK_MODAL_DAILY_CAP": "0"}), 0)
        self.assertEqual(reserva.ler_teto({"ASK_MODAL_DAILY_CAP": "abc"}), 40)
        self.assertEqual(reserva.ler_teto({"ASK_MODAL_DAILY_CAP": "999999"}), reserva.TETO_MAXIMO)
        self.assertEqual(reserva.ler_teto({"ASK_MODAL_DAILY_CAP": "-5"}), 0)

    def test_dia_de_brasilia(self):
        # 2026-12-11 02:30 UTC ainda é 10/12 em Brasília (UTC-3)
        self.assertEqual(reserva.dia_brasilia(1796956200), "2026-12-10")
        self.assertEqual(reserva.dia_brasilia(1796956200 + 3600), "2026-12-11")

    def test_consumir_conta_ate_o_teto_e_zera_no_dia_seguinte(self):
        contador = {}
        t = 1796956200
        self.assertTrue(reserva.consumir(contador, 2, t))
        self.assertTrue(reserva.consumir(contador, 2, t))
        self.assertFalse(reserva.consumir(contador, 2, t), "terceira geração do dia passa do teto")
        self.assertEqual(contador, {"2026-12-10": 2}, "a geração recusada não é contada")
        self.assertTrue(reserva.consumir(contador, 2, t + 3600), "dia novo, contador novo")
        self.assertFalse(reserva.consumir({}, 0, t), "teto 0 fecha o endpoint")
        self.assertTrue(reserva.consumir({"2026-12-10": "lixo"}, 2, t), "valor inválido no contador conta como zero")


class Pedido(unittest.TestCase):
    def test_normaliza_como_o_space(self):
        item = {"question": "  o que é um token?  ", "lang": "zh", "context": " palavras:  king ",
                "trechos": [{"id": "zh:tokens", "texto": "Token 是文本片段。"}, {"id": "x", "texto": ""}, "lixo"]}
        self.assertEqual(reserva.normalizar_pedido(item, core),
                         ("o que é um token?", "zh", "palavras: king", [{"id": "zh:tokens", "texto": "Token 是文本片段。"}]))

    def test_padroes_e_limites(self):
        p, idioma, ctx, trechos = reserva.normalizar_pedido({"question": "o que é softmax?", "lang": "ja"}, core)
        self.assertEqual((idioma, ctx, trechos), ("pt-BR", "", []))
        muitos = [{"id": f"t{i}", "texto": "x" * 3000} for i in range(6)]
        _, _, _, t = reserva.normalizar_pedido({"question": "pergunta", "trechos": muitos}, core)
        self.assertEqual(len(t), core.MAX_TRECHOS)
        self.assertTrue(all(len(x["texto"]) <= core.MAX_TRECHO for x in t))

    def test_entrada_invalida(self):
        for item in ("texto", None, {"question": "ab"}, {"question": "x" * 401}, {"question": "pergunta", "trechos": "não é lista"},
                     {"question": "pergunta", "trechos": {"id": "a"}}):
            with self.assertRaises(ValueError, msg=repr(item)):
                reserva.normalizar_pedido(item, core)

    def test_config_da_imagem_so_leva_as_variaveis_do_modelo(self):
        env = {"ASK_ADAPTER_ID": " a/b ", "ASK_ADAPTER_REVISION": "sha", "ASK_MODEL_LABEL": "", "HF_TOKEN": "hf_segredo", "MODAL_SECRET": "x"}
        self.assertEqual(reserva.config_imagem(env), {"ASK_ADAPTER_ID": "a/b", "ASK_ADAPTER_REVISION": "sha"})


class AppModal(unittest.TestCase):
    """ask_app.py não é importado (precisa do pacote `modal`): os parâmetros de custo e de acesso são conferidos na árvore sintática."""

    @classmethod
    def setUpClass(cls):
        cls.fonte = (HERE / "ask_app.py").read_text(encoding="utf-8")
        cls.arvore = ast.parse(cls.fonte)
        cls.constantes = {n.targets[0].id: ast.literal_eval(n.value) for n in cls.arvore.body
                          if isinstance(n, ast.Assign) and isinstance(n.targets[0], ast.Name) and isinstance(n.value, ast.Constant)}

    def _chamadas(self, nome):
        return [n for n in ast.walk(self.arvore) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr == nome]

    def test_compila(self):
        compile(self.fonte, "ask_app.py", "exec")

    def test_nunca_escala_e_desliga_logo(self):
        self.assertEqual(self.constantes["MAX_CONTAINERS"], 1)
        self.assertLessEqual(self.constantes["SCALEDOWN_SECONDS"], 120)
        self.assertEqual(reserva.GPU_PADRAO, "L4")
        (cls,) = self._chamadas("cls")
        nomes = {k.arg: k.value for k in cls.keywords}
        self.assertEqual(nomes["max_containers"].id, "MAX_CONTAINERS")
        self.assertEqual(nomes["scaledown_window"].id, "SCALEDOWN_SECONDS")
        self.assertEqual(nomes["gpu"].id, "GPU")

    def test_endpoint_exige_proxy_auth(self):
        (ep,) = self._chamadas("fastapi_endpoint")
        nomes = {k.arg: ast.literal_eval(k.value) for k in ep.keywords}
        self.assertEqual(nomes, {"method": "POST", "requires_proxy_auth": True})

    def test_teto_diario_antes_de_gerar_e_sem_texto_no_log(self):
        self.assertLess(self.fonte.index("reserva.consumir(contador, self.teto)"), self.fonte.index("self.model.generate("))
        self.assertLess(self.fonte.index("reserva.normalizar_pedido(item, core)"), self.fonte.index("reserva.consumir(contador, self.teto)"),
                        "entrada inválida não consome o teto")
        for linha in self.fonte.splitlines():
            if "print(" in linha:
                self.assertNotIn("pergunta", linha)
                self.assertNotIn("texto", linha.split("#")[0])

    def test_mesmo_prompt_e_mesma_carga_do_space(self):
        self.assertIn("core.build_ask_prompt(self.tok, pergunta, idioma, contexto, trechos)", self.fonte)
        self.assertIn("carga.carregar(os.environ, base, adaptador)", self.fonte)
        self.assertIn("max_new_tokens=core.MAX_NEW_TOKENS", self.fonte)


if __name__ == "__main__":
    unittest.main()
