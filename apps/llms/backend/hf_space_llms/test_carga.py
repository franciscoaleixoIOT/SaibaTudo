# -*- coding: utf-8 -*-
"""carga.py do explicador do SaibaTudo LLMs: variáveis → o que carregar (base, adaptador na revisão fixa, rótulo), sem baixar modelo.
Uso: python -m unittest discover -s backend/hf_space_llms -p "test_*.py"
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import carga  # noqa: E402


class Resolver(unittest.TestCase):
    def test_padrao_e_a_base_publica_sem_adaptador(self):
        self.assertEqual(carga.resolver({}), {"base": "Qwen/Qwen3-4B-Instruct-2507", "base_revision": None, "adapter": None,
                                              "adapter_revision": None, "rotulo": "SaibaTudo LLMs (Qwen3-4B)", "legado": False})

    def test_ciclo_unificado_adaptador_na_revisao_imutavel(self):
        cfg = carga.resolver({"ASK_MODEL_ID": "Qwen/Qwen3-4B-Instruct-2507", "ASK_ADAPTER_ID": "franciscoaleixo/saibatudo-llms-lora",
                              "ASK_ADAPTER_REVISION": " 0123abc ", "ASK_MODEL_LABEL": "SaibaTudo IA", "LORA_MODEL_ID": "outro/repo"})
        self.assertEqual(cfg["adapter"], "franciscoaleixo/saibatudo-llms-lora")
        self.assertEqual(cfg["adapter_revision"], "0123abc")
        self.assertEqual(cfg["rotulo"], "SaibaTudo IA")
        self.assertFalse(cfg["legado"], "ASK_ADAPTER_ID tem precedência sobre LORA_MODEL_ID")

    def test_legado_lora_model_id_sem_revisao(self):
        cfg = carga.resolver({"LORA_MODEL_ID": "franciscoaleixo/saibatudo-llms-lora", "ASK_ADAPTER_REVISION": "abc", "ASK_ADAPTER_ID": "  "})
        self.assertEqual(cfg["adapter"], "franciscoaleixo/saibatudo-llms-lora")
        self.assertIsNone(cfg["adapter_revision"], "a revisão só vale junto de ASK_ADAPTER_ID")
        self.assertTrue(cfg["legado"])

    def test_carregar_funde_o_adaptador_quando_ha(self):
        chamadas = []
        base = lambda mid, rev: chamadas.append(("base", mid, rev)) or "M"  # noqa: E731
        adaptador = lambda m, aid, rev: chamadas.append(("adaptador", m, aid, rev)) or "M+A"  # noqa: E731
        modelo, cfg = carga.carregar({"ASK_ADAPTER_ID": "a/b", "ASK_ADAPTER_REVISION": "sha"}, base, adaptador)
        self.assertEqual(modelo, "M+A")
        self.assertEqual(chamadas, [("base", "Qwen/Qwen3-4B-Instruct-2507", None), ("adaptador", "M", "a/b", "sha")])
        modelo, _ = carga.carregar({}, base, adaptador)
        self.assertEqual(modelo, "M")


class AppDoSpace(unittest.TestCase):
    """app.py não roda aqui (gradio, spaces, torch): confere pelo texto que ele usa carga.resolver e a revisão do adaptador."""

    def test_app_usa_carga_e_fixa_a_revisao_do_adaptador(self):
        fonte = (Path(__file__).resolve().parent / "app.py").read_text(encoding="utf-8")
        compile(fonte, "app.py", "exec")
        self.assertIn("carga.resolver(os.environ)", fonte)
        self.assertIn('revision=CFG["adapter_revision"]', fonte)
        self.assertNotIn('os.environ.get("LORA_MODEL_ID"', fonte, "o legado é tratado em carga.py")

    def test_publicar_envia_carga_py(self):
        fonte = (Path(__file__).resolve().parent / "publicar.py").read_text(encoding="utf-8")
        self.assertIn('"carga.py"', fonte)


if __name__ == "__main__":
    unittest.main()
