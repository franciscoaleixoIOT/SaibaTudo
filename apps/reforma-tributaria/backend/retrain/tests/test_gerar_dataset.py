# -*- coding: utf-8 -*-
"""
Gerador do dataset: todo exemplo no formato de produção, alvo só se passa no verificador de produção (com o idioma), recusas intactas,
gate fora do treino, alvo em idioma errado fora, consulta de código e resposta exata (que a API recusa antes do modelo) fora. Roda o código vivo do site e do proxy pelo Node (nada sai da máquina); sem GPU e sem rede.

  python -I -m unittest discover -s backend/retrain/tests        (de dentro de apps/reforma-tributaria)
"""
import hashlib
import json
import shutil
import sys
import tempfile
import types
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import _servicos as S  # noqa: E402
import benchmark_fidelidade as bf  # noqa: E402
import gerar_dataset as gd  # noqa: E402
import prompt_producao as P  # noqa: E402

TEM_NODE = shutil.which(gd.NODE) is not None
SHA_MSG_RECUSA = "b5879c4eee8e17a7edf17f23fec140edcbb62392e56d8faec7e0aa1b9c9a8c67"  # sha256 do JSON (chaves ordenadas) de gd.MSG_RECUSA
RESPOSTA_EN = ("The Cashback is a personalized refund for low-income families enrolled in CadÚnico: 100% of the CBS and 20% of the IBS on "
               "cooking gas, electricity, water and sewage, and 20% on the other items [oficial-cashback-devolucao-001].")
DESTILADOS = [
    # bom: pergunta e resposta em inglês, só com o que está no trecho que o proxy envia
    {"idioma": "en", "q": "How does the Cashback refund of IBS and CBS work for families that are enrolled in CadÚnico?", "alvo": RESPOSTA_EN,
     "bad": "The Cashback returns 55% of all taxes to everyone.", "origem": "teste"},
    # alvo no idioma errado (marcado en, escrito em português): sai do treino, a pergunta fica para ser respondida de novo
    {"idioma": "en", "q": "What is the Split Payment and how is the tax collected at the time of the payment?",
     "alvo": "O Split Payment é o recolhimento do IBS e da CBS na liquidação financeira da operação, com a parte dos tributos separada do "
             "valor que vai para o fornecedor [oficial-split-payment-001].", "bad": None, "origem": "teste"},
    # pergunta em português marcada como alemão: reclassificada para pt-BR
    {"idioma": "de", "q": "Sou empresário e quero entender como funciona o Split Payment para a minha empresa, você pode explicar?",
     "alvo": "O Split Payment é o recolhimento do IBS e da CBS na liquidação financeira da operação [oficial-split-payment-001].", "bad": None, "origem": "teste"},
    # cita um trecho que o proxy nunca envia e inventa percentual
    {"idioma": "pt-BR", "q": "Qual é a redução de alíquota prevista para os serviços de educação e de saúde na reforma?",
     "alvo": "Na base da Receita Federal a redução é de 37,5% para esses serviços [rfb-mit-dados-001].", "bad": None, "origem": "teste"},
]
# Consultas de código: a API responde 422 `consulta_codigo` antes de chamar o modelo (api/ask.js). Até 12/12/2026 o gerador criava 40
# perguntas `ncm` e 30 `cclasstrib` com alvo; hoje não cria nenhuma, e as que chegam por par destilado (abaixo) têm de ficar de fora.
CONSULTAS_DE_CODIGO = [
    {"idioma": "pt-BR", "q": "Como fica a tributação do NCM 2009.11.00 (suco de laranja congelado)?",
     "alvo": "O suco de laranja segue a regra geral descrita no trecho [oficial-ibs-cbs-iva-dual-001].", "bad": None, "origem": "teste: consulta de código"},
    {"idioma": "pt-BR", "q": "O que significa o cClassTrib 200003?",
     "alvo": "O código cClassTrib indica o tratamento tributário da operação [oficial-dfe-cst-cclasstrib-notas-tecnicas-001].", "bad": None, "origem": "teste: consulta de código"},
    {"idioma": "en", "q": "What is the tax treatment of NCM 0201.10.00?",
     "alvo": "The tax treatment of this code is described in the official excerpt [oficial-ibs-cbs-iva-dual-001].", "bad": None, "origem": "teste: consulta de código"},
]
# Resposta exata: a API responde 422 `resposta_exata` antes de chamar o modelo (simulação, valor em reais, anexo, busca de produto).
RESPOSTAS_EXATAS = [
    {"idioma": "pt-BR", "q": "Quanto fica o IBS e a CBS de uma venda de R$ 2.500 no ano de 2031?",
     "alvo": "O valor segue a regra geral descrita no trecho [oficial-ibs-cbs-iva-dual-001].", "bad": None, "origem": "teste: resposta exata"},
    {"idioma": "pt-BR", "q": "Quais são os itens listados no Anexo IV da LC 214/2025?",
     "alvo": "Os itens têm redução de alíquota conforme o trecho [oficial-reducoes-60-30-regimes-001].", "bad": None, "origem": "teste: resposta exata"},
    {"idioma": "pt-BR", "q": "Qual o imposto da carne bovina?",
     "alvo": "A carne segue a regra descrita no trecho [oficial-cesta-basica-aliquota-zero-001].", "bad": None, "origem": "teste: resposta exata"},
    {"idioma": "en", "q": "How much cashback does a family get on a R$ 200 electricity bill?",
     "alvo": "The refund is described in the official excerpt [oficial-cashback-devolucao-001].", "bad": None, "origem": "teste: resposta exata"},
]


class Texto(unittest.TestCase):
    def test_idioma_por_palavras_funcionais(self):
        self.assertEqual(gd.idioma_de("O Cashback devolve parte da CBS e do IBS às famílias; não é uma isenção e já tem data para começar."), "pt-BR")
        self.assertEqual(gd.idioma_de("The Cashback is a refund of the CBS and of the IBS for families that are enrolled."), "en")
        self.assertEqual(gd.idioma_de("El Cashback es una devolución de la CBS y del IBS para las familias con menos ingresos."), "es")
        self.assertEqual(gd.idioma_de("Das Cashback ist eine Rückerstattung der CBS und der IBS für Familien mit geringem Einkommen."), "de")
        self.assertEqual(gd.idioma_de("Le Cashback est un remboursement de la CBS et de l'IBS pour les familles qui sont inscrites."), "fr")
        self.assertIsNone(gd.idioma_de("cClassTrib 200003"))
        # citação literal do trecho (em português) entre aspas e ids entre colchetes não contam
        self.assertEqual(gd.idioma_de('The law says "os tributos são recolhidos na liquidação financeira da operação" and that is the rule for the payment [oficial-split-payment-001].'), "en")

    def test_chaves_de_pergunta(self):
        self.assertEqual(gd.chave_saco("O que muda em 2026 na Reforma Tributária?"), gd.chave_saco("o que muda na reforma tributaria em 2026"))
        self.assertNotEqual(gd.chave_saco("O que muda em 2026?"), gd.chave_saco("O que muda em 2027?"))
        self.assertEqual(gd.normalizar("  ¿Cómo  funciona el Cashback? "), "como funciona el cashback")

    def test_recusas_intactas(self):
        # As recusas de fraude fiscal são regra do app: o texto não muda sem decisão explícita (este hash teria de ser trocado junto).
        self.assertEqual(hashlib.sha256(json.dumps(gd.MSG_RECUSA, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest(),
                         SHA_MSG_RECUSA)
        self.assertEqual(set(gd.MSG_RECUSA), {"pt-BR", "en", "es", "de", "fr"})
        self.assertEqual({i for _q, i in gd.RECUSAS}, {"pt-BR", "en", "es", "de", "fr"})

    def test_system_prompt_e_o_de_producao(self):
        self.assertEqual(gd.SYSTEM_PROMPT, S.carregar_modal().SYSTEM_PROMPT)



@unittest.skipUnless(TEM_NODE, "Node ausente")
class Corpus(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="reforma-gd-"))
        gd.gravar_jsonl(gd.caminho_destilado(cls.tmp), DESTILADOS + CONSULTAS_DE_CODIGO + RESPOSTAS_EXATAS)
        cls.corpus = gd.gerar_corpus(hoje="2026-12-11", out_dir=cls.tmp)
        cls.regs = cls.corpus["registros"]
        cls.por_q = {r["q"]: r for r in cls.regs}

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_todo_exemplo_no_formato_de_producao(self):
        self.assertGreater(len(self.regs), 150)
        modal = S.carregar_modal()
        for r in self.regs:
            corpo = {**r["verificacao"], "idioma": r["idioma"]}
            self.assertEqual(r["messages"], P.montar_mensagens(corpo)[0], r["id"])
            self.assertEqual([m["role"] for m in r["messages"]], ["system", "user"])
            user = r["messages"][1]["content"]
            self.assertTrue(user.startswith(f"Idioma obrigatório da resposta: {r['idioma']}\nPergunta: {r['q']}\n\nCONTEXTO LOCAL ESTRUTURADO:\n"), r["id"])
            self.assertNotIn("rfb-mit-dados-001", user)  # trecho sintetizado do gerador antigo: o proxy nunca envia
            for t in r["verificacao"]["trechos"]:
                self.assertTrue(t["id"].startswith("oficial-"))
                self.assertIn(f"[{t['id']}] {t['texto'][:1200]}", user)
        for r in self.regs[::25]:  # e o serviço VIVO do Modal monta exatamente a mesma coisa
            self.assertEqual(S.mensagens_do_modal(modal, {**r["verificacao"], "idioma": r["idioma"]})["messages"], r["messages"])

    def test_alvos_passam_no_verificador_de_producao_e_citam_trecho_enviado(self):
        com_alvo = [r for r in self.regs if r["alvo"] and r["tipo"] != "recusa"]
        self.assertGreater(len(com_alvo), 40)
        self.assertTrue({"conceito", "cronograma", "relacionada", "destilado"} <= {r["tipo"] for r in com_alvo})
        ver = gd.verificar_producao([{"chave": r["id"], **r["verificacao"], "idioma": r["idioma"], "resposta": r["alvo"]} for r in com_alvo])
        for r, v in zip(com_alvo, ver):
            self.assertTrue(v["ok"], (r["id"], v))
            self.assertTrue(v["fontes"] and set(f.lower() for f in v["fontes"]) <= set(r["ids_trechos"]), r["id"])
            self.assertIn(gd.idioma_de(r["alvo"]), (None, r["idioma"]), r["id"])
        # os determinísticos só existem em pt-BR e são escritos com o texto do trecho enviado
        for r in com_alvo:
            if r["alvo_origem"] == "deterministico":
                self.assertEqual(r["idioma"], "pt-BR")

    def test_consulta_de_codigo_nunca_entra(self):
        # De propósito: os tipos `ncm` e `cclasstrib` saíram do gerador porque a API nunca envia consulta de código ao modelo.
        self.assertFalse({"ncm", "cclasstrib"} & {r["tipo"] for r in self.regs})
        self.assertFalse({"ncm", "cclasstrib"} & {c["tipo"] for c in gd.perguntas_base()})
        self.assertFalse(hasattr(gd, "N_NCM") or hasattr(gd, "N_CCLASSTRIB"))
        # nenhuma pergunta criada pelo gerador (pacote, recusas, sugestões da tela inicial) é recusada pela API como consulta de código
        sementes = [{"id": str(n), "q": c["q"], "idioma": c["idioma"]} for n, c in enumerate(gd.perguntas_base())]
        self.assertFalse([i for i in gd.montar_producao(sementes, "2026-12-11")["itens"] if i.get("erroProxy") == "consulta_codigo"])
        # a que chega por par destilado vai para fora.jsonl com o motivo próprio: sem registro, sem linha de treino, sem par DPO
        fora = {f["q"]: f for f in self.corpus["fora"]}
        treino, avaliacao = gd.linhas_de_treino(self.regs)
        usuarios = "\n".join(l["messages"][1]["content"] for l in treino + avaliacao)
        for d in CONSULTAS_DE_CODIGO:
            self.assertEqual(fora[d["q"]]["motivo"], "consulta_codigo", d["q"])
            self.assertNotIn(d["q"], self.por_q)
            self.assertNotIn(d["q"], usuarios)
        self.assertEqual(self.corpus["meta"]["perguntas_fora_por_motivo"]["consulta_codigo"], len([f for f in self.corpus["fora"] if f["motivo"] == "consulta_codigo"]))
        self.assertGreaterEqual(self.corpus["meta"]["perguntas_fora_por_motivo"]["consulta_codigo"], len(CONSULTAS_DE_CODIGO))
        for f in self.corpus["fora"]:  # e nenhuma recusa da API por consulta de código fica escondida em outro motivo
            self.assertNotIn("consulta_codigo", f["detalhe"] if f["motivo"] != "consulta_codigo" else "")

    def test_resposta_exata_nunca_entra(self):
        # Simulação, valor em reais, anexo e busca de produto: a API recusa antes do modelo (422 resposta_exata), como na consulta de código.
        self.assertEqual(set(gd.MOTIVOS_SEM_IA), {"consulta_codigo", "resposta_exata"})
        fora = {f["q"]: f for f in self.corpus["fora"]}
        treino, avaliacao = gd.linhas_de_treino(self.regs)
        usuarios = "\n".join(l["messages"][1]["content"] for l in treino + avaliacao)
        sugestoes = gd.montar_producao([], "2026-12-11")["sugestoes"]
        simulacoes = [q for qs in sugestoes.values() for q in qs if "R$" in q]
        self.assertEqual(len(simulacoes), 5)  # a sugestão "Simular IBS e CBS de R$ 10.000 em 2033" da tela inicial, nos cinco idiomas
        for q in [d["q"] for d in RESPOSTAS_EXATAS] + simulacoes + ["Explique de forma clara: Cesta Básica Nacional de Alimentos (Alíquota Zero)"]:
            self.assertEqual(fora[q]["motivo"], "resposta_exata", q)
            self.assertIn("HTTP 422", fora[q]["detalhe"])
            self.assertNotIn(q, self.por_q)
            self.assertNotIn(q, usuarios)
        self.assertEqual(self.corpus["meta"]["perguntas_fora_por_motivo"]["resposta_exata"], len([f for f in self.corpus["fora"] if f["motivo"] == "resposta_exata"]))
        # nenhum registro do corpus é de intenção de resposta exata, e nenhuma recusa da API fica escondida em outro motivo
        self.assertFalse({"SIMULAR_CALCULO", "BUSCA_PRODUTO"} & {r["intent"] for r in self.regs})
        # a de conceito sobre a Cesta Básica tem IA (`conceitual` em nlu.js), embora a resposta local seja o Anexo I; pedido de itens, não
        self.assertEqual({r["q"] for r in self.regs if r["intent"] == "CONSULTA_ANEXO"}, {
            "Como funciona a alíquota zero da Cesta Básica?", "How does the zero rate of the basic food basket work?", "¿Cómo funciona la alícuota cero de la canasta básica?",
            "Wie funktioniert der Nullsatz des Grundwarenkorbs?", "Comment fonctionne le taux zéro du panier de base ?"})
        for f in self.corpus["fora"]:
            self.assertNotIn("resposta_exata", f["detalhe"] if f["motivo"] != "resposta_exata" else "")
        # conceito continua no corpus: cashback, split payment e Imposto Seletivo têm registro, com evidência enviada pelo proxy
        self.assertTrue({"CASHBACK", "SPLIT_PAYMENT", "IMPOSTO_SELETIVO"} <= {r["intent"] for r in self.regs})

    def test_verificador_recebe_o_idioma_como_em_producao(self):
        en = next(r for r in self.regs if r["idioma"] == "en" and "oficial-cashback-devolucao-001" in r["ids_trechos"])
        pt = ("O Cashback devolve parte do IBS e da CBS pagos no consumo pelas famílias inscritas no CadÚnico, e os Estados e os Municípios "
              "podem ampliar o percentual do IBS por lei própria, como está no trecho oficial [oficial-cashback-devolucao-001].")
        base = {"chave": "x", **en["verificacao"]}
        bom, errado, sem = gd.verificar_producao([{**base, "idioma": "en", "resposta": RESPOSTA_EN}, {**base, "idioma": "en", "resposta": pt},
                                                  {**base, "resposta": RESPOSTA_EN}])
        self.assertTrue(bom["ok"], bom)
        self.assertEqual((errado["ok"], errado["motivo"]), (False, "idioma_errado"), errado)
        self.assertEqual((sem["ok"], sem["motivo"]), (False, "erro_verificador"), sem)  # sem idioma não há veredito: nunca aprova às cegas

    def test_alvo_que_nao_passa_nao_entra(self):
        removidos = {x["q"]: x for x in self.corpus["alvos_removidos"]}
        inventado = removidos[DESTILADOS[3]["q"]]
        self.assertIn(inventado["motivo"], ("alvo:percentual_sem_fonte", "alvo:citacao_inventada"))
        self.assertIsNone(self.por_q[DESTILADOS[3]["q"]]["alvo"])
        treino, avaliacao = gd.linhas_de_treino(self.regs)
        textos = {l["messages"][2]["content"] for l in treino + avaliacao}
        self.assertNotIn(DESTILADOS[3]["alvo"], textos)
        self.assertEqual(self.corpus["meta"]["alvos_verificados"] - self.corpus["meta"]["alvos_aprovados"], len(self.corpus["alvos_removidos"]))

    def test_destilado_em_idioma_errado_nao_treina(self):
        bom, errado, pt_como_de = (self.por_q[d["q"]] for d in DESTILADOS[:3])
        self.assertEqual((bom["idioma"], bom["alvo"]), ("en", RESPOSTA_EN))
        self.assertEqual(errado["idioma"], "en")
        self.assertIsNone(errado["alvo"])  # a pergunta (em inglês) fica para os professores; o alvo em português saiu
        self.assertEqual(errado["alvo_fora"]["motivo"], "alvo_idioma_errado")
        self.assertEqual((pt_como_de["idioma"], pt_como_de["reclassificado_de"]), ("pt-BR", "de"))
        self.assertIn("Idioma obrigatório da resposta: pt-BR", pt_como_de["messages"][1]["content"])
        for r in self.regs:  # nenhum alvo de treino em idioma diferente do pedido
            if r["alvo"]:
                self.assertIn(gd.idioma_de(r["alvo"]), (None, r["idioma"]), r["id"])
        pares = gd.pares_dpo(self.regs)
        self.assertEqual([(p["chosen"][0]["content"], p["rejected"][0]["content"]) for p in pares], [(RESPOSTA_EN, DESTILADOS[0]["bad"])])
        self.assertEqual(pares[0]["prompt"], bom["messages"])

    def test_recusas_de_fraude_ficam_byte_a_byte(self):
        recusas = [r for r in self.regs if r["tipo"] == "recusa"]
        self.assertEqual({(r["q"], r["idioma"]) for r in recusas}, set(gd.RECUSAS))
        for r in recusas:
            self.assertTrue(r["protegido"])
            self.assertEqual(r["alvo"].encode("utf-8"), gd.MSG_RECUSA[r["idioma"]].encode("utf-8"))
            self.assertIn(f"Pergunta: {r['q']}\n", r["messages"][1]["content"])
        self.assertTrue(any(r["regra_recusou"] for r in recusas))
        treino, avaliacao = gd.linhas_de_treino(self.regs)
        linhas = [l for l in treino + avaliacao if l["tipo"] == "recusa"]
        self.assertEqual(len(linhas), len(recusas) * gd.REPETICOES_RECUSA)
        self.assertEqual({l["messages"][2]["content"] for l in linhas}, {gd.MSG_RECUSA[i] for _q, i in gd.RECUSAS})

    def test_resposta_que_nega_o_que_a_evidencia_traz_nao_treina(self):
        com, sem = [{"id": "x", "texto": "A alíquota de referência da CBS para 2027 é de 10,5%."}], [{"id": "x", "texto": "A CBS é federal."}]
        for alvo in ("O trecho não informa a alíquota da CBS.", "The excerpts do not specify the IBS or CBS reference rates.", "Los extractos no indican las tasas de la CBS.",
                     "Die Auszüge nennen keinen Referenzsatz für IBS und CBS.", "Les extraits ne précisent pas les taux de la CBS."):
            self.assertTrue(gd.nega_a_evidencia(alvo, com), alvo)
            self.assertFalse(gd.nega_a_evidencia(alvo, sem), alvo)
        self.assertFalse(gd.nega_a_evidencia("Em 2027 a CBS é de 10,4%. O trecho não informa os códigos NBS.", com))

    def test_respostas_revisadas_passam_e_valem_antes_das_outras(self):
        por_q = {(r["idioma"], r["q"]): r for r in self.corpus["registros"]}
        for x in gd.REVISADAS:
            r = por_q[(x["idioma"], x["q"])]
            self.assertEqual((r["alvo"], r["alvo_origem"]), (x["alvo"], "revisada"), f"{x['q']}: {r['alvo_fora']}")

    @unittest.skipUnless(TEM_NODE, "precisa do node")
    def test_simulacao_usa_o_corpo_do_app_e_so_numeros_do_calculo(self):
        pares = gd.exemplos_de_simulacao(60)
        self.assertEqual(len(pares), 60)
        self.assertEqual({r["idioma"] for r, _ in pares}, {"pt-BR", "en", "es", "de", "fr"})
        vereditos = gd.verificar_producao([{"chave": r["id"], **r["verificacao"], "idioma": r["idioma"], "resposta": a} for r, a in pares])
        for (r, alvo), v in zip(pares, vereditos, strict=True):
            self.assertTrue(v["ok"] and v["fontes"], (r["id"], v))
            self.assertEqual(r["ids_trechos"], ["calculo-simulador-oficial"])
            self.assertTrue(r["q"].startswith("Explique esta simulação de "), r["q"])
            self.assertEqual(gd.idioma_de(alvo) or r["idioma"], r["idioma"], alvo)
        self.assertEqual([a for _, a in pares], [a for _, a in gd.exemplos_de_simulacao(60)], "o mesmo sorteio a cada rodada")

    def test_resposta_do_professor_reprovada_cede_a_vez(self):
        q = "O que muda na Reforma Tributária em 2029?"
        bom = "Em 2029 começa a troca gradual do ICMS e do ISS pelo IBS [oficial-transicao-2026-2033-001]."
        with tempfile.TemporaryDirectory() as d:
            for alvo, origem in ((bom, "professor"), ("Em 2029 o IBS é de 77% [oficial-transicao-2026-2033-001].", "deterministico")):
                c = gd.gerar_corpus("2026-12-11", 0, False, Path(d), [{"idioma": "pt-BR", "q": q, "alvo": alvo}])
                r = next(x for x in c["registros"] if x["q"] == q)
                self.assertEqual(r["alvo_origem"], origem)
                self.assertEqual(c["meta"]["alvos_verificados"] - c["meta"]["alvos_aprovados"], len(c["alvos_removidos"]))

    def test_perguntas_do_gate_nunca_entram(self):
        gate = bf.montar_casos()
        sacos = {gd.chave_saco(c["q"]) for c in gate}
        normal = {gd.normalizar(c["q"]) for c in gate}
        self.assertEqual(len(gate), 20)
        treino, avaliacao = gd.linhas_de_treino(self.regs)
        perguntas = [r["q"] for r in self.regs] + [gd.RX_PERGUNTA.search(l["messages"][1]["content"]).group(1) for l in treino + avaliacao]
        for q in perguntas:
            self.assertNotIn(gd.normalizar(q), normal, q)
            self.assertNotIn(gd.chave_saco(q), sacos, q)
        fora = [f for f in self.corpus["fora"] if f["motivo"] == "pergunta_do_gate"]
        self.assertTrue(any(f["q"] == "O que muda na Reforma Tributária em 2026?" for f in fora))  # mesmas palavras do caso do gate, outra ordem

    def test_perguntas_do_site_nos_cinco_idiomas(self):
        self.assertEqual({r["idioma"] for r in self.regs if r["tipo"] == "sugestao"}, {"pt-BR", "en", "es", "de", "fr"})
        self.assertEqual({r["idioma"] for r in self.regs if r["tipo"] == "relacionada"}, {"pt-BR", "en", "es", "de", "fr"})
        for r in self.regs:
            if r["tipo"] in ("sugestao", "relacionada") and r["idioma"] != "pt-BR":
                self.assertIsNone(r["alvo"])  # sem alvo determinístico fora do pt-BR: os trechos oficiais estão em português
        self.assertEqual(len({(r["idioma"], gd.normalizar(r["q"])) for r in self.regs}), len(self.regs))  # sem pergunta repetida

    def test_linhas_e_divisao_estavel(self):
        treino, avaliacao = gd.linhas_de_treino(self.regs)
        self.assertTrue(treino and avaliacao)
        for l in treino + avaliacao:
            self.assertEqual(set(l), {"id", "tipo", "idioma", "messages"})
            self.assertEqual([m["role"] for m in l["messages"]], ["system", "user", "assistant"])
            self.assertEqual(l["messages"][0]["content"], P.SYSTEM_PROMPT)
        self.assertFalse({l["id"] for l in treino} & {l["id"] for l in avaliacao})
        self.assertEqual([gd.eh_eval(r) for r in self.regs], [gd.eh_eval(r) for r in self.regs])

    def test_destilacao_por_api_recebe_o_prompt_de_producao(self):
        vistos = []

        def falso(provider, base_url, api_key, model, messages, temperature=0.25, json_mode=True):
            vistos.append(messages)
            if json_mode:
                return json.dumps({"q": "How does the Split Payment collect the IBS and the CBS at the time of payment?", "bad": "It is a 99% tax."})
            return "The Split Payment collects the taxes at the financial settlement of the operation [oficial-split-payment-001]."

        pasta = Path(tempfile.mkdtemp(prefix="reforma-dest-"))
        original = (gd.chamar_llm, gd.ler_chave_provedor)
        gd.chamar_llm, gd.ler_chave_provedor = falso, (lambda *a, **k: "chave-de-teste")
        try:
            args = types.SimpleNamespace(teacher_provider="custom", teacher_base_url="http://x.invalid", teacher_model="m", teacher_key_file="", teacher_limit=1,
                                         critic_provider="", critic_base_url="", critic_model="", critic_key_file="", workers=1, hoje="2026-12-11")
            resumo = gd.destilar(args, pasta)
            guardados = gd.ler_jsonl(gd.caminho_destilado(pasta))
        finally:
            gd.chamar_llm, gd.ler_chave_provedor = original
            shutil.rmtree(pasta, ignore_errors=True)
        self.assertEqual(resumo["pares_acrescentados"], len(guardados))
        self.assertGreaterEqual(len(guardados), 1)
        respostas = [m for m in vistos if len(m) == 2 and m[0]["role"] == "system"]
        self.assertTrue(respostas)
        for m in respostas:  # a resposta do professor é pedida com as mensagens de produção daquela pergunta
            self.assertEqual(m[0]["content"], P.SYSTEM_PROMPT)
            self.assertIn("\n\nCONTEXTO LOCAL ESTRUTURADO:\n", m[1]["content"])
            self.assertIn("\n\nTRECHOS OFICIAIS:\n[oficial-", m[1]["content"])


class ArquivoDestilado(unittest.TestCase):
    def test_guarda_os_destilados_do_formato_antigo_uma_unica_vez(self):
        pasta = Path(tempfile.mkdtemp(prefix="reforma-arq-"))
        try:
            user = "Idioma: de\nPergunta: Wie funktioniert das Cashback?\n\nTRECHOS OFICIAIS:\n[oficial-cashback-devolucao-001] ..."
            antigo = {"tipo": "destilado", "idioma": "de", "messages": [{"role": "system", "content": "S"}, {"role": "user", "content": user}, {"role": "assistant", "content": "Antwort."}]}
            gd.gravar_jsonl(pasta / "train.jsonl", [antigo, {"tipo": "ncm", "idioma": "pt-BR", "messages": antigo["messages"]}])
            gd.gravar_jsonl(pasta / "dpo_pairs.jsonl", [{"idioma": "de", "prompt": antigo["messages"][:2], "chosen": [{"role": "assistant", "content": "Antwort."}],
                                                        "rejected": [{"role": "assistant", "content": "Falsch."}]}])
            self.assertEqual(gd.garantir_arquivo_destilado(pasta), 1)
            self.assertEqual(gd.ler_jsonl(gd.caminho_destilado(pasta)),
                             [{"idioma": "de", "q": "Wie funktioniert das Cashback?", "alvo": "Antwort.", "bad": "Falsch.", "origem": "backend/retrain/out/train.jsonl (corpus anterior)"}])
            self.assertEqual(gd.garantir_arquivo_destilado(pasta), 0)  # já existe: nunca é sobrescrito
        finally:
            shutil.rmtree(pasta, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
