# -*- coding: utf-8 -*-
"""
Treino QLoRA LOCAL do explicador da Reforma Tributária (aluno Qwen3-4B, 4 bits NF4) numa GPU de 8 GB.
Só usa torch, transformers, peft e bitsandbytes (nada de `trl` nem de `datasets`).

  - Lê JSONL de {messages: [system, user, assistant]} (a saída de gerar_dataset.py ou de ia/professores/montar_treino.py).
  - O texto é o do TEMPLATE DE CHAT do tokenizador (`enable_thinking=False` quando o template aceita): o mesmo que o serviço monta.
  - Perda só na resposta do assistente (o prompt leva -100).
  - A resposta NUNCA é truncada: exemplo que não cabe inteiro em --max_length é pulado e contado (e o prompt também não é cortado,
    porque treino = serviço). Resposta maior que o teto de tokens do serviço (--max_resposta, padrão 420) também é pulada.
  - Lote 1 x acúmulo de gradiente, gradient checkpointing, bf16, otimizador `adamw_bnb_8bit` (o paginado travou o driver em 20/10/2026).
  - A cabeça de vocabulário só roda nas posições da RESPOSTA (--logits resposta, padrão): a perda é a mesma, mas os logits de ~2.000
    tokens de prompt x 152 mil de vocabulário (GBs com o gradiente) não são calculados. É o que faz o prompt de produção caber em 8 GB.
  - --gpu_mem limita a VRAM dos PESOS e --cpu_offload on libera a RAM para o que não couber (mesma receita do train_hybrid.py da Química).
  - Checkpoints a cada --save_steps e retomada com --resume (pasta checkpoint-N, ou `ultimo`).
  - train_meta.json ao lado do LoRA: base, sha256 do dataset, amostras, pulados, perda, tempo e pico de VRAM.

Uso (de dentro de apps/reforma-tributaria; Python do ambiente de treino, sempre com -I):
  python -I backend/retrain/treinar_qlora_local.py --medir                               # só o tokenizador (CPU): p50/p95/máx de tokens
  python -I backend/retrain/treinar_qlora_local.py --dataset backend/retrain/out/train.jsonl --output_dir ai_model/output/reforma-4b-v1 \
      --max_length 2816 --epochs 3 --grad_accum 16 --gpu_mem 5.5 --cpu_offload on --save_steps 25
  python -I backend/retrain/treinar_qlora_local.py ... --resume ultimo                   # retoma do último checkpoint da mesma pasta
"""
import argparse
import hashlib
import json
import math
import os
import sys
import threading
import time
from collections import Counter
from pathlib import Path

AQUI = Path(__file__).resolve().parent
if str(AQUI) not in sys.path:  # com `python -I` a pasta do script não entra no sys.path
    sys.path.insert(0, str(AQUI))
from prompt_producao import MAX_NEW_TOKENS  # noqa: E402

RAIZ = AQUI.parent.parent
BASE_PADRAO = "Qwen/Qwen3-4B-Instruct-2507"
DATASET_PADRAO = AQUI / "out" / "train.jsonl"
SAIDA_PADRAO = RAIZ / "ai_model" / "output" / "reforma-qwen3-4b-lora"   # ai_model/output/ é ignorado pelo Git do app
IGNORAR = -100
PAPEIS = ["system", "user", "assistant"]


# ---------------------------------------------------------------------------------------------------------
# Dados (sem torch): leitura, texto pelo template, máscara e contagem. É o que os testes de unidade exercitam.
# ---------------------------------------------------------------------------------------------------------
def ler_jsonl(caminho) -> list:
    """Linhas {messages: [system, user, assistant]} com conteúdo de texto não vazio. Erra alto, com o número da linha."""
    linhas = []
    for n, bruta in enumerate(Path(caminho).read_text(encoding="utf-8").splitlines(), 1):
        if not bruta.strip():
            continue
        try:
            d = json.loads(bruta)
        except json.JSONDecodeError as e:
            raise ValueError(f"{caminho}, linha {n}: JSON inválido ({e.msg})") from None
        msgs = d.get("messages") if isinstance(d, dict) else None
        if not isinstance(msgs, list) or [m.get("role") if isinstance(m, dict) else None for m in msgs] != PAPEIS:
            raise ValueError(f"{caminho}, linha {n}: esperava messages com os papéis {PAPEIS}")
        if not all(isinstance(m.get("content"), str) and m["content"].strip() for m in msgs):
            raise ValueError(f"{caminho}, linha {n}: mensagem sem conteúdo de texto")
        linhas.append(d)
    if not linhas:
        raise ValueError(f"{caminho}: nenhum exemplo")
    return linhas


def _template(tok, mensagens, gerar: bool) -> str:
    try:
        return tok.apply_chat_template(mensagens, tokenize=False, add_generation_prompt=gerar, enable_thinking=False)
    except TypeError:  # tokenizador cujo template não aceita o argumento
        return tok.apply_chat_template(mensagens, tokenize=False, add_generation_prompt=gerar)


def textos_do_exemplo(tok, mensagens: list) -> tuple:
    """(prompt, resposta): `prompt` é exatamente o que o serviço envia para gerar; `resposta` é o que o modelo deve produzir depois dele
    (o texto do assistente e o fim de turno do template)."""
    prompt = _template(tok, mensagens[:2], True)
    completo = _template(tok, mensagens, False)
    if completo.startswith(prompt):
        return prompt, completo[len(prompt):]
    # template que reescreve o prefixo quando há resposta (ex.: bloco de raciocínio vazio só no prompt de geração): mantém o prompt do
    # serviço e fecha a resposta com o fim de turno do próprio template
    fim = "<|im_end|>\n" if completo.rstrip().endswith("<|im_end|>") else (getattr(tok, "eos_token", None) or "")
    return prompt, mensagens[2]["content"] + fim


def _ids(tok, texto: str) -> list:
    return list(tok(texto, add_special_tokens=False)["input_ids"])


def codificar(tok, mensagens: list, max_length: int, max_resposta: int = 0) -> tuple:
    """(exemplo ou None, status, tokens do prompt, tokens da resposta). Prompt e resposta são tokenizados separados e concatenados: os
    ids do prompt são os mesmos da inferência e a fronteira nunca funde tokens. status:
      ok                         cabe inteiro em max_length
      resposta_cortada           o prompt cabe, a resposta não cabe inteira  -> PULADO (nunca se treina com resposta truncada)
      prompt_nao_cabe            só o prompt já ocupa max_length              -> PULADO
      resposta_acima_do_teto     a resposta tem mais tokens que o serviço gera (max_resposta > 0) -> PULADO
    """
    prompt, resposta = textos_do_exemplo(tok, mensagens)
    p, r = _ids(tok, prompt), _ids(tok, resposta)
    if max_resposta and len(_ids(tok, mensagens[2]["content"])) > max_resposta:
        return None, "resposta_acima_do_teto", len(p), len(r)
    if len(p) >= max_length:
        return None, "prompt_nao_cabe", len(p), len(r)
    if len(p) + len(r) > max_length:
        return None, "resposta_cortada", len(p), len(r)
    return {"input_ids": p + r, "attention_mask": [1] * (len(p) + len(r)), "labels": [IGNORAR] * len(p) + r}, "ok", len(p), len(r)


def preparar(tok, linhas: list, max_length: int, max_resposta: int = 0) -> tuple:
    """(exemplos de treino, contagem por status, medidas de TODAS as linhas). Medida = (tokens do prompt, tokens da resposta com o fim
    de turno do template, tokens só do texto da resposta: o que se compara com o teto do serviço)."""
    exemplos, stats, medidas = [], Counter(), []
    for d in linhas:
        ex, status, np_, nr = codificar(tok, d["messages"], max_length, max_resposta)
        stats[status] += 1
        medidas.append((np_, nr, len(_ids(tok, d["messages"][2]["content"]))))
        if ex is not None:
            exemplos.append(ex)
    return exemplos, stats, medidas


def percentil(valores: list, p: float) -> int:
    """Percentil pelo posto mais próximo (sem interpolação): um valor que existe na amostra."""
    v = sorted(valores)
    return v[min(len(v) - 1, max(0, math.ceil(p / 100 * len(v)) - 1))] if v else 0


def relatorio_tokens(medidas: list, limites=(1024, 1536, 2048, 2560, 2816, 3072), max_resposta: int = MAX_NEW_TOKENS) -> dict:
    """p50, p95 e máximo de tokens do prompt, da resposta e do total; e quantos exemplos caberiam inteiros em cada max_length."""
    partes = {"prompt": [m[0] for m in medidas], "resposta": [m[1] for m in medidas], "total": [m[0] + m[1] for m in medidas]}
    return {
        "exemplos": len(medidas),
        **{nome: {"p50": percentil(v, 50), "p95": percentil(v, 95), "max": max(v or [0])} for nome, v in partes.items()},
        "cabem_inteiros_por_max_length": {str(l): sum(1 for t in partes["total"] if t <= l) for l in limites},
        "respostas_acima_do_teto_do_servico": {"teto_tokens": max_resposta, "exemplos": sum(1 for m in medidas if m[-1] > max_resposta)},
    }


def colar_lote(lote: list, pad_id: int) -> dict:
    """Completa o lote até o maior exemplo (ids com pad, máscara 0, rótulo -100). Devolve listas; o treino as transforma em tensores."""
    maior = max(len(x["input_ids"]) for x in lote)
    return {
        "input_ids": [x["input_ids"] + [pad_id] * (maior - len(x["input_ids"])) for x in lote],
        "attention_mask": [x["attention_mask"] + [0] * (maior - len(x["input_ids"])) for x in lote],
        "labels": [x["labels"] + [IGNORAR] * (maior - len(x["input_ids"])) for x in lote],
    }


def perda_so_na_resposta(modelo, input_ids, attention_mask, labels):
    """A mesma perda do modelo causal (entropia cruzada média nos rótulos != -100), rodando a cabeça de vocabulário só nas posições que
    predizem a resposta. Devolve None se o modelo não tem a forma esperada (corpo em `.model`, cabeça em `.lm_head`) ou se o lote não
    tem rótulo: quem chama usa então a perda padrão."""
    import torch

    causal = modelo.get_base_model() if hasattr(modelo, "get_base_model") else modelo
    corpo, cabeca = getattr(causal, "model", None), getattr(causal, "lm_head", None)
    validos = labels != IGNORAR
    if corpo is None or cabeca is None or not bool(validos.any()):
        return None
    ini = max(1, int(validos.any(dim=0).nonzero()[0]))  # primeira posição com rótulo no lote: o logit que a prediz está em ini - 1
    oculto = corpo(input_ids=input_ids, attention_mask=attention_mask).last_hidden_state
    pesos = getattr(cabeca, "weight", None)  # com --embeddings bf16 a cabeça (congelada) está em bf16 e o corpo pode devolver fp32
    recorte = oculto[:, ini - 1:-1, :]
    logits = cabeca(recorte.to(pesos.dtype) if pesos is not None and recorte.dtype != pesos.dtype else recorte)
    alvo = labels[:, ini:].to(logits.device)
    return torch.nn.functional.cross_entropy(logits.float().reshape(-1, logits.size(-1)), alvo.reshape(-1), ignore_index=IGNORAR)


def tabelas_de_vocabulario_em_bf16(modelo, torch, minimo_linhas: int = 50000) -> list:
    """Põe de volta em bf16 as matrizes CONGELADAS do tamanho do vocabulário (embeddings e cabeça, que no Qwen3 são a mesma) que
    `prepare_model_for_kbit_training` converteu para fp32. É a precisão em que o modelo é servido; nada treinável é tocado."""
    nomes = []
    for nome, p in modelo.named_parameters():
        if p.dtype == torch.float32 and not p.requires_grad and p.ndim == 2 and p.shape[0] >= minimo_linhas:
            p.data = p.data.to(torch.bfloat16)
            nomes.append(nome)
    if nomes and torch.cuda.is_available():
        torch.cuda.empty_cache()
    return nomes


def sha256_arquivo(caminho) -> str:
    h = hashlib.sha256()
    with open(caminho, "rb") as f:
        for bloco in iter(lambda: f.read(1 << 20), b""):
            h.update(bloco)
    return h.hexdigest()


def ultimo_checkpoint(pasta: Path):
    """A pasta checkpoint-N de maior N dentro de `pasta` (None se não há)."""
    cands = [(int(p.name.split("-", 1)[1]), p) for p in Path(pasta).glob("checkpoint-*") if p.is_dir() and p.name.split("-", 1)[1].isdigit()]
    return max(cands)[1] if cands else None


def carregar_tokenizador(base_model: str):
    from transformers import AutoTokenizer

    tok = AutoTokenizer.from_pretrained(base_model)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    tok.padding_side = "right"
    return tok


# ---------------------------------------------------------------------------------------------------------
# Treino (GPU)
# ---------------------------------------------------------------------------------------------------------
def montar_argumentos(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--dataset", type=Path, default=DATASET_PADRAO, help="JSONL de {messages: [system, user, assistant]}")
    p.add_argument("--base_model", default=BASE_PADRAO)
    p.add_argument("--output_dir", type=Path, default=SAIDA_PADRAO, help="checkpoints em <pasta>/checkpoint-N e o LoRA final em <pasta>/final")
    p.add_argument("--medir", action="store_true", help="só mede os tokens do dataset com o tokenizador (CPU) e sai: não carrega o modelo")
    p.add_argument("--max_length", type=int, default=2816, help="tokens por exemplo (prompt + resposta); quem não cabe inteiro é pulado")
    p.add_argument("--max_resposta", type=int, default=MAX_NEW_TOKENS,
                   help="teto de tokens da resposta (o max_tokens do serviço); resposta maior é pulada. 0 desliga")
    p.add_argument("--epochs", type=float, default=3.0)
    p.add_argument("--max_steps", type=int, default=-1, help="> 0: para depois de N passos de otimização (treino-teste para medir VRAM e tempo)")
    p.add_argument("--grad_accum", type=int, default=16, help="o lote é sempre 1; este é o acúmulo de gradiente")
    p.add_argument("--lr", type=float, default=1e-4)
    p.add_argument("--lora_r", type=int, default=16)
    p.add_argument("--lora_alpha", type=int, default=32)
    p.add_argument("--warmup_steps", type=int, default=10)
    p.add_argument("--gpu_mem", type=float, default=None, help="GiB de VRAM para os PESOS do modelo (ex.: 5.5 numa placa de 8 GB); o resto fica para ativações")
    p.add_argument("--cpu_offload", default="auto", choices=["auto", "on", "off"], help="on: o que não couber em --gpu_mem vai para a RAM; off: tudo na GPU 0")
    p.add_argument("--optim", default="adamw_bnb_8bit", choices=["adamw_bnb_8bit", "paged_adamw_8bit", "adamw_torch"])
    p.add_argument("--logits", default="resposta", choices=["resposta", "todos"],
                   help="resposta: a cabeça de vocabulário só roda nas posições da resposta (mesma perda, muito menos VRAM); todos: perda padrão do modelo")
    p.add_argument("--embeddings", default="bf16", choices=["bf16", "fp32"],
                   help="bf16: a tabela de vocabulário (congelada) volta a bf16 depois de prepare_model_for_kbit_training, que a põe em fp32 "
                        "(no Qwen3-4B são ~0,75 GB a menos: com prompts de ~2.300 tokens, 8,7 s por exemplo em vez de 17,5 numa placa de 8 GB)")
    p.add_argument("--sem_gc", action="store_true", help="desliga o gradient checkpointing (mais VRAM, mais rápido)")
    p.add_argument("--save_steps", type=int, default=25)
    p.add_argument("--logging_steps", type=int, default=5)
    p.add_argument("--resume", default=None, help="pasta checkpoint-N de um treino interrompido, ou `ultimo` (o mais recente de --output_dir)")
    p.add_argument("--seed", type=int, default=2026)
    p.add_argument("--sobrescrever", action="store_true", help="permite reaproveitar uma --output_dir que já tem final/")
    return p.parse_args(argv)


def medir(a) -> int:
    tok = carregar_tokenizador(a.base_model)
    linhas = ler_jsonl(a.dataset)
    _, stats, medidas = preparar(tok, linhas, a.max_length, a.max_resposta)
    r = relatorio_tokens(medidas, max_resposta=a.max_resposta or MAX_NEW_TOKENS)
    r.update({"dataset": str(a.dataset), "tokenizador": a.base_model, "max_length": a.max_length, "max_resposta": a.max_resposta,
              "com_este_max_length": dict(stats), "por_tipo_idioma": {}})
    grupos = {}
    for d, m in zip(linhas, medidas):
        grupos.setdefault(f"{d.get('tipo', '?')} | {d.get('idioma', '?')}", []).append(m[0] + m[1])
    r["por_tipo_idioma"] = {k: {"exemplos": len(v), "p50": percentil(v, 50), "max": max(v)} for k, v in sorted(grupos.items())}
    print(json.dumps(r, ensure_ascii=False, indent=1))
    return 0


class AmostradorVRAM(threading.Thread):
    """Lê a memória usada do DISPOSITIVO a cada segundo (inclui o que não é do torch): o pico vai para o train_meta.json."""

    def __init__(self, torch):
        super().__init__(daemon=True)
        self.torch, self.pico_mib, self.parar = torch, 0, threading.Event()

    def run(self):
        while not self.parar.is_set():
            try:
                livre, total = self.torch.cuda.mem_get_info(0)
                self.pico_mib = max(self.pico_mib, (total - livre) // (1 << 20))
            except Exception:  # noqa: BLE001
                pass
            self.parar.wait(1.0)


def treinar(a) -> int:
    final = a.output_dir / "final"
    if final.exists() and not a.sobrescrever:
        raise SystemExit(f"{final} já existe: use outra --output_dir ou passe --sobrescrever")
    retomar = None
    if a.resume:
        retomar = ultimo_checkpoint(a.output_dir) if a.resume == "ultimo" else Path(a.resume)
        if retomar is None or not Path(retomar).is_dir():
            raise SystemExit(f"--resume: checkpoint não encontrado ({a.resume} em {a.output_dir})")

    # Este treino não usa `datasets`. Se o pacote estiver instalado, o Trainer o importa só por existir, e o Controle de Aplicativo do
    # Windows desta máquina bloqueia a DLL do pyarrow: marcar o módulo como ausente (sem mexer no venv) evita a importação. É o mesmo
    # contorno de ia/treino/treinar_nlu.py (`importlib.util.find_spec` devolve None para um módulo marcado como None em sys.modules).
    sys.modules.setdefault("datasets", None)
    os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

    import peft
    import torch
    import transformers
    from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
    from transformers import AutoModelForCausalLM, BitsAndBytesConfig, Trainer, TrainerCallback, TrainingArguments, set_seed

    if not torch.cuda.is_available():
        raise SystemExit("sem GPU CUDA: este treino é QLoRA em 4 bits (bitsandbytes) e não roda em CPU")
    if os.name == "nt":  # impede a suspensão do Windows durante o treino
        try:
            import ctypes

            ctypes.windll.kernel32.SetThreadExecutionState(0x80000000 | 0x00000001)
        except Exception:  # noqa: BLE001
            pass

    set_seed(a.seed)
    inicio = time.time()
    tok = carregar_tokenizador(a.base_model)
    linhas = ler_jsonl(a.dataset)
    exemplos, stats, medidas = preparar(tok, linhas, a.max_length, a.max_resposta)
    tokens = relatorio_tokens(medidas, max_resposta=a.max_resposta or MAX_NEW_TOKENS)
    print(f"Dataset: {len(linhas)} exemplos lidos, {len(exemplos)} de treino; status: {dict(stats)}")
    print(f"Tokens: prompt {tokens['prompt']}, resposta {tokens['resposta']}, total {tokens['total']}")
    pulados = len(linhas) - len(exemplos)
    if pulados:
        print(f"AVISO: {pulados} exemplos PULADOS (resposta não cabe inteira em --max_length {a.max_length}, prompt maior que o limite ou "
              f"resposta acima do teto do serviço). Nenhum exemplo é treinado com resposta truncada.")
    if not exemplos:
        raise SystemExit("nenhum exemplo cabe em --max_length: aumente o limite (rode --medir)")

    print(f"GPU: {torch.cuda.get_device_name(0)} | torch {torch.__version__} | transformers {transformers.__version__} | peft {peft.__version__}")
    bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16,
                             llm_int8_enable_fp32_cpu_offload=(a.cpu_offload == "on"))
    if a.cpu_offload == "off" and not a.gpu_mem:
        kw = {"device_map": {"": 0}}
    else:
        total = torch.cuda.get_device_properties(0).total_memory / 1e9
        max_memory = {0: f"{a.gpu_mem:.2f}GiB" if a.gpu_mem else f"{max(4.0, total * 0.88 - 0.6):.2f}GiB"}
        if a.cpu_offload == "on":
            try:
                import psutil

                max_memory["cpu"] = f"{int(psutil.virtual_memory().total / 1e9 * 0.75)}GiB"
            except Exception:  # noqa: BLE001
                max_memory["cpu"] = "16GiB"
        kw = {"device_map": "auto", "max_memory": max_memory}
        print(f"Memória: {max_memory}")
    torch.cuda.reset_peak_memory_stats()
    modelo = AutoModelForCausalLM.from_pretrained(a.base_model, quantization_config=bnb, dtype=torch.bfloat16, attn_implementation="sdpa", **kw)
    mapa = getattr(modelo, "hf_device_map", None) or {}
    na_cpu = sorted(str(k) for k, v in mapa.items() if str(v) in ("cpu", "disk"))
    print(f"Pesos carregados: {torch.cuda.memory_allocated() / 2**20:.0f} MiB de VRAM; módulos fora da GPU: {na_cpu or 'nenhum'}", flush=True)
    modelo.config.use_cache = False
    gc = not a.sem_gc
    modelo = prepare_model_for_kbit_training(modelo, use_gradient_checkpointing=gc, gradient_checkpointing_kwargs={"use_reentrant": False})
    if a.embeddings == "bf16":
        print(f"Tabelas de vocabulário de volta a bf16: {tabelas_de_vocabulario_em_bf16(modelo, torch)}", flush=True)
    modelo = get_peft_model(modelo, LoraConfig(r=a.lora_r, lora_alpha=a.lora_alpha, lora_dropout=0.05, bias="none", task_type="CAUSAL_LM",
                                               target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]))
    modelo.print_trainable_parameters()

    class Exemplos(torch.utils.data.Dataset):
        def __len__(self):
            return len(exemplos)

        def __getitem__(self, i):
            return exemplos[i]

    def colador(lote):
        return {k: torch.tensor(v, dtype=torch.long) for k, v in colar_lote(lote, tok.pad_token_id).items()}

    tempos = []

    class Medidor(TrainerCallback):
        def on_step_begin(self, args, state, control, **k):
            self.t = time.time()

        def on_step_end(self, args, state, control, **k):
            tempos.append(time.time() - self.t)
            if state.global_step in (1, 2, 5) or state.global_step % 10 == 0:
                print(f"[passo {state.global_step}/{state.max_steps}] {tempos[-1]:.1f} s; pico de VRAM (torch) "
                      f"{torch.cuda.max_memory_allocated() / 2**20:.0f} MiB alocada, {torch.cuda.max_memory_reserved() / 2**20:.0f} MiB reservada", flush=True)

    a.output_dir.mkdir(parents=True, exist_ok=True)
    targs = TrainingArguments(
        output_dir=str(a.output_dir), num_train_epochs=a.epochs, max_steps=a.max_steps, per_device_train_batch_size=1,
        gradient_accumulation_steps=a.grad_accum, learning_rate=a.lr, lr_scheduler_type="cosine", warmup_steps=a.warmup_steps, weight_decay=0.01,
        bf16=True, gradient_checkpointing=gc, gradient_checkpointing_kwargs={"use_reentrant": False}, logging_steps=a.logging_steps,
        save_strategy="steps", save_steps=a.save_steps, save_total_limit=2, report_to=[], optim=a.optim, max_grad_norm=0.3,
        # 0 workers: no Windows, o spawn de subprocesso recarrega o torch e estoura o arquivo de paginação (WinError 1455)
        dataloader_num_workers=0, remove_unused_columns=False, seed=a.seed, data_seed=a.seed,
    )
    class TreinadorResposta(Trainer):
        def compute_loss(self, model, inputs, return_outputs=False, **kw):
            # Precisão mista explícita: medido em 11/12/2026 (transformers 5.17), sem isto as ativações saem em fp32 (LoRA e normas ficam
            # em fp32 depois de prepare_model_for_kbit_training) e um prompt de ~2.300 tokens passa de 8 GB: 64 s por exemplo em vez de ~9.
            # Exemplos de tamanhos diferentes fragmentam o cache do alocador: o reservado passava de 10 GB numa placa de 8 e o driver
            # despejava na RAM (50 s por exemplo). Devolver o cache a cada exemplo custa milissegundos.
            if torch.cuda.is_available():
                torch.cuda.empty_cache()
            with torch.autocast("cuda", dtype=torch.bfloat16, enabled=torch.cuda.is_available()):
                if a.logits == "resposta" and not return_outputs and model.training:
                    perda = perda_so_na_resposta(model, inputs["input_ids"], inputs.get("attention_mask"), inputs["labels"])
                    if perda is not None:
                        return perda
                return super().compute_loss(model, inputs, return_outputs=return_outputs, **kw)

    treinador = TreinadorResposta(model=modelo, args=targs, train_dataset=Exemplos(), data_collator=colador, callbacks=[Medidor()])
    amostrador = AmostradorVRAM(torch)
    amostrador.start()
    torch.cuda.reset_peak_memory_stats()
    print(f"Iniciando treino{f' (retomando de {retomar})' if retomar else ''}...", flush=True)
    resultado = treinador.train(resume_from_checkpoint=str(retomar) if retomar else None)
    amostrador.parar.set()

    modelo.save_pretrained(str(final))
    tok.save_pretrained(str(final))
    perdas = [(h["step"], round(h["loss"], 4)) for h in treinador.state.log_history if "loss" in h]
    meta = {
        "base_model": a.base_model, "dataset": str(a.dataset), "dataset_sha256": sha256_arquivo(a.dataset),
        "exemplos_lidos": len(linhas), "amostras": len(exemplos), "pulados": {k: v for k, v in stats.items() if k != "ok"},
        "tokens": tokens, "template": "chat_template do tokenizador, enable_thinking=False; perda só na resposta do assistente",
        "hiperparametros": {"epochs": a.epochs, "max_steps": a.max_steps, "lote": 1, "grad_accum": a.grad_accum, "max_length": a.max_length,
                            "max_resposta": a.max_resposta, "lr": a.lr, "warmup_steps": a.warmup_steps, "lora_r": a.lora_r, "lora_alpha": a.lora_alpha,
                            "lora_dropout": 0.05, "optim": a.optim, "logits": a.logits, "gradient_checkpointing": gc, "gpu_mem": a.gpu_mem, "cpu_offload": a.cpu_offload,
                            "seed": a.seed},
        "passos": treinador.state.global_step, "retomado_de": str(retomar) if retomar else None,
        "train_loss": round(float(resultado.training_loss), 4), "perda_inicial": perdas[0][1] if perdas else None,
        "perda_final": perdas[-1][1] if perdas else None, "perdas": perdas,
        "tempo_s": round(time.time() - inicio, 1), "s_por_passo_mediana": round(sorted(tempos)[len(tempos) // 2], 2) if tempos else None,
        "pico_vram_mib": {"torch_alocada": round(torch.cuda.max_memory_allocated() / 2**20), "torch_reservada": round(torch.cuda.max_memory_reserved() / 2**20),
                          "dispositivo": int(amostrador.pico_mib)},
        "modulos_fora_da_gpu": na_cpu, "gpu": torch.cuda.get_device_name(0),
        "versoes": {"torch": torch.__version__, "transformers": transformers.__version__, "peft": peft.__version__},
    }
    (final / "train_meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(json.dumps({k: v for k, v in meta.items() if k not in ("perdas", "tokens")}, ensure_ascii=False, indent=1))
    print(f"LoRA salvo em {final}. Antes de publicar: python -I backend/retrain/benchmark_fidelidade.py --adapter {final}")
    return 0


def main(argv=None) -> int:
    a = montar_argumentos(argv)
    if not a.dataset.exists():
        raise SystemExit(f"dataset ausente: {a.dataset} (rode backend/retrain/gerar_dataset.py)")
    return medir(a) if a.medir else treinar(a)


if __name__ == "__main__":
    sys.exit(main())
