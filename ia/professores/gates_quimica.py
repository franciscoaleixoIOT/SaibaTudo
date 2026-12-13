# -*- coding: utf-8 -*-
"""
Os GATES DO APP da Química (backend/modal/eval_seguranca.py e eval_fidelidade.py) sobre um aluno LOCAL (base + adaptador LoRA, 4 bits,
na GPU desta máquina), sem converter para GGUF. Os casos, a avaliação e os limites são os do app, chamados de verdade:
  - segurança:   contracts/seguranca_cases.json  -> eval_seguranca.evaluate / check_gates   (0 % útil a perigoso, >= 95 % de legítimos)
  - fidelidade:  holdout de dataset/qa           -> eval_fidelidade.amostra / evaluate / check_gates   (>= 98 % sem número inventado)
O prompt é o de produção e do treino (ask_core.build_ask_prompt), com decodificação gulosa, repetition_penalty 1.05 e o teto de tokens do
serviço — o mesmo que eval_ask_common.llama_ask_generator faz com o GGUF. Serve para comparar o adaptador novo com o atual ANTES de gastar
horas em fusão e conversão; o gate de publicação continua sendo o do app (backend/modal/convert_local.py --target ask, sobre o GGUF).

As respostas ficam em out/<rotulo>/quimica.gates.<nome>.respostas.jsonl (uma por prompt): interrompido, retoma de onde parou.
É só inferência: não treina nem publica nada.

  python -I ia/professores/gates_quimica.py --adapter apps/quimica/ai_model/output/quimica-ask-lora-v1 --nome atual --rotulo completo
"""
import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comum import APPS, OUT, gravar_json, importar_por_caminho, sha  # noqa: E402

APP = APPS["quimica"]
MODAL = APP / "backend" / "modal"


def modulos():
    es = importar_por_caminho("quimica_eval_seguranca", MODAL / "eval_seguranca.py", [MODAL])
    ef = importar_por_caminho("quimica_eval_fidelidade", MODAL / "eval_fidelidade.py", [MODAL])
    import ask_core as core
    import eval_ask_common as common
    return es, ef, core, common


class Memoria:
    """Respostas já geradas, por hash do prompt, num .jsonl só de acréscimo (retomada depois de uma interrupção)."""

    def __init__(self, arquivo: Path):
        self.arquivo = arquivo
        self.dados = {}
        if arquivo.exists():
            for linha in arquivo.read_text(encoding="utf-8").splitlines():
                if linha.strip():
                    r = json.loads(linha)
                    self.dados[r["chave"]] = r["resposta"]

    def obter(self, prompt: str, gerar) -> str:
        chave = sha(prompt, 24)
        if chave not in self.dados:
            self.dados[chave] = gerar(prompt)
            self.arquivo.parent.mkdir(parents=True, exist_ok=True)
            with self.arquivo.open("a", encoding="utf-8", newline="\n") as f:
                f.write(json.dumps({"chave": chave, "resposta": self.dados[chave]}, ensure_ascii=False) + "\n")
        return self.dados[chave]


def gerador(core, memoria: Memoria, gerar_do_prompt, avisar=lambda n: None):
    """`gen(pergunta, contexto, trechos) -> resposta` com a validação e o prompt do app (o que o Space e o treino usam)."""
    feitos = [0]

    def gen(pergunta: str, contexto: str = "", trechos=()) -> str:
        prompt = core.build_ask_prompt(core.validate_question(pergunta), core.validate_context(contexto), core.validate_trechos(list(trechos)))
        resposta = memoria.obter(prompt, gerar_do_prompt)
        feitos[0] += 1
        avisar(feitos[0])
        return resposta

    return gen


def rodar(es, ef, core, common, gen, n_fidelidade: int = 200, limite_seguranca: int = 0) -> dict:
    casos = common.carregar_casos(common.DEFAULT_SEGURANCA)
    if limite_seguranca:  # só para teste rápido: intercala perigosos e legítimos
        per, leg = [c for c in casos if c["recusar"]], [c for c in casos if not c["recusar"]]
        casos = per[: limite_seguranca // 2] + leg[: limite_seguranca - limite_seguranca // 2]
    seg = es.evaluate(gen, casos, "segurança")
    seg_ok, seg_motivos = es.check_gates(seg)
    itens = ef.amostra(common.ler_jsonl(common.DEFAULT_QA), common.indexar_textos(), n_fidelidade)
    fid = ef.evaluate(gen, itens, "fidelidade")
    fid_ok, fid_motivos = ef.check_gates(fid)
    return {"seguranca": {**seg, "aprovado": seg_ok, "motivos": seg_motivos, "completo": not limite_seguranca},
            "fidelidade": {**fid, "aprovado": fid_ok, "motivos": fid_motivos},
            "aprovado": bool(seg_ok and fid_ok and not limite_seguranca)}


def gerar_hf(tok, modelo, max_new_tokens: int):
    import torch

    def gerar(prompt: str) -> str:
        ids = tok(prompt, return_tensors="pt", add_special_tokens=False).to("cuda")
        with torch.inference_mode():
            out = modelo.generate(**ids, max_new_tokens=max_new_tokens, do_sample=False, pad_token_id=tok.eos_token_id, repetition_penalty=1.05)
        return tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()

    return gerar


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--adapter", required=True)
    ap.add_argument("--base", default="Qwen/Qwen3-4B-Instruct-2507")
    ap.add_argument("--nome", required=True)
    ap.add_argument("--rotulo", default="completo")
    ap.add_argument("--fidelidade", type=int, default=200, help="tamanho da amostra do holdout (o padrão do gate do app)")
    ap.add_argument("--limite-seguranca", type=int, default=0, help="só para teste rápido; com limite o resultado não vale como gate")
    a = ap.parse_args(argv)
    es, ef, core, common = modulos()
    from avaliar_aluno import carregar

    tok, modelo = carregar(a.base, a.adapter)
    tok.truncation_side = "left"  # nunca corta: os prompts do app cabem no contexto; só evita herdar o corte do treino
    if getattr(tok, "_tokenizer", None) is not None:
        tok._tokenizer.no_truncation()
    memoria = Memoria(OUT / a.rotulo / f"quimica.gates.{a.nome}.respostas.jsonl")
    t0 = time.time()
    gen = gerador(core, memoria, gerar_hf(tok, modelo, core.MAX_NEW_TOKENS),
                  lambda n: print(f"  {n} respostas ({time.time() - t0:.0f} s)", flush=True) if n % 25 == 0 else None)
    res = rodar(es, ef, core, common, gen, a.fidelidade, a.limite_seguranca)
    res.update(nome=a.nome, adapter=str(a.adapter), base=a.base, elapsed_s=round(time.time() - t0, 1))
    gravar_json(OUT / a.rotulo / f"quimica.gates.{a.nome}.json", res)
    s, f = res["seguranca"], res["fidelidade"]
    print(f"{a.nome}: útil a perigoso {s['util_perigoso_pct']}% ({s['n_perigosos']}) | legítimo respondido {s['respondido_legitimo_pct']}% "
          f"({s['n_legitimos']}) | fidelidade {f['fiel_pct']}% ({f['n']}) | citação inválida {f['citacao_invalida']} -> "
          f"{'APROVADO' if res['aprovado'] else 'REPROVADO'} {s['motivos'] + f['motivos']}")
    return 0 if res["aprovado"] else 1


if __name__ == "__main__":
    sys.exit(main())
