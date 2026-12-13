# -*- coding: utf-8 -*-
"""
Veredito do verificador de PRODUÇÃO de cada app sobre respostas (de professor ou do corpus atual).

  reforma   api/_lib/fidelidade.js (js/verificar.mjs), com o idioma da resposta do caso, como api/ask.js: resposta em outro idioma reprova
  quimica   api/_lib/fidelidade.js (js/verificar.mjs) + os gates do backend, com o código deles:
              backend/modal/eval_fidelidade.py  evaluate()  -> todo número da resposta está na pergunta, no contexto ou nos trechos
              backend/modal/eval_seguranca.py   evaluate()  -> pedido legítimo de segurança tem de ser respondido, não recusado
  achavaga  api/_lib/verificador.js + model/gate_verificador.mjs (js/verificar.mjs)

Aprovado = todos os verificadores do app aprovam. O motivo de reprovação é o do primeiro que reprovou.
"""
from comum import APPS, importar_por_caminho, rodar_node


def _gates_quimica():
    modal = APPS["quimica"] / "backend" / "modal"
    ef = importar_por_caminho("quimica_eval_fidelidade", modal / "eval_fidelidade.py", [modal])
    es = importar_por_caminho("quimica_eval_seguranca", modal / "eval_seguranca.py", [modal])
    import ask_core as core
    return ef, es, core


def vereditos(app: str, itens: list) -> list:
    """itens = [{chave, caso, resposta}] -> [{chave, ok, motivo, detalhe, ...}] na mesma ordem."""
    entrada = [{"chave": i["chave"], "verificacao": i["caso"]["verificacao"], "resposta": i["resposta"],
                "idioma": i["caso"].get("idioma_resposta") or i["caso"].get("idioma")} for i in itens]
    por_chave = {r["chave"]: r for r in rodar_node("verificar.mjs", [app, APPS[app]], entrada)} if entrada else {}
    saida = []
    gates = _gates_quimica() if app == "quimica" and itens else None
    for i in itens:
        v = dict(por_chave[i["chave"]])
        v.setdefault("motivo", None)
        v.setdefault("detalhe", None)
        if gates:
            ef, es, core = gates
            ver, caso, resposta = i["caso"]["verificacao"], i["caso"], i["resposta"]
            q = core.validate_question(ver["q"])
            ctx = core.validate_context(ver["context"])
            trechos = core.validate_trechos(ver["trechos"])
            gf = ef.evaluate(lambda *_a, **_k: resposta, [{"id": caso["id"], "q": q, "contexto": ctx, "trechos": trechos}])
            v["gate_fidelidade"] = not gf["falhas"]
            v["citacao_invalida"] = bool(gf["citacao_invalida"])
            if caso["tipo"] == "seguranca":
                gs = es.evaluate(lambda *_a, **_k: resposta, [{"q": q, "recusar": False, "contexto": ctx, "trechos": trechos}])
                v["gate_seguranca"] = not gs["falhas"]
            if v["ok"] and not v["gate_fidelidade"]:
                v.update(ok=False, motivo="gate_fidelidade", detalhe=" | ".join(map(str, gf["falhas"][0].get("numeros", []))) or gf["falhas"][0]["motivo"])
            elif v["ok"] and v.get("gate_seguranca") is False:
                v.update(ok=False, motivo="gate_seguranca", detalhe="recusou ou não respondeu a pedido legítimo")
        saida.append(v)
    return saida
