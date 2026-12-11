# -*- coding: utf-8 -*-
"""
ETAPA 2 (preparada, não executada): converte os pares escolhidos (selecionar.py) para o formato que o script de treino de cada app já lê.
Nada é gravado dentro dos apps: a saída fica em ia/professores/out/<rotulo>/treino/<app>/ e o treino recebe o caminho por argumento.

  reforma   train.jsonl + eval.jsonl  {tipo, idioma, messages[system, user, assistant]}   (backend/retrain/treinar_lora.py --data-dir)
            train.json                {instruction, input, output}                         (ia/treino/treinar_nlu.py --dataset: treino local sem trl)
            as mensagens são as do SERVIÇO em produção (Modal), não as do gerador antigo: treino = serviço
  quimica   train.jsonl + train.json  {instruction, input, output, text, id, tipo, nivel}  (train_ask_qlora.py --dataset / train_hybrid.py --dataset)
            `text` montado pelo ask_core VIVO do app
  achavaga  train.jsonl + eval.jsonl  {lang, tarefa, entrada, vaga, messages}              (model/train_qlora.py --dataset; model/avaliar_gate.py --eval_file)
A procedência de cada par (qual professor, ou corpus_atual) vai em procedencia.jsonl, na mesma ordem, e nunca entra no texto de treino.

  python -I ia/professores/montar_treino.py --app quimica --rotulo completo
"""
import argparse
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comum import OUT, gravar_json, gravar_jsonl, ler_jsonl, sha  # noqa: E402

EVAL_PCT = 15  # mesma proporção do gerador da Reforma; divisão estável por hash do id do caso


def eh_eval(caso_id: str, pct: int = EVAL_PCT) -> bool:
    return int(sha(caso_id, 8), 16) % 100 < pct


def linha_reforma(p: dict) -> dict:
    if p.get("protegido"):  # recusa de fraude fiscal: a linha do corpus atual, byte a byte (gerar_dataset.py)
        pc = p.get("par_corpus")
        return {"tipo": pc["tipo"], "idioma": pc["idioma"], "messages": pc["messages"]} if pc else None
    return {"tipo": p["tipo"], "idioma": p["idioma"],
            "messages": [{"role": "system", "content": p["system"]}, {"role": "user", "content": p["user"]}, {"role": "assistant", "content": p["resposta"]}]}


def linha_achavaga(p: dict) -> dict:
    v = p["verificacao"]
    return {"lang": p["idioma"], "tarefa": v["tarefa"], "entrada": v["entrada"], "vaga": v["vaga"],
            "messages": [{"role": "system", "content": p["system"]}, {"role": "user", "content": p["user"]}, {"role": "assistant", "content": p["resposta"]}]}


def linha_quimica(p: dict, core) -> dict:
    if p.get("par_corpus"):  # recusas e pares mantidos do corpus: a linha do gerador do app, como está
        return dict(p["par_corpus"])
    if p["system"] is None:
        return None
    v = p["verificacao"]
    q, ctx, trechos = core.validate_question(v["q"]), core.validate_context(v["context"]), core.validate_trechos(v["trechos"])
    entrada = core.build_user_message(q, ctx, trechos)
    if entrada != p["user"] or core.ASK_SYSTEM_PROMPT != p["system"]:
        raise RuntimeError(f"{p['caso_id']}: o prompt do app mudou desde a exportação dos casos; exporte e rode os professores de novo")
    return {"instruction": p["system"], "input": entrada, "output": p["resposta"],
            "text": core.build_ask_training_text(q, ctx, trechos, p["resposta"]),
            "id": p["caso_id"].split(":", 1)[1], "tipo": p["tipo"], "nivel": None, "idioma": p["idioma"]}


def instrucoes(linhas: list) -> list:
    """{messages} -> {instruction, input, output}: o formato do treinador compartilhado ia/treino/treinar_nlu.py."""
    return [{"instruction": l["messages"][0]["content"], "input": l["messages"][1]["content"], "output": l["messages"][2]["content"],
             "tipo": l.get("tipo"), "idioma": l.get("idioma")} for l in linhas]


def montar(app: str, pares: list) -> dict:
    core = None
    if app == "quimica":
        import casos_quimica
        core = casos_quimica.carregar_modulos()[2]
    treino, avaliacao, proc, fora = [], [], [], []
    for p in pares:
        if p.get("so_avaliacao"):
            fora.append({"caso_id": p["caso_id"], "motivo": "caso reservado para avaliação (gate do app ou holdout): nunca treina"})
            continue
        linha = {"reforma": linha_reforma, "achavaga": linha_achavaga}[app](p) if app != "quimica" else linha_quimica(p, core)
        if linha is None:
            fora.append({"caso_id": p["caso_id"], "motivo": "par protegido sem linha no corpus do app"})
            continue
        destino = avaliacao if (app != "quimica" and eh_eval(p["caso_id"])) else treino
        destino.append(linha)
        proc.append({"caso_id": p["caso_id"], "lado": "eval" if destino is avaliacao else "train", **p["procedencia"]})
    return {"train": treino, "eval": avaliacao, "procedencia": proc, "fora": fora}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--app", required=True, choices=("reforma", "quimica", "achavaga"))
    ap.add_argument("--rotulo", default="completo")
    a = ap.parse_args(argv)
    pares = ler_jsonl(OUT / a.rotulo / f"{a.app}.pares.jsonl")
    if not pares:
        raise SystemExit(f"sem pares em {OUT / a.rotulo}: rode selecionar.py antes")
    r = montar(a.app, pares)
    destino = OUT / a.rotulo / "treino" / a.app
    gravar_jsonl(destino / "train.jsonl", r["train"])
    if a.app == "quimica":
        gravar_json(destino / "train.json", r["train"])  # train_hybrid.py lê um array JSON
    else:
        gravar_jsonl(destino / "eval.jsonl", r["eval"])
    if a.app == "reforma":
        gravar_json(destino / "train.json", instrucoes(r["train"]))
    gravar_jsonl(destino / "procedencia.jsonl", r["procedencia"])
    gravar_jsonl(destino / "fora.jsonl", r["fora"])
    print(json.dumps({"app": a.app, "train": len(r["train"]), "eval": len(r["eval"]), "fora": len(r["fora"]),
                      "procedencia": dict(Counter(p["professor"] for p in r["procedencia"]).most_common())}, ensure_ascii=False, indent=1))
    print(f"-> {destino}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
