# -*- coding: utf-8 -*-
"""
Avalia o adaptador LoRA do SaibaTudo LLMs sobre backend/treino/data/eval.jsonl e passa 100% das respostas
pelo verificador real de produção (api/_lib/fidelidade.js via Node) nos 6 idiomas.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import time
from pathlib import Path

import torch
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

RAIZ = Path(__file__).resolve().parent
APP_DIR = RAIZ.parents[1]
DEFAULT_BASE = "Qwen/Qwen3-4B-Instruct-2507"
DEFAULT_ADAPTER = RAIZ / "output" / "llms-lora-v1"
DEFAULT_EVAL = RAIZ / "data" / "eval.jsonl"
DEFAULT_NODE = r"C:\Users\franc\AndroidStudioProjects\SaibaTudo\.saibatudo-local\bin\node\node.exe"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base_model", default=DEFAULT_BASE)
    ap.add_argument("--adapter_dir", type=Path, default=DEFAULT_ADAPTER)
    ap.add_argument("--eval_file", type=Path, default=DEFAULT_EVAL)
    ap.add_argument("--limit", type=int, default=60)
    ap.add_argument("--node", default=DEFAULT_NODE)
    args = ap.parse_args()

    tok = AutoTokenizer.from_pretrained(str(args.adapter_dir))
    bnb_cfg = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_use_double_quant=True,
        bnb_4bit_compute_dtype=torch.bfloat16,
    )
    base = AutoModelForCausalLM.from_pretrained(
        args.base_model, quantization_config=bnb_cfg, device_map={"": 0}, dtype=torch.bfloat16
    )
    model = PeftModel.from_pretrained(base, str(args.adapter_dir))
    model.eval()

    rows = [json.loads(l) for l in args.eval_file.read_text(encoding="utf-8").splitlines() if l.strip()]
    rows = rows[: args.limit]

    gerados = []
    t0 = time.time()
    for i, r in enumerate(rows, 1):
        prompt = tok.apply_chat_template(
            r["messages"][:2], tokenize=False, add_generation_prompt=True, enable_thinking=False
        )
        ids = tok(prompt, return_tensors="pt").to("cuda")
        with torch.inference_mode():
            out = model.generate(
                **ids,
                max_new_tokens=300,
                do_sample=False,
                pad_token_id=tok.eos_token_id,
                repetition_penalty=1.05,
            )
        txt = tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
        gerados.append({
            "lang": r["lang"],
            "categoria": r["categoria"],
            "q": r["q"],
            "context": r["context"],
            "trechos": r["trechos"],
            "gerado": txt,
        })
        print(f"  [{i}/{len(rows)}] {r['lang']} {r['categoria']} -> {len(txt)} chars", flush=True)

    js_code = """
import { verificarFidelidade } from './api/_lib/fidelidade.js';
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const itens = JSON.parse(Buffer.concat(chunks).toString('utf8'));
let ok = 0;
const falhas = [];
const porIdioma = {};
for (const it of itens) {
  const v = verificarFidelidade(it.gerado, { q: it.q, lang: it.lang, context: it.context, trechos: it.trechos });
  porIdioma[it.lang] = porIdioma[it.lang] || { ok: 0, total: 0 };
  porIdioma[it.lang].total++;
  if (v.ok) { ok++; porIdioma[it.lang].ok++; }
  else falhas.push({ lang: it.lang, categoria: it.categoria, motivo: v.motivo, trecho: it.gerado.slice(0, 180) });
}
console.log(JSON.stringify({ total: itens.length, aprovados: ok, taxa: +(ok / itens.length * 100).toFixed(2), porIdioma, falhas }, null, 2));
"""
    proc = subprocess.run(
        [args.node, "--input-type=module", "-e", js_code],
        input=json.dumps(gerados, ensure_ascii=False).encode("utf-8"),
        cwd=str(APP_DIR),
        capture_output=True,
        check=True,
    )
    res = json.loads(proc.stdout.decode("utf-8"))
    res["elapsed_s"] = round(time.time() - t0, 1)
    print(json.dumps(res, indent=2, ensure_ascii=False))
    if res["taxa"] < 95.0:
        raise SystemExit(f"Gate abaixo de 95%: {res['taxa']}%")


if __name__ == "__main__":
    main()
