# -*- coding: utf-8 -*-
"""
SaibaTudo Acordes — Backup Serverless no Modal (Professor de Harmonia IA, GPU L4, custo zero ocioso).
Usado como BACKUP quando o Space ZeroGPU (principal) estiver sem cota, lento ou fora do ar.
"""
import hmac
import json
import os
import threading
import time

import modal

APP_NAME = os.environ.get("ACORDES_MODAL_APP", "SaibaTudoIA-Explica-Acordes")
BASE_MODEL = os.environ.get("ACORDES_BASE_MODEL", "Qwen/Qwen3-4B-Instruct-2507")
HF_CACHE_VOLUME = "saibatudo-hf-cache"
GPU = "L4"
SCALEDOWN_SECONDS = 60
MAX_CONTAINERS = 1

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "torch==2.6.0",
        "transformers>=4.51.0",
        "accelerate>=1.0.0",
        "huggingface_hub>=0.30.0,<1.0.0",
        "hf_transfer",
        "fastapi[standard]",
    )
    .env({"HF_HOME": "/hf-cache", "HF_HUB_ENABLE_HF_TRANSFER": "1", "TOKENIZERS_PARALLELISM": "false"})
)

app = modal.App(APP_NAME, image=image)
hf_cache = modal.Volume.from_name(HF_CACHE_VOLUME, create_if_missing=True)
contador = modal.Dict.from_name("saibatudo-acordes-ask-teto", create_if_missing=True)
TETO_DIARIO = int(os.environ.get("ACORDES_MODAL_DAILY_CAP") or "30")


@app.cls(
    gpu=GPU,
    volumes={"/hf-cache": hf_cache},
    secrets=[modal.Secret.from_name("saibatudo-acordes-ask")],
    scaledown_window=SCALEDOWN_SECONDS,
    max_containers=MAX_CONTAINERS,
    timeout=120,
)
class AcordesAsk:
    @modal.enter()
    def load(self):
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer

        t0 = time.time()
        self.tok = AutoTokenizer.from_pretrained(BASE_MODEL)
        self.model = AutoModelForCausalLM.from_pretrained(BASE_MODEL, dtype=torch.bfloat16, device_map="auto")
        self.model.eval()
        self.lock = threading.Lock()
        hf_cache.commit()
        print(json.dumps({"evt": "model_loaded", "model": BASE_MODEL, "s": round(time.time() - t0, 2)}), flush=True)

    def _responder(self, item: dict) -> dict:
        import torch

        msgs = item.get("messages")
        if not isinstance(msgs, list) or not msgs:
            raise ValueError("messages inválido")
        lim = max(120, min(900, int(item.get("max_tokens") or 680)))
        prompt = self.tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
        t0 = time.time()
        with self.lock:
            enc = self.tok(prompt, return_tensors="pt").to(self.model.device)
            with torch.inference_mode():
                out = self.model.generate(
                    **enc,
                    max_new_tokens=lim,
                    do_sample=True,
                    temperature=0.25,
                    top_p=0.9,
                    repetition_penalty=1.05,
                    pad_token_id=self.tok.eos_token_id,
                )
        novos = out[0][enc["input_ids"].shape[1]:]
        texto = self.tok.decode(novos, skip_special_tokens=True).strip()
        ms = int((time.time() - t0) * 1000)
        return {"ok": bool(texto), "answer": texto, "model": "SaibaTudo Acordes IA (Modal)", "ms": ms}

    @modal.asgi_app()
    def ask(self):
        from fastapi import FastAPI, HTTPException, Request

        api = FastAPI()

        @api.post("/")
        @api.post("/ask")
        async def _post_ask(request: Request):
            esperado = (os.environ.get("ACORDES_ASK_BEARER") or "").strip()
            if not esperado:
                raise HTTPException(status_code=503, detail="bearer_not_configured")
            recebido = (request.headers.get("authorization") or "").strip()
            if recebido.lower().startswith("bearer "):
                recebido = recebido[7:].strip()
            if not recebido or not hmac.compare_digest(recebido, esperado):
                raise HTTPException(status_code=401, detail="unauthorized")
            dia = time.strftime("%Y-%m-%d", time.gmtime(time.time() - 3 * 3600))
            usados = int(contador.get(dia, 0) or 0)
            if usados >= TETO_DIARIO:
                raise HTTPException(status_code=429, detail="daily_cap")
            contador[dia] = usados + 1
            try:
                item = await request.json()
                return self._responder(item)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from None

        @api.get("/health")
        def _health():
            return {"ok": True, "model": BASE_MODEL}

        return api
