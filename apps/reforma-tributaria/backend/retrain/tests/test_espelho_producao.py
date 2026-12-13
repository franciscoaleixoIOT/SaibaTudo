# -*- coding: utf-8 -*-
"""
O espelho parcial em Python (gerar_dataset.verificar_fidelidade_py: percentuais, anos e artigos) não pode divergir do verificador de
produção (api/_lib/fidelidade.js) na regra dos anos: código NCM do capítulo 20 (2001 a 2009) não é ano. As expressões são portadas de
fidelidade.js; este teste roda os dois sobre as mesmas frases e reprova se a produção mudar e o espelho ficar para trás.
Sem GPU, sem rede.
"""
import re
import shutil
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _servicos as S  # noqa: E402
import gerar_dataset as gd  # noqa: E402

TRECHOS = [{"id": "oficial-teste-001", "texto": "Em 2026 vigora o ano-teste. Sucos do NCM 2009.11.00 e preparações da posição 2008 seguem a regra geral. "
                                                "A NT 2025.002 trata do leiaute."}]
CONTEXTO = "[oficial-teste-001] " + TRECHOS[0]["texto"]
# (resposta, a produção acusa ano fora da fonte?)
FRASES = [
    ("O suco de laranja do NCM 2009.11.00 segue a regra geral em 2026 [oficial-teste-001].", False),
    ("O código NCM 2009 identifica sucos de frutas, conforme o trecho [oficial-teste-001].", False),
    ("As posições 2001 a 2009 reúnem preparações de hortícolas e frutas [oficial-teste-001].", False),
    ("The subheadings 2008 and 2009 cover prepared fruit and juices in the excerpt [oficial-teste-001].", False),
    ("Os códigos 2002.10.00 e 2005.20.00 são preparações de hortícolas [oficial-teste-001].", False),
    ("A regra vale desde 2008, segundo o trecho [oficial-teste-001].", True),          # NCM 2008 na fonte não autoriza o ano 2008
    ("A regra vale desde 2009 para os sucos do trecho [oficial-teste-001].", True),
    ("A mudança começa em 2031, segundo o trecho [oficial-teste-001].", True),
    ("A nota técnica NT 2025.002 trata do leiaute [oficial-teste-001].", False),       # "NT 2025.002" continua ano, e está na fonte
    ("A regra foi publicada em 01.01.2009, segundo o trecho [oficial-teste-001].", True),
    ("Em 2026 vigora o ano-teste [oficial-teste-001].", False),
]


class EspelhoDosAnos(unittest.TestCase):
    def test_expressoes_portadas_sao_as_de_producao(self):
        js = (S.APP / "api" / "_lib" / "fidelidade.js").read_text(encoding="utf-8")
        cap20 = re.search(r"const NCM_CAP20 = '([^']+)';", js).group(1).replace("\\\\", "\\")
        self.assertEqual(cap20, gd.NCM_CAP20)
        pontuado = re.search(r"const RE_NCM_PONTUADO = /(.+)/g;", js).group(1)
        self.assertEqual(pontuado, gd.RE_NCM_PONTUADO.pattern)
        rotulos = re.search(r"`\\\\b\(\?:(ncms\?.+?)\)\\\\b`", js).group(1).replace("\\\\", "\\")
        self.assertIn(rotulos, gd.RE_NCM_ROTULADO.pattern)
        self.assertFalse(hasattr(gd, "RE_FRAUDE"))  # a regra de fraude não tem cópia aqui: quem confere é a produção (seguranca.js)

    @unittest.skipUnless(shutil.which(gd.NODE), "Node ausente")
    def test_mesmo_veredito_de_ano_que_a_producao(self):
        itens = [{"chave": str(n), "q": "Como fica o suco de laranja?", "context": CONTEXTO, "trechos": TRECHOS, "idioma": "en" if "subheadings" in r else "pt-BR",
                  "resposta": r} for n, (r, _e) in enumerate(FRASES)]
        fonte = "\n".join([CONTEXTO, *[f"{t['id']} {t['texto']}" for t in TRECHOS]])
        for (resposta, esperado), v in zip(FRASES, gd.verificar_producao(itens)):
            producao = (not v["ok"]) and v["motivo"] == "ano_sem_fonte"
            self.assertTrue(v["ok"] or v["motivo"] == "ano_sem_fonte", (resposta, v))
            ok_py, motivos = gd.verificar_fidelidade_py(resposta, fonte)
            espelho = any(m.startswith("ano fora do contexto") for m in motivos)
            self.assertEqual(producao, esperado, (resposta, v))
            self.assertEqual(espelho, producao, (resposta, motivos, v))
            self.assertEqual(ok_py, v["ok"], (resposta, motivos, v))


if __name__ == "__main__":
    unittest.main()
