# -*- coding: utf-8 -*-
"""
Avalia um ou mais adaptadores LoRA do SaibaTudo LLMs sobre um arquivo de perguntas e passa 100% das respostas pelo verificador real
de produção (api/_lib/fidelidade.js via Node) nos 6 idiomas. Todos os modelos respondem às mesmas perguntas, com a base carregada uma vez só.

  python backend/treino/avaliar_gate.py --adapter_dir output/llms-lora-v1 output/llms-lora-v2 --com_base --eval_file data/holdout.jsonl

As respostas ficam em output/gate/<arquivo>/<modelo>.json: a taxa não diz se o texto é bom, e alguém precisa ler uma amostra.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
APP_DIR = RAIZ.parents[1]
DEFAULT_BASE = "Qwen/Qwen3-4B-Instruct-2507"
DEFAULT_ADAPTER = RAIZ / "output" / "llms-lora-v1"
DEFAULT_EVAL = RAIZ / "data" / "eval.jsonl"
DEFAULT_NODE = shutil.which("node") or "node"
MINIMO = 95.0

JS_CODE = """
import { verificarFidelidade } from './api/_lib/fidelidade.js';
const chunks = [];
for await (const c of process.stdin) chunks.push(c);
const itens = JSON.parse(Buffer.concat(chunks).toString('utf8'));
let ok = 0;
const falhas = [], porIdioma = {}, porCategoria = {}, porMotivo = {};
const conta = (m, k, passou) => { m[k] ??= { ok: 0, total: 0 }; m[k].total++; if (passou) m[k].ok++; };
for (const it of itens) {
  const v = verificarFidelidade(it.gerado, { q: it.q, lang: it.lang, context: it.context, trechos: it.trechos });
  conta(porIdioma, it.lang, v.ok);
  conta(porCategoria, it.categoria, v.ok);
  if (v.ok) ok++;
  else { porMotivo[v.motivo] = (porMotivo[v.motivo] ?? 0) + 1; falhas.push({ id: it.id, lang: it.lang, categoria: it.categoria, motivo: v.motivo, trecho: it.gerado.slice(0, 180) }); }
}
console.log(JSON.stringify({ total: itens.length, aprovados: ok, taxa: +(ok / itens.length * 100).toFixed(2), porMotivo, porIdioma, porCategoria, falhas }));
"""


def verificar(gerados: list[dict], node: str) -> dict:
    proc = subprocess.run(
        [node, "--input-type=module", "-e", JS_CODE],
        input=json.dumps(gerados, ensure_ascii=False).encode("utf-8"),
        cwd=str(APP_DIR), capture_output=True, check=True,
    )
    return json.loads(proc.stdout.decode("utf-8"))


def lotes_por_tamanho(tamanhos: list[int], lote: int) -> list[list[int]]:
    """Índices agrupados por tamanho parecido: menos preenchimento, e as respostas longas não seguram as curtas."""
    ordem = sorted(range(len(tamanhos)), key=lambda i: tamanhos[i])
    return [ordem[i:i + lote] for i in range(0, len(ordem), lote)]


def gerar(model, tok, prompts: list[str], lote: int, max_new_tokens: int) -> list[str]:
    import torch

    saida = [""] * len(prompts)
    grupos = lotes_por_tamanho([len(p) for p in prompts], lote)
    for n, idx in enumerate(grupos, 1):
        ids = tok([prompts[i] for i in idx], return_tensors="pt", padding=True, add_special_tokens=False).to("cuda")
        with torch.inference_mode():
            out = model.generate(**ids, max_new_tokens=max_new_tokens, do_sample=False, pad_token_id=tok.pad_token_id, repetition_penalty=1.05)
        for i, seq in zip(idx, out):
            saida[i] = tok.decode(seq[ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
        print(f"  lote {n}/{len(grupos)}", flush=True)
    return saida


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base_model", default=DEFAULT_BASE)
    ap.add_argument("--adapter_dir", type=Path, nargs="+", default=[DEFAULT_ADAPTER])
    ap.add_argument("--com_base", action="store_true", help="mede também a base sem adaptador, para saber o que o treino mudou")
    ap.add_argument("--eval_file", type=Path, default=DEFAULT_EVAL)
    ap.add_argument("--limit", type=int, default=0, help="0 = todas as perguntas")
    ap.add_argument("--lote", type=int, default=6)
    ap.add_argument("--max_new_tokens", type=int, default=480)  # o mesmo teto da produção (ask_core.MAX_NEW_TOKENS)
    ap.add_argument("--saida", type=Path, default=RAIZ / "output" / "gate")
    ap.add_argument("--node", default=DEFAULT_NODE)
    args = ap.parse_args()
    nomes = [p.name for p in args.adapter_dir]
    if len(set(nomes)) != len(nomes):
        raise SystemExit("Dois adaptadores com o mesmo nome de pasta.")

    if os.name == "nt":  # sem isto o Windows suspende no meio da avaliação
        try:
            import ctypes
            ctypes.windll.kernel32.SetThreadExecutionState(0x80000000 | 0x00000001)
        except Exception:
            pass

    import torch
    from peft import PeftModel
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

    tok = AutoTokenizer.from_pretrained(str(args.adapter_dir[0]), padding_side="left")
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    bnb_cfg = BitsAndBytesConfig(
        load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16
    )
    base = AutoModelForCausalLM.from_pretrained(args.base_model, quantization_config=bnb_cfg, device_map={"": 0}, dtype=torch.bfloat16)
    model = PeftModel.from_pretrained(base, str(args.adapter_dir[0]), adapter_name=nomes[0])
    for nome, pasta in zip(nomes[1:], args.adapter_dir[1:]):
        model.load_adapter(str(pasta), adapter_name=nome)
    model.eval()

    rows = [json.loads(l) for l in args.eval_file.read_text(encoding="utf-8").splitlines() if l.strip()]
    rows = rows[: args.limit] if args.limit else rows
    prompts = [tok.apply_chat_template(r["messages"][:2], tokenize=False, add_generation_prompt=True, enable_thinking=False) for r in rows]
    destino = args.saida / args.eval_file.stem
    destino.mkdir(parents=True, exist_ok=True)

    taxas = {}
    for nome in (["base"] if args.com_base else []) + nomes:
        t0 = time.time()
        print(f"== {nome}", flush=True)
        if nome == "base":
            with model.disable_adapter():
                textos = gerar(model, tok, prompts, args.lote, args.max_new_tokens)
        else:
            model.set_adapter(nome)
            textos = gerar(model, tok, prompts, args.lote, args.max_new_tokens)
        gerados = [{k: r.get(k) for k in ("id", "lang", "categoria", "q", "context", "trechos")} | {"esperado": r["messages"][2]["content"], "gerado": t}
                   for r, t in zip(rows, textos)]
        res = verificar(gerados, args.node) | {"modelo": nome, "arquivo": args.eval_file.name, "elapsed_s": round(time.time() - t0, 1)}
        (destino / f"{nome}.json").write_text(json.dumps({"resultado": res, "respostas": gerados}, ensure_ascii=False, indent=1), encoding="utf-8")
        taxas[nome] = res["taxa"]
        print(json.dumps({k: v for k, v in res.items() if k != "falhas"}, ensure_ascii=False), flush=True)

    print("TAXAS " + json.dumps(taxas), flush=True)
    if taxas[nomes[-1]] < MINIMO:  # o último da lista é o candidato
        raise SystemExit(f"Gate abaixo de {MINIMO}%: {nomes[-1]} = {taxas[nomes[-1]]}%")


if __name__ == "__main__":
    main()
