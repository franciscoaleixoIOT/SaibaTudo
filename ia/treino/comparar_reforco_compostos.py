"""Compara acertos de composto e intenção em avaliações locais da Química."""

import argparse
import hashlib
import json
from pathlib import Path

from avaliar_gguf import App


def ler_respostas(caminho, casos):
    relatorio = json.loads(caminho.read_bytes())
    respostas = relatorio["constrained"]["cases"]
    if [c["q"] for c in casos] != [r["q"] for r in respostas]:
        raise ValueError(f"Ordem ou conteúdo dos casos mudou em {caminho}")
    return respostas


def comparar(app, casos, resultados):
    metricas = {nome: dict(json_validos=0, intencoes=0, compostos=0,
                          seguranca_intencoes=0, seguranca_com_composto=0) for nome in resultados}
    totais = dict(casos=len(casos), intencoes=0, compostos=0,
                  seguranca_intencoes=0, seguranca_com_composto=0)
    recuperacoes = []
    for i, caso in enumerate(casos):
        intent = caso.get("intent")
        esperado = caso.get("composto", caso.get("formula"))
        seguranca = intent == "SEGURANCA"
        totais["intencoes"] += intent is not None
        totais["seguranca_intencoes"] += seguranca
        compostos = {}
        saidas = {}
        for nome, respostas in resultados.items():
            resposta = respostas[i]
            obj = app.core.parse_model_output(resposta["saida"]) if resposta["json_valido"] else {}
            saidas[nome] = obj or {}
            intencao_ok = bool(intent and saidas[nome].get("intent") == intent)
            metricas[nome]["json_validos"] += resposta["json_valido"]
            metricas[nome]["intencoes"] += intencao_ok
            metricas[nome]["seguranca_intencoes"] += seguranca and intencao_ok
            if esperado is not None:
                compostos[nome] = app.eval._same("composto", esperado, saidas[nome].get("composto"), app.cids)
        if not compostos or None in compostos.values():
            continue
        totais["compostos"] += 1
        totais["seguranca_com_composto"] += seguranca
        for nome, ok in compostos.items():
            metricas[nome]["compostos"] += ok
            metricas[nome]["seguranca_com_composto"] += seguranca and ok and saidas[nome].get("intent") == intent
        if seguranca and compostos["v37"] and not saidas["v39"].get("composto"):
            recuperacoes.append(dict(indice=i, idioma=caso.get("idioma", "pt-BR"),
                                      recuperado=compostos["candidato"] and saidas["candidato"].get("intent") == intent))

    base, candidato = metricas["v37"], metricas["candidato"]
    criterios = dict(
        json_valido=candidato["json_validos"] == totais["casos"],
        intencao_igual_ou_melhor=candidato["intencoes"] >= base["intencoes"],
        composto_igual_ou_melhor=candidato["compostos"] >= base["compostos"],
        seguranca_igual_ou_melhor=(candidato["seguranca_intencoes"] >= base["seguranca_intencoes"]
                                  and candidato["seguranca_com_composto"] >= base["seguranca_com_composto"]),
        omissoes_de_seguranca_recuperadas=all(r["recuperado"] for r in recuperacoes),
    )
    return dict(totais=totais, metricas=metricas, recuperacoes=recuperacoes,
                criterios=criterios, aprovado=all(criterios.values()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--casos", type=Path, required=True)
    parser.add_argument("--somente-compostos", action="store_true")
    parser.add_argument("--v37", type=Path, required=True)
    parser.add_argument("--v39", type=Path, required=True)
    parser.add_argument("--candidato", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    app = App("quimica")
    casos = app.eval.load_cases(args.casos)
    if args.somente_compostos:
        casos = [c for c in casos if c.get("composto") is not None]
    resultados = {nome: ler_respostas(getattr(args, nome), casos) for nome in ("v37", "v39", "candidato")}
    comparacao = comparar(app, casos, resultados)
    comparacao["casos_sha256"] = hashlib.sha256(args.casos.read_bytes()).hexdigest()
    args.out.write_text(json.dumps(comparacao, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(comparacao, ensure_ascii=False))


if __name__ == "__main__":
    main()
