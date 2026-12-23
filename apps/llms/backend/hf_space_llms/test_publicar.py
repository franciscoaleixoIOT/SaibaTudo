# -*- coding: utf-8 -*-
"""publicar.py com o Hugging Face de mentira: nada sai para a rede."""
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import publicar  # noqa: E402


class Api:
    def __init__(self, variaveis=None, erro_revisao=False):
        self.v, self.passos, self.erro = dict(variaveis or {}), [], erro_revisao

    def model_info(self, repo, revision):
        if self.erro:
            raise RuntimeError("revisão não existe")
        self.passos.append(("conferir", revision))

    def upload_folder(self, **k):
        self.passos.append(("enviar", Path(k["folder_path"]).name, k["repo_id"], tuple(k["ignore_patterns"])))
        return types.SimpleNamespace(oid="sha-novo")

    def add_space_variable(self, _s, k, v):
        self.v[k] = v

    def get_space_variables(self, _s):
        return dict(self.v)

    def delete_space_variable(self, _s, k):
        del self.v[k]

    def restart_space(self, *_a, **_k):
        self.passos.append(("reiniciar",))

    def __getattr__(self, nome):  # create_repo, upload_file, add_space_secret, request_space_hardware
        return lambda *a, **k: None


class Publicar(unittest.TestCase):
    def rodar(self, api, *args):
        with tempfile.TemporaryDirectory() as d:
            token = Path(d) / "t.txt"
            token.write_text("hf_x", encoding="utf-8")
            pasta = Path(d) / "llms-lora-v9"
            pasta.mkdir()
            (pasta / "adapter_model.safetensors").write_bytes(b"x")
            args = [str(pasta) if x == "PASTA" else x for x in args]
            with mock.patch.dict(sys.modules, {"huggingface_hub": types.SimpleNamespace(HfApi=lambda token: api)}), mock.patch("builtins.print"):
                return publicar.main([*args, "--token-file", str(token), "--read-token-file", str(token)])

    def test_versao_nova_fica_presa_na_revisao_enviada(self):
        api = Api({"LORA_MODEL_ID": "x/y"})
        self.rodar(api, "--adapter-dir", "PASTA")
        self.assertEqual((api.v["ASK_ADAPTER_ID"], api.v["ASK_ADAPTER_REVISION"]), ("franciscoaleixo/saibatudo-llms-lora", "sha-novo"))
        self.assertNotIn("LORA_MODEL_ID", api.v)
        self.assertEqual([p[0] for p in api.passos], ["enviar", "reiniciar"])

    def test_voltar_usa_a_revisao_pedida_sem_enviar_nada(self):
        api = Api({"ASK_ADAPTER_ID": "x/y", "ASK_ADAPTER_REVISION": "sha-novo"})
        self.rodar(api, "--adapter-revision", "sha-antigo")
        self.assertEqual(api.v["ASK_ADAPTER_REVISION"], "sha-antigo")
        self.assertEqual(api.passos, [("conferir", "sha-antigo"), ("reiniciar",)])

    def test_revisao_inexistente_para_antes_de_mexer_no_space(self):
        api = Api({"ASK_ADAPTER_REVISION": "atual"}, erro_revisao=True)
        with self.assertRaises(RuntimeError):
            self.rodar(api, "--adapter-revision", "errada")
        self.assertEqual((api.v, api.passos), ({"ASK_ADAPTER_REVISION": "atual"}, []))

    def test_os_dois_juntos_ou_pasta_sem_modelo_sao_recusados(self):
        with mock.patch("sys.stderr"):
            for args in (["--adapter-dir", "PASTA", "--adapter-revision", "a"], ["--adapter-dir", "nao-existe"]):
                with self.assertRaises(SystemExit):
                    self.rodar(Api(), *args)


if __name__ == "__main__":
    unittest.main()
