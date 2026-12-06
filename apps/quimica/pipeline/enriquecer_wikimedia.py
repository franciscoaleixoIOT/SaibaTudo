# -*- coding: utf-8 -*-
"""Enriquece incrementalmente o pacote assinado `data/quimica/` com novos conceitos abertos da Wikipédia
(pt, en, es, de, fr — CC BY-SA 4.0) e livros adicionais do Wikilivros em português (CC BY-SA 4.0),
sem precisar refazer a coleta completa do PubChem. Regrava `textos/index.json`, `manifest.json` e `manifest.sig`
e executa `build.validar(...)` no final."""
import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import build as B  # noqa: E402
import coleta_wikimedia as WM  # noqa: E402
import wikidata as W  # noqa: E402
from common import IDIOMAS, WIKI_POR_IDIOMA, dump_json, sha256_file  # noqa: E402
from http_cache import HttpCache, PASTA_CACHE  # noqa: E402
from sign import assinar  # noqa: E402

SECOES_FINAIS = re.compile(
    r"\n={2,}\s*(?:Ver tamb[eé]m|Refer[eê]ncias|Liga[cç][oõ]es externas|Bibliografia|Notas|"
    r"See also|References|External links|Further reading|Notes|"
    r"V[eé]ase tambi[eé]n|Referencias|Enlaces externos|"
    r"Siehe auch|Einzelnachweise|Weblinks|Literatur|"
    r"Voir aussi|R[eé]f[eé]rences|Liens externes|Bibliographie)\s*={2,}.*$",
    re.I | re.S,
)


DESTAQUES_COMPLETOS = {
    "Água régia", "Água pesada", "Água dura", "Água de cal", "Solução piranha", "Gelo seco",
    "Solução de Fehling", "Reagente de Tollens", "Reagente de Benedict", "Reagente de Grignard",
    "Processo Haber-Bosch", "Processo Ostwald", "Processo Solvay", "Processo de contato",
    "Reação de Diels-Alder", "Reação de Friedel-Crafts", "Reação de Wittig", "Condensação aldólica",
    "Equação de van der Waals", "Ciclo de Carnot", "Lei de Beer-Lambert", "Teoria do campo cristalino",
}


def paginas_ricas(http, titulos, idioma="pt-BR", max_chars=2600, completos=None):
    """Usa `paginas_intro` em lotes de 20 (todas as páginas cobertas) e, para os títulos em `completos`,
    busca também as seções iniciais (1 página por requisição, limite da API MediaWiki para `prop=extracts` sem `exintro`)."""
    saida = WM.paginas_intro(http, titulos, idioma=idioma)
    alvos = [t for t in titulos if completos and t in completos and saida.get(t) and not WM.e_desambiguacao(saida[t])]
    for t in alvos:
        pg = saida[t]
        d = WM.api(
            http,
            WM.api_wikipedia(idioma),
            {
                "action": "query",
                "prop": "extracts|revisions|info|pageprops",
                "explaintext": 1,
                "exchars": max_chars,
                "rvprop": "ids",
                "inprop": "url",
                "ppprop": "disambiguation|wikibase_item",
                "redirects": 1,
                "titles": pg["title"],
            },
        )
        pgs = d.get("query", {}).get("pages", [])
        full = pgs[0] if pgs else None
        if full and not full.get("missing") and len(full.get("extract") or "") > len(pg.get("extract") or ""):
            ext = SECOES_FINAIS.sub("", full.get("extract") or "").strip()
            ext = re.sub(r"\n={2,6}\s*([^=\n]+?)\s*={2,6}\n", r"\n\1: ", ext)
            saida[t] = dict(full, extract=ext)
    return saida


def carregar_lotes_pasta(pasta_dir: Path):
    regs = []
    if not pasta_dir.is_dir():
        return regs
    for arq in sorted(pasta_dir.glob("lote-*.json")):
        regs.extend(json.loads(arq.read_text(encoding="utf-8")))
    return regs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(B.OUT_PADRAO))
    ap.add_argument("--cache", default=str(PASTA_CACHE))
    ap.add_argument("--assinar-com", required=True)
    ap.add_argument("--incluir-wikilivros", action="store_true")
    args = ap.parse_args()

    out = Path(args.out)
    agora = datetime.now(timezone.utc)
    hoje = agora.strftime("%Y-%m-%d")
    http = HttpCache(Path(args.cache))

    # 1. Carrega registros existentes de todas as fontes em textos/
    index_atual = json.loads((out / B.INDEX_TEXTOS).read_text(encoding="utf-8"))
    por_fonte = {}
    idioma_por_fonte = {}
    for lote in index_atual["lotes"]:
        f = lote["fonte"]
        idioma_por_fonte[f] = lote["idioma"]
        if f not in por_fonte:
            por_fonte[f] = carregar_lotes_pasta(out / "textos" / f)

    pt_regs = por_fonte.get("wikipedia-pt", [])
    titulos_existentes = {WM.slug(r.get("titulo") or "") for r in pt_regs}
    ids_existentes_pt = {r["id"] for r in pt_regs}
    usados_pt = {WM.slug(r.get("titulo") or "") for r in pt_regs}

    # 2. Identifica novos títulos em FIXOS_CONCEITOS
    faltando = [t for t in WM.FIXOS_CONCEITOS if WM.slug(t) not in titulos_existentes]
    print(f"FIXOS_CONCEITOS: {len(WM.FIXOS_CONCEITOS)} total | {len(faltando)} novos a coletar em pt.wikipedia.org")

    novos_conceitos_qid = []
    novos_pt = 0
    if faltando:
        paginas = paginas_ricas(http, faltando, idioma="pt-BR", max_chars=2600, completos=DESTAQUES_COMPLETOS)
        vistos_pid = set()
        for t in faltando:
            pg = paginas.get(t)
            if not pg or WM.e_desambiguacao(pg) or pg["pageid"] in vistos_pid:
                continue
            if WM.slug(pg["title"]) in titulos_existentes:
                continue
            vistos_pid.add(pg["pageid"])
            rs, _ = WM.registros_pagina(
                pg, "pt.wikipedia.org", WM.NOME_WP, "wikipedia-pt", hoje,
                usados=usados_pt,
                palavras=list(dict.fromkeys([pg["title"].lower(), t.lower()])),
                extra={"tipo": "conceito"},
            )
            rs = [r for r in rs if r["id"] not in ids_existentes_pt]
            if rs:
                pt_regs.extend(rs)
                for r in rs:
                    ids_existentes_pt.add(r["id"])
                titulos_existentes.add(WM.slug(pg["title"]))
                novos_pt += len(rs)
                qid = WM.qid_da_pagina(pg)
                if qid:
                    novos_conceitos_qid.append({"qid": qid, "chave": t, "tituloPt": pg["title"]})
    por_fonte["wikipedia-pt"] = pt_regs
    print(f"  [wikipedia-pt] +{novos_pt} novos trechos ({len(novos_conceitos_qid)} novos conceitos com QID)")

    # 3. Coleta os mesmos novos conceitos nos outros idiomas (en, es, de, fr) via sitelinks do Wikidata
    outros_idiomas = [i for i in IDIOMAS if i != "pt-BR"]
    if novos_conceitos_qid:
        ent = W.entidades(http, [c["qid"] for c in novos_conceitos_qid], outros_idiomas, log=print)
        for idioma in outros_idiomas:
            lang = WIKI_POR_IDIOMA[idioma]
            fonte = f"wikipedia-{lang}"
            regs = por_fonte.get(fonte, [])
            usados = {WM.slug(r.get("titulo") or "") for r in regs}
            ids_ex = {r["id"] for r in regs}
            titulos_lang = [ent[c["qid"]]["artigos"][idioma] for c in novos_conceitos_qid if c["qid"] in ent and ent[c["qid"]].get("artigos", {}).get(idioma)]
            titulos_lang = sorted({t for t in titulos_lang if WM.slug(t) not in usados})
            ad = 0
            if titulos_lang:
                pgs = paginas_ricas(http, titulos_lang, idioma=idioma, max_chars=2400)
                vistos = set()
                for t in titulos_lang:
                    pg = pgs.get(t)
                    if not pg or WM.e_desambiguacao(pg) or pg["pageid"] in vistos:
                        continue
                    vistos.add(pg["pageid"])
                    rs, _ = WM.registros_pagina(
                        pg, WM.host_wikipedia(idioma), WM.NOME_WP_POR_IDIOMA[idioma], fonte, hoje,
                        usados=usados, idioma=idioma,
                        palavras=[pg["title"].lower()],
                        extra={"tipo": "conceito"},
                    )
                    rs = [r for r in rs if r["id"] not in ids_ex]
                    if rs:
                        regs.extend(rs)
                        for r in rs:
                            ids_ex.add(r["id"])
                        ad += len(rs)
            por_fonte[fonte] = regs
            idioma_por_fonte[fonte] = idioma
            print(f"  [{fonte}] +{ad} novos trechos")

    # 4. Opcional: livros extras de Wikilivros em português (CC BY-SA 4.0)
    if args.incluir_wikilivros:
        wb_regs = por_fonte.get("wikibooks-pt", [])
        caps_exist = {r.get("capitulo") for r in wb_regs}
        ids_wb = {r["id"] for r in wb_regs}
        usados_wb = {WM.slug(r.get("titulo") or "") for r in wb_regs}
        ad_wb = 0
        for livro in WM.LIVROS_WIKILIVROS:
            if livro in caps_exist:
                continue
            titulos = WM.paginas_do_livro(http, livro)
            for t in titulos[:40]:
                d = WM.api(http, WM.API_WB, {
                    "action": "query", "prop": "extracts|revisions|info", "explaintext": 1,
                    "rvprop": "ids", "inprop": "url", "redirects": 1, "titles": t,
                })
                pgs = d.get("query", {}).get("pages", [])
                pg = pgs[0] if pgs else None
                if not pg or pg.get("missing") or len(pg.get("extract") or "") < 250 or t == livro or not WM.tem_prosa(pg["extract"]):
                    continue
                unid = WM.unidades_wikitexto(pg["extract"], pg["title"])
                rs, _ = WM.registros_pagina(
                    pg, "pt.wikibooks.org", WM.NOME_WB, "wikibooks-pt", hoje, usados=usados_wb,
                    palavras=[livro.lower(), pg["title"].lower()], capitulo=livro,
                    secao=pg["title"], unidades=unid, extra={"tipo": "livro"},
                )
                rs = [r for r in rs if r["id"] not in ids_wb]
                if rs:
                    wb_regs.extend(rs)
                    for r in rs:
                        ids_wb.add(r["id"])
                    ad_wb += len(rs)
            print(f"  [wikibooks-pt] {livro}: {len(titulos)} páginas verificadas")
        por_fonte["wikibooks-pt"] = wb_regs
        print(f"  [wikibooks-pt] +{ad_wb} novos trechos")

    # 5. Regrava lotes de textos e textos/index.json
    novo_indice = B.novo_indice_textos()
    rels_textos = []
    n_textos = {}
    for fonte in sorted(por_fonte):
        pasta = out / "textos" / fonte
        if pasta.is_dir():
            for antigo in pasta.glob("lote-*.json"):
                antigo.unlink()
        regs = por_fonte[fonte]
        idioma = idioma_por_fonte.get(fonte, "pt-BR")
        rels_textos.extend(B.escrever_lotes(out, fonte, regs, idioma, novo_indice))
        n_textos[fonte] = len(regs)
    novo_indice["lotes"].sort(key=lambda l: l["caminho"])
    rels_textos.append(B.escrever_json(out, B.INDEX_TEXTOS, novo_indice))

    # 6. Atualiza manifest.json preservando metadados/cliente e assina manifest.sig
    manifest = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
    arquivos = {k: v for k, v in manifest["files"].items() if not k.startswith("textos/")}
    for rel in sorted(set(rels_textos)):
        p = out / rel
        arquivos[rel] = {"bytes": p.stat().st_size, "sha256": sha256_file(p)}
    arquivos = dict(sorted(arquivos.items()))
    h = hashlib.sha256("".join(f"{k}:{v['sha256']}" for k, v in arquivos.items()).encode()).hexdigest()[:12]
    textos_por_idioma = {}
    for lote in novo_indice["lotes"]:
        textos_por_idioma[lote["idioma"]] = textos_por_idioma.get(lote["idioma"], 0) + len(lote["trechos"])
    manifest["version"] = f"{agora.strftime('%Y%m%dT%H%M%SZ')}-{h}"
    manifest["generatedAt"] = agora.strftime("%Y-%m-%dT%H:%M:%SZ")
    manifest["files"] = arquivos
    manifest["contagens"]["textos"] = sum(n_textos.values())
    manifest["contagens"]["textosPorFonte"] = n_textos
    manifest["contagens"]["textosPorIdioma"] = {i: textos_por_idioma[i] for i in IDIOMAS if i in textos_por_idioma}
    manifest["contagens"]["lotesDeTextos"] = len(novo_indice["lotes"])
    dump_json(out / "manifest.json", manifest, indent=2)
    assinar(out / "manifest.json", Path(args.assinar_com))

    erros = B.validar(out)
    if erros:
        print("ERROS DE VALIDAÇÃO:", erros[:20])
        sys.exit(2)
    print(f"OK! Pacote enriquecido e assinado: {manifest['version']} | textos={manifest['contagens']['textos']} | lotes={manifest['contagens']['lotesDeTextos']}")


if __name__ == "__main__":
    main()
