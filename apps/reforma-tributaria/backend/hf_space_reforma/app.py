# -*- coding: utf-8 -*-
"""Space privado ZeroGPU do SaibaTudo Reforma Tributária (suporta Qwen3-30B-A3B MoE, Qwen3-14B, Qwen3-8B ou Qwen3-4B + LoRA privado)."""
import json
import os
import time

import gradio as gr
import spaces
import torch
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL_ID = os.environ.get("ASK_MODEL_ID", "Qwen/Qwen3-30B-A3B-Instruct-2507")
LORA_MODEL_ID = os.environ.get("LORA_MODEL_ID", "").strip()
ROTULO = os.environ.get("ASK_MODEL_LABEL", "SaibaTudo Reforma Tributária IA")
HF_TOKEN = os.environ.get("HF_TOKEN") or None

SYSTEM_PROMPT = (
    "Você é o assistente oficial de explicação do SaibaTudo Reforma Tributária. "
    "Responda estritamente no idioma solicitado pelo usuário usando SOMENTE os fatos, percentuais, datas e artigos "
    "presentes nos TRECHOS OFICIAIS e no CONTEXTO fornecidos. Cite os IDs dos trechos entre colchetes. "
    "Nunca invente alíquotas, prazos ou artigos. Não forneça consultoria jurídica personalizada e recuse pedidos de sonegação ou fraude fiscal."
)

tok = AutoTokenizer.from_pretrained(LORA_MODEL_ID or MODEL_ID, token=HF_TOKEN)
base_model = AutoModelForCausalLM.from_pretrained(MODEL_ID, dtype=torch.bfloat16, device_map={"": "cpu"}, token=HF_TOKEN)
if LORA_MODEL_ID:
    model = PeftModel.from_pretrained(base_model, LORA_MODEL_ID, token=HF_TOKEN, torch_device="cpu").merge_and_unload()
else:
    model = base_model
model = model.to("cuda")
model.eval()


@spaces.GPU(duration=45)
def _gerar(prompt: str, max_new_tokens: int = 420):
    t0 = time.time()
    ids = tok(prompt, return_tensors="pt").to("cuda")
    with torch.inference_mode():
        out = model.generate(**ids, max_new_tokens=max_new_tokens, do_sample=True, temperature=0.2, top_p=0.9, repetition_penalty=1.05, pad_token_id=tok.eos_token_id)
    novos = out[0][ids["input_ids"].shape[1]:]
    return tok.decode(novos, skip_special_tokens=True).strip(), round(time.time() - t0, 3)


def ask(question: str, context: str = "", trechos_json: str = "[]", idioma: str = "pt-BR"):
    q = (question or "").strip()[:300]
    if len(q) < 3:
        return {"ok": False, "error": "question_too_short"}
    try:
        lista = json.loads(trechos_json or "[]")
    except Exception:
        lista = []
    blocos = "\n".join(f"[{t.get('id', 'oficial')}] {t.get('texto', '')}" for t in lista[:6] if isinstance(t, dict))
    user_msg = f"Idioma: {idioma}\nPergunta: {q}\n\nCONTEXTO:\n{(context or '')[:3000]}\n\nTRECHOS OFICIAIS:\n{blocos or '(nenhum)'}"
    prompt = tok.apply_chat_template([{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": user_msg}], tokenize=False, add_generation_prompt=True)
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
