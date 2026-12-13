# -*- coding: utf-8 -*-
"""
SaibaTudo Reforma Tributária — Endpoint Serverless de Inferência no Modal (`Qwen3-30B-A3B-Instruct-2507` + LoRA via vLLM).

Características de eficiência e economia:
  - Modelo base + LoRA treinado (`reforma-v1-20261208`) fundido em `bfloat16` (`merged_bf16`) e servido via **vLLM**
    (kernels Triton MoE fundidos: ~130 tok/s → resposta completa em ~2 s em vez de 55 s no loop Python!)
    rodando numa única GPU `A100-80GB` com `scaledown_window=90` e `max_containers=1` (custo zero quando ocioso!).
  - Carrega automaticamente `merged_dir` (ou `base_model`) indicado em `/models/current.json` (Volume `SaibaTudoIA-Models-Reforma`).
  - Protegido por Bearer Secret (`saibatudo-reforma-ask` / `REFORMA_ASK_BEARER`) com comparação em tempo constante.

Fundir LoRA uma única vez:
  modal run apps/reforma-tributaria/backend/modal/ask_reforma_app.py::merge_lora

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
SCALEDOWN_SECONDS = 90
MAX_CONTAINERS = 1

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
MAX_NEW_TOKENS = 420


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

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "vllm==0.9.2",
        "transformers==4.53.2",
        "huggingface_hub>=0.30.0,<1.0.0",
        "hf_transfer",
        "fastapi[standard]",
    )
    .env(
        {
            "HF_HOME": "/hf-cache",
            "HF_HUB_ENABLE_HF_TRANSFER": "1",
            "TOKENIZERS_PARALLELISM": "false",
            "VLLM_USE_V1": "0",
        }
    )
)

merge_image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "torch==2.6.0",
        "transformers==4.53.2",
        "peft>=0.15.0",
        "accelerate>=1.5.0",
        "safetensors>=0.5.3",
        "huggingface_hub>=0.30.0,<1.0.0",
    )
    .env({"HF_HOME": "/hf-cache", "TOKENIZERS_PARALLELISM": "false"})
)

app = modal.App(APP_NAME, image=image)
hf_cache = modal.Volume.from_name(HF_CACHE_VOLUME, create_if_missing=True)
models_vol = modal.Volume.from_name(MODELS_VOLUME, create_if_missing=True)


@app.function(
    image=merge_image,
    gpu="A100-80GB",
    memory=98304,
    volumes={"/hf-cache": hf_cache, "/models": models_vol},
    timeout=900,
)
def merge_lora_job():
    import torch
    from peft import PeftModel
    from transformers import AutoModelForCausalLM, AutoTokenizer

    t0 = time.time()
    models_vol.reload()
    hf_cache.reload()

    ponteiro = Path("/models/current.json")
    cfg = json.loads(ponteiro.read_text(encoding="utf-8"))
    base_id = cfg["base_model"]
    lora_dir = cfg["lora_dir"]
    run_id = cfg.get("run", "reforma-v1")
    out_dir = Path(f"/models/{run_id}/merged_bf16")
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"Carregando base {base_id} + LoRA {lora_dir}...", flush=True)
    tok = AutoTokenizer.from_pretrained(base_id)
    base = AutoModelForCausalLM.from_pretrained(base_id, torch_dtype=torch.bfloat16, device_map="auto")
    peft_m = PeftModel.from_pretrained(base, lora_dir)
    merged = peft_m.merge_and_unload()
    print(f"Salvando modelo fundido em {out_dir}...", flush=True)
    merged.save_pretrained(str(out_dir), safe_serialization=True, max_shard_size="5GB")
    tok.save_pretrained(str(out_dir))

    cfg["merged_dir"] = str(out_dir)
    ponteiro.write_text(json.dumps(cfg, indent=2, ensure_ascii=False), encoding="utf-8")
    models_vol.commit()
    print(json.dumps({"evt": "merge_ok", "merged_dir": str(out_dir), "s": round(time.time() - t0, 1)}), flush=True)
    return str(out_dir)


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
        from vllm import LLM

        t0 = time.time()
        models_vol.reload()
        hf_cache.reload()

        ponteiro = Path("/models/current.json")
        model_path = BASE_MODEL
        self.version = f"{BASE_MODEL.split('/')[-1]}-base"
        self.merged = False

        if ponteiro.exists():
            cfg = json.loads(ponteiro.read_text(encoding="utf-8"))
            base_id = cfg.get("base_model") or BASE_MODEL
            cand_merged = Path(cfg.get("merged_dir", "")) if cfg.get("merged_dir") else None
            if cand_merged and cand_merged.exists() and (cand_merged / "config.json").exists():
                model_path = str(cand_merged)
                self.merged = True
                self.version = f"{cfg.get('run', 'reforma-v1')} ({base_id.split('/')[-1]})"
            else:
                model_path = base_id
                self.version = f"{base_id.split('/')[-1]}-base"

        self.llm = LLM(
            model=model_path,
            dtype="bfloat16",
            max_model_len=4096,
            gpu_memory_utilization=0.92,
            enforce_eager=True,
            trust_remote_code=False,
        )
        self.tok = self.llm.get_tokenizer()
        self.lock = threading.Lock()
        hf_cache.commit()
        print(
            json.dumps(
                {
                    "evt": "model_loaded_vllm",
                    "version": self.version,
                    "merged": self.merged,
                    "s": round(time.time() - t0, 2),
                }
            ),
            flush=True,
        )

    def _responder(self, item: dict) -> dict:
        from vllm import SamplingParams

        messages, idioma = montar_mensagens(item)
        prompt = self.tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)

        params = SamplingParams(
            max_tokens=MAX_NEW_TOKENS,
            temperature=0.2,
            top_p=0.9,
            repetition_penalty=1.05,
        )

        t0 = time.time()
        with self.lock:
            outputs = self.llm.generate(
                [prompt],
                params,
                use_tqdm=False,
            )
        out0 = outputs[0].outputs[0]
        texto = (out0.text or "").strip()
        tokens = len(out0.token_ids)
        ms = int((time.time() - t0) * 1000)
        print(json.dumps({"evt": "ask_vllm", "idioma": idioma, "ms": ms, "tokens": tokens}), flush=True)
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
def merge_lora():
    out = merge_lora_job.remote()
    print(f"MERGED_OK: {out}")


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
    print(f"elapsed={time.time() - t0:.2f}s ok={r.get('ok')} model={r.get('model')} tokens={r.get('tokens')} ms={r.get('ms')}")
    print(r.get("answer", ""))
