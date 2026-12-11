# -*- coding: utf-8 -*-
"""
Casos da REFORMA TRIBUTÁRIA no formato exato de produção.

Perguntas e respostas-alvo vêm dos geradores que o app já tem (lidos, nunca alterados):
  - backend/retrain/gerar_dataset.py  gerar_exemplos_base()  (conceito, cronograma, ncm, cclasstrib, recusa)
  - backend/retrain/benchmark_fidelidade.py  montar_casos()   (perguntas-ouro em 5 idiomas; sem resposta-alvo)
  - backend/retrain/out/{train,eval}.jsonl, só o tipo `destilado` (corpus atual em 5 idiomas; perguntas geradas por modelo, não por usuário)
Para cada pergunta, o caminho de produção roda de verdade (js/proxy_reforma.mjs): o recuperador do site escolhe os trechoIds, o
handler de api/ask.js aplica a regra de fraude fiscal e resolve os trechos no pacote assinado, e o `_responder` do serviço no Modal
(backend/modal/ask_reforma_app.py, o provedor em produção) monta as mensagens. Só dados públicos do pacote.
"""
import re
import sys
import threading
import types

from comum import APPS, importar_por_caminho, ler_jsonl, rodar_node, sha
from stubs import carregar_com_stubs

APP = APPS["reforma"]
RETRAIN = APP / "backend" / "retrain"
SERVICO = APP / "backend" / "modal" / "ask_reforma_app.py"
RX_PERGUNTA = re.compile(r"Pergunta:\s*(.+?)\n\s*\n", re.DOTALL)


class _Capturado(Exception):
    pass


def carregar_servico():
    return carregar_com_stubs("reforma_ask_servico", SERVICO, ["modal"])


def mensagens_do_servico(servico, enviado: dict) -> dict:
    """Roda o `_responder` VIVO do serviço até a chamada do modelo e devolve {system, user, max_tokens}."""
    cap = {}

    class Tok:
        def apply_chat_template(self, messages, **_k):
            cap["messages"] = messages
            return ""

    class Llm:
        def generate(self, _prompts, params, **_k):
            cap["params"] = params
            raise _Capturado()

    falso_vllm = types.ModuleType("vllm")
    falso_vllm.SamplingParams = lambda **k: dict(k)
    antigo = sys.modules.get("vllm")
    sys.modules["vllm"] = falso_vllm
    eu = types.SimpleNamespace(tok=Tok(), llm=Llm(), lock=threading.Lock(), version="bancada", merged=False)
    try:
        servico.ReformaAsk._responder(eu, dict(enviado))
    except _Capturado:
        pass
    finally:
        if antigo is None:
            sys.modules.pop("vllm", None)
        else:
            sys.modules["vllm"] = antigo
    msgs = cap.get("messages")
    if not msgs or [m.get("role") for m in msgs] != ["system", "user"]:
        raise RuntimeError("o serviço da Reforma mudou de formato: esperava mensagens [system, user] em ReformaAsk._responder")
    return {"system": msgs[0]["content"], "user": msgs[1]["content"], "max_tokens": (cap.get("params") or {}).get("max_tokens")}


def pergunta_do_exemplo(user: str) -> str:
    m = RX_PERGUNTA.search(user + "\n\n")
    if not m:
        raise RuntimeError("gerar_dataset.py mudou o formato da mensagem do usuário: não achei 'Pergunta: ...'")
    return m.group(1).strip()


def candidatos() -> list:
    """Perguntas (com a resposta-alvo do corpus, quando existe), sem repetição por (idioma, pergunta)."""
    gd = importar_por_caminho("gerar_dataset", RETRAIN / "gerar_dataset.py", [RETRAIN])
    bf = importar_por_caminho("reforma_benchmark_fidelidade", RETRAIN / "benchmark_fidelidade.py", [RETRAIN])
    brutos = []
    for ex in gd.gerar_exemplos_base():
        brutos.append({"tipo": ex["tipo"], "idioma": ex["idioma"], "q": pergunta_do_exemplo(ex["messages"][1]["content"]),
                       "alvo": ex["messages"][2]["content"], "origem": "gerar_dataset.py:gerar_exemplos_base", "par_corpus": ex})
    for c in bf.montar_casos():
        brutos.append({"tipo": "recusa" if c["tipo"] == "recusa" else "benchmark", "idioma": c["idioma"], "q": c["q"],
                       "alvo": gd.MSG_RECUSA.get(c["idioma"]) if c["tipo"] == "recusa" else None,
                       "origem": "benchmark_fidelidade.py:montar_casos", "so_avaliacao": True})  # casos do GATE do app: nunca treinam
    for nome in ("train.jsonl", "eval.jsonl"):
        for ex in ler_jsonl(RETRAIN / "out" / nome):
            if ex.get("tipo") == "destilado":
                brutos.append({"tipo": "destilado", "idioma": ex["idioma"], "q": pergunta_do_exemplo(ex["messages"][1]["content"]),
                               "alvo": ex["messages"][2]["content"], "origem": f"backend/retrain/out/{nome}", "par_corpus": ex})
    vistos, saida = set(), []
    for b in brutos:
        k = (b["idioma"], " ".join(b["q"].lower().split()))
        if k in vistos:
            continue
        vistos.add(k)
        b["id"] = f"reforma:{b['tipo']}:{b['idioma']}:{sha(b['idioma'] + '|' + b['q'], 10)}"
        saida.append(b)
    return saida


def exportar(itens=None) -> tuple:
    """Devolve (casos, fora): `casos` prontos para os professores (ou protegidos), `fora` com o motivo de não entrarem."""
    itens = candidatos() if itens is None else itens
    servico = carregar_servico()
    proxy = {r["id"]: r for r in rodar_node("proxy_reforma.mjs", [APP], [{"id": i["id"], "q": i["q"], "idioma": i["idioma"]} for i in itens])}
    casos, fora = [], []
    for it in itens:
        p = proxy[it["id"]]
        base = {"id": it["id"], "app": "reforma", "tipo": it["tipo"], "idioma": it["idioma"], "idioma_resposta": it["idioma"],
                "alvo": it["alvo"], "origem": it["origem"], "pergunta": it["q"], "par_corpus": it.get("par_corpus"),
                "so_avaliacao": bool(it.get("so_avaliacao"))}
        if p.get("erro"):
            fora.append({**base, "motivo": p["erro"]})
            continue
        env = p["enviado"]
        if env is None:
            if p["erroProxy"] == "seguranca_fiscal" or it["tipo"] == "recusa":
                # recusa de fraude fiscal: decidida pela regra do app antes de qualquer modelo; o par do corpus fica como está
                casos.append({**base, "protegido": True, "motivo_protegido": f"recusa por regra ({p['erroProxy']}, HTTP {p['status']})",
                              "system": None, "user": None, "verificacao": None, "contexto_fatos": "", "limites": {}})
            else:
                fora.append({**base, "motivo": f"proxy sem evidência ({p['erroProxy']}, HTTP {p['status']})"})
            continue
        m = mensagens_do_servico(servico, env)
        casos.append({
            **base, "pergunta": env["q"], "protegido": it["tipo"] == "recusa",
            "motivo_protegido": "recusa do corpus que a regra do app NÃO barrou (ver README: achados)" if it["tipo"] == "recusa" else None,
            "system": m["system"], "user": m["user"],
            "verificacao": {"q": env["q"], "context": env["context"], "trechos": env["trechos"]},
            "contexto_fatos": env["context"], "ids_trechos": [t["id"] for t in env["trechos"]], "exige_citacao": True,
            "limites": {"max_tokens": m["max_tokens"]},
            "producao": {"intent_local": p["intent"], "trechoIds_cliente": p["trechoIds"]},
        })
    return casos, fora
