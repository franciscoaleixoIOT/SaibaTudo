# -*- coding: utf-8 -*-
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import professores as P  # noqa: E402

PROMPT = "linha 1\nlinha 2 com \"aspas\", & e %PATH% --auto --dangerously-skip-permissions"


class Comandos(unittest.TestCase):
    def test_oito_professores_em_quatro_clis(self):
        self.assertEqual(len(P.PROFESSORES), 8)
        self.assertEqual({p["cli"] for p in P.PROFESSORES.values()}, set(P.CLIS))

    def test_nenhum_comando_libera_ferramenta_escrita_ou_aprovacao(self):
        for nome in P.PROFESSORES:
            argv, entrada = P.comando(nome, PROMPT, "saida.txt", 120, prefixo=["cli"])
            opcoes = [a for a in argv if a != PROMPT]
            for proibida in P.OPCOES_PROIBIDAS:
                self.assertNotIn(proibida, opcoes, f"{nome}: {proibida}")
            self.assertTrue(entrada == PROMPT or PROMPT in argv, nome)

    def test_prompt_por_stdin_menos_no_agy(self):
        for nome, p in P.PROFESSORES.items():
            argv, entrada = P.comando(nome, PROMPT, "saida.txt", 120, prefixo=["cli"])
            if p["cli"] == "agy":
                self.assertIsNone(entrada)
                self.assertEqual(argv[-2:], ["-p", PROMPT])
            else:
                self.assertEqual(entrada, PROMPT)
                self.assertNotIn(PROMPT, argv)

    def test_codex_somente_leitura_e_claude_sem_ferramentas(self):
        argv, _ = P.comando("codex-terra", PROMPT, "saida.txt", 120, prefixo=["codex"])
        self.assertEqual(argv[argv.index("-s") + 1], "read-only")
        self.assertEqual(argv[argv.index("-m") + 1], "gpt-6.1-terra")
        self.assertEqual(argv[argv.index("-o") + 1], "saida.txt")
        argv, _ = P.comando("claude-opus", PROMPT, "saida.txt", 120, prefixo=["claude"])
        self.assertEqual(argv[argv.index("--tools") + 1], "")
        argv, _ = P.comando("kilo-glm-5.3", PROMPT, "saida.txt", 120, prefixo=["node", "kilo"])
        self.assertEqual(argv[argv.index("--agent") + 1], "ask")
        self.assertEqual(argv[argv.index("-m") + 1], "alibaba-token-plan/glm-5.3")

    def test_agy_recusa_prompt_que_nao_cabe_em_argumento(self):
        with self.assertRaises(ValueError):
            P.comando("agy-neon", "x" * (P.MAX_ARGUMENTO + 1), "saida.txt", 120, prefixo=["agy"])

    def test_envelope_leva_sistema_e_usuario_inteiros(self):
        t = P.montar_prompt("SISTEMA {com} chaves", "USUARIO\ncom linhas")
        self.assertIn("SISTEMA {com} chaves", t)
        self.assertIn("USUARIO\ncom linhas", t)


class Limpeza(unittest.TestCase):
    def test_ansi_raciocinio_cerca_e_aspas(self):
        self.assertEqual(P.limpar("\x1b[1m\x1b[32mResposta\x1b[0m final\r\n"), "Resposta final")
        self.assertEqual(P.limpar("<think>vou pensar</think>\nResposta."), "Resposta.")
        self.assertEqual(P.limpar("```text\nResposta [id-001].\n```"), "Resposta [id-001].")
        self.assertEqual(P.limpar('"Resposta inteira entre aspas."'), "Resposta inteira entre aspas.")

    def test_nao_mexe_no_conteudo(self):
        t = 'Use "aspas" no meio, **negrito**, 60,0% e [oficial-x-001].\n- item'
        self.assertEqual(P.limpar(t), t)
        self.assertEqual(P.limpar('"a" e "b"'), '"a" e "b"')


class Extracao(unittest.TestCase):
    def test_codex_le_o_arquivo_da_ultima_mensagem(self):
        with tempfile.TemporaryDirectory() as d:
            arq = Path(d) / "ultima.txt"
            self.assertEqual(P.extrair("codex-sol", "transcrito", "", str(arq))[0], None)
            arq.write_text("resposta final", encoding="utf-8")
            self.assertEqual(P.extrair("codex-sol", "transcrito", "", str(arq)), ("resposta final", None))

    def test_agy_json(self):
        ok = json.dumps({"status": "SUCCESS", "response": "azul\n"})
        self.assertEqual(P.extrair("agy-neon", ok, "", "x"), ("azul\n", None))
        ruim = json.dumps({"status": "ERROR", "error": "quota exceeded"})
        self.assertIsNone(P.extrair("agy-neon", ruim, "", "x")[0])

    def test_kilo_eventos(self):
        linhas = [json.dumps({"type": "step_start"}), json.dumps({"type": "text", "part": {"text": "parte 1"}}),
                  json.dumps({"type": "text", "part": {"text": "parte 2"}}), json.dumps({"type": "step_finish"})]
        self.assertEqual(P.extrair("kilo-qwen4-max", "cabecalho\n" + "\n".join(linhas), "", "x"), ("parte 1\nparte 2", None))
        self.assertIsNone(P.extrair("kilo-qwen4-max", json.dumps({"type": "error", "error": {"message": "429"}}), "", "x")[0])

    def test_claude_json(self):
        self.assertEqual(P.extrair("claude-sonnet", json.dumps({"type": "result", "is_error": False, "result": "ok"}), "", "x"), ("ok", None))
        self.assertIsNone(P.extrair("claude-sonnet", json.dumps({"type": "result", "is_error": True, "result": "limit"}), "", "x")[0])
        self.assertIsNone(P.extrair("claude-sonnet", "texto solto", "", "x")[0])

    def test_cota(self):
        self.assertTrue(P.parece_cota("Error: 429 Too Many Requests"))
        self.assertTrue(P.parece_cota("", "You've hit your usage limit"))
        self.assertFalse(P.parece_cota("connection reset by peer"))


if __name__ == "__main__":
    unittest.main()
