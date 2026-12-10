# -*- coding: utf-8 -*-
"""Coleta resumos abertos (estritamente CC BY 4.0) de periódicos brasileiros de química no SciELO
via API aberta do OpenAlex (uma requisição por revista, sem bloqueio):
- Química Nova (SBQ, ISSN 0100-4042, somente ano >= 2017 — pós fascículo 39-9, ver docs/FONTES_E_LICENCAS.md §1);
  artigos de ensino (education) são detectados e priorizados na seleção.
- Polímeros: Ciência e Tecnologia (ABPol, ISSN 0104-1428, CC BY 4.0)
- Journal of the Brazilian Chemical Society (SBQ, ISSN 0103-5053, CC BY a partir do fascículo 26-9/2015;
  somente ano >= 2016, o primeiro ano inteiro sob CC BY — docs/FONTES_E_LICENCAS.md §1.1)

Cada registro confere licença explícita `cc-by` (sem NC/ND) e grava crédito aos autores, título, revista, ano e DOI oficial.
Filtro opcional por tema: as chaves de `dataset/topicos.json` (somente leitura) casadas com título/keywords; artigos de
ensino da QN passam mesmo sem tema casado.
"""
import json
import re
from pathlib import Path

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
        "ensino": True,
    },
    {
        "fonte_id": "scielo-polimeros",
        "nome": "Polímeros (ABPol / SciELO)",
        "issn": "0104-1428",
        "ano_min": 2000,
    },
    {
        "fonte_id": "scielo-jbcs",
        "nome": "Journal of the Brazilian Chemical Society (SBQ / SciELO)",
        "issn": "0103-5053",
        "ano_min": 2016,
    },
]

_MARCAS_PT = re.compile(r"\b(?:para|como|entre|sobre|pelo|pela|tamb[eé]m|neste|nesta|foram|s[aã]o|atrav[eé]s|qu[ií]mica|pol[ií]meros?|propriedades|aplica[cç][oõ]es|solu[cç][aã]o|an[aá]lise)\b", re.I)
_MARCAS_ENSINO = re.compile(
    r"\b(?:ensino|educa[cç][aã]o|education|educational|did[aá]tic[ao]s?|aprendizagem|aprendizado|licenciatura|"
    r"forma[cç][aã]o de professores|divulga[cç][aã]o cient[ií]fica|sequ[eê]ncia did[aá]tica|jogos? did[aá]ticos?|"
    r"material did[aá]tico|pr[aá]tica pedag[oó]gica|experimenta[cç][aã]o|ensino m[eé]dio|ensino fundamental|"
    r"ensino superior|gradua[cç][aã]o|p[oó]s-gradua[cç][aã]o|teaching|learning)\b", re.I)


def ler_chaves_topicos(caminho):
    """{chave normalizada: [ids de tema]} de dataset/topicos.json (somente leitura; nunca edita o arquivo)."""
    d = json.loads(Path(caminho).read_text(encoding="utf-8"))
    chaves = {}
    for area in d.get("areas", []):
        for tema in area.get("temas", []):
            for c in tema.get("chaves", []):
                k = Q.norm(c)
                if k:
                    chaves.setdefault(k, []).append(tema["id"])
    return chaves


def temas_do_texto(texto, chaves_por_tema):
    """Ids de tema cujas chaves casam com o texto (normalizado; palavra inteira para chaves de uma palavra)."""
    t = Q.norm(texto)
    temas = []
    for chave, ids in chaves_por_tema.items():
        padrao = re.escape(chave) if " " in chave else r"\b" + re.escape(chave) + r"\b"
        if re.search(padrao, t):
            temas.extend(ids)
    return sorted(set(temas))


def temas_do_artigo(titulo, palavras_chave, chaves_por_tema):
    return temas_do_texto(f"{titulo} {' '.join(palavras_chave)}", chaves_por_tema)


def _eh_ensino(titulo, resumo, kws):
    if _MARCAS_ENSINO.search(f"{titulo} {' '.join(kws)}"):
        return True
    return len(_MARCAS_ENSINO.findall(resumo[:800])) >= 2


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


def coletar_revista(http, revista: dict, hoje: str, maximo: int = 80, log=print, chaves_por_tema=None):
    """Coleta até `maximo` resumos em português sob CC BY 4.0 de uma revista do SciELO via OpenAlex.

    `chaves_por_tema` (de ler_chaves_topicos): filtra por tema casado com título/keywords; artigos de ensino da QN
    passam mesmo sem tema. Com ensino detectado, os artigos de ensino vêm primeiro na seleção."""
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
        ensino = bool(revista.get("ensino")) and _eh_ensino(titulo, resumo, kws)
        temas = temas_do_artigo(titulo, kws, chaves_por_tema) if chaves_por_tema else []
        if chaves_por_tema and not temas and not ensino:
            continue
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
            "temas": temas,
            "ensino": ensino,
            "entidades": {"elementos": [], "compostos": []},
            "fontes": [Q.fonte(f"{autores} ({ano}) — {revista['nome']}: {titulo}", url, LICENCA, hoje)],
            "tipo": "artigo",
        }
        regs.append(reg)
    regs.sort(key=lambda r: not r["ensino"])
    regs = regs[:maximo]
    log(f"  [{revista['fonte_id']}] {len(regs)} resumos em português (CC BY 4.0"
        + (f", {sum(1 for r in regs if r['ensino'])} de ensino" if revista.get("ensino") else "") + ")")
    return regs


def coletar_scielo(http, hoje: str, por_revista: int = 80, log=print, topicos_json=None):
    """Devolve {fonte_id: [registros]} para todas as revistas CC BY 4.0 configuradas.

    `topicos_json`: caminho de dataset/topicos.json (somente leitura) para o filtro por tema."""
    chaves_por_tema = None
    if topicos_json and Path(topicos_json).exists():
        chaves_por_tema = ler_chaves_topicos(topicos_json)
    saida = {}
    for rev in REVISTAS:
        regs = coletar_revista(http, rev, hoje, maximo=por_revista, log=log, chaves_por_tema=chaves_por_tema)
        if regs:
            saida[rev["fonte_id"]] = regs
    return saida
