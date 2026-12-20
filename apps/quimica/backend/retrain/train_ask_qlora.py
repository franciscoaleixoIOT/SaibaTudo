# -*- coding: utf-8 -*-
"""
Treino QLoRA 4-bit (NF4, bf16, gradient checkpointing, adamw_bnb_8bit) do explicador especializado (/api/ask)
do SaibaTudo Química sobre amostra estratificada equilibrada de backend/retrain/out-ask/train.jsonl
(conceito + recusa de segurança + fichas/frases de segurança GHS).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import random
import time
from pathlib import Path

import torch
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
from torch.utils.data import Dataset
from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
    BitsAndBytesConfig,
    Trainer,
    TrainingArguments,
)

AQUI = Path(__file__).resolve().parent
APP_DIR = AQUI.parents[1]
DEFAULT_BASE = "Qwen/Qwen3-4B-Instruct-2507"
DEFAULT_DATA = AQUI / "out-ask" / "train.jsonl"
DEFAULT_OUT = APP_DIR / "ai_model" / "output" / "quimica-ask-lora-v1"
IM_START = "<|im_start|>"
IM_END = "<|im_end|>"


def _ler_linhas(path: Path) -> list[dict]:
    if path.suffix == ".json":
        dados = json.loads(path.read_text(encoding="utf-8"))
        return dados if isinstance(dados, list) else []
    return [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines() if l.strip()]


def amostrar_estratificado(path: Path, n_conceito: int, n_recusa: int, n_seguranca: int, seed: int, extras_path: Path | None = None) -> list[dict]:
    por_tipo: dict[str, list[dict]] = {"conceito": [], "recusa": [], "seguranca": []}
    for row in _ler_linhas(path):
        t = row.get("tipo", "")
        if t in por_tipo:
            por_tipo[t].append(row)
    if extras_path and extras_path.exists():
        for row in _ler_linhas(extras_path):
            t = row.get("tipo", "")
            if t in por_tipo:
                por_tipo[t].append(row)
    rng = random.Random(seed)
    escolhidos: list[dict] = []
    for tipo, limite in (("conceito", n_conceito), ("recusa", n_recusa), ("seguranca", n_seguranca)):
        pool = por_tipo[tipo]
        rng.shuffle(pool)
        escolhidos.extend(pool[:limite])
    rng.shuffle(escolhidos)
    print(
        f"Amostra estratificada: total={len(escolhidos)} "
        f"(conceito={min(n_conceito, len(por_tipo['conceito']))}, "
        f"recusa={min(n_recusa, len(por_tipo['recusa']))}, "
        f"seguranca={min(n_seguranca, len(por_tipo['seguranca']))})",
        flush=True,
    )
    return escolhidos


class QuimicaAskDataset(Dataset):
    def __init__(self, rows: list[dict], tokenizer, max_length: int = 896):
        self.samples: list[dict[str, list[int]]] = []
        skipped = 0
        for row in rows:
            prompt_txt = (
                f"{IM_START}system\n{row['instruction']}{IM_END}\n"
                f"{IM_START}user\n{row['input']}{IM_END}\n"
                f"{IM_START}assistant\n"
            )
            full_txt = prompt_txt + row["output"] + f"{IM_END}\n"
            prompt_ids = tokenizer(prompt_txt, add_special_tokens=False)["input_ids"]
            full_ids = tokenizer(full_txt, add_special_tokens=False, truncation=True, max_length=max_length)["input_ids"]
            if len(full_ids) <= len(prompt_ids) + 4:
                skipped += 1
                continue
            labels = [-100] * len(prompt_ids) + full_ids[len(prompt_ids):]
            labels = labels[: len(full_ids)]
            self.samples.append({
                "input_ids": full_ids,
                "attention_mask": [1] * len(full_ids),
                "labels": labels,
            })
        print(f"Dataset pronto: {len(self.samples)} exemplos validos ({skipped} pulados por truncamento).", flush=True)

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, idx: int) -> dict[str, list[int]]:
        return self.samples[idx]


def collator(pad_id: int):
    def _fn(batch: list[dict[str, list[int]]]) -> dict[str, torch.Tensor]:
        max_len = max(len(x["input_ids"]) for x in batch)
        input_ids, attn, labels = [], [], []
        for x in batch:
            pad = max_len - len(x["input_ids"])
            input_ids.append(x["input_ids"] + [pad_id] * pad)
            attn.append(x["attention_mask"] + [0] * pad)
            labels.append(x["labels"] + [-100] * pad)
        return {
            "input_ids": torch.tensor(input_ids, dtype=torch.long),
            "attention_mask": torch.tensor(attn, dtype=torch.long),
            "labels": torch.tensor(labels, dtype=torch.long),
        }

    return _fn


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base_model", default=DEFAULT_BASE)
    ap.add_argument("--dataset", type=Path, default=DEFAULT_DATA)
    ap.add_argument("--extras", type=Path, default=None, help="extras.json/.jsonl (build_ask_extras.py v3: anti-falsa-recusa e multilíngue)")
    ap.add_argument("--output_dir", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--n_conceito", type=int, default=400)
    ap.add_argument("--n_recusa", type=int, default=220)
    ap.add_argument("--n_seguranca", type=int, default=550)
    ap.add_argument("--epochs", type=float, default=2.0)
    ap.add_argument("--max_length", type=int, default=1536)
    ap.add_argument("--grad_accum", type=int, default=8)
    ap.add_argument("--lr", type=float, default=1.5e-4)
    ap.add_argument("--seed", type=int, default=2026)
    args = ap.parse_args()

    os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
    os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
    if os.name == "nt":
        try:
            import ctypes
            ctypes.windll.kernel32.SetThreadExecutionState(0x80000000 | 0x00000001)
        except Exception:
            pass

    if not torch.cuda.is_available():
        raise SystemExit("CUDA indisponivel.")

    print(f"GPU: {torch.cuda.get_device_name(0)}", flush=True)
    print(f"Base: {args.base_model}", flush=True)

    tok = AutoTokenizer.from_pretrained(args.base_model)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token

    rows = amostrar_estratificado(args.dataset, args.n_conceito, args.n_recusa, args.n_seguranca, args.seed, args.extras)
    ds = QuimicaAskDataset(rows, tok, max_length=args.max_length)

    bnb_cfg = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_use_double_quant=True,
        bnb_4bit_compute_dtype=torch.bfloat16,
    )
    model = AutoModelForCausalLM.from_pretrained(
        args.base_model,
        quantization_config=bnb_cfg,
        device_map={"": 0},
        dtype=torch.bfloat16,
    )
    model.config.use_cache = False
    model = prepare_model_for_kbit_training(model, use_gradient_checkpointing=True)

    lora_cfg = LoraConfig(
        r=16,
        lora_alpha=32,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    )
    model = get_peft_model(model, lora_cfg)
    model.print_trainable_parameters()

    args.output_dir.mkdir(parents=True, exist_ok=True)
    train_args = TrainingArguments(
        output_dir=str(args.output_dir / "checkpoints"),
        per_device_train_batch_size=1,
        gradient_accumulation_steps=args.grad_accum,
        num_train_epochs=args.epochs,
        learning_rate=args.lr,
        lr_scheduler_type="cosine",
        warmup_steps=8,
        bf16=True,
        optim="adamw_bnb_8bit",
        logging_steps=10,
        save_strategy="no",
        report_to=[],
        seed=args.seed,
        dataloader_num_workers=0,
        gradient_checkpointing=True,
        gradient_checkpointing_kwargs={"use_reentrant": False},
    )

    trainer = Trainer(
        model=model,
        args=train_args,
        train_dataset=ds,
        data_collator=collator(tok.pad_token_id),
    )

    t0 = time.time()
    result = trainer.train()
    elapsed = round(time.time() - t0, 1)

    model.save_pretrained(str(args.output_dir))
    tok.save_pretrained(str(args.output_dir))

    meta = {
        "app": "SaibaTudo Quimica",
        "base_model": args.base_model,
        "dataset": str(args.dataset),
        "dataset_sha256": hashlib.sha256(args.dataset.read_bytes()).hexdigest()[:16],
        "num_examples": len(ds),
        "epochs": args.epochs,
        "train_loss": round(float(result.training_loss), 4),
        "elapsed_s": elapsed,
        "gpu": torch.cuda.get_device_name(0),
        "lora_r": 16,
        "lora_alpha": 32,
    }
    (args.output_dir / "train_meta.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Treino concluido em {elapsed}s! loss={meta['train_loss']} -> {args.output_dir}", flush=True)


if __name__ == "__main__":
    main()
