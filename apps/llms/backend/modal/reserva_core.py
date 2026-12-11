# -*- coding: utf-8 -*-
"""Parte PURA da reserva do explicador do SaibaTudo LLMs no Modal (`ask_app.py`): leitura do pedido, teto diário e configuração.
Sem `modal`, `torch` nem `transformers`: o teste (`test_reserva_core.py`) roda em qualquer máquina.

O teto diário daqui é a SEGUNDA cerca. A primeira é o orçamento do proxy da Vercel (`MODAL_ASK_DAILY_BUDGET`, padrão 15/dia, em
`api/_lib/config.js`); esta vale mesmo se alguém chamar o endpoint por fora do proxy com as credenciais, e protege o teto de US$ 30/mês
do Modal (docs/PLANO_IA_SAIBATUDO.md).
"""
from __future__ import annotations

import json
import time

TETO_PADRAO = 40          # gerações por dia (dia de Brasília); maior que o orçamento do proxy porque ele conta as repetições em 5xx
TETO_MAXIMO = 2000
GPU_PADRAO = "L4"
APP_PADRAO = "SaibaTudoIA-Explica-LLMs"


def ler_teto(env) -> int:
    """ASK_MODAL_DAILY_CAP: inteiro de 0 (endpoint fechado) a TETO_MAXIMO; vazio ou inválido = TETO_PADRAO."""
    bruto = str(env.get("ASK_MODAL_DAILY_CAP") or "").strip()
    try:
        n = int(bruto)
    except ValueError:
        return TETO_PADRAO
    return max(0, min(TETO_MAXIMO, n))


def dia_brasilia(ts: float | None = None) -> str:
    """Dia local de Brasília (UTC-3) em AAAA-MM-DD: o mesmo relógio do orçamento do proxy (api/_lib/ratelimit.js)."""
    t = time.time() if ts is None else ts
    return time.strftime("%Y-%m-%d", time.gmtime(t - 3 * 3600))


def dentro_do_teto(usados: int, teto: int) -> bool:
    return teto > 0 and usados < teto


def consumir(contador, teto: int, ts: float | None = None) -> bool:
    """Conta uma geração no `contador` (dict ou modal.Dict: get/[]=) do dia. False = teto do dia atingido (nada é contado)."""
    dia = dia_brasilia(ts)
    try:
        usados = int(contador.get(dia, 0) or 0)
    except (TypeError, ValueError):
        usados = 0
    if not dentro_do_teto(usados, teto):
        return False
    contador[dia] = usados + 1
    return True


def normalizar_pedido(item, core) -> tuple[str, str, str, list[dict]]:
    """Corpo JSON {"question", "lang", "context", "trechos": [{id, texto}]} → (pergunta, idioma, contexto, trechos), com as MESMAS
    validações do Space (`ask_core`). ValueError = entrada inválida (HTTP 400)."""
    if not isinstance(item, dict):
        raise ValueError("body")
    pergunta = core.validate_question(item.get("question"))
    idioma = core.validate_lang(item.get("lang"))
    contexto = core.validate_context(item.get("context"))
    bruto = item.get("trechos")
    if bruto is None or bruto == "":
        trechos = []
    elif isinstance(bruto, list):
        trechos = core.parse_trechos(json.dumps(bruto, ensure_ascii=False))
    else:
        raise ValueError("trechos")
    return pergunta, idioma, contexto, trechos


def config_imagem(env) -> dict:
    """Variáveis que o deploy copia do ambiente local para a imagem (o contêiner não vê o ambiente de quem publica)."""
    chaves = ("ASK_MODEL_ID", "ASK_MODEL_REVISION", "ASK_ADAPTER_ID", "ASK_ADAPTER_REVISION", "ASK_MODEL_LABEL", "ASK_MODAL_DAILY_CAP")
    return {k: str(env[k]).strip() for k in chaves if str(env.get(k) or "").strip()}
