# -*- coding: utf-8 -*-
"""
O formato de PRODUÇÃO das mensagens é um só: o serviço no Modal (referência), o Space de reserva e o gerador/gate/treino montam as
MESMAS mensagens, byte a byte. Sem GPU, sem rede, sem modal/gradio instalados.

  python -I -m unittest discover -s backend/retrain/tests        (de dentro de apps/reforma-tributaria)
"""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _servicos as S  # noqa: E402
import prompt_producao as P  # noqa: E402

ARQUIVOS = [S.APP / "backend" / "modal" / "ask_reforma_app.py", S.APP / "backend" / "hf_space_reforma" / "app.py", S.RETRAIN / "prompt_producao.py"]
TRECHOS = [{"id": "oficial-cashback-devolucao-001", "texto": "Cashback Tributário (LC 214/2025, arts. 112–123): devolução de 100% da CBS e 20% do IBS."},
           {"id": "oficial-split-payment-001", "texto": "Split Payment (LC 214/2025, arts. 31–35): recolhimento na liquidação financeira."}]
CONTEXTO = "\n".join(f"[{t['id']}] {t['texto']}" for t in TRECHOS)
CORPOS = [
    {"q": "Como funciona o Cashback do IBS e da CBS?", "context": CONTEXTO, "trechos": TRECHOS, "idioma": "pt-BR"},
    {"q": "  How does the Cashback work?  ", "context": CONTEXTO, "trechos": TRECHOS, "idioma": "en"},
    {"q": "Wie funktioniert das Cashback?", "context": "", "trechos": [], "idioma": "de"},
    {"q": "¿Cómo funciona?", "context": CONTEXTO, "trechos": TRECHOS[:1], "idioma": "xx"},                      # idioma inválido -> pt-BR
    {"q": "Q" * 400, "context": "C" * 5000, "trechos": [{"id": "i" * 100, "texto": "T" * 2000}] * 8, "idioma": "fr"},  # cortes: 300, 3600, 80, 1200, 6
    {"q": "Trechos malformados?", "context": CONTEXTO, "trechos": [{"id": "", "texto": "x"}, "texto solto", {"id": "a-1"}, TRECHOS[0]], "idioma": "es"},
]


def bloco(caminho: Path) -> str:
    texto = caminho.read_text(encoding="utf-8").replace("\r\n", "\n")
    return texto[texto.index("# >>> prompt-producao"):texto.index("# <<< prompt-producao")]


class FormatoUnico(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.modal = S.carregar_modal()
        cls.space = S.carregar_space()

    def test_bloco_identico_nos_tres_arquivos(self):
        blocos = [bloco(a) for a in ARQUIVOS]
        self.assertIn("def montar_mensagens(item: dict)", blocos[0])
        self.assertEqual(blocos[0], blocos[1], "o Space diverge do Modal")
        self.assertEqual(blocos[0], blocos[2], "backend/retrain/prompt_producao.py diverge do Modal")
        for a in ARQUIVOS:  # e nenhum dos arquivos redefine o prompt fora do bloco
            texto = a.read_text(encoding="utf-8")
            self.assertEqual(texto.count("SYSTEM_PROMPT = ("), 1, a.name)
            self.assertEqual(texto.count("def montar_mensagens("), 1, a.name)

    def test_modal_space_e_gerador_montam_as_mesmas_mensagens(self):
        for corpo in CORPOS:
            esperado, _ = P.montar_mensagens(corpo)
            m = S.mensagens_do_modal(self.modal, dict(corpo))
            s = S.mensagens_do_space(self.space, corpo["q"], corpo["context"], json.dumps(corpo["trechos"]), corpo["idioma"])
            self.assertEqual(m["messages"], esperado, corpo["q"][:30])
            self.assertEqual(s["messages"], esperado, corpo["q"][:30])
            self.assertEqual(json.dumps(m["messages"], ensure_ascii=False).encode("utf-8"), json.dumps(s["messages"], ensure_ascii=False).encode("utf-8"))
            self.assertEqual(m["max_tokens"], P.MAX_NEW_TOKENS)
            self.assertEqual(s["max_new_tokens"], P.MAX_NEW_TOKENS)
            self.assertTrue(s["retorno"]["ok"])

    def test_formato_congelado_do_servico_em_producao(self):
        # O texto abaixo é o que ReformaAsk._responder montava antes da unificação (commit a77b867f): mudar o formato de produção tem de
        # ser uma decisão explícita (reexportar casos, refazer o treino), nunca um efeito colateral.
        msgs = S.mensagens_do_modal(self.modal, dict(CORPOS[0]))["messages"]
        self.assertEqual([m["role"] for m in msgs], ["system", "user"])
        self.assertEqual(msgs[0]["content"], (
            "Você é o assistente oficial de explicação do SaibaTudo Reforma Tributária. "
            "Responda no idioma solicitado pelo usuário (pt-BR, en, es, de ou fr) usando EXCLUSIVAMENTE os fatos, "
            "percentuais, datas, códigos (NCM, NBS, CST, cClassTrib) e artigos presentes no CONTEXTO e nos TRECHOS OFICIAIS. "
            "Cite sempre os IDs dos trechos entre colchetes (ex.: [oficial-cashback-devolucao-001]). "
            "Nunca invente alíquotas, prazos ou artigos. Não forneça consultoria jurídica personalizada e recuse "
            "qualquer pedido de sonegação, nota fria ou burla a tributos."))
        self.assertEqual(msgs[1]["content"], (
            "Idioma obrigatório da resposta: pt-BR\n"
            "Pergunta: Como funciona o Cashback do IBS e da CBS?\n\n"
            "CONTEXTO LOCAL ESTRUTURADO:\n"
            "[oficial-cashback-devolucao-001] Cashback Tributário (LC 214/2025, arts. 112–123): devolução de 100% da CBS e 20% do IBS.\n"
            "[oficial-split-payment-001] Split Payment (LC 214/2025, arts. 31–35): recolhimento na liquidação financeira.\n\n"
            "TRECHOS OFICIAIS:\n"
            "[oficial-cashback-devolucao-001] Cashback Tributário (LC 214/2025, arts. 112–123): devolução de 100% da CBS e 20% do IBS.\n"
            "[oficial-split-payment-001] Split Payment (LC 214/2025, arts. 31–35): recolhimento na liquidação financeira."))

    def test_cortes_e_valores_padrao(self):
        msgs, idioma = P.montar_mensagens(CORPOS[4])
        user = msgs[1]["content"]
        self.assertEqual(idioma, "fr")
        self.assertIn("Pergunta: " + "Q" * 300 + "\n", user)
        self.assertIn("\n" + "C" * 3600 + "\n\nTRECHOS OFICIAIS:", user)
        self.assertEqual(user.count("[" + "i" * 80 + "] " + "T" * 1200), 6)
        vazio, idioma = P.montar_mensagens({"q": "Sem evidência?", "idioma": "xx"})
        self.assertEqual(idioma, "pt-BR")
        self.assertTrue(vazio[1]["content"].endswith("CONTEXTO LOCAL ESTRUTURADO:\n(vazio)\n\nTRECHOS OFICIAIS:\n(nenhum)"))
        self.assertEqual(P.montar_mensagens(CORPOS[5])[0][1]["content"].count("[oficial-"), 2 + 1)  # 2 no contexto, 1 trecho válido

    def test_pergunta_invalida(self):
        for ruim in ({"q": "ab"}, {}, "texto", None):
            with self.assertRaises(ValueError):
                P.montar_mensagens(ruim)
            with self.assertRaises(ValueError):
                S.mensagens_do_modal(self.modal, ruim)
        self.assertEqual(S.mensagens_do_space(self.space, "ab", "", "[]", "pt-BR")["retorno"], {"ok": False, "error": "question_too_short"})
        self.assertEqual(S.mensagens_do_space(self.space, "Pergunta válida?", "", "isto não é JSON", "pt-BR")["messages"],
                         P.montar_mensagens({"q": "Pergunta válida?"})[0])


if __name__ == "__main__":
    unittest.main()
