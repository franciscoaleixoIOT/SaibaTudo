# -*- coding: utf-8 -*-
"""
SaibaTudo LLMs — explicador (/api/ask) no Modal.com: RESERVA do Space do Hugging Face (ZeroGPU).

Serve o MESMO modelo do Space: Qwen3-4B-Instruct-2507 + o adaptador LoRA do explicador (repositório privado, na revisão fixa), fundido na
carga, em bf16 numa GPU L4, atrás de um endpoint HTTPS protegido por Proxy Auth Token do Modal (cabeçalhos Modal-Key / Modal-Secret).
Quem chama é SÓ o proxy da Vercel (api/_lib/ask-handler.js → chamarModalAsk), e só quando o Space falha ou a cota diária dele acaba.
Duas cercas de custo: o orçamento do proxy (MODAL_ASK_DAILY_BUDGET, padrão 15/dia) e o teto diário daqui (ASK_MODAL_DAILY_CAP, padrão 40
gerações/dia, contado num modal.Dict) — a GPU do Modal cobra o contêiner inteiro, inclusive a espera de `scaledown_window`.

  POST <url>  {"question": "...", "lang": "pt-BR", "context": "...", "trechos": [{"id": "...", "texto": "..."}]}
  -> 200 {"ok": true, "answer": "...", "model": "<rótulo>", "ms": n, "tokens": n}
  -> 400 entrada inválida   -> 429 {"detail": "daily_cap"} teto do dia atingido

O prompt é o MESMO do treino e do Space (backend/hf_space_llms/ask_core.py) e o modelo é escolhido pelas MESMAS variáveis
(backend/hf_space_llms/carga.py). A verificação da resposta (números, rodapé, idioma, dado pessoal) é feita no proxy
(api/_lib/fidelidade.js). O texto da pergunta e da resposta NÃO é registrado em log.

Antes do deploy (mantenedor; o agente não publica nem grava segredos):
  1. Segredo do Modal `saibatudo-llms-hf` com HF_TOKEN = token de LEITURA do repositório privado do adaptador (o mesmo do Space).
  2. Variáveis no terminal do deploy (são copiadas para a imagem): ASK_ADAPTER_ID=franciscoaleixo/saibatudo-llms-lora,
     ASK_ADAPTER_REVISION=<SHA da revisão em produção>, ASK_MODEL_LABEL=<o mesmo rótulo do Space>; opcional ASK_MODAL_DAILY_CAP.
Deploy:   modal deploy backend/modal/ask_app.py           (de dentro de apps/llms)
Teste:    modal run backend/modal/ask_app.py::bench
Depois:   gravar na Vercel MODAL_ASK_ENDPOINT (URL do endpoint), MODAL_KEY e MODAL_SECRET (docs/OPERACAO.md §3).

NÃO executado ainda (10/12/2026): este arquivo foi escrito sem deploy. No primeiro deploy, validar a montagem da imagem (versões de
torch/transformers/peft), o tempo de partida a frio (download da base de ~8 GB na primeira vez; depois vem do Volume) e a latência na L4.
"""
import json
import os
import sys
import threading
import time
from pathlib import Path

import modal

HERE = Path(__file__).resolve().parent
SPACE_DIR = HERE.parent / "hf_space_llms"
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(SPACE_DIR))
import ask_core as core  # noqa: E402
import carga  # noqa: E402
import reserva_core as reserva  # noqa: E402

APP_NAME = os.environ.get("ASK_APP_NAME", reserva.APP_PADRAO)
GPU = os.environ.get("ASK_MODAL_GPU", reserva.GPU_PADRAO)
HF_CACHE_VOLUME = "saibatudo-hf-cache"          # o mesmo cache de modelos dos outros apps no Modal
CONTADOR = "saibatudo-llms-ask-teto"            # modal.Dict: {"AAAA-MM-DD": gerações do dia}
SEGREDO_HF = "saibatudo-llms-hf"                # modal.Secret com HF_TOKEN (leitura)
SCALEDOWN_SECONDS = 60     # quanto o contêiner fica ligado (e cobrado) depois da última resposta
MAX_CONTAINERS = 1         # a reserva nunca escala: o orçamento do proxy e o teto diário são o limite
REQUEST_TIMEOUT_S = 120


def _local(nome: str) -> str:
    """Caminho do módulo no computador de quem publica (pasta do Space) ou já dentro do contêiner (/root)."""
    return str(next((p for p in (SPACE_DIR / nome, HERE / nome) if p.exists()), HERE / nome))


image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install("torch", "transformers>=5.17,<6", "accelerate", "peft>=0.15", "fastapi[standard]")  # as mesmas faixas do Space
    .env({"HF_HOME": "/hf-cache", "TOKENIZERS_PARALLELISM": "false", **reserva.config_imagem(os.environ)})
    .add_local_file(_local("ask_core.py"), "/root/ask_core.py")
    .add_local_file(_local("carga.py"), "/root/carga.py")
    .add_local_file(str(HERE / "reserva_core.py"), "/root/reserva_core.py")
)

app = modal.App(APP_NAME, image=image)
hf_cache = modal.Volume.from_name(HF_CACHE_VOLUME, create_if_missing=True)
contador = modal.Dict.from_name(CONTADOR, create_if_missing=True)


@app.cls(
    gpu=GPU,
    volumes={"/hf-cache": hf_cache},
    secrets=[modal.Secret.from_name(SEGREDO_HF)],
    scaledown_window=SCALEDOWN_SECONDS,
    max_containers=MAX_CONTAINERS,
    timeout=REQUEST_TIMEOUT_S,
)
class Ask:
    @modal.enter()
    def load(self):
        """Carrega a base e funde o adaptador (carga.resolver lê ASK_MODEL_* / ASK_ADAPTER_* da imagem), como o Space faz."""
        import torch
        from peft import PeftModel
        from transformers import AutoModelForCausalLM, AutoTokenizer

        t0 = time.time()
        token = os.environ.get("HF_TOKEN") or None

        def base(model_id, revision):
            return AutoModelForCausalLM.from_pretrained(model_id, revision=revision, dtype=torch.bfloat16, device_map={"": "cuda"}, token=token)

        def adaptador(modelo, adapter_id, revision):
            return PeftModel.from_pretrained(modelo, adapter_id, revision=revision, token=token).merge_and_unload()

        self.model, self.cfg = carga.carregar(os.environ, base, adaptador)
        self.model.eval()
        origem = self.cfg["adapter"] or self.cfg["base"]
        self.tok = AutoTokenizer.from_pretrained(origem, revision=self.cfg["adapter_revision"] if self.cfg["adapter"] else self.cfg["base_revision"], token=token)
        self.rotulo = self.cfg["rotulo"]
        self.teto = reserva.ler_teto(os.environ)
        self.lock = threading.Lock()
        hf_cache.commit()
        print(json.dumps({"evt": "model_loaded", "base": self.cfg["base"], "adapter": bool(self.cfg["adapter"]),
                          "revision": self.cfg["adapter_revision"], "teto": self.teto, "seconds": round(time.time() - t0, 2)}), flush=True)

    def _responder(self, item) -> dict:
        import torch

        pergunta, idioma, contexto, trechos = reserva.normalizar_pedido(item, core)   # ValueError → 400, antes de contar no teto
        t0 = time.time()
        with self.lock:
            if not reserva.consumir(contador, self.teto):
                print(json.dumps({"evt": "ask", "err": "daily_cap"}), flush=True)
                return {"ok": False, "error": "daily_cap", "model": self.rotulo}
            prompt = core.build_ask_prompt(self.tok, pergunta, idioma, contexto, trechos)
            ids = self.tok(prompt, return_tensors="pt").to("cuda")
            with torch.inference_mode():
                out = self.model.generate(**ids, max_new_tokens=core.MAX_NEW_TOKENS, do_sample=True, temperature=0.2, top_p=0.9,
                                          repetition_penalty=1.05, pad_token_id=self.tok.eos_token_id)
        novos = out[0][ids["input_ids"].shape[1]:]
        texto = self.tok.decode(novos, skip_special_tokens=True).strip()
        ms = int((time.time() - t0) * 1000)
        print(json.dumps({"evt": "ask", "lang": idioma, "ms": ms, "tokens": int(novos.shape[0])}), flush=True)  # sem texto
        if not texto:
            return {"ok": False, "error": "empty_output", "model": self.rotulo, "ms": ms}
        return {"ok": True, "answer": texto, "model": self.rotulo, "ms": ms, "tokens": int(novos.shape[0])}

    @modal.method()
    def generate(self, item: dict) -> dict:
        return self._responder(item)

    @modal.fastapi_endpoint(method="POST", requires_proxy_auth=True)
    def ask(self, item: dict):
        """Endpoint HTTP (protegido por Modal-Key/Modal-Secret). Corpo: {"question", "lang", "context", "trechos"}."""
        from fastapi import HTTPException

        try:
            saida = self._responder(item)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e)) from None
        if saida.get("error") == "daily_cap":
            raise HTTPException(status_code=429, detail="daily_cap")
        return saida


@app.local_entrypoint()
def bench():
    """Mede a partida a frio e a latência de uma explicação típica (gasta GPU e conta no teto do dia)."""
    ask = Ask()
    item = {
        "question": "O que o gráfico mostra?",
        "lang": "pt-BR",
        "context": "idioma: pt-BR\npalavras (2): man, woman\nmodo: dimensoes; eixos: d7, d21, d40\nvizinhos de man: woman (0.886)",
        "trechos": [{"id": "pt-BR:embeddings", "texto": "Um embedding é um vetor: uma lista de números que representa um token."}],
    }
    for i in range(3):
        t0 = time.time()
        r = ask.generate.remote(item)
        print(f"{'COLD ' if i == 0 else 'warm '}{time.time() - t0:6.2f}s  ok={r.get('ok')}  tokens={r.get('tokens')}  model_ms={r.get('ms')}")
