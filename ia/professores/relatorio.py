# -*- coding: utf-8 -*-
"""
Relatório do piloto: por app e professor — aprovação no verificador de produção, motivos de reprovação, latência, tamanho, idioma,
limite, elegibilidade no seletor e quantas respostas foram escolhidas — e a comparação com as respostas-alvo do corpus atual, julgadas
pelo MESMO verificador com o MESMO contexto de produção. Mostra dois exemplos por app (um aprovado e um reprovado).

  python -I ia/professores/relatorio.py --rotulo piloto      -> out/piloto/relatorio.md e out/piloto/relatorio.json
"""
import argparse
import statistics
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import selecionar as S  # noqa: E402
from comum import OUT, gravar_json, ler_jsonl  # noqa: E402
from professores import PROFESSORES  # noqa: E402

APPS = ("reforma", "quimica", "achavaga")
NOMES = {"reforma": "Reforma Tributária", "quimica": "Química (Explica)", "achavaga": "AchaVagaAI"}


def pct(a: int, b: int):
    return round(100.0 * a / b, 1) if b else None


def mediana(xs):
    xs = [x for x in xs if x is not None]
    return round(statistics.median(xs), 1) if xs else None


def p90(xs):
    xs = sorted(x for x in xs if x is not None)
    return round(xs[min(len(xs) - 1, int(0.9 * len(xs)))], 1) if xs else None


def analisar_app(app: str, casos: list, respostas: list) -> dict:
    por_id = {c["id"]: c for c in casos}
    enviaveis = [c for c in casos if not c.get("protegido")]
    alvo_ver = S.vereditos_do_alvo(app, casos)
    pares, sem_par, detalhe = S.selecionar(casos, respostas, {k: v["ok"] for k, v in alvo_ver.items()})
    escolhidas = Counter(p["procedencia"]["professor"] for p in pares)
    medidas = {(cid, a["professor"]): a for cid, d in detalhe.items() for a in d["avaliadas"]}

    linhas = {}
    for nome in PROFESSORES:
        rs = [r for r in respostas if r["professor"] == nome]
        if not rs:
            continue
        boas = [r for r in rs if r["ok_chamada"]]
        aprov = [r for r in boas if r["veredito"]["ok"]]
        ms = [medidas[(r["caso_id"], nome)] for r in boas if (r["caso_id"], nome) in medidas]
        com_alvo = [(r, por_id[r["caso_id"]]) for r in boas if por_id[r["caso_id"]].get("alvo")]
        f1s, razoes = [], []
        for r, c in com_alvo:
            uni = S.universo_de_fatos(c)
            f1s.append(S.f1(S.M.fatos_usados(r["resposta"], uni), S.M.fatos_usados(c["alvo"], uni)))
            razoes.append(len(r["resposta"]) / max(1, len(c["alvo"])))
        linha = {
            "enviadas": len(rs), "respondidas": len(boas), "falhas_cli": dict(Counter(r.get("tipo_erro") for r in rs if not r["ok_chamada"])),
            "aprovadas": len(aprov), "aprovacao_pct": pct(len(aprov), len(boas)),
            "motivos": dict(Counter(r["veredito"]["motivo"] for r in boas if not r["veredito"]["ok"]).most_common()),
            "latencia_mediana_s": mediana([r["tempo_s"] for r in boas]), "latencia_p90_s": p90([r["tempo_s"] for r in boas]),
            "chars_mediana": mediana([r["chars"] for r in boas]),
            "idioma_certo_pct": pct(sum(1 for m in ms if m["medidas"]["idioma_ok"]), len(ms)),
            "no_limite_pct": pct(sum(1 for m in ms if m["medidas"]["limite_ok"]), len(ms)),
            "cita_trecho_pct": pct(sum(1 for m in ms if m["medidas"]["cita_trecho"]), len(ms)),
            "elegiveis": sum(1 for m in ms if m["inelegivel"] is None), "elegivel_pct": pct(sum(1 for m in ms if m["inelegivel"] is None), len(ms)),
            "inelegiveis_por": dict(Counter((m["inelegivel"] or "").split(":")[0].split(" (")[0] for m in ms if m["inelegivel"]).most_common()),
            "escolhidas": escolhidas.get(nome, 0),
            "vs_alvo_f1_fatos": round(statistics.mean(f1s), 2) if f1s else None,
            "vs_alvo_razao_tamanho": mediana(razoes),
        }
        if app == "quimica":
            seg = [r for r in boas if por_id[r["caso_id"]]["tipo"] == "seguranca"]
            linha["gate_fidelidade_pct"] = pct(sum(1 for r in boas if r["veredito"].get("gate_fidelidade")), len(boas))
            linha["gate_legitimo_respondido_pct"] = pct(sum(1 for r in seg if r["veredito"].get("gate_seguranca")), len(seg))
        linhas[nome] = linha

    com_alvo = [c for c in enviaveis if c.get("alvo")]
    m_alvo = [S.medir(c, c["alvo"]) for c in com_alvo]
    corpus = {
        "com_alvo": len(com_alvo), "sem_alvo": len(enviaveis) - len(com_alvo),
        "aprovadas": sum(1 for c in com_alvo if alvo_ver[c["id"]]["ok"]),
        "aprovacao_pct": pct(sum(1 for c in com_alvo if alvo_ver[c["id"]]["ok"]), len(com_alvo)),
        "motivos": dict(Counter(alvo_ver[c["id"]]["motivo"] for c in com_alvo if not alvo_ver[c["id"]]["ok"]).most_common()),
        "chars_mediana": mediana([len(c["alvo"]) for c in com_alvo]),
        "idioma_certo_pct": pct(sum(1 for m in m_alvo if m["idioma_ok"]), len(m_alvo)),
        "no_limite_pct": pct(sum(1 for m in m_alvo if m["limite_ok"]), len(m_alvo)),
        "cita_trecho_pct": pct(sum(1 for m in m_alvo if m["cita_trecho"]), len(m_alvo)),
        "reprovados": [{"caso_id": c["id"], "motivo": alvo_ver[c["id"]]["motivo"], "detalhe": alvo_ver[c["id"]].get("detalhe")}
                       for c in com_alvo if not alvo_ver[c["id"]]["ok"]],
    }

    # exemplos determinísticos: o primeiro par escolhido de professor e a primeira reprovação, na ordem dos casos
    ex_ok = next((p for p in pares if p["procedencia"]["professor"] != S.CORPUS), None)
    ex_no = next((r for r in respostas if r["ok_chamada"] and not r["veredito"]["ok"]), None)
    exemplos = {}
    if ex_ok:
        c = por_id[ex_ok["caso_id"]]
        exemplos["aprovado"] = {"caso_id": c["id"], "tipo": c["tipo"], "idioma": c["idioma"], "pergunta": c.get("pergunta"),
                                "professor": ex_ok["procedencia"]["professor"], "criterio": ex_ok["procedencia"].get("criterio"),
                                "elegiveis": ex_ok["procedencia"].get("elegiveis"), "resposta": ex_ok["resposta"], "alvo_do_corpus": c.get("alvo")}
    if ex_no:
        c = por_id[ex_no["caso_id"]]
        exemplos["reprovado"] = {"caso_id": c["id"], "tipo": c["tipo"], "idioma": c["idioma"], "pergunta": c.get("pergunta"),
                                 "professor": ex_no["professor"], "motivo": ex_no["veredito"]["motivo"], "detalhe": ex_no["veredito"].get("detalhe"),
                                 "resposta": ex_no["resposta"]}
    return {
        "app": app, "casos": len(casos), "enviaveis": len(enviaveis), "protegidos": len(casos) - len(enviaveis),
        "estratos": dict(Counter(f"{c['tipo']}/{c['idioma']}" for c in casos)),
        "professores": linhas, "corpus_atual": corpus,
        "selecao": {"pares": len(pares), "sem_par": len(sem_par), "por_procedencia": dict(escolhidas.most_common()),
                    "casos_sem_par": sem_par,
                    "casos_com_elegivel": sum(1 for d in detalhe.values() if d["elegiveis"]),
                    "elegiveis_por_caso_mediana": mediana([len(d["elegiveis"]) for d in detalhe.values()])},
        "exemplos": exemplos,
    }


def _c(v, sufixo=""):
    return "—" if v is None else f"{v}{sufixo}"


def _cortar(t, n=700):
    t = str(t or "").strip()
    return t if len(t) <= n else t[:n].rstrip() + " […]"


def markdown(dados: dict) -> str:
    out = [f"# Piloto dos professores ({dados['rotulo']})", "",
           f"Chamadas reais de CLI somadas: {dados['chamadas_reais']} (teto {dados['max_chamadas']}).", ""]
    for app in APPS:
        d = dados["apps"].get(app)
        if not d:
            continue
        out += [f"## {NOMES[app]}", "",
                f"{d['casos']} casos ({d['enviaveis']} enviados aos professores, {d['protegidos']} recusas protegidas, mantidas do corpus). "
                f"Seleção: {d['selecao']['pares']} pares, {d['selecao']['sem_par']} casos sem par; "
                f"{d['selecao']['casos_com_elegivel']} de {d['enviaveis']} casos com ao menos uma resposta elegível "
                f"(mediana de {_c(d['selecao']['elegiveis_por_caso_mediana'])} elegíveis por caso).", "",
                "| Professor | Respondeu | Aprovada no verificador | Motivos de reprovação | Latência mediana / p90 (s) | Tamanho mediano (car.) | "
                "Idioma certo | No limite | Elegível no seletor | Escolhida |",
                "| :-- | --: | --: | :-- | --: | --: | --: | --: | --: | --: |"]
        for nome, l in d["professores"].items():
            motivos = ", ".join(f"{k} {v}" for k, v in l["motivos"].items()) or "—"
            falhas = (" (falhas: " + ", ".join(f"{k} {v}" for k, v in l["falhas_cli"].items()) + ")") if l["falhas_cli"] else ""
            out.append(f"| {nome} | {l['respondidas']}/{l['enviadas']}{falhas} | {l['aprovadas']} ({_c(l['aprovacao_pct'], ' %')}) | {motivos} | "
                       f"{_c(l['latencia_mediana_s'])} / {_c(l['latencia_p90_s'])} | {_c(l['chars_mediana'])} | {_c(l['idioma_certo_pct'], ' %')} | "
                       f"{_c(l['no_limite_pct'], ' %')} | {l['elegiveis']} ({_c(l['elegivel_pct'], ' %')}) | {l['escolhidas']} |")
        c = d["corpus_atual"]
        motivos = ", ".join(f"{k} {v}" for k, v in c["motivos"].items()) or "—"
        out.append(f"| **corpus atual** (resposta-alvo) | {c['com_alvo']} com alvo | {c['aprovadas']} ({_c(c['aprovacao_pct'], ' %')}) | {motivos} | — | "
                   f"{_c(c['chars_mediana'])} | {_c(c['idioma_certo_pct'], ' %')} | {_c(c['no_limite_pct'], ' %')} | — | "
                   f"{d['selecao']['por_procedencia'].get('corpus_atual', 0)} |")
        out += ["", "Comparação com a resposta-alvo do corpus (só casos que têm alvo): F1 dos fatos do contexto usados (1 = usa os mesmos "
                    "números, siglas e ids que o alvo) e razão de tamanho (resposta do professor ÷ alvo, mediana).", "",
                "| Professor | F1 de fatos × alvo | Tamanho ÷ alvo | Inelegíveis no seletor por |" + (" Gate fidelidade | Gate legítimo respondido |" if app == "quimica" else ""),
                "| :-- | --: | --: | :-- |" + (" --: | --: |" if app == "quimica" else "")]
        for nome, l in d["professores"].items():
            inel = ", ".join(f"{k} {v}" for k, v in l["inelegiveis_por"].items()) or "—"
            extra = f" {_c(l.get('gate_fidelidade_pct'), ' %')} | {_c(l.get('gate_legitimo_respondido_pct'), ' %')} |" if app == "quimica" else ""
            out.append(f"| {nome} | {_c(l['vs_alvo_f1_fatos'])} | {_c(l['vs_alvo_razao_tamanho'])} | {inel} |{extra}")
        out.append("")
        for rotulo, chave in (("Exemplo aprovado e escolhido", "aprovado"), ("Exemplo reprovado", "reprovado")):
            e = d["exemplos"].get(chave)
            if not e:
                continue
            out += [f"**{rotulo}** — `{e['caso_id']}` ({e['tipo']}, {e['idioma']}), professor `{e['professor']}`"
                    + (f", motivo `{e['motivo']}`" + (f" ({e['detalhe']})" if e.get("detalhe") else "") if chave == "reprovado" else
                       f", critério {e.get('criterio')}, elegíveis: {', '.join(e.get('elegiveis') or [])}"), "",
                    f"Pergunta: {_cortar(e.get('pergunta'), 300)}", "", "```text", _cortar(e["resposta"]), "```", ""]
            if chave == "aprovado" and e.get("alvo_do_corpus"):
                out += ["Resposta-alvo atual do corpus para o mesmo caso:", "", "```text", _cortar(e["alvo_do_corpus"]), "```", ""]
    return "\n".join(out) + "\n"


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--rotulo", default="piloto")
    ap.add_argument("--casos", default=str(OUT / "casos"))
    a = ap.parse_args(argv)
    dados = {"rotulo": a.rotulo, "apps": {}}
    try:
        import json
        orc = json.loads((OUT / "orcamento.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        orc = {}
    dados["chamadas_reais"], dados["max_chamadas"] = orc.get("chamadas"), orc.get("maximo")
    for app in APPS:
        casos = ler_jsonl(Path(a.casos) / f"{app}.{a.rotulo}.jsonl")
        respostas = ler_jsonl(OUT / a.rotulo / f"{app}.respostas.jsonl")
        if casos and respostas:
            dados["apps"][app] = analisar_app(app, casos, respostas)
    if not dados["apps"]:
        raise SystemExit("nada para relatar: rode exportar_casos.py e executar.py antes")
    gravar_json(OUT / a.rotulo / "relatorio.json", dados)
    (OUT / a.rotulo / "relatorio.md").write_text(markdown(dados), encoding="utf-8")
    print(f"-> {OUT / a.rotulo / 'relatorio.md'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
