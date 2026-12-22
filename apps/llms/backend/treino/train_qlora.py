# -*- coding: utf-8 -*-
"""
Treino QLoRA 4-bit (NF4, bf16, gradient checkpointing, adamw_bnb_8bit) do explicador especializado do SaibaTudo LLMs.
Base: Qwen/Qwen3-4B-Instruct-2507 (Apache 2.0), com perda mascarada (-100) apenas na resposta do assistente e
enable_thinking=False (exatamente como backend/hf_space_llms/ask_core.py).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import time
from pathlib import Path

import torch
from peft import LoraConfig, PeftModel, get_peft_model, prepare_model_for_kbit_training
from torch.utils.data import Dataset
from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
    BitsAndBytesConfig,
    Trainer,
    TrainingArguments,
)

RAIZ = Path(__file__).resolve().parent
DEFAULT_BASE = "Qwen/Qwen3-4B-Instruct-2507"
DEFAULT_DATA = RAIZ / "data" / "train.jsonl"
DEFAULT_OUT = RAIZ / "output" / "llms-lora-v1"


class ChatMaskedDataset(Dataset):
    def __init__(self, path: Path, tokenizer, max_length: int = 1792):
        self.samples: list[dict[str, list[int]]] = []
        skipped = 0
        total = 0
        for linha in path.read_text(encoding="utf-8").splitlines():
            if not linha.strip():
                continue
            total += 1
            row = json.loads(linha)
            msgs = row["messages"]
            prompt_txt = tokenizer.apply_chat_template(
                msgs[:2], tokenize=False, add_generation_prompt=True, enable_thinking=False
            )
            full_txt = tokenizer.apply_chat_template(
                msgs, tokenize=False, add_generation_prompt=False, enable_thinking=False
            )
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
        taxa_skip = (skipped / total * 100.0) if total else 0.0
        print(f"Dataset carregado: {len(self.samples)} exemplos validos ({skipped}/{total} = {taxa_skip:.1f}% pulados por truncamento).", flush=True)
        if taxa_skip > 5.0:
            print(f"AVISO: mais de 5% dos exemplos foram truncados com max_length={max_length}; aumente --max_length.", flush=True)

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, idx: int) -> dict[str, list[int]]:
        return self.samples[idx]


def collator(pad_id: int, so_resposta: bool = True):
    """so_resposta: calcula a saída do modelo só onde há resposta a aprender. O enunciado não entra na perda, e a saída tem 151 mil colunas:
    calculá-la para as 2 000 posições estourava os 8 GB da placa e deixava o treino várias vezes mais lento, com a mesma perda no fim."""

    def _fn(batch: list[dict[str, list[int]]]) -> dict[str, torch.Tensor | int]:
        max_len = max(len(x["input_ids"]) for x in batch)
        input_ids, attn, labels = [], [], []
        for x in batch:
            pad = max_len - len(x["input_ids"])
            input_ids.append(x["input_ids"] + [pad_id] * pad)
            attn.append(x["attention_mask"] + [0] * pad)
            labels.append(x["labels"] + [-100] * pad)
        saida = {
            "input_ids": torch.tensor(input_ids, dtype=torch.long),
            "attention_mask": torch.tensor(attn, dtype=torch.long),
            "labels": torch.tensor(labels, dtype=torch.long),
        }
        if so_resposta:
            inicio = min(next(i for i, v in enumerate(l) if v != -100) for l in labels)
            fim = max_len - inicio + 1  # +1: a posição que prevê o primeiro token da resposta
            saida["labels"] = saida["labels"][:, -fim:]
            saida["logits_to_keep"] = fim
        return saida

    return _fn


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base_model", default=DEFAULT_BASE)
    ap.add_argument("--dataset", type=Path, default=DEFAULT_DATA)
    ap.add_argument("--output_dir", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--epochs", type=float, default=3.0)
    ap.add_argument("--max_length", type=int, default=1792)
    ap.add_argument("--grad_accum", type=int, default=8)
    ap.add_argument("--lr", type=float, default=1.5e-4)
    ap.add_argument("--seed", type=int, default=2026)
    ap.add_argument("--adapter_inicial", type=Path, help="continua de um adaptador ja treinado (com data/continuacao.jsonl) em vez de comecar do zero")
    ap.add_argument("--sobrescrever", action="store_true", help="permite gravar por cima de um adaptador que ja existe")
    args = ap.parse_args()

    # A saida padrao e a pasta do modelo em producao: sem esta trava, um treino novo apagaria o v1.
    if (args.output_dir / "adapter_model.safetensors").exists() and not args.sobrescrever:
        raise SystemExit(f"{args.output_dir} ja tem um adaptador. Use outro --output_dir (ou --sobrescrever).")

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

    ds = ChatMaskedDataset(args.dataset, tok, max_length=args.max_length)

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

    if args.adapter_inicial and args.adapter_inicial.resolve() == args.output_dir.resolve():
        raise SystemExit("--adapter_inicial e --output_dir sao a mesma pasta.")
    lora_cfg = LoraConfig(
        r=16,
        lora_alpha=32,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    )
    if args.adapter_inicial:
        model = PeftModel.from_pretrained(model, str(args.adapter_inicial), is_trainable=True)
    else:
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
        warmup_steps=5,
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
        "app": "SaibaTudo LLMs",
        "base_model": args.base_model,
        "dataset": str(args.dataset),
        "dataset_sha256": hashlib.sha256(args.dataset.read_bytes()).hexdigest()[:16],
        "adapter_inicial": str(args.adapter_inicial) if args.adapter_inicial else None,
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
