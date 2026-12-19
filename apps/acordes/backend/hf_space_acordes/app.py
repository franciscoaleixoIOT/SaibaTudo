# -*- coding: utf-8 -*-
"""Space privado ZeroGPU do SaibaTudo Acordes — Professor de Harmonia IA (Qwen3-4B-Instruct-2507)."""
import os
import time

import gradio as gr
import spaces
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL_ID = os.environ.get("ASK_MODEL_ID", "Qwen/Qwen3-4B-Instruct-2507")
ROTULO = os.environ.get("ASK_MODEL_LABEL", "SaibaTudo Acordes IA")
HF_TOKEN = os.environ.get("HF_TOKEN") or None

tok = AutoTokenizer.from_pretrained(MODEL_ID, token=HF_TOKEN)
model = AutoModelForCausalLM.from_pretrained(MODEL_ID, dtype=torch.bfloat16, device_map={"": "cpu"}, token=HF_TOKEN)
model = model.to("cuda")
model.eval()


@spaces.GPU(duration=40)
def _gerar(prompt: str, max_new_tokens: int = 680):
    t0 = time.time()
    ids = tok(prompt, return_tensors="pt").to("cuda")
    lim = max(120, min(900, int(max_new_tokens or 680)))
    with torch.inference_mode():
        out = model.generate(
            **ids,
            max_new_tokens=lim,
            do_sample=True,
            temperature=0.25,
            top_p=0.9,
            repetition_penalty=1.05,
            pad_token_id=tok.eos_token_id,
        )
    novos = out[0][ids["input_ids"].shape[1]:]
    return tok.decode(novos, skip_special_tokens=True).strip(), round(time.time() - t0, 3)


def ask(system_prompt: str, user_prompt: str, max_new_tokens: int = 680):
    sys_txt = str(system_prompt or "").strip()[:2000]
    usr_txt = str(user_prompt or "").strip()[:4000]
    if len(usr_txt) < 8:
        return {"ok": False, "error": "bad_request"}
    msgs = [{"role": "system", "content": sys_txt}, {"role": "user", "content": usr_txt}]
    prompt = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
    texto, gpu_s = _gerar(prompt, max_new_tokens)
    return {"ok": bool(texto), "answer": texto, "model": ROTULO, "gpu_s": gpu_s}


demo = gr.Interface(
    fn=ask,
    inputs=[gr.Textbox(label="System"), gr.Textbox(label="Prompt"), gr.Number(label="Max tokens", value=680)],
    outputs=gr.JSON(label="Resposta"),
    api_name="ask",
    title="SaibaTudo Acordes — Professor IA",
)

if __name__ == "__main__":
    demo.queue(max_size=8).launch()
