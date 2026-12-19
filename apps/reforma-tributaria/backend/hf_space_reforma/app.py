# -*- coding: utf-8 -*-
"""Space privado ZeroGPU do SaibaTudo Reforma Tributária: Qwen3-4B-Instruct-2507 + adaptador LoRA privado do explicador, fundido na carga.

Variáveis: ASK_MODEL_ID (base), LORA_MODEL_ID (repositório do adaptador), LORA_MODEL_REVISION (commit do adaptador; vazio = o mais recente),
ASK_MODEL_LABEL (o `model` devolvido). Segredo: HF_TOKEN (leitura). Publicação: publicar.py desta pasta.
"""
import json
import os
import time

import gradio as gr
import spaces
import torch
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer

# Padrão = a base do adaptador publicado (4B). O 30B não cabe no ZeroGPU: com a variável ausente o Space tentaria baixá-lo e não subiria.
MODEL_ID = os.environ.get("ASK_MODEL_ID", "Qwen/Qwen3-4B-Instruct-2507")
LORA_MODEL_ID = os.environ.get("LORA_MODEL_ID", "").strip()
LORA_REVISION = os.environ.get("LORA_MODEL_REVISION", "").strip() or None  # commit do adaptador: troca e volta de versão sem reenviar nada
ROTULO = os.environ.get("ASK_MODEL_LABEL", "SaibaTudo Reforma Tributária IA")
HF_TOKEN = os.environ.get("HF_TOKEN") or None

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

tok = AutoTokenizer.from_pretrained(LORA_MODEL_ID or MODEL_ID, revision=LORA_REVISION if LORA_MODEL_ID else None, token=HF_TOKEN)
base_model = AutoModelForCausalLM.from_pretrained(MODEL_ID, dtype=torch.bfloat16, device_map={"": "cpu"}, token=HF_TOKEN)
if LORA_MODEL_ID:
    model = PeftModel.from_pretrained(base_model, LORA_MODEL_ID, revision=LORA_REVISION, token=HF_TOKEN, torch_device="cpu").merge_and_unload()
else:
    model = base_model
model = model.to("cuda")
model.eval()


@spaces.GPU(duration=45)
def _gerar(prompt: str, max_new_tokens: int = MAX_NEW_TOKENS):
    t0 = time.time()
    ids = tok(prompt, return_tensors="pt").to("cuda")
    with torch.inference_mode():
        out = model.generate(**ids, max_new_tokens=max_new_tokens, do_sample=True, temperature=0.2, top_p=0.9, repetition_penalty=1.05, pad_token_id=tok.eos_token_id)
    novos = out[0][ids["input_ids"].shape[1]:]
    return tok.decode(novos, skip_special_tokens=True).strip(), round(time.time() - t0, 3)


def ask(question: str, context: str = "", trechos_json: str = "[]", idioma: str = "pt-BR"):
    try:
        lista = json.loads(trechos_json or "[]")
    except Exception:
        lista = []
    try:
        # mesma montagem do serviço em produção (Modal): o corpo é o que api/ask.js envia
        messages, _idioma = montar_mensagens({"q": question, "context": context, "trechos": lista if isinstance(lista, list) else [], "idioma": idioma})
    except ValueError:
        return {"ok": False, "error": "question_too_short"}
    prompt = tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
    texto, gpu_s = _gerar(prompt)
    return {"ok": bool(texto), "answer": texto, "model": ROTULO, "gpu_s": gpu_s}


demo = gr.Interface(
    fn=ask,
    inputs=[gr.Textbox(label="Pergunta"), gr.Textbox(label="Contexto"), gr.Textbox(label="Trechos JSON"), gr.Textbox(label="Idioma", value="pt-BR")],
    outputs=gr.JSON(label="Resposta"),
    api_name="ask",
    title="SaibaTudo Reforma Tributária — IA",
)

if __name__ == "__main__":
    demo.queue(max_size=8).launch()
