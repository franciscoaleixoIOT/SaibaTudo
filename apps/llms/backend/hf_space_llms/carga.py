# -*- coding: utf-8 -*-
"""Qual modelo o explicador do SaibaTudo LLMs carrega, decidido por variáveis de ambiente (sem mexer no código). Usado pelo Space
(`app.py`) e pela reserva no Modal (`backend/modal/ask_app.py`). Mesmo contrato de `apps/eleicoes2026/backend/hf_space_explica/carga.py`,
que é o que o ciclo unificado (`ia/treino/publicar_explica.py`) grava para eleições e química (o LLMs ainda não está nele: pendente):

- ASK_MODEL_ID / ASK_MODEL_REVISION: modelo base ou já fundido (padrão: a base pública Qwen3-4B-Instruct-2507).
- ASK_ADAPTER_ID / ASK_ADAPTER_REVISION (opcional): adaptador LoRA (repositório privado; precisa do segredo HF_TOKEN) aplicado e fundido
  sobre a base na carga. A REVISÃO é o SHA do commit publicado: o que está no ar não muda quando o repositório recebe outro envio.
- LORA_MODEL_ID (legado, de `publicar.py --adapter-dir` em 05/12/2026): vale como ASK_ADAPTER_ID sem revisão fixa quando o novo está vazio.
- ASK_MODEL_LABEL: rótulo que o app mostra ("Texto gerado por IA (<rótulo>)").

Sem torch nem transformers aqui: o teste (`test_carga.py`) roda sem GPU.
"""
BASE_PADRAO = "Qwen/Qwen3-4B-Instruct-2507"
ROTULO_PADRAO = "SaibaTudo LLMs (Qwen3-4B)"


def _limpo(env, chave):
    v = (env.get(chave) or "").strip()
    return v or None


def resolver(env) -> dict:
    """{base, base_revision, adapter, adapter_revision, rotulo, legado}: o que carregar, a partir das variáveis."""
    novo = _limpo(env, "ASK_ADAPTER_ID")
    legado = None if novo else _limpo(env, "LORA_MODEL_ID")
    return {
        "base": _limpo(env, "ASK_MODEL_ID") or BASE_PADRAO,
        "base_revision": _limpo(env, "ASK_MODEL_REVISION"),
        "adapter": novo or legado,
        "adapter_revision": _limpo(env, "ASK_ADAPTER_REVISION") if novo else None,
        "rotulo": _limpo(env, "ASK_MODEL_LABEL") or ROTULO_PADRAO,
        "legado": bool(legado),
    }


def carregar(env, carregar_base, carregar_adaptador):
    """carregar_base(model_id, revision) -> modelo; carregar_adaptador(modelo, adapter_id, revision) -> modelo fundido. Devolve (modelo, cfg)."""
    cfg = resolver(env)
    modelo = carregar_base(cfg["base"], cfg["base_revision"])
    if cfg["adapter"]:
        modelo = carregar_adaptador(modelo, cfg["adapter"], cfg["adapter_revision"])
    return modelo, cfg
