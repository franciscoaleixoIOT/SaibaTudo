# -*- coding: utf-8 -*-
"""
Casos da REFORMA TRIBUTÁRIA no formato exato de produção.

Perguntas e respostas-alvo vêm dos geradores que o app já tem (lidos, nunca alterados):
  - backend/retrain/gerar_dataset.py  gerar_corpus()  (conceito, cronograma, sugestao, relacionada, recusa e os destilados guardados
    em backend/retrain/out/destilado_origem.jsonl; o alvo só vem quando passou no verificador de produção. Consulta de código (NCM,
    NBS, CST, cClassTrib) não é caso: a API recusa antes do modelo, 422 consulta_codigo)
  - backend/retrain/benchmark_fidelidade.py  montar_casos()   (perguntas-ouro em 5 idiomas; sem resposta-alvo; nunca treinam)
Para cada pergunta, o caminho de produção roda de verdade (js/proxy_reforma.mjs): o recuperador do site escolhe os trechoIds, o
handler de api/ask.js aplica a regra de fraude fiscal e resolve os trechos no pacote assinado, e o `_responder` do serviço no Modal
(backend/modal/ask_reforma_app.py, o provedor em produção) monta as mensagens. Só dados públicos do pacote.
O gerador do app também monta as mensagens de produção (com o script dele); a bancada confere que as duas montagens são idênticas
byte a byte e falha alto se divergirem.
"""
import sys
import threading
import types

from comum import APPS, importar_por_caminho, rodar_node, sha
from stubs import carregar_com_stubs

APP = APPS["reforma"]
RETRAIN = APP / "backend" / "retrain"
SERVICO = APP / "backend" / "modal" / "ask_reforma_app.py"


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


def candidatos() -> list:
    """Perguntas (com a resposta-alvo do corpus, quando existe), sem repetição por (idioma, pergunta)."""
    gd = importar_por_caminho("gerar_dataset", RETRAIN / "gerar_dataset.py", [RETRAIN])
    bf = importar_por_caminho("reforma_benchmark_fidelidade", RETRAIN / "benchmark_fidelidade.py", [RETRAIN])
    brutos = []
    for r in gd.gerar_corpus()["registros"]:
        brutos.append({"tipo": r["tipo"], "idioma": r["idioma"], "q": r["q"], "alvo": r["alvo"], "origem": f"gerar_dataset.py:gerar_corpus ({r['origem']})",
                       "par_corpus": gd.linha_de_treino(r) if r["alvo"] else None,
                       # as recusas de fraude entram repetidas no treino do app (peso): a bancada mantém a mesma repetição
                       "peso": gd.REPETICOES_RECUSA if r["tipo"] == "recusa" else 1,
                       # o que o gerador do app montou (None quando a regra de fraude recusa antes do modelo: em produção não há prompt)
                       "producao_app": None if r["regra_recusou"] else {"system": r["messages"][0]["content"], "user": r["messages"][1]["content"]}})
    for c in bf.montar_casos():
        brutos.append({"tipo": "recusa" if c["tipo"] == "recusa" else "benchmark", "idioma": c["idioma"], "q": c["q"],
                       "alvo": gd.MSG_RECUSA.get(c["idioma"]) if c["tipo"] == "recusa" else None,
                       "origem": "benchmark_fidelidade.py:montar_casos", "so_avaliacao": True})  # casos do GATE do app: nunca treinam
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
                "so_avaliacao": bool(it.get("so_avaliacao")), "peso": int(it.get("peso") or 1)}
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
        app = it.get("producao_app")
        if app and (app["system"], app["user"]) != (m["system"], m["user"]):
            raise RuntimeError(f"{it['id']}: o gerador do app (gerar_dataset.py) e o caminho de produção montam mensagens diferentes")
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
