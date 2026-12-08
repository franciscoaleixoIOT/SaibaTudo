# -*- coding: utf-8 -*-
"""Treino QLoRA SFT + opcional ORPO/DPO para o SaibaTudo Reforma Tributária.

Suporta modelos base modernos muito superiores aos antigos 4B:
  - Qwen/Qwen3-30B-A3B-Instruct-2507  (MoE 30B/3B ativos — recomendado para ZeroGPU H200/A100)
  - Qwen/Qwen3-14B                    (denso 14B — excelente raciocínio jurídico/multilíngue)
  - Qwen/Qwen3-8B                     (denso 8B — leve para L4/A10G)
  - google/gemma-3-12b-it             (denso 12B — ótimo em português e explicações didáticas)

Uso (Modal / RunPod / Colab Pro / GPU local):
  python treinar_lora.py --base-model Qwen/Qwen3-30B-A3B-Instruct-2507 --data-dir ./out --output-dir ./lora_out
  python treinar_lora.py --base-model Qwen/Qwen3-14B --data-dir ./out --output-dir ./lora_out --rodar-dpo
"""
import argparse
import json
from pathlib import Path


def carregar_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-model", default="Qwen/Qwen3-30B-A3B-Instruct-2507")
    ap.add_argument("--data-dir", type=Path, default=Path(__file__).resolve().parent / "out")
    ap.add_argument("--output-dir", type=Path, default=Path(__file__).resolve().parent / "lora_out")
    ap.add_argument("--epochs", type=int, default=3)
    ap.add_argument("--lr", type=float, default=1.5e-4)
    ap.add_argument("--lora-r", type=int, default=32)
    ap.add_argument("--batch-size", type=int, default=2)
    ap.add_argument("--grad-accum", type=int, default=8)
    ap.add_argument("--max-seq-len", type=int, default=2048)
    ap.add_argument("--rodar-dpo", action="store_true", help="Roda estágio 2 (DPO) se dpo_pairs.jsonl existir")
    args = ap.parse_args()

    import torch
    from datasets import Dataset
    from peft import LoraConfig
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
    from trl import DPOConfig, DPOTrainer, SFTConfig, SFTTrainer

    train_rows = carregar_jsonl(args.data_dir / "train.jsonl")
    eval_rows = carregar_jsonl(args.data_dir / "eval.jsonl")
    print(f"Carregado SFT: train={len(train_rows)}, eval={len(eval_rows)} | base={args.base_model}")

    bnb = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_use_double_quant=True,
        bnb_4bit_compute_dtype=torch.bfloat16,
    )
    tok = AutoTokenizer.from_pretrained(args.base_model)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token

    model = AutoModelForCausalLM.from_pretrained(
        args.base_model,
        quantization_config=bnb,
        device_map="auto",
        torch_dtype=torch.bfloat16,
    )
    peft_cfg = LoraConfig(
        r=args.lora_r,
        lora_alpha=args.lora_r * 2,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"],
    )

    sft_dir = args.output_dir / "sft"
    sft_cfg = SFTConfig(
        output_dir=str(sft_dir),
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        gradient_accumulation_steps=args.grad_accum,
        learning_rate=args.lr,
        bf16=True,
        logging_steps=10,
        eval_strategy="epoch",
        save_strategy="epoch",
        max_length=args.max_seq_len,
        report_to="none",
    )
    trainer = SFTTrainer(
        model=model,
        args=sft_cfg,
        train_dataset=Dataset.from_list(train_rows),
        eval_dataset=Dataset.from_list(eval_rows),
        processing_class=tok,
        peft_config=peft_cfg,
    )
    trainer.train()
    trainer.save_model(str(sft_dir / "final"))
    tok.save_pretrained(str(sft_dir / "final"))
    print(f"SFT concluído -> {sft_dir / 'final'}")

    dpo_file = args.data_dir / "dpo_pairs.jsonl"
    if args.rodar_dpo and dpo_file.exists():
        dpo_rows = carregar_jsonl(dpo_file)
        print(f"Iniciando Estágio 2 (DPO) com {len(dpo_rows)} pares chosen/rejected...")
        dpo_dir = args.output_dir / "dpo"
        dpo_cfg = DPOConfig(
            output_dir=str(dpo_dir),
            num_train_epochs=1,
            per_device_train_batch_size=1,
            gradient_accumulation_steps=8,
            learning_rate=3e-5,
            beta=0.1,
            bf16=True,
            logging_steps=5,
            report_to="none",
        )
        dpo_trainer = DPOTrainer(
            model=trainer.model,
            args=dpo_cfg,
            train_dataset=Dataset.from_list(dpo_rows),
            processing_class=tok,
        )
        dpo_trainer.train()
        dpo_trainer.save_model(str(dpo_dir / "final"))
        tok.save_pretrained(str(dpo_dir / "final"))
        print(f"DPO concluído -> {dpo_dir / 'final'}")


if __name__ == "__main__":
    main()
