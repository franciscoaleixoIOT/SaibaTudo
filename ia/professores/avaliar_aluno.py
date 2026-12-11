# -*- coding: utf-8 -*-
"""
Mede um ALUNO local (base + adaptador LoRA, 4 bits, na GPU desta máquina) nos mesmos casos e com o mesmo verificador de produção usados
para os professores. Serve para (a) a linha de base do modelo atual no relatório e (b) o gate da bancada depois de um treino (etapa 2):
o adaptador novo tem de aprovar pelo menos tanto quanto o atual nos casos reservados. É só inferência: não treina nem publica nada.

  python -I ia/professores/avaliar_aluno.py --app achavaga --casos ia/professores/out/casos/achavaga.piloto.jsonl \
      --adapter ../SaibaTudoAchaVagaIA/model/output/achavagaai-lora-v2 --nome aluno-achavaga-v2 --rotulo piloto

Saída: out/<rotulo>/<app>.aluno.<nome>.jsonl (mesmo formato de <app>.respostas.jsonl) e o resumo no terminal.
Decodificação gulosa e repetition_penalty 1.05, como nos gates dos apps; max_new_tokens = o teto do serviço gravado no caso.
"""
import argparse
import json
import sys
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comum import OUT, gravar_jsonl, ler_jsonl  # noqa: E402
from verificar import vereditos  # noqa: E402

BASE_PADRAO = "Qwen/Qwen3-4B-Instruct-2507"


def carregar(base: str, adapter: str | None):
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

    tok = AutoTokenizer.from_pretrained(adapter or base)
    cfg = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16)
    modelo = AutoModelForCausalLM.from_pretrained(base, quantization_config=cfg, device_map={"": 0}, dtype=torch.bfloat16)
    if adapter:
        from peft import PeftModel
        modelo = PeftModel.from_pretrained(modelo, adapter)
    modelo.eval()
    return tok, modelo


def gerar(tok, modelo, system: str, user: str, max_new_tokens: int) -> str:
    import torch

    msgs = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    try:
        prompt = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True, enable_thinking=False)
    except TypeError:
        prompt = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
    ids = tok(prompt, return_tensors="pt").to("cuda")
    with torch.inference_mode():
        out = modelo.generate(**ids, max_new_tokens=max_new_tokens, do_sample=False, pad_token_id=tok.eos_token_id, repetition_penalty=1.05)
    return tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--app", required=True, choices=("reforma", "quimica", "achavaga"))
    ap.add_argument("--casos", required=True)
    ap.add_argument("--base", default=BASE_PADRAO)
    ap.add_argument("--adapter", default=None, help="pasta do adaptador LoRA; sem ele mede a base pura")
    ap.add_argument("--nome", required=True, help="rótulo do aluno no relatório (ex.: aluno-achavaga-v2)")
    ap.add_argument("--rotulo", default="piloto")
    ap.add_argument("--limite", type=int, default=0)
    ap.add_argument("--minimo", type=float, default=None, help="taxa mínima de aprovação (%%); abaixo disso sai com 1 (gate)")
    a = ap.parse_args(argv)

    casos = [c for c in ler_jsonl(a.casos) if not c.get("protegido")]
    if a.limite:
        casos = casos[: a.limite]
    tok, modelo = carregar(a.base, a.adapter)
    linhas, t0 = [], time.time()
    for i, c in enumerate(casos, 1):
        t1 = time.time()
        txt = gerar(tok, modelo, c["system"], c["user"], int((c.get("limites") or {}).get("max_tokens") or 400))
        linhas.append({"caso_id": c["id"], "app": a.app, "tipo": c["tipo"], "idioma": c["idioma"], "professor": a.nome, "modelo": f"{a.base} + {a.adapter}",
                       "ok_chamada": bool(txt), "tempo_s": round(time.time() - t1, 2), "tentativas": 1, "do_cache": False, "resposta": txt, "chars": len(txt)})
        print(f"  [{i}/{len(casos)}] {c['tipo']} {c['idioma']} -> {len(txt)} caracteres em {linhas[-1]['tempo_s']} s", flush=True)
    por_id = {c["id"]: c for c in casos}
    boas = [l for l in linhas if l["ok_chamada"]]
    ver = {v["chave"]: v for v in vereditos(a.app, [{"chave": l["caso_id"], "caso": por_id[l["caso_id"]], "resposta": l["resposta"]} for l in boas])}
    for l in linhas:
        l["veredito"] = {k: v for k, v in ver[l["caso_id"]].items() if k != "chave"} if l["ok_chamada"] else {"ok": False, "motivo": "vazia", "detalhe": None}
    gravar_jsonl(OUT / a.rotulo / f"{a.app}.aluno.{a.nome}.jsonl", linhas)
    aprov = sum(1 for l in linhas if l["veredito"]["ok"])
    taxa = round(100.0 * aprov / len(linhas), 1) if linhas else 0.0
    print(json.dumps({"aluno": a.nome, "casos": len(linhas), "aprovadas": aprov, "taxa": taxa, "segundos": round(time.time() - t0, 1),
                      "motivos": dict(Counter(l["veredito"]["motivo"] for l in linhas if not l["veredito"]["ok"]))}, ensure_ascii=False, indent=1))
    return 1 if (a.minimo is not None and taxa < a.minimo) else 0


if __name__ == "__main__":
    sys.exit(main())
