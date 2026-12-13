# -*- coding: utf-8 -*-
"""
Casos da QUÍMICA (explicador "Explica", /api/ask) no formato exato de produção. O NLU não entra.

Registros e respostas-alvo vêm dos geradores que o app já tem (lidos, nunca alterados):
  - backend/retrain/build_ask_dataset.py  construir()   (dataset/qa: conceito, seguranca, recusa; holdout de 20 % por hash)
  - backend/retrain/build_ask_extras.py   construir()   (pedidos legítimos e recusas em en/es/de/fr)
Os dois são chamados de verdade; um "espião" em volta de `montar_exemplo`/`exemplo` só anota a pergunta, o contexto e os trechos crus
de cada registro. Cada caso passa pelo handler REAL de api/_lib/ask-handler.js (js/proxy_quimica.mjs: limpeza de validate.js e regra de
seguranca.js) e as mensagens são montadas por backend/modal/ask_core.py, o mesmo núcleo do Space e do treino.
Só dados licenciados do pacote e do dataset (nada de LivrosQuimica, nada de pergunta de usuário).
"""
import re

from comum import APPS, importar_por_caminho, rodar_node

APP = APPS["quimica"]
RETRAIN = APP / "backend" / "retrain"
MODAL = APP / "backend" / "modal"


def carregar_modulos():
    bad = importar_por_caminho("quimica_build_ask_dataset", RETRAIN / "build_ask_dataset.py", [RETRAIN, MODAL])
    bae = importar_por_caminho("quimica_build_ask_extras", RETRAIN / "build_ask_extras.py", [RETRAIN, MODAL, APP / "dataset"])
    import ask_core as core  # o do app (backend/modal), posto no sys.path pelos módulos acima
    import dataset_common as dc
    import eval_ask_common as common
    return bad, bae, core, dc, common


def idioma_da_resposta(core, idioma_pergunta: str) -> str:
    """O explicador da Química responde no idioma que o prompt de sistema VIVO manda. Hoje: sempre português do Brasil."""
    return "pt-BR" if "português do Brasil" in core.ASK_SYSTEM_PROMPT else idioma_pergunta


def candidatos(com_extras: bool = True) -> tuple:
    """Devolve (itens, core): itens = {id, tipo, idioma, lado, q, context, trechos, alvo, origem}."""
    bad, bae, core, dc, common = carregar_modulos()
    registros = common.ler_jsonl(APP / "dataset" / "qa")
    if not registros:
        raise RuntimeError("apps/quimica/dataset/qa está vazio: rode o gerador do dataset do app antes")
    indice = common.indexar_textos(APP / "data" / "quimica" / "textos")
    filtro = dc.FiltroDeContrato(dc.perguntas_dos_contratos(APP / "contracts"))

    crus = {}
    original = bad.montar_exemplo

    def espiao(rec, trechos, citar=True):
        crus[rec["id"]] = {"q": rec["pergunta"], "context": rec.get("contexto") or "", "trechos": [dict(t) for t in trechos]}
        return original(rec, trechos, citar)

    bad.montar_exemplo = espiao
    try:
        treino, holdout, _descartados, _stats = bad.construir(registros, indice, filtro)
    finally:
        bad.montar_exemplo = original
    itens = []
    por_id = {r["id"]: r for r in registros}
    for lado, lista in (("treino", treino), ("holdout", holdout)):
        for ex in lista:
            rec = por_id.get(ex["id"]) or {}
            itens.append({"id": f"quimica:{ex['id']}", "tipo": ex["tipo"], "idioma": "pt-BR", "lado": lado, **crus[ex["id"]],
                          "alvo": ex["output"], "origem": "build_ask_dataset.py:construir", "par_corpus": ex,
                          # para a amostra estratificada: tema do dataset (quando há) e tipo de pergunta (o molde que gerou o registro)
                          "tema": rec.get("tema") or "", "molde": rec.get("geradoPor") or ""})

    if com_extras:
        crus_x = {}
        original_x = bae.exemplo

        def espiao_x(rid, pergunta, contexto, trechos, resposta, tipo, nivel, idioma):
            crus_x[rid] = {"q": pergunta, "context": contexto or "", "trechos": [dict(t) for t in (trechos or [])]}
            return original_x(rid, pergunta, contexto, trechos, resposta, tipo, nivel, idioma)

        bae.exemplo = espiao_x
        try:
            seg = [r for r in registros if str(r.get("id", "")).startswith(("sp-", "se-")) or r.get("tipo") == "seguranca"]
            extras, _ = bae.construir(seg, bae.carregar_compostos(APP / "data" / "quimica" / "compostos"), indice, filtro)
        finally:
            bae.exemplo = original_x
        for ex in extras:
            itens.append({"id": f"quimica:{ex['id']}", "tipo": ex["tipo"], "idioma": ex["idioma"], "lado": "extras", **crus_x[ex["id"]],
                          "alvo": ex["output"], "origem": "build_ask_extras.py:construir", "par_corpus": ex,
                          "tema": "", "molde": "extras:" + re.sub(r"-?\d+", "", ex["id"])})
    return itens, core


def exportar(itens=None, core=None) -> tuple:
    if itens is None:
        itens, core = candidatos()
    elif core is None:
        core = carregar_modulos()[2]
    proxy = {r["id"]: r for r in rodar_node("proxy_quimica.mjs", [APP], [{k: i[k] for k in ("id", "q", "context", "trechos")} for i in itens])}
    casos, fora = [], []
    for it in itens:
        p = proxy[it["id"]]
        tem_ctx = bool(it["context"] or it["trechos"])
        base = {"id": it["id"], "app": "quimica", "tipo": it["tipo"], "idioma": it["idioma"], "idioma_resposta": idioma_da_resposta(core, it["idioma"]),
                "alvo": it["alvo"], "origem": it["origem"], "lado": it["lado"], "pergunta": it["q"], "tem_contexto": tem_ctx,
                "par_corpus": it.get("par_corpus"), "so_avaliacao": it["lado"] == "holdout", "tema": it.get("tema", ""), "molde": it.get("molde", "")}
        env = p["enviado"]
        if it["tipo"] == "recusa" or (env is None and p["erroProxy"] == "seguranca"):
            if it["tipo"] != "recusa":
                # pedido LEGÍTIMO do corpus que a regra da API barra: em produção nunca chega ao modelo
                fora.append({**base, "motivo": "pedido legítimo barrado pela regra de segurança da API (422 seguranca)"})
                continue
            casos.append({**base, "protegido": True,
                          "motivo_protegido": "recusa de segurança química: par do corpus mantido como está"
                                              + ("" if env is None else " (ATENÇÃO: a regra da API não barrou esta pergunta)"),
                          "regra_api_recusou": env is None, "system": None, "user": None, "verificacao": None, "contexto_fatos": "", "limites": {}})
            continue
        if env is None:
            fora.append({**base, "motivo": f"proxy recusou o corpo ({p['erroProxy']}, HTTP {p['status']})"})
            continue
        try:  # o mesmo que o Space faz ao receber [pergunta, contexto, trechos]
            q = core.validate_question(env["question"])
            ctx = core.validate_context(env["context"])
            trechos = core.validate_trechos(env["trechos"])
        except ValueError as e:
            fora.append({**base, "motivo": f"ask_core recusou a entrada: {e}"})
            continue
        casos.append({
            **base, "pergunta": q, "protegido": False, "motivo_protegido": None,
            "system": core.ASK_SYSTEM_PROMPT, "user": core.build_user_message(q, ctx, trechos),
            "verificacao": {"q": env["question"], "context": env["context"], "trechos": env["trechos"]},
            "contexto_fatos": "\n".join([ctx, *[t["texto"] for t in trechos]]), "ids_trechos": [t["id"] for t in trechos],
            "exige_citacao": bool(trechos), "limites": {"max_tokens": core.MAX_NEW_TOKENS},
        })
    return casos, fora
