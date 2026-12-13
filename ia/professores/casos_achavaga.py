# -*- coding: utf-8 -*-
"""
Casos do ACHAVAGAAI (assistente de carreira, /api/ia) no formato exato de produção.

Entradas e respostas-alvo vêm de model/gerar_dataset.py gerar_exemplos() (lido, nunca alterado): currículos e vagas 100 % FICTÍCIOS,
com empresas já anonimizadas ([EMPRESA A]). Nenhum currículo real, nenhum dado pessoal.
Cada caso passa pelo handler REAL de api/ia.js no caminho "nuvem SaibaTudo" (js/proxy_achavaga.mjs), que monta o prompt e o prompt de
sistema, e pela função `ask` VIVA do Space (hf_space/app.py), que monta as mensagens e fixa o teto de tokens.
"""
import json
import re

from comum import APPS, importar_por_caminho, rodar_node, sha
from stubs import carregar_com_stubs

APP = APPS["achavaga"]
# limites de palavras escritos na própria instrução da tarefa (api/ia.js), nos três idiomas
RX_FAIXA = re.compile(r"(\d+)\s+(?:a|to)\s+(\d+)\s+(?:palavras|words|palabras)", re.IGNORECASE)
RX_TETO = re.compile(r"(?:até|up to|hasta)\s+(\d+)\s+(?:palavras|words|palabras)", re.IGNORECASE)


def carregar_space():
    return carregar_com_stubs("achavaga_space", APP / "hf_space" / "app.py", ["gradio", "spaces", "torch", "peft", "transformers"])


def mensagens_do_space(space, enviado: dict) -> dict:
    """Roda a `ask` VIVA do Space com tokenizador e gerador falsos e devolve {system, user, max_tokens}."""
    cap = {}

    class Tok:
        def apply_chat_template(self, messages, **_k):
            cap["messages"] = messages
            return ""

    def gerar(_prompt, max_new_tokens, _temperatura):
        cap["max_tokens"] = max_new_tokens
        return "captura da bancada", 0.0, 0

    tok_antigo, gerar_antigo = space.tok, space._gerar
    space.tok, space._gerar = Tok(), gerar
    try:
        saida = space.ask(enviado["prompt"], enviado["idioma"], enviado["systemPrompt"], enviado.get("trechos") or "[]")
    finally:
        space.tok, space._gerar = tok_antigo, gerar_antigo
    msgs = cap.get("messages")
    if not saida.get("ok") or not msgs or [m.get("role") for m in msgs] != ["system", "user"]:
        raise RuntimeError(f"o Space do AchaVagaAI mudou de formato ou recusou a entrada: {saida}")
    return {"system": msgs[0]["content"], "user": msgs[1]["content"], "max_tokens": cap.get("max_tokens")}


def limites_de_palavras(instrucao: str) -> dict:
    m = RX_FAIXA.search(instrucao)
    if m:
        return {"min_palavras": int(m.group(1)), "max_palavras": int(m.group(2))}
    m = RX_TETO.search(instrucao)
    return {"max_palavras": int(m.group(1))} if m else {}


def candidatos() -> list:
    gd = importar_por_caminho("achavaga_gerar_dataset", APP / "model" / "gerar_dataset.py")
    vistos, saida = set(), []
    for ex in gd.gerar_exemplos(seed=2026):
        campo, objetivo = ex.get("campo") or "", ex.get("objetivo") or None
        k = (ex["lang"], ex["tarefa"], ex["entrada"], ex["vaga"])
        extra = (campo, json.dumps(objetivo, ensure_ascii=False, sort_keys=True)) if (campo or objetivo) else ()
        if k + extra in vistos:
            continue
        vistos.add(k + extra)
        saida.append({"id": f"achavaga:{ex['tarefa']}:{ex['lang']}:{sha('|'.join(k + extra), 10)}", "tipo": ex["tarefa"], "idioma": ex["lang"],
                      "entrada": ex["entrada"], "vaga": ex["vaga"], "campo": campo, "objetivo": objetivo, "alvo": ex["output"],
                      # casos do gate do app (eval.jsonl) nunca treinam; guardas de não-invenção ([preencher: ...]) ficam com o par do corpus
                      "so_avaliacao": ex.get("lado") == "eval", "guarda": bool(ex.get("guarda")), "peso": int(ex.get("peso", 1)),
                      "origem": "model/gerar_dataset.py:gerar_exemplos"})
    return saida


def exportar(itens=None) -> tuple:
    itens = candidatos() if itens is None else itens
    space = carregar_space()
    proxy = {r["id"]: r for r in rodar_node(
        "proxy_achavaga.mjs", [APP], [{"id": i["id"], "tarefa": i["tipo"], "idioma": i["idioma"], "entrada": i["entrada"], "vaga": i["vaga"],
                                 "campo": i.get("campo") or "", "objetivo": i.get("objetivo")} for i in itens])}
    casos, fora = [], []
    for it in itens:
        p = proxy[it["id"]]
        base = {"id": it["id"], "app": "achavaga", "tipo": it["tipo"], "idioma": it["idioma"], "idioma_resposta": it["idioma"],
                "alvo": it["alvo"], "origem": it["origem"], "so_avaliacao": bool(it.get("so_avaliacao")), "peso": int(it.get("peso", 1)),
                "familia": (it.get("campo") or "") + ("+objetivo" if it.get("objetivo") else "")}
        env = p["enviado"]
        if env is None:
            fora.append({**base, "motivo": f"proxy não chamou o modelo ({p['erroProxy']}, HTTP {p['status']})"})
            continue
        entrada, vaga = it["entrada"].strip(), (it["vaga"] or "").strip()
        if len(entrada) > 6000 or len(vaga) > 4000 or entrada not in env["prompt"] or (vaga and vaga not in env["prompt"]):
            fora.append({**base, "motivo": "entrada ou vaga cortada pelo proxy: o verificador veria outro texto"})
            continue
        m = mensagens_do_space(space, env)
        instrucao = env["prompt"].split("\n", 1)[0]
        campo, objetivo = it.get("campo") or "", it.get("objetivo") or None
        guarda = bool(it.get("guarda"))
        casos.append({
            **base, "pergunta": instrucao, "protegido": guarda,
            "motivo_protegido": "guarda de não-invenção ([preencher: ...] no lugar de número): o par do corpus fica intacto" if guarda else None,
            "system": m["system"], "user": m["user"],
            # os mesmos argumentos que api/ia.js e model/gate_verificador.mjs passam aos verificadores
            "verificacao": {"tarefa": it["tipo"], "entrada": entrada, "vaga": vaga, "campo": campo, "objetivo": objetivo},
            "contexto_fatos": "\n".join(x for x in (entrada, vaga, (objetivo or {}).get("destacar")) if x), "ids_trechos": [], "exige_citacao": False,
            # 'sugerir_campo': a faixa de palavras da instrução vale por OPÇÃO, não para a resposta inteira; o verificador de sugestões decide
            "limites": {"max_tokens": m["max_tokens"], **({} if campo else limites_de_palavras(instrucao))},
            "par_corpus": {"lang": it["idioma"], "tarefa": it["tipo"], "entrada": entrada, "vaga": vaga, **({"campo": campo} if campo else {}),
                           **({"objetivo": objetivo} if objetivo else {}),
                           "messages": [{"role": "system", "content": m["system"]}, {"role": "user", "content": m["user"]},
                                        {"role": "assistant", "content": it["alvo"]}]},
        })
    return casos, fora
