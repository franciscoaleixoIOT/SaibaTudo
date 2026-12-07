# -*- coding: utf-8 -*-
"""Coleta resumos abertos (estritamente CC BY 4.0) de periódicos brasileiros de química no SciELO
via API aberta do OpenAlex (2 requisições rápidas, sem bloqueio):
- Química Nova (SBQ, ISSN 0100-4042, somente ano >= 2017 — pós fascículo 39-9, ver docs/FONTES_E_LICENCAS.md §1)
- Polímeros: Ciência e Tecnologia (ABPol, ISSN 0104-1428, CC BY 4.0)

Cada registro confere licença explícita `cc-by` (sem NC/ND) e grava crédito aos autores, título, revista, ano e DOI oficial.
"""
import re

import coleta_textos as T
import coleta_wikimedia as WM
import quimica_util as Q

API_OPENALEX = "https://api.openalex.org/works"
LICENCA = "CC BY 4.0"

REVISTAS = [
    {
        "fonte_id": "scielo-qn",
        "nome": "Química Nova (SBQ / SciELO)",
        "issn": "0100-4042",
        "ano_min": 2017,
    },
    {
        "fonte_id": "scielo-polimeros",
        "nome": "Polímeros (ABPol / SciELO)",
        "issn": "0104-1428",
        "ano_min": 2000,
    },
]

_MARCAS_PT = re.compile(r"\b(?:para|como|entre|sobre|pelo|pela|tamb[eé]m|neste|nesta|foram|s[aã]o|atrav[eé]s|qu[ií]mica|pol[ií]meros?|propriedades|aplica[cç][oõ]es|solu[cç][aã]o|an[aá]lise)\b", re.I)


def reconstruir_abstract(inv_idx: dict) -> str:
    """Reconstrói o texto do resumo a partir do `abstract_inverted_index` do OpenAlex."""
    if not isinstance(inv_idx, dict) or not inv_idx:
        return ""
    pares = []
    for palavra, posicoes in inv_idx.items():
        if not isinstance(posicoes, list):
            continue
        for pos in posicoes:
            if isinstance(pos, int):
                pares.append((pos, str(palavra)))
    if not pares:
        return ""
    pares.sort(key=lambda x: x[0])
    texto = " ".join(w for _, w in pares)
    texto = re.sub(r"<[^>]+>", " ", texto)
    return T.limpar(texto)


def _cortar_frase(texto: str, maximo: int = 1450) -> str:
    texto = texto.strip()
    if len(texto) <= maximo:
        return texto
    corte = texto.rfind(". ", 0, maximo)
    if corte > maximo * 0.5:
        return texto[: corte + 1].strip()
    return texto[: maximo - 1].rstrip() + "…"


def _licenca_ok(work: dict) -> bool:
    for loc_key in ("primary_location", "best_oa_location"):
        loc = work.get(loc_key) or {}
        lic = str(loc.get("license") or "").strip().lower()
        if lic == "cc-by":
            return True
    return False


def _eh_portugues(titulo: str, resumo: str) -> bool:
    amostra = f"{titulo} {resumo[:600]}"
    return len(_MARCAS_PT.findall(amostra)) >= 3


def _autores(work: dict) -> str:
    nomes = []
    for a in (work.get("authorships") or [])[:4]:
        nm = ((a or {}).get("author") or {}).get("display_name") or ""
        nm = nm.strip()
        if nm:
            nomes.append(nm)
    if not nomes:
        return "Autores da revista"
    if len(work.get("authorships") or []) > 4:
        return ", ".join(nomes) + " et al."
    return ", ".join(nomes)


def coletar_revista(http, revista: dict, hoje: str, maximo: int = 40, log=print):
    """Coleta até `maximo` resumos em português sob CC BY 4.0 de uma revista do SciELO via OpenAlex."""
    regs, vistos_slug = [], set()
    filtro = (
        f"primary_location.source.issn:{revista['issn']},"
        f"primary_location.license:cc-by,"
        f"publication_year:>{revista['ano_min'] - 1},"
        f"has_abstract:true"
    )
    params = {
        "filter": filtro,
        "sort": "cited_by_count:desc",
        "per-page": "100",
        "select": "id,doi,title,publication_year,authorships,abstract_inverted_index,primary_location,best_oa_location,keywords",
    }
    r = http.get(API_OPENALEX, params=params, cabecalhos={"Accept": "application/json"})
    if r.status != 200:
        log(f"  [{revista['fonte_id']}] OpenAlex HTTP {r.status}")
        return regs
    works = (r.json() or {}).get("results") or []
    for w in works:
        if len(regs) >= maximo:
            break
        if not _licenca_ok(w):
            continue
        ano = int(w.get("publication_year") or 0)
        if ano and ano < revista["ano_min"]:
            continue
        titulo = T.limpar(re.sub(r"<[^>]+>", " ", str(w.get("title") or "")))
        resumo = reconstruir_abstract(w.get("abstract_inverted_index"))
        if not titulo or len(resumo) < 180 or not _eh_portugues(titulo, resumo):
            continue
        resumo = _cortar_frase(resumo, 1450)
        if not 30 <= len(resumo) <= 1550:
            continue
        doi_raw = str(w.get("doi") or "").strip()
        url = doi_raw if doi_raw.startswith("https://") else (f"https://doi.org/{doi_raw}" if doi_raw else (w.get("primary_location") or {}).get("landing_page_url") or "")
        if not url:
            continue
        autores = _autores(w)
        kws = []
        for k in w.get("keywords") or []:
            kw = T.limpar(str((k or {}).get("display_name") or "")).lower()
            if 2 <= len(kw) <= 60 and kw not in kws:
                kws.append(kw)
        if not kws:
            kws = [titulo.lower()[:60]]
        base = WM.slug(titulo)[:52] or "artigo"
        slug_unico = base
        n = 2
        while slug_unico in vistos_slug:
            slug_unico = f"{base}-{n}"
            n += 1
        vistos_slug.add(slug_unico)
        reg = {
            "_arquivo": f"{slug_unico}.json",
            "_chave": slug_unico,
            "id": f"{revista['fonte_id']}-{slug_unico}",
            "fonte": revista["nome"],
            "licenca": LICENCA,
            "url": url,
            "urlArtigo": url,
            "capitulo": f"{revista['nome']} ({ano})" if ano else revista["nome"],
            "secao": "Resumo científico (CC BY 4.0)",
            "titulo": titulo,
            "textoOriginal": resumo,
            "textoPt": resumo,
            "traducao": "não se aplica (original em português)",
            "idioma": "pt",
            "autores": autores,
            "doi": doi_raw or None,
            "palavrasChave": kws[:8],
            "entidades": {"elementos": [], "compostos": []},
            "fontes": [Q.fonte(f"{autores} ({ano}) — {revista['nome']}: {titulo}", url, LICENCA, hoje)],
            "tipo": "artigo",
        }
        regs.append(reg)
    log(f"  [{revista['fonte_id']}] {len(regs)} resumos em português (CC BY 4.0)")
    return regs


def coletar_scielo(http, hoje: str, por_revista: int = 40, log=print):
    """Devolve {fonte_id: [registros]} para todas as revistas CC BY 4.0 configuradas."""
    saida = {}
    for rev in REVISTAS:
        regs = coletar_revista(http, rev, hoje, maximo=por_revista, log=log)
        if regs:
            saida[rev["fonte_id"]] = regs
    return saida
