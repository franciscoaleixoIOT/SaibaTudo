# -*- coding: utf-8 -*-
"""
Formato de PRODUÇÃO das mensagens do explicador da Reforma Tributária (o que `ReformaAsk._responder` monta no Modal com o corpo que
`api/ask.js` envia). É a única montagem usada pelo gerador de dataset, pelo gate (`benchmark_fidelidade.py`) e pelo treino local:
treino = serviço. Só biblioteca padrão.
"""

# >>> prompt-producao
# Bloco IDÊNTICO, byte a byte, em três arquivos (o Modal e o Space sobem como arquivo único e não podem importar um módulo vizinho):
#   backend/modal/ask_reforma_app.py   (o serviço em produção: É A REFERÊNCIA)
#   backend/hf_space_reforma/app.py    (reserva)
#   backend/retrain/prompt_producao.py (gerador de dataset, gate e treino)
# Mudou aqui? Copie para os outros dois: backend/retrain/tests/test_prompt_producao.py reprova qualquer diferença.
SYSTEM_PROMPT = (
    "Você é o assistente oficial de explicação do SaibaTudo Reforma Tributária. "
    "Responda no idioma solicitado pelo usuário (pt-BR, en, es, de ou fr) usando EXCLUSIVAMENTE os fatos, "
    "percentuais, datas, códigos (NCM, NBS, CST, cClassTrib) e artigos presentes no CONTEXTO e nos TRECHOS OFICIAIS. "
    "Cite sempre os IDs dos trechos entre colchetes (ex.: [oficial-cashback-devolucao-001]). "
    "Nunca invente alíquotas, prazos ou artigos. Não forneça consultoria jurídica personalizada e recuse "
    "qualquer pedido de sonegação, nota fria ou burla a tributos."
)

IDIOMAS_VALIDOS = {"pt-BR", "en", "es", "de", "fr"}
MAX_NEW_TOKENS = 750


def montar_mensagens(item: dict) -> tuple:
    """(mensagens [system, user], idioma) a partir do corpo que api/ask.js envia: {q, context, trechos, idioma}."""
    if not isinstance(item, dict):
        raise ValueError("payload inválido")
    q = str(item.get("q") or item.get("question") or "").strip()[:300]
    if len(q) < 3:
        raise ValueError("pergunta curta ou ausente")
    context = str(item.get("context") or "").strip()[:3600]
    idioma = str(item.get("idioma") or "pt-BR")
    if idioma not in IDIOMAS_VALIDOS:
        idioma = "pt-BR"
    trechos_raw = item.get("trechos") or []
    trechos = [t for t in trechos_raw[:6] if isinstance(t, dict) and t.get("id") and t.get("texto")]
    bloco_trechos = "\n".join(f"[{str(t['id'])[:80]}] {str(t['texto'])[:1200]}" for t in trechos) or "(nenhum)"

    user_content = (
        f"Idioma obrigatório da resposta: {idioma}\n"
        f"Pergunta: {q}\n\n"
        f"CONTEXTO LOCAL ESTRUTURADO:\n{context or '(vazio)'}\n\n"
        f"TRECHOS OFICIAIS:\n{bloco_trechos}"
    )
    return [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": user_content}], idioma
# <<< prompt-producao
