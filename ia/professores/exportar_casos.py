# -*- coding: utf-8 -*-
"""
Exporta os casos de um app no formato exato de produção (mensagens de sistema e do usuário como o serviço do app monta, mais o que o
verificador do app precisa para julgar uma resposta).

  python -I ia/professores/exportar_casos.py --app reforma --n 30            piloto: amostra estratificada por tipo e idioma
  python -I ia/professores/exportar_casos.py --app quimica --todos --lado treino    corpus completo (etapa 2)

Saída: out/casos/<app>[.<rotulo>].jsonl e out/casos/<app>[.<rotulo>].fora.jsonl (o que ficou de fora e por quê).
Casos `protegido: true` (recusas de segurança química e de fraude fiscal) nunca vão a professor: o par do corpus atual é mantido.
"""
import argparse
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comum import OUT, amostra_estratificada, gravar_jsonl  # noqa: E402

APPS_VALIDOS = ("reforma", "quimica", "achavaga")


def estrato(caso: dict) -> tuple:
    """Estrato da amostra: tipo e idioma; na Química também com/sem contexto e a família do registro (prefixo do id: co, ct, se, sp, xq...)."""
    return (caso["tipo"], caso["idioma"], bool(caso.get("tem_contexto", True)), caso.get("familia", ""))


def estrato_fino(caso: dict) -> tuple:
    """Amostra do corpus completo da Química: tipo, idioma, TIPO DE PERGUNTA (o molde que gerou o registro) e TEMA do dataset."""
    return (caso["tipo"], caso["idioma"], caso.get("molde", ""), caso.get("tema", ""))


# Fração da amostra fina por (tipo, idioma); os grupos que não estão aqui (segurança em en/es/de/fr) dividem o resto por igual.
COTAS_FINAS = {("conceito", "pt-BR"): 0.53, ("seguranca", "pt-BR"): 0.255}


def amostra_fina(itens: list, n: int) -> list:
    """Cota por (tipo, idioma) e, dentro de cada grupo, rodízio por tipo de pergunta (molde) e tema: nenhum tema ou molde domina, e os
    idiomas minoritários não somem. Determinística. O que um grupo não preenche é redistribuído pelo rodízio geral."""
    grupos = {}
    for it in itens:
        grupos.setdefault((it["tipo"], it["idioma"]), []).append(it)
    outros = [g for g in sorted(grupos) if g not in COTAS_FINAS]
    resto = max(0.0, 1.0 - sum(v for g, v in COTAS_FINAS.items() if g in grupos))
    sel = []
    for g in sorted(grupos):
        cota = COTAS_FINAS.get(g, resto / len(outros) if outros else 0.0)
        sel.extend(amostra_estratificada(grupos[g], int(round(n * cota)), estrato_fino))
    if len(sel) < n:
        ja = {i["id"] for i in sel}
        sel.extend(amostra_estratificada([i for i in itens if i["id"] not in ja], n - len(sel), estrato_fino))
    return sel[:n]


def escolher(itens: list, n: int, max_protegidos: int, tipos_protegidos=("recusa",)) -> list:
    """Amostra estratificada com no máximo `max_protegidos` recusas (elas não gastam chamada, mas também não medem professor)."""
    prot = [i for i in itens if i["tipo"] in tipos_protegidos]
    resto = [i for i in itens if i["tipo"] not in tipos_protegidos]
    p = amostra_estratificada(prot, min(max_protegidos, n), estrato)
    return amostra_estratificada(resto, n - len(p), estrato) + p


def exportar(app: str, n: int | None, lado: str | None, max_protegidos: int = 3, so_com_contexto: bool = False, fino: bool = False) -> tuple:
    if app == "reforma":
        import casos_reforma as m
        itens = m.candidatos()
        sel = itens if n is None else escolher(itens, n, max_protegidos)
        return m.exportar(sel)
    if app == "quimica":
        import casos_quimica as m
        itens, core = m.candidatos()
        if lado:
            itens = [i for i in itens if i["lado"] in lado.split(",")]
        for i in itens:
            i["tem_contexto"] = bool(i["context"] or i["trechos"])
            i["familia"] = i["id"].split(":", 1)[1].split("-", 1)[0]
        if so_com_contexto:  # recusas e casos sem contexto ficam com o corpus atual: nem entram na amostra dos professores
            itens = [i for i in itens if i["tem_contexto"] and i["tipo"] != "recusa"]
        if n is None:
            sel = itens
        elif fino:
            sel = amostra_fina(itens, n)
        else:
            sel = escolher(itens, n, max_protegidos)
        return m.exportar(sel, core)
    if app == "achavaga":
        import casos_achavaga as m
        itens = m.candidatos()
        sel = itens if n is None else escolher(itens, n, 0, tipos_protegidos=())
        return m.exportar(sel)
    raise SystemExit(f"app desconhecido: {app}")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--app", required=True, choices=APPS_VALIDOS)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--n", type=int, help="tamanho da amostra estratificada (piloto)")
    g.add_argument("--todos", action="store_true", help="todos os casos (corpus completo)")
    ap.add_argument("--lado", help="só Química: treino, holdout, extras (lista com vírgula). Piloto: holdout,extras")
    ap.add_argument("--max-protegidos", type=int, default=3)
    ap.add_argument("--so-com-contexto", action="store_true", help="só Química: só casos com contexto ou trechos, sem recusas")
    ap.add_argument("--estrato-fino", action="store_true", help="só Química: amostra por tipo, idioma, tipo de pergunta (molde) e tema")
    ap.add_argument("--rotulo", default="", help="sufixo do arquivo de saída (ex.: piloto, completo)")
    ap.add_argument("--out", default=str(OUT / "casos"))
    a = ap.parse_args(argv)

    casos, fora = exportar(a.app, None if a.todos else a.n, a.lado, a.max_protegidos, a.so_com_contexto, a.estrato_fino)
    nome = a.app + (f".{a.rotulo}" if a.rotulo else "")
    gravar_jsonl(Path(a.out) / f"{nome}.jsonl", casos)
    gravar_jsonl(Path(a.out) / f"{nome}.fora.jsonl", fora)
    cont = Counter((c["tipo"], c["idioma"], "protegido" if c["protegido"] else "professor") for c in casos)
    for k in sorted(cont):
        print(f"  {k[0]:<16} {k[1]:<6} {k[2]:<10} {cont[k]}")
    print(f"{a.app}: {len(casos)} casos ({sum(1 for c in casos if not c['protegido'])} para os professores, "
          f"{sum(1 for c in casos if c['protegido'])} protegidos), {len(fora)} de fora -> {Path(a.out) / (nome + '.jsonl')}")
    return 0 if casos else 1


if __name__ == "__main__":
    sys.exit(main())
