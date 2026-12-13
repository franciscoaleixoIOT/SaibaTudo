# -*- coding: utf-8 -*-
"""
ETAPA 2 (preparada, não executada): converte os pares escolhidos (selecionar.py) para o formato que o script de treino de cada app já lê.
Nada é gravado dentro dos apps: a saída fica em ia/professores/out/<rotulo>/treino/<app>/ e o treino recebe o caminho por argumento.

  reforma   train.jsonl + eval.jsonl  {tipo, idioma, messages[system, user, assistant]}   (backend/retrain/treinar_lora.py --data-dir)
            train.json                {instruction, input, output}                         (ia/treino/treinar_nlu.py --dataset: treino local sem trl)
            as mensagens são as do SERVIÇO em produção (Modal), não as do gerador antigo: treino = serviço
  quimica   train.jsonl + train.json  {instruction, input, output, text, id, tipo, nivel}  (train_ask_qlora.py --dataset / train_hybrid.py --dataset)
            `text` montado pelo ask_core VIVO do app
  achavaga  train.jsonl               {lang, tarefa, entrada, vaga, [campo, objetivo], messages}  (model/train_qlora.py --dataset)
            a avaliação é o eval.jsonl do gerador do app (model/gerar_dataset.py), que nunca treina; pares repetem pelo peso do gerador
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
    """O formato de model/gerar_dataset.py registro(): os campos de que o gate precisa (inclusive campo e objetivo) e as mensagens."""
    if p.get("par_corpus"):  # guardas de não-invenção e pares mantidos: a linha do gerador do app, como está
        return dict(p["par_corpus"])
    v = p["verificacao"]
    linha = {"lang": p["idioma"], "tarefa": v["tarefa"], "entrada": v["entrada"], "vaga": v["vaga"]}
    if v.get("campo"):
        linha["campo"] = v["campo"]
    if v.get("objetivo"):
        linha["objetivo"] = v["objetivo"]
    linha["messages"] = [{"role": "system", "content": p["system"]}, {"role": "user", "content": p["user"]}, {"role": "assistant", "content": p["resposta"]}]
    return linha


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


def complemento_quimica(ids_dos_pares: set) -> list:
    """O que na Química NÃO vai aos professores e fica com o corpus atual, intacto: as recusas de segurança e os casos sem contexto nem
    trechos (treino e extras do app; o holdout nunca treina). Devolve as linhas do gerador do app, com a procedência."""
    import casos_quimica

    itens, _core = casos_quimica.candidatos()
    saida = []
    for it in itens:
        if it["lado"] == "holdout" or it["id"] in ids_dos_pares or not it.get("par_corpus"):
            continue
        sem_contexto = not (it["context"] or it["trechos"])
        if it["tipo"] == "recusa" or sem_contexto:
            saida.append({"caso_id": it["id"], "linha": dict(it["par_corpus"]),
                          "motivo": "recusa de segurança: par do corpus" if it["tipo"] == "recusa" else "sem contexto nem trechos: par do corpus"})
    return saida


def montar(app: str, pares: list, completar: bool = False) -> dict:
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
        # AchaVagaAI e Química: a avaliação é a do APP (eval.jsonl do gerador, holdout por hash), marcada `so_avaliacao` na exportação;
        # aqui tudo o que sobrou treina. Reforma: divisão estável por hash do id do caso.
        destino = avaliacao if (app == "reforma" and eh_eval(p["caso_id"])) else treino
        # peso do gerador do app (AchaVagaAI: en/es ×2, armadilhas ×3): o par repete no TREINO, nunca na avaliação
        for _ in range(max(1, int(p.get("peso") or 1)) if destino is treino else 1):
            destino.append(linha)
            proc.append({"caso_id": p["caso_id"], "lado": "eval" if destino is avaliacao else "train", **p["procedencia"]})
    if app == "quimica" and completar:
        for c in complemento_quimica({p["caso_id"] for p in pares}):
            treino.append(c["linha"])
            proc.append({"caso_id": c["caso_id"], "lado": "train", "professor": "corpus_atual", "motivo": c["motivo"]})
    return {"train": treino, "eval": avaliacao, "procedencia": proc, "fora": fora}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--app", required=True, choices=("reforma", "quimica", "achavaga"))
    ap.add_argument("--rotulo", default="completo")
    ap.add_argument("--completar-corpus", action="store_true",
                    help="só Química: junta aos pares as recusas de segurança e os casos sem contexto do corpus do app (treino + extras), intactos")
    a = ap.parse_args(argv)
    pares = ler_jsonl(OUT / a.rotulo / f"{a.app}.pares.jsonl")
    if not pares:
        raise SystemExit(f"sem pares em {OUT / a.rotulo}: rode selecionar.py antes")
    r = montar(a.app, pares, a.completar_corpus)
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
