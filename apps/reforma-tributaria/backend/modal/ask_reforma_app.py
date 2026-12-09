# -*- coding: utf-8 -*-
"""
SaibaTudo Reforma Tributária — Endpoint Serverless de Inferência no Modal (`Qwen3-30B-A3B-Instruct-2507` + LoRA).

Características de eficiência e economia:
  - Modelo base: `Qwen/Qwen3-30B-A3B-Instruct-2507` (MoE 30B totais / ~3B ativos por token) em `bfloat16` nativo
    rodando numa única GPU `A100-80GB` com `scaledown_window=60` e `max_containers=1` (custo zero quando ocioso!).
  - Carrega automaticamente o adaptador LoRA promovido em `/models/current.json` (Volume `SaibaTudoIA-Models-Reforma`);
    se ainda não houver adaptador promovido, serve o modelo base `Qwen3-30B-A3B-Instruct-2507` diretamente com o prompt
    estrito de ancoragem em trechos oficiais!
  - Arquitetura preparada para **Multi-LoRA** (`adapter` opcional no payload), permitindo servir Reforma Tributária,
    Química, LLMs, Eleições e AchaVagaAI compartilhando a mesma instância de GPU quando desejado.
  - Protegido por Bearer Secret (`saibatudo-reforma-ask` / `REFORMA_ASK_BEARER`): chamado exclusivamente por `api/ask.js` na Vercel.

Deploy:
  modal deploy apps/reforma-tributaria/backend/modal/ask_reforma_app.py

Teste rápido:
  modal run apps/reforma-tributaria/backend/modal/ask_reforma_app.py::bench
"""
import hmac
import json
import os
import threading
import time
from pathlib import Path

import modal

APP_NAME = os.environ.get("REFORMA_MODAL_APP", "SaibaTudoIA-Explica-Reforma")
BASE_MODEL = os.environ.get("BASE_MODEL", "Qwen/Qwen3-30B-A3B-Instruct-2507")
HF_CACHE_VOLUME = "saibatudo-hf-cache"
MODELS_VOLUME = "SaibaTudoIA-Models-Reforma"
GPU = os.environ.get("REFORMA_MODAL_GPU", "A100-80GB")
SCALEDOWN_SECONDS = 60
MAX_CONTAINERS = 1

SYSTEM_PROMPT = (
    "Você é o assistente oficial de explicação do SaibaTudo Reforma Tributária. "
    "Responda no idioma solicitado pelo usuário (pt-BR, en, es, de ou fr) usando EXCLUSIVAMENTE os fatos, "
    "percentuais, datas, códigos (NCM, NBS, CST, cClassTrib) e artigos presentes no CONTEXTO e nos TRECHOS OFICIAIS. "
    "Cite sempre os IDs dos trechos entre colchetes (ex.: [oficial-cashback-devolucao-001]). "
    "Nunca invente alíquotas, prazos ou artigos. Não forneça consultoria jurídica personalizada e recuse "
    "qualquer pedido de sonegação, nota fria ou burla a tributos."
)

IDIOMAS_VALIDOS = {"pt-BR", "en", "es", "de", "fr"}

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "torch==2.6.0",
        "transformers>=4.51.3,<5.0.0",
        "accelerate>=1.5.0",
        "peft>=0.15.0",
        "bitsandbytes>=0.45.3",
        "huggingface_hub>=0.30.0",
        "safetensors>=0.5.3",
        "sentencepiece",
        "fastapi[standard]",
    )
    .env({"HF_HOME": "/hf-cache", "TOKENIZERS_PARALLELISM": "false"})
)

app = modal.App(APP_NAME, image=image)
hf_cache = modal.Volume.from_name(HF_CACHE_VOLUME, create_if_missing=True)
models_vol = modal.Volume.from_name(MODELS_VOLUME, create_if_missing=True)


@app.cls(
    gpu=GPU,
    volumes={"/hf-cache": hf_cache, "/models": models_vol},
    secrets=[modal.Secret.from_name("saibatudo-reforma-ask")],
    scaledown_window=SCALEDOWN_SECONDS,
    max_containers=MAX_CONTAINERS,
    timeout=180,
)
class ReformaAsk:
    @modal.enter()
    def load(self):
        import torch
        from peft import PeftModel
        from transformers import AutoModelForCausalLM, AutoTokenizer

        t0 = time.time()
        models_vol.reload()
        hf_cache.reload()

        ponteiro = Path("/models/current.json")
        base_id = BASE_MODEL
        lora_dir = None
        self.version = f"{BASE_MODEL.split('/')[-1]}-base"

        if ponteiro.exists():
            cfg = json.loads(ponteiro.read_text(encoding="utf-8"))
            base_id = cfg.get("base_model") or BASE_MODEL
            cand = Path(cfg.get("lora_dir", ""))
            if cand.exists():
                lora_dir = str(cand)
                self.version = f"{cfg.get('run', 'reforma-v1')} ({base_id.split('/')[-1]})"

        self.tok = AutoTokenizer.from_pretrained(base_id)
        if self.tok.pad_token is None:
            self.tok.pad_token = self.tok.eos_token
        model = AutoModelForCausalLM.from_pretrained(
            base_id,
            device_map={"": 0},
            dtype=torch.bfloat16,
            attn_implementation="sdpa",
        )
        if lora_dir:
            model = PeftModel.from_pretrained(model, lora_dir)
        model.eval()
        self.model = model
        self.lock = threading.Lock()
        hf_cache.commit()
        print(json.dumps({"evt": "model_loaded", "version": self.version, "lora": bool(lora_dir), "s": round(time.time() - t0, 2)}), flush=True)

    def _responder(self, item: dict) -> dict:
        import torch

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
        messages = [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": user_content}]
        prompt = self.tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)

        t0 = time.time()
        with self.lock:
            enc = self.tok(prompt, return_tensors="pt").to(self.model.device)
            with torch.inference_mode():
                out = self.model.generate(
                    **enc,
                    max_new_tokens=420,
                    do_sample=True,
                    temperature=0.2,
                    top_p=0.9,
                    repetition_penalty=1.05,
                    pad_token_id=self.tok.pad_token_id,
                )
            gen_ids = out[0][enc["input_ids"].shape[1] :]
            texto = self.tok.decode(gen_ids, skip_special_tokens=True).strip()
        ms = int((time.time() - t0) * 1000)
        tokens = int(len(gen_ids))
        print(json.dumps({"evt": "ask", "idioma": idioma, "ms": ms, "tokens": tokens}), flush=True)
        if not texto:
            return {"ok": False, "error": "empty_output", "model": self.version, "ms": ms}
        return {"ok": True, "answer": texto, "model": self.version, "ms": ms, "tokens": tokens}

    @modal.method()
    def generate(self, item: dict) -> dict:
        return self._responder(item)

    @modal.asgi_app()
    def ask(self):
        from fastapi import FastAPI, HTTPException, Request

        api = FastAPI()

        @api.post("/")
        @api.post("/ask")
        async def _post_ask(request: Request):
            esperado = (os.environ.get("REFORMA_ASK_BEARER") or "").strip()
            if esperado:
                recebido = (request.headers.get("authorization") or "").strip()
                if recebido.lower().startswith("bearer "):
                    recebido = recebido[7:].strip()
                if not recebido or not hmac.compare_digest(recebido, esperado):
                    raise HTTPException(status_code=401, detail="unauthorized")
            try:
                item = await request.json()
            except Exception:
                raise HTTPException(status_code=400, detail="invalid_json") from None
            try:
                return self._responder(item)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from None

        @api.get("/health")
        def _health():
            return {"ok": True, "model": getattr(self, "version", BASE_MODEL)}

        return api


@app.local_entrypoint()
def bench():
    svc = ReformaAsk()
    sample = {
        "q": "Como funciona o Cashback do IBS e da CBS para baixa renda?",
        "idioma": "pt-BR",
        "context": "Cashback LC 214/2025: 100% CBS e 20% IBS no botijão de gás; 100% CBS e 20% IBS em energia/água/esgoto/gás canalizado; 20% nos demais.",
        "trechos": [
            {
                "id": "oficial-cashback-devolucao-001",
                "texto": "A LC 214/2025 (arts. 112 a 123) cria devolução personalizada (Cashback) para famílias do CadÚnico com renda per capita até meio salário mínimo: 100% da CBS e 20% do IBS em botijão de gás, energia elétrica, água, esgoto e gás canalizado, e 20% nos demais itens.",
            }
        ],
    }
    t0 = time.time()
    r = svc.generate.remote(sample)
    print(f"elapsed={time.time() - t0:.2f}s ok={r.get('ok')} model={r.get('model')} tokens={r.get('tokens')}")
    print(r.get("answer", ""))
