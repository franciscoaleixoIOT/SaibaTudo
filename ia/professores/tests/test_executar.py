# -*- coding: utf-8 -*-
import argparse
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import executar as E  # noqa: E402
import professores as P  # noqa: E402


def caso(i, protegido=False, so_avaliacao=False):
    return {"id": f"app:t:{i}", "app": "achavaga", "tipo": "t", "idioma": "pt-BR", "system": "S", "user": f"U{i}", "protegido": protegido, "so_avaliacao": so_avaliacao,
            "verificacao": {}}


ARGS = argparse.Namespace(timeout=5, tentativas=2, quieto=True)


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.cache = Path(self.tmp.name) / "cache"
        self.orc = E.Orcamento(Path(self.tmp.name) / "orc.json", 1000)
        self._ver = E.vereditos
        E.vereditos = lambda app, itens: [{"chave": i["chave"], "ok": "ruim" not in i["resposta"], "motivo": None if "ruim" not in i["resposta"] else "x"} for i in itens]

    def tearDown(self):
        E.vereditos = self._ver
        self.tmp.cleanup()


class Cache(Base):
    def test_segunda_execucao_nao_chama_ninguem(self):
        chamadas = []

        def chamar(prof, prompt, t, pasta):
            chamadas.append(prof)
            return {"ok": True, "resposta_bruta": f"resposta de {prof}", "erro": None, "tipo_erro": None, "tempo_s": 0.1}

        casos = [caso(1), caso(2)]
        nomes = ["codex-terra", "claude-sonnet"]
        l1, r1 = E.executar("achavaga", casos, nomes, ARGS, self.cache, self.orc, chamar, lambda s: None)
        self.assertEqual(len(chamadas), 4)
        self.assertEqual(r1["respostas"], 4)
        l2, r2 = E.executar("achavaga", casos, nomes, ARGS, self.cache, self.orc, chamar, lambda s: None)
        self.assertEqual(len(chamadas), 4)
        self.assertTrue(all(x["do_cache"] for x in l2))
        self.assertEqual([x["resposta"] for x in l1], [x["resposta"] for x in l2])
        self.assertEqual(self.orc.usadas(), 4)

    def test_chave_depende_de_modelo_e_do_caso(self):
        self.assertNotEqual(E.chave_cache("codex-terra", caso(1)), E.chave_cache("codex-sol", caso(1)))
        self.assertNotEqual(E.chave_cache("codex-terra", caso(1)), E.chave_cache("codex-terra", caso(2)))
        self.assertEqual(E.chave_cache("codex-terra", caso(1)), E.chave_cache("codex-terra", dict(caso(1), id="outro id")))

    def test_retoma_so_o_que_falhou(self):
        falhar = {"claude-sonnet"}
        chamadas = []

        def chamar(prof, prompt, t, pasta):
            chamadas.append(prof)
            if prof in falhar:
                return {"ok": False, "resposta_bruta": None, "erro": "caiu", "tipo_erro": "cli", "tempo_s": 0.1}
            return {"ok": True, "resposta_bruta": "boa", "erro": None, "tipo_erro": None, "tempo_s": 0.1}

        nomes = ["codex-terra", "claude-sonnet"]
        l1, _ = E.executar("achavaga", [caso(1)], nomes, ARGS, self.cache, self.orc, chamar, lambda s: None)
        self.assertEqual(chamadas.count("claude-sonnet"), 2)  # 2 tentativas
        self.assertEqual([x["ok_chamada"] for x in l1], [True, False])
        self.assertEqual(l1[1]["tipo_erro"], "cli")
        falhar.clear()
        chamadas.clear()
        l2, _ = E.executar("achavaga", [caso(1)], nomes, ARGS, self.cache, self.orc, chamar, lambda s: None)
        self.assertEqual(chamadas, ["claude-sonnet"])
        self.assertTrue(all(x["ok_chamada"] for x in l2))


class Regras(Base):
    def test_nova_tentativa_depois_de_falha(self):
        n = {"v": 0}

        def chamar(prof, prompt, t, pasta):
            n["v"] += 1
            if n["v"] == 1:
                return {"ok": False, "resposta_bruta": None, "erro": "tempo-limite", "tipo_erro": "tempo", "tempo_s": 5}
            return {"ok": True, "resposta_bruta": "\x1b[1mboa\x1b[0m", "erro": None, "tipo_erro": None, "tempo_s": 1}

        esperas = []
        r = E.obter("codex-terra", caso(1), self.cache, self.orc, 5, 2, self.tmp.name, chamar, esperas.append)
        self.assertTrue(r["ok"])
        self.assertEqual(r["resposta"], "boa")
        self.assertEqual(r["tentativas"], 2)
        self.assertEqual(len(esperas), 1)

    def test_orcamento_para_as_chamadas(self):
        orc = E.Orcamento(Path(self.tmp.name) / "orc2.json", 3)
        chamadas = []

        def chamar(prof, prompt, t, pasta):
            chamadas.append(prof)
            return {"ok": True, "resposta_bruta": "boa", "erro": None, "tipo_erro": None, "tempo_s": 0.1}

        linhas, resumo = E.executar("achavaga", [caso(i) for i in range(5)], ["codex-terra"], ARGS, self.cache, orc, chamar, lambda s: None)
        self.assertEqual(len(chamadas), 3)
        self.assertTrue(resumo["orcamento_esgotado"])
        self.assertEqual(sum(1 for x in linhas if x["ok_chamada"]), 3)
        self.assertEqual({x["tipo_erro"] for x in linhas if not x["ok_chamada"]}, {"orcamento"})

    def test_cota_suspende_o_professor_e_os_outros_seguem(self):
        def chamar(prof, prompt, t, pasta):
            if prof == "kilo-glm-5.3":
                return {"ok": False, "resposta_bruta": None, "erro": "429 quota", "tipo_erro": "cota", "tempo_s": 0.1}
            return {"ok": True, "resposta_bruta": "boa", "erro": None, "tipo_erro": None, "tempo_s": 0.1}

        args = argparse.Namespace(timeout=5, tentativas=1, quieto=True)
        linhas, resumo = E.executar("achavaga", [caso(i) for i in range(6)], ["kilo-glm-5.3", "kilo-qwen4-max"], args, self.cache, self.orc, chamar, lambda s: None)
        glm = [x for x in linhas if x["professor"] == "kilo-glm-5.3"]
        self.assertEqual([x["tipo_erro"] for x in glm], ["cota"] * 3 + ["suspenso"] * 3)
        self.assertIn("kilo-glm-5.3", resumo["suspensos"])
        self.assertTrue(all(x["ok_chamada"] for x in linhas if x["professor"] == "kilo-qwen4-max"))

    def test_em_serie_por_cli_e_paralelo_entre_clis(self):
        ativos, pico, trava = {}, {}, threading.Lock()

        def chamar(prof, prompt, t, pasta):
            cli = P.PROFESSORES[prof]["cli"]
            with trava:
                ativos[cli] = ativos.get(cli, 0) + 1
                pico[cli] = max(pico.get(cli, 0), ativos[cli])
                pico["total"] = max(pico.get("total", 0), sum(ativos.values()))
            time.sleep(0.02)
            with trava:
                ativos[cli] -= 1
            return {"ok": True, "resposta_bruta": "boa", "erro": None, "tipo_erro": None, "tempo_s": 0.02}

        E.executar("achavaga", [caso(i) for i in range(4)], list(P.PROFESSORES), ARGS, self.cache, self.orc, chamar, lambda s: None)
        for cli in P.CLIS:
            self.assertEqual(pico[cli], 1, cli)
        self.assertGreater(pico["total"], 1)

    def test_orcamento_vale_entre_processos(self):
        # dois executores (um por CLI) no mesmo arquivo: a trava de arquivo não deixa perder contagem nem passar do teto
        arq = Path(self.tmp.name) / "orc3.json"
        a, b = E.Orcamento(arq, 40), E.Orcamento(arq, 40)
        gastos = []

        def gastar(o):
            for _ in range(30):
                gastos.append(o.gastar())

        ts = [threading.Thread(target=gastar, args=(o,)) for o in (a, b)]
        [t.start() for t in ts]
        [t.join() for t in ts]
        self.assertEqual(sum(gastos), 40)
        self.assertEqual(a.usadas(), 40)
        self.assertFalse(arq.with_suffix(".json.lock").exists())

    def test_caso_so_de_avaliacao_nao_e_enviado_quando_pedido(self):
        chamadas = []

        def chamar(prof, prompt, t, pasta):
            chamadas.append(prompt)
            return {"ok": True, "resposta_bruta": "boa", "erro": None, "tipo_erro": None, "tempo_s": 0.1}

        args = argparse.Namespace(**{**vars(ARGS), "pular_avaliacao": True})
        linhas, resumo = E.executar("achavaga", [caso(1, so_avaliacao=True), caso(2)], ["agy-neon"], args, self.cache, self.orc, chamar, lambda s: None)
        self.assertEqual((len(chamadas), resumo["enviaveis"]), (1, 1))
        linhas, resumo = E.executar("achavaga", [caso(1, so_avaliacao=True), caso(2)], ["agy-neon"], ARGS, self.cache, self.orc, chamar, lambda s: None)
        self.assertEqual(resumo["enviaveis"], 2)  # sem a opção, tudo o que não é protegido vai (piloto)

    def test_protegido_nunca_e_enviado_e_veredito_entra_na_linha(self):
        chamadas = []

        def chamar(prof, prompt, t, pasta):
            chamadas.append(prompt)
            return {"ok": True, "resposta_bruta": "resposta ruim" if "U2" in prompt else "boa", "erro": None, "tipo_erro": None, "tempo_s": 0.1}

        linhas, resumo = E.executar("achavaga", [caso(1, protegido=True), caso(2), caso(3)], ["agy-neon"], ARGS, self.cache, self.orc, chamar, lambda s: None)
        self.assertEqual(len(chamadas), 2)
        self.assertEqual(resumo["enviaveis"], 2)
        self.assertEqual({x["caso_id"]: x["veredito"]["ok"] for x in linhas}, {"app:t:2": False, "app:t:3": True})
        self.assertEqual(linhas[0]["veredito"]["motivo"], "x")

    def test_resposta_vazia_nao_entra_no_cache(self):
        def chamar(prof, prompt, t, pasta):
            return {"ok": True, "resposta_bruta": "<think>só pensou</think>", "erro": None, "tipo_erro": None, "tempo_s": 0.1}

        r = E.obter("codex-terra", caso(1), self.cache, self.orc, 5, 2, self.tmp.name, chamar, lambda s: None)
        self.assertFalse(r["ok"])
        self.assertEqual(r["tipo_erro"], "vazia")
        self.assertFalse(E.caminho_cache(self.cache, "codex-terra", caso(1)).exists())


class ProcessoReal(Base):
    def test_tempo_limite_mata_o_processo(self):
        antigo = P.comando
        P.comando = lambda prof, prompt, arq, t, pre=None: ([sys.executable, "-I", "-c", "import time; time.sleep(120)"], None)
        try:
            t0 = time.time()
            r = E.chamar_cli("codex-terra", "x", 1, self.tmp.name, margem_s=1)
        finally:
            P.comando = antigo
        self.assertFalse(r["ok"])
        self.assertEqual(r["tipo_erro"], "tempo")
        self.assertLess(time.time() - t0, 40)

    def test_roda_em_pasta_vazia_com_stdin(self):
        # um "professor" falso: python que lê o stdin, confere que a pasta atual está vazia e grava a última mensagem
        script = ("import sys,os; d=sys.stdin.buffer.read().decode('utf-8'); n=len(os.listdir('.')); "
                  "open('ultima_mensagem.txt','w',encoding='utf-8').write(str(n)+'|'+d[-9:])")
        antigo = P.comando
        P.comando = lambda prof, prompt, arq, t, pre=None: ([sys.executable, "-I", "-c", script], prompt)
        try:
            with tempfile.TemporaryDirectory() as vazia:
                r = E.chamar_cli("codex-terra", "prompt com acento: ação", 20, vazia)
        finally:
            P.comando = antigo
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["resposta_bruta"], "0|nto: ação")


if __name__ == "__main__":
    unittest.main()
