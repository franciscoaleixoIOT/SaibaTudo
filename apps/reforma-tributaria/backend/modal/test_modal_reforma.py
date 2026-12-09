# -*- coding: utf-8 -*-
"""Testes unitários (sem GPU / sem custo) para o pipeline Modal do SaibaTudo Reforma Tributária."""
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import train_reforma_modal as trm  # noqa: E402


class TestModalReformaPlan(unittest.TestCase):
    def test_validar_run(self):
        self.assertEqual(trm.validar_run("reforma-v1-20261208"), "reforma-v1-20261208")
        with self.assertRaises(ValueError):
            trm.validar_run("../invalido")
        with self.assertRaises(ValueError):
            trm.validar_run("A")

    def test_montar_plano_padrao(self):
        p = trm.montar_plano("reforma-v1-20261208")
        self.assertEqual(p["base_model"], "Qwen/Qwen3-30B-A3B-Instruct-2507")
        self.assertEqual(p["volume_models"], "SaibaTudoIA-Models-Reforma")
        self.assertEqual(p["volume_hf_cache"], "saibatudo-hf-cache")
        self.assertTrue(p["rodar_dpo"])
        self.assertEqual(p["pointer"], "/models/current.json")


if __name__ == "__main__":
    unittest.main()
