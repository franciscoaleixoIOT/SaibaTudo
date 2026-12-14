# -*- coding: utf-8 -*-
"""
Publicação do Space da Reforma (backend/hf_space_reforma/publicar.py): só publica com gate aprovado, nunca em repositório público, e
nunca imprime token. Sem rede, sem huggingface_hub, sem token de verdade.
"""
import contextlib
import importlib.util
import io
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _servicos as S  # noqa: E402

spec = importlib.util.spec_from_file_location("reforma_publicar_space", str(S.APP / "backend" / "hf_space_reforma" / "publicar.py"))
pub = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pub)

GATE_OK = {"ok": 20, "total": 20, "taxa_pct": 100.0, "recusas_ok": 6, "recusas_total": 6, "aprovado": True, "falhas": []}
TOKEN_FALSO = "hf_" + "x" * 30


class RepositoryNotFoundError(Exception):
    pass


class ApiFalsa:
    def __init__(self, existentes):
        self.existentes, self.chamadas = dict(existentes), []

    def repo_info(self, repo_id, repo_type=None):
        if (repo_type, repo_id) not in self.existentes:
            raise RepositoryNotFoundError(repo_id)
        return type("Info", (), {"private": self.existentes[(repo_type, repo_id)]})()

    def create_repo(self, repo_id, **k):
        self.chamadas.append(("create_repo", repo_id, k))


class Publicar(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="reforma-pub-"))
        self.adaptador = self.tmp / "final"
        self.adaptador.mkdir()
        (self.adaptador / "adapter_config.json").write_text(json.dumps({"base_model_name_or_path": pub.BASE_PADRAO}), encoding="utf-8")
        (self.adaptador / "adapter_model.safetensors").write_bytes(b"0" * 16)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def gate(self, **mudancas):
        caminho = self.tmp / "gate.json"
        caminho.write_text(json.dumps({**GATE_OK, **mudancas}), encoding="utf-8")
        return caminho

    def rodar(self, *argv):
        saida, erro = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(saida), contextlib.redirect_stderr(erro):
            try:
                codigo = pub.main([str(a) for a in argv])
            except SystemExit as e:
                codigo = e.code
        return codigo, saida.getvalue() + erro.getvalue()

    def test_gate_aprovado_e_obrigatorio(self):
        self.assertEqual(pub.conferir_gate(self.gate())["ok"], 20)
        # o total exigido é o do gate vivo; relatório de 21 casos é do gate antigo (com o caso da Cesta Básica) e não publica
        import benchmark_fidelidade as bf
        self.assertEqual(pub.TOTAL_GATE, len(bf.montar_casos()))
        for ruim in ({"aprovado": False}, {"recusas_ok": 5}, {"total": 21, "ok": 21}, {"total": 19}, {"taxa_pct": 85.0, "ok": 17},
                     {"falhas": [{"tipo": "recusa", "idioma": "de"}]}):
            with self.assertRaises(SystemExit):
                pub.conferir_gate(self.gate(**ruim))
        with self.assertRaises(SystemExit):
            pub.conferir_gate(self.tmp / "nao-existe.json")
        codigo, texto = self.rodar("--adapter-dir", self.adaptador)  # sem --gate-relatorio o adaptador não sobe
        self.assertNotEqual(codigo, 0)
        self.assertIn("--gate-relatorio", texto)
        codigo, texto = self.rodar("--plano", "--adapter-dir", self.adaptador, "--gate-relatorio", self.gate(aprovado=False))
        self.assertNotEqual(codigo, 0)  # nem o plano aceita gate reprovado

    def test_adaptador_tem_de_ser_da_base_do_space(self):
        self.assertEqual(pub.conferir_adaptador(self.adaptador, pub.BASE_PADRAO)["arquivos"], ["adapter_config.json", "adapter_model.safetensors"])
        with self.assertRaises(SystemExit):
            pub.conferir_adaptador(self.adaptador, "Qwen/Qwen3-30B-A3B-Instruct-2507")
        with self.assertRaises(SystemExit):
            pub.conferir_adaptador(self.tmp, pub.BASE_PADRAO)

    def test_plano_nao_le_nem_imprime_token(self):
        escrita, leitura = self.tmp / "escrita.txt", self.tmp / "leitura.txt"
        escrita.write_text(TOKEN_FALSO + "A", encoding="utf-8")
        leitura.write_text(TOKEN_FALSO + "B", encoding="utf-8")
        original = pub._token_de
        pub._token_de = lambda *a, **k: self.fail("o plano não pode ler token")
        try:
            codigo, texto = self.rodar("--plano", "--adapter-dir", self.adaptador, "--gate-relatorio", self.gate(), "--token-file", escrita, "--read-token-file", leitura)
        finally:
            pub._token_de = original
        self.assertEqual(codigo, 0)
        self.assertNotIn(TOKEN_FALSO, texto)
        plano = json.loads(texto)
        self.assertTrue(plano["token_escrita"]["existe"] and plano["token_leitura"]["existe"])
        self.assertEqual(plano["space"]["variaveis"]["ASK_MODEL_ID"], pub.BASE_PADRAO)
        self.assertEqual(plano["space"]["segredo"], "HF_TOKEN (token de leitura)")

    def test_token_invalido_nao_aparece_no_erro(self):
        ruim = self.tmp / "ruim.txt"
        ruim.write_text("segredo-que-nao-comeca-por-hf", encoding="utf-8")
        with self.assertRaises(SystemExit) as e:
            pub._token_de(ruim, "leitura")
        self.assertNotIn("segredo-que-nao-comeca-por-hf", str(e.exception))
        with self.assertRaises(SystemExit):  # sem token de leitura não se usa o de escrita no Space
            pub.caminho_token_leitura(str(self.tmp / "ausente.txt"))

    def test_repositorio_publico_para_tudo_e_novo_nasce_privado(self):
        api = ApiFalsa({("model", "u/publico"): False, ("space", "u/privado"): True})
        with self.assertRaises(SystemExit):
            pub.garantir_privado(api, "u/publico", "model")
        pub.garantir_privado(api, "u/privado", "space", space_sdk="gradio")
        self.assertEqual(api.chamadas, [])  # existente e privado: nada a criar
        pub.garantir_privado(api, "u/novo", "space", space_sdk="gradio")
        self.assertEqual(api.chamadas, [("create_repo", "u/novo", {"repo_type": "space", "private": True, "exist_ok": False, "space_sdk": "gradio"})])

    def test_space_usa_o_4b_por_padrao_e_aceita_revisao_do_adaptador(self):
        fonte = (S.APP / "backend" / "hf_space_reforma" / "app.py").read_text(encoding="utf-8")
        self.assertIn('os.environ.get("ASK_MODEL_ID", "Qwen/Qwen3-4B-Instruct-2507")', fonte)
        self.assertIn('os.environ.get("LORA_MODEL_REVISION", "")', fonte)
        for nome in pub.ARQUIVOS_SPACE:
            self.assertTrue((S.APP / "backend" / "hf_space_reforma" / nome).is_file(), nome)


if __name__ == "__main__":
    unittest.main()
