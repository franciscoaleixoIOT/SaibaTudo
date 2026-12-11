# -*- coding: utf-8 -*-
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from stubs import carregar_com_stubs  # noqa: E402

FONTE = '''
import pacote_pesado
from outro_pesado import Coisa, funcao
from outro_pesado.sub import Mais

imagem = pacote_pesado.Image.debian(versao="3.12").pip_install("x").env({"A": "1"})
app = pacote_pesado.App("nome", image=imagem)
modelo = Coisa.from_pretrained("id", dtype=pacote_pesado.bf16).to("cuda")
PROMPT = "prompt de sistema do serviço"

@app.cls(gpu="A100", volumes={"/m": pacote_pesado.Volume.from_name("v", create_if_missing=True)})
class Servico:
    @pacote_pesado.enter()
    def carregar(self):
        raise RuntimeError("não pode rodar")

    def montar(self, pergunta):
        return [{"role": "system", "content": PROMPT}, {"role": "user", "content": "Pergunta: " + pergunta}]

@funcao(duration=45)
def gerar(x):
    return x * 2
'''


class Stubs(unittest.TestCase):
    def test_modulo_de_servico_carrega_sem_os_pacotes_e_a_logica_roda_de_verdade(self):
        with tempfile.TemporaryDirectory() as d:
            arq = Path(d) / "servico.py"
            arq.write_text(FONTE, encoding="utf-8")
            mod = carregar_com_stubs("servico_de_teste", arq, ["pacote_pesado", "outro_pesado", "outro_pesado.sub"])
        self.assertEqual(mod.PROMPT, "prompt de sistema do serviço")
        self.assertEqual(mod.Servico().montar("oi")[1]["content"], "Pergunta: oi")
        self.assertEqual(mod.gerar(3), 6)
        for nome in ("pacote_pesado", "outro_pesado", "outro_pesado.sub"):
            self.assertNotIn(nome, sys.modules)

    def test_modulo_real_volta_ao_lugar(self):
        import json as real
        with tempfile.TemporaryDirectory() as d:
            arq = Path(d) / "m.py"
            arq.write_text("import json\nX = json.qualquer.coisa(1)\n", encoding="utf-8")
            carregar_com_stubs("m_de_teste", arq, ["json"])
        self.assertIs(sys.modules["json"], real)


if __name__ == "__main__":
    unittest.main()
