# -*- coding: utf-8 -*-
"""
Casos do ACHAVAGAAI (assistente de carreira, /api/ia) no formato exato de produção.

Entradas e respostas-alvo vêm de model/gerar_dataset.py gerar_exemplos() (lido, nunca alterado): currículos e vagas 100 % FICTÍCIOS,
com empresas já anonimizadas ([EMPRESA A]). Nenhum currículo real, nenhum dado pessoal.
Cada caso passa pelo handler REAL de api/ia.js no caminho "nuvem SaibaTudo" (js/proxy_achavaga.mjs), que monta o prompt e o prompt de
sistema, e pela função `ask` VIVA do Space (hf_space/app.py), que monta as mensagens e fixa o teto de tokens.
"""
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
        k = (ex["lang"], ex["tarefa"], ex["entrada"], ex["vaga"])
        if k in vistos:
            continue
        vistos.add(k)
        saida.append({"id": f"achavaga:{ex['tarefa']}:{ex['lang']}:{sha('|'.join(k), 10)}", "tipo": ex["tarefa"], "idioma": ex["lang"],
                      "entrada": ex["entrada"], "vaga": ex["vaga"], "alvo": ex["output"], "origem": "model/gerar_dataset.py:gerar_exemplos"})
    return saida


def exportar(itens=None) -> tuple:
    itens = candidatos() if itens is None else itens
    space = carregar_space()
    proxy = {r["id"]: r for r in rodar_node(
        "proxy_achavaga.mjs", [APP], [{"id": i["id"], "tarefa": i["tipo"], "idioma": i["idioma"], "entrada": i["entrada"], "vaga": i["vaga"]} for i in itens])}
    casos, fora = [], []
    for it in itens:
        p = proxy[it["id"]]
        base = {"id": it["id"], "app": "achavaga", "tipo": it["tipo"], "idioma": it["idioma"], "idioma_resposta": it["idioma"],
                "alvo": it["alvo"], "origem": it["origem"]}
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
        casos.append({
            **base, "pergunta": instrucao, "protegido": False, "motivo_protegido": None,
            "system": m["system"], "user": m["user"],
            # os mesmos argumentos que api/ia.js e model/gate_verificador.mjs passam ao verificador
            "verificacao": {"tarefa": it["tipo"], "entrada": entrada, "vaga": vaga},
            "contexto_fatos": entrada + ("\n" + vaga if vaga else ""), "ids_trechos": [], "exige_citacao": False,
            "limites": {"max_tokens": m["max_tokens"], **limites_de_palavras(instrucao)},
        })
    return casos, fora
