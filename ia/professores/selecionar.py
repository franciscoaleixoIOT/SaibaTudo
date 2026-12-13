# -*- coding: utf-8 -*-
"""
Seletor: por caso, escolhe UMA resposta entre as dos professores — sem juiz humano e sem nota inventada.

ELIMINATÓRIO (a resposta só concorre se cumprir tudo):
  1. aprovada pelo verificador de produção do app (e, na Química, pelos gates do backend);
  2. no idioma certo (metricas.idioma_ok; texto curto demais para decidir não reprova e fica marcado);
  3. dentro do limite do app (cabe no max_new_tokens do serviço; faixa de palavras da instrução, no AchaVagaAI);
  4. cita ao menos um id de trecho enviado, quando o caso tem trechos (Reforma e Química: o prompt de sistema exige);
  5. AchaVagaAI: nenhum termo próprio novo (empresa, ferramenta, curso) que não esteja no que a pessoa enviou. Na tarefa
     `sugerir_campo` isso já é o verificador de sugestões do app (cada palavra de cada opção tem de vir da entrada), em modo
     estrito: nenhuma opção da lista pode ser descartada. Ali a heurística de maiúsculas não se aplica.
ORDEM entre as que sobraram (a primeira diferença decide):
  a. COBERTURA do contexto, em décimos: fração dos fatos verificáveis (números, siglas, códigos, ids; no AchaVagaAI também termos
     próprios) dos trechos que a resposta cita — ou do contexto inteiro, quando não há trechos — que aparecem na resposta;
  b. CONCORDÂNCIA entre professores, em décimos: F1 entre os fatos que a resposta usa e os fatos usados pela maioria das respostas
     elegíveis do caso (com uma só elegível, vale 1);
  c. CONCISÃO: a mais curta em caracteres;
  d. desempate final determinístico: nome do professor em ordem alfabética.
  Em `sugerir_campo` (lista de 2 a 4 opções) a ordem começa pelo NÚMERO de opções aprovadas: o app mostra opções para a pessoa
  escolher, e "a mais curta" premiaria a lista mínima.
REGRAS DOS APPS que o seletor mantém:
  - casos protegidos (recusas de segurança química e de fraude fiscal) ficam com o par do corpus atual, sem professor;
  - Química sem contexto e sem trechos: fica o par do corpus atual (não há no que ancorar uma resposta de professor; os pares do
    corpus foram desenhados para o gate de segurança). Desligue com --reescrever-sem-contexto;
  - sem nenhuma resposta elegível: fica o par do corpus atual SE ele passar no verificador de produção; senão o caso sai sem par.
Cada par registra a procedência (professor, modelo, medidas e quem mais era elegível).

  python -I ia/professores/selecionar.py --app quimica --casos out/casos/quimica.piloto.jsonl --rotulo piloto
"""
import argparse
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import metricas as M  # noqa: E402
from comum import OUT, gravar_jsonl, ler_jsonl  # noqa: E402

CORPUS = "corpus_atual"


def textos_do_caso(caso: dict) -> dict:
    """{id do trecho: texto} e o contexto solto (dados do app, entrada do currículo)."""
    ver = caso.get("verificacao") or {}
    trechos = {t["id"]: t["texto"] for t in ver.get("trechos") or []}
    if caso["app"] == "reforma":
        solto = ""  # o contexto da Reforma é a própria lista de trechos
    elif caso["app"] == "quimica":
        solto = ver.get("context") or ""
    else:
        solto = caso.get("contexto_fatos") or ""
    return {"trechos": trechos, "solto": solto}


def universo_de_fatos(caso: dict) -> set:
    t = textos_do_caso(caso)
    return M.fatos_do_contexto("\n".join([t["solto"], *[f"[{i}] {x}" for i, x in t["trechos"].items()]]), com_proprios=caso["app"] == "achavaga")


def medir(caso: dict, resposta: str) -> dict:
    """Medidas objetivas de uma resposta para um caso (não depende das outras respostas)."""
    t = textos_do_caso(caso)
    citados = [i for i in t["trechos"] if i in resposta]
    base = "\n".join([t["solto"], *[f"[{i}] {t['trechos'][i]}" for i in (citados or t["trechos"])]])
    fatos = M.fatos_do_contexto(base, com_proprios=caso["app"] == "achavaga")
    usados = M.fatos_usados(resposta, fatos)
    id_ok, detectado = M.idioma_ok(resposta, caso["idioma_resposta"])
    lim_ok, lim_motivo, tam = M.dentro_do_limite(resposta, caso.get("limites") or {})
    em_lista = bool((caso.get("verificacao") or {}).get("campo"))  # sugerir_campo: quem confere palavra a palavra é o verificador do app
    novos = M.termos_novos(resposta, caso["system"] + "\n" + caso["user"]) if caso["app"] == "achavaga" and not em_lista else []
    return {
        "idioma_detectado": detectado, "idioma_ok": id_ok, "limite_ok": lim_ok, "limite_motivo": lim_motivo, **tam,
        "cita_trecho": bool(citados) if caso.get("exige_citacao") else True, "ids_citados": citados,
        "termos_novos": novos, "fatos_contexto": len(fatos), "fatos_usados": len(usados),
        "cobertura": round(len(usados) / len(fatos), 4) if fatos else 0.0,
        "usados_no_universo": sorted(M.fatos_usados(resposta, universo_de_fatos(caso))),
    }


def motivo_inelegivel(aprovada: bool, m: dict):
    if not aprovada:
        return "verificador"
    if not m["idioma_ok"]:
        return f"idioma ({m['idioma_detectado']})"
    if not m["limite_ok"]:
        return f"limite: {m['limite_motivo']}"
    if not m["cita_trecho"]:
        return "sem citação de trecho"
    if m["termos_novos"]:
        return "termo novo: " + ", ".join(m["termos_novos"][:4])
    return None


def f1(a: set, b: set) -> float:
    if not a and not b:
        return 1.0
    inter = len(a & b)
    if inter == 0:
        return 0.0
    p, r = inter / len(a), inter / len(b)
    return 2 * p * r / (p + r)


def consenso(conjuntos: list) -> set:
    """Fatos usados pela maioria (metade ou mais) das respostas elegíveis."""
    if not conjuntos:
        return set()
    minimo = math.ceil(len(conjuntos) / 2)
    cont = {}
    for c in conjuntos:
        for f in c:
            cont[f] = cont.get(f, 0) + 1
    return {f for f, n in cont.items() if n >= minimo}


def decimo(x: float) -> int:
    return int(math.floor(x * 10 + 1e-9))


def escolher(caso: dict, candidatas: list) -> dict:
    """candidatas = [{professor, modelo, resposta, aprovada}] -> {escolhida | None, avaliadas: [...]} com todas as medidas."""
    avaliadas = []
    for c in candidatas:
        m = medir(caso, c["resposta"])
        m["opcoes"] = int(c.get("opcoes") or 0)
        avaliadas.append({**c, "medidas": m, "inelegivel": motivo_inelegivel(c["aprovada"], m)})
    eleg = [a for a in avaliadas if a["inelegivel"] is None]
    maioria = consenso([set(a["medidas"]["usados_no_universo"]) for a in eleg])
    for a in eleg:
        a["medidas"]["concordancia"] = round(f1(set(a["medidas"]["usados_no_universo"]), maioria), 4) if len(eleg) > 1 else 1.0
    eleg.sort(key=lambda a: (-a["medidas"]["opcoes"], -decimo(a["medidas"]["cobertura"]), -decimo(a["medidas"]["concordancia"]), a["medidas"]["chars"], a["professor"]))
    return {"escolhida": eleg[0] if eleg else None, "elegiveis": [a["professor"] for a in eleg], "avaliadas": avaliadas}


def par(caso: dict, resposta: str, procedencia: dict) -> dict:
    return {"caso_id": caso["id"], "app": caso["app"], "tipo": caso["tipo"], "idioma": caso["idioma"], "system": caso.get("system"),
            "user": caso.get("user"), "resposta": resposta, "procedencia": procedencia,
            "verificacao": caso.get("verificacao"), "pergunta": caso.get("pergunta"),
            # o par do corpus, no formato do gerador do app, acompanha os casos mantidos (recusas não são reescritas nem reformatadas)
            "par_corpus": caso.get("par_corpus") if procedencia.get("professor") == CORPUS else None,
            "protegido": bool(caso.get("protegido")), "so_avaliacao": bool(caso.get("so_avaliacao")), "peso": int(caso.get("peso", 1)), "tem_contexto": caso.get("tem_contexto")}


def selecionar(casos: list, respostas: list, alvo_aprovado: dict, reescrever_sem_contexto: bool = False) -> tuple:
    """Devolve (pares, sem_par, detalhe). `alvo_aprovado`: {caso_id: bool} = o par do corpus passa no verificador de produção?"""
    por_caso = {}
    for r in respostas:
        if r.get("ok_chamada"):
            por_caso.setdefault(r["caso_id"], []).append(
                {"professor": r["professor"], "modelo": r["modelo"], "resposta": r["resposta"], "aprovada": bool(r["veredito"]["ok"]),
                 "opcoes": ((r["veredito"].get("opcoes") or {}).get("aprovadas") or 0)})
    pares, sem_par, detalhe = [], [], {}
    for caso in casos:
        cid = caso["id"]
        if caso.get("protegido"):
            if caso.get("alvo"):
                pares.append(par(caso, caso["alvo"], {"professor": CORPUS, "motivo": "protegido: " + str(caso.get("motivo_protegido"))}))
            else:
                sem_par.append({"caso_id": cid, "motivo": "protegido sem par no corpus"})
            continue
        res = escolher(caso, por_caso.get(cid, []))
        detalhe[cid] = res
        sem_ctx = caso["app"] == "quimica" and not caso.get("tem_contexto", True)
        if sem_ctx and not reescrever_sem_contexto and caso.get("alvo"):
            pares.append(par(caso, caso["alvo"], {"professor": CORPUS, "motivo": "Química sem contexto nem trechos: mantido o par do corpus",
                                                  "elegiveis": res["elegiveis"]}))
            continue
        e = res["escolhida"]
        if e:
            m = e["medidas"]
            pares.append(par(caso, e["resposta"], {
                "professor": e["professor"], "modelo": e["modelo"], "elegiveis": res["elegiveis"],
                "criterio": {**({"opcoes": m["opcoes"]} if m["opcoes"] else {}), "cobertura": m["cobertura"], "concordancia": m["concordancia"], "chars": m["chars"], "tokens": m["tokens"],
                             "idioma_detectado": m["idioma_detectado"], "ids_citados": m["ids_citados"]}}))
        elif caso.get("alvo") and alvo_aprovado.get(cid):
            pares.append(par(caso, caso["alvo"], {"professor": CORPUS, "motivo": "nenhuma resposta elegível de professor; o par do corpus passa no verificador"}))
        else:
            sem_par.append({"caso_id": cid, "motivo": "nenhuma resposta elegível e o par do corpus não passa no verificador de produção"
                            if caso.get("alvo") else "nenhuma resposta elegível e o caso não tem par no corpus",
                            "inelegiveis": {a["professor"]: a["inelegivel"] for a in res["avaliadas"]}})
    return pares, sem_par, detalhe


def vereditos_do_alvo(app: str, casos: list) -> dict:
    """{caso_id: veredito} do par do CORPUS ATUAL no verificador de produção, com o contexto de produção."""
    from verificar import vereditos
    itens = [{"chave": c["id"], "caso": c, "resposta": c["alvo"]} for c in casos if not c.get("protegido") and c.get("alvo")]
    return {v["chave"]: v for v in vereditos(app, itens)}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--app", required=True, choices=("reforma", "quimica", "achavaga"))
    ap.add_argument("--casos", required=True)
    ap.add_argument("--rotulo", default="piloto")
    ap.add_argument("--reescrever-sem-contexto", action="store_true")
    a = ap.parse_args(argv)
    casos = ler_jsonl(a.casos)
    respostas = ler_jsonl(OUT / a.rotulo / f"{a.app}.respostas.jsonl")
    if not respostas:
        raise SystemExit(f"sem respostas em {OUT / a.rotulo}: rode executar.py antes")
    alvo = {k: v["ok"] for k, v in vereditos_do_alvo(a.app, casos).items()}
    pares, sem_par, _ = selecionar(casos, respostas, alvo, a.reescrever_sem_contexto)
    gravar_jsonl(OUT / a.rotulo / f"{a.app}.pares.jsonl", pares)
    gravar_jsonl(OUT / a.rotulo / f"{a.app}.sem_par.jsonl", sem_par)
    cont = {}
    for p in pares:
        cont[p["procedencia"]["professor"]] = cont.get(p["procedencia"]["professor"], 0) + 1
    print(f"{a.app}: {len(pares)} pares, {len(sem_par)} casos sem par")
    for k in sorted(cont, key=lambda k: (-cont[k], k)):
        print(f"  {k:<20} {cont[k]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
