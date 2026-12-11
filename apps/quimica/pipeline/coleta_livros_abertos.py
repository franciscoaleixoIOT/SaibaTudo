# -*- coding: utf-8 -*-
"""
Trechos de livros abertos aprovados (docs/FONTES_E_LICENCAS.md §6; catálogo em livros_abertos.json).

PDF -> texto por página (pypdf) -> seções -> trechos de 400 a 1.200 caracteres (coleta_textos.empacotar).
Antes de extrair qualquer trecho, a licença é conferida DENTRO do PDF (ficha catalográfica/créditos das
primeiras páginas): sem licença legível, licença diferente da catalogada, ou cláusula NC/ND/anti-IA, o
livro é recusado e o motivo vai para as stats. O PDF nunca é re-hospedado: cada trecho leva a url da obra,
a página do PDF (1-based), a licença, a atribuição e os temas casados de dataset/topicos.json (leitura).

Download pelo HttpCache (urllib, User-Agent identificado, cache em pipeline/.cache, espera por host).
pypdf é dependência opcional (import guardado): sem ele o coletor reporta e não extrai nada.
Este módulo não roda coleta sozinho; é chamado pelo pipeline de textos com o http do build.
"""
import io
import json
import re
import urllib.parse
from pathlib import Path

import coleta_scielo as SC
import coleta_textos as T
import coleta_wikimedia as WM
import quimica_util as Q

try:
    from pypdf import PdfReader
except ImportError:
    PdfReader = None

CATALOGO = Path(__file__).resolve().parent / "livros_abertos.json"
LICENCAS_GATE = {"CC BY 4.0", "CC BY-SA 4.0"}
# decisões do mantenedor, obra a obra (FONTES_E_LICENCAS §6.1): a licença só vale para o id listado
EXCECOES_POR_OBRA = {("educapes-203562", "CC BY 3.0 BR")}
PAGINAS_FICHA = 8

_CC = re.compile(r"\b(?:creative\s+commons|cc)\b", re.I)
_BY = re.compile(r"\bby\b|atribui[cç][aã]o|attribution", re.I)
_SA = re.compile(r"by-sa|share\s*-?\s*alike|compartilha\s*-?\s*igual|compartilhamento pela mesma licen[cç]a", re.I)
_VERSAO = re.compile(r"\b(?:creative\s+commons|cc)\b.{0,100}?(\d\.\d)", re.I)
_NC_ND = re.compile(
    r"non\s*-?\s*commercial|n[aã]o\s*-?\s*comercial|by-nc|nc-sa|no\s*-?\s*derivatives|sem\s*-?\s*deriva|by-nd|noderiv", re.I)
_ANTI_IA = re.compile(
    r"training of (?:large )?language models|ingested into large language models|treinamento de modelos de linguagem|"
    r"modelos de linguagem de grande porte|intelig[eê]ncia artificial generativa", re.I)
_BOILERPLATE = re.compile(
    r"creative commons|ficha catalogr[aá]fica|cataloga[cç][aã]o na fonte|\bisbn\b|todos os direitos reservados|"
    r"all rights reserved", re.I)
_SECOES_FORA = re.compile(
    r"^(?:sum[aá]rio|[ií]ndice|refer[eê]ncias|bibliografia|ficha catalogr[aá]fica|cr[eé]ditos|expediente|"
    r"agradecimentos|capa|folha de rosto|licen[cç]a)\b", re.I)
_CABECALHO = re.compile(r"^(?:cap[ií]tulo|unidade|se[cç][aã]o|parte|m[oó]dulo|tema)\b", re.I)
_NUMERADO = re.compile(r"^\d{1,2}(?:\.\d{1,2}){0,2}[\s.)–-]+\S")


def ler_catalogo(caminho=None):
    d = json.loads(Path(caminho or CATALOGO).read_text(encoding="utf-8"))
    return d.get("livros", [])


def detectar_licenca(texto):
    """Família/versão CC detectada num texto de ficha ('CC BY 4.0', 'CC BY-SA 4.0', ...); NC/ND/anti-IA ou sem licença -> None."""
    t = T.limpar(texto or "")
    if not _CC.search(t) or not _BY.search(t):
        return None
    if _NC_ND.search(t) or _ANTI_IA.search(t):
        return None
    m = _VERSAO.search(t)
    if not m:
        return None
    return f"CC BY-SA {m.group(1)}" if _SA.search(t) else f"CC BY {m.group(1)}"


def conferir_licenca(paginas, esperada):
    """Confere a licença nas primeiras páginas do PDF (ficha catalográfica). Devolve {ok, detectada, pagina, motivo}.

    Licença portada ("CC BY 3.0 BR"): a ficha costuma trazer "Atribuição 3.0 Brasil (CC BY 3.0)"; família e versão têm de bater,
    o sufixo do país do catálogo não é exigido no texto da ficha."""
    esperada_sem_pais = re.sub(r"\s+[A-Z]{2}$", "", esperada or "")
    for numero, texto in paginas[:PAGINAS_FICHA]:
        t = T.limpar(texto or "")
        if _CC.search(t) and (_NC_ND.search(t) or _ANTI_IA.search(t)):
            return {"ok": False, "detectada": None, "pagina": numero,
                    "motivo": "cláusula restritiva (NC/ND/anti-IA) dentro do PDF"}
        detectada = detectar_licenca(texto)
        if detectada is None:
            continue
        if detectada in (esperada, esperada_sem_pais):
            return {"ok": True, "detectada": detectada, "pagina": numero, "motivo": ""}
        return {"ok": False, "detectada": detectada, "pagina": numero,
                "motivo": f"licença do PDF ({detectada}) difere da catalogada ({esperada})"}
    return {"ok": False, "detectada": None, "pagina": None,
            "motivo": "licença não encontrada nas primeiras páginas do PDF"}


def extrair_paginas(corpo):
    """[(numero 1-based, texto)] do PDF. Levanta RuntimeError se pypdf indisponível ou o PDF for ilegível."""
    if PdfReader is None:
        raise RuntimeError("pypdf indisponível (pip install pypdf)")
    leitor = PdfReader(io.BytesIO(corpo))
    paginas = []
    for i, pg in enumerate(leitor.pages, 1):
        try:
            texto = pg.extract_text() or ""
        except Exception:  # noqa: BLE001
            texto = ""
        paginas.append((i, texto))
    return paginas


def metadados_pdf(corpo):
    """Título e autor dos metadados do PDF (apoio à atribuição quando o catálogo não traz o autor)."""
    if PdfReader is None:
        return {}
    try:
        meta = PdfReader(io.BytesIO(corpo)).metadata or {}
        return {"titulo": str(meta.get("/Title") or "").strip() or None,
                "autor": str(meta.get("/Author") or "").strip() or None}
    except Exception:  # noqa: BLE001
        return {}


def descobrir_pdf(http, livro):
    """Link de download do PDF na página da obra (OJS: catalog/download/...; DSpace: bitstream; ou .pdf)."""
    r = http.get(livro["url"])
    if r.status != 200:
        raise RuntimeError(f"página da obra devolveu HTTP {r.status}")
    for m in re.finditer(r"href=[\"']([^\"']+)[\"']", r.texto("utf-8")):
        href = m.group(1)
        if re.search(r"catalog/download/|/bitstream/|\.pdf(?:$|[?#])", href, re.I):
            return urllib.parse.urljoin(livro["url"], href)
    raise RuntimeError("link de PDF não encontrado na página da obra")


def _eh_titulo(linha):
    l = linha.strip()
    if not 3 <= len(l) <= 90 or l.endswith((".", ",", ";")):
        return False
    if re.match(r"^(?:isbn|doi|issn)\b", l, re.I):
        return False
    if _CABECALHO.match(l):
        return True
    if _NUMERADO.match(l) and len(l.split()) <= 12:
        return True
    return l.isupper() and len(l.split()) <= 12 and bool(re.search(r"[A-ZÀ-Ú]", l))


def secoes_do_pdf(paginas):
    """[{nome, paginas: [{numero, paragrafos}]}] — agrupa o texto por título detectado; pula sumário/referências/ficha."""
    secoes, atual, buf = [], {"nome": "Abertura", "paginas": []}, []
    pagina_atual = None

    def fechar_paragrafo():
        if buf and pagina_atual is not None:
            p = T.limpar(" ".join(buf))
            if p and not _BOILERPLATE.search(p):
                pagina_atual["paragrafos"].append(p)
        buf.clear()

    def fechar_pagina():
        nonlocal pagina_atual
        fechar_paragrafo()
        if pagina_atual and pagina_atual["paragrafos"]:
            atual["paginas"].append(pagina_atual)
        pagina_atual = None

    def nova_secao(nome):
        nonlocal atual
        fechar_pagina()
        if atual["paginas"]:
            secoes.append(atual)
        atual = {"nome": nome, "paginas": []}

    for numero, texto in paginas:
        pagina_atual = {"numero": numero, "paragrafos": []}
        for linha in (texto or "").splitlines():
            l = linha.strip()
            if not l:
                fechar_paragrafo()
                continue
            if _eh_titulo(l):
                nova_secao(T.limpar(l))
                pagina_atual = {"numero": numero, "paragrafos": []}
                continue
            buf.append(l)
        fechar_pagina()
    if atual["paginas"]:
        secoes.append(atual)
    return [s for s in secoes if s["paginas"] and not _SECOES_FORA.match(s["nome"])]


def trechos_da_secao(secao):
    """Trechos de 400–1.200 caracteres com as páginas de origem: empacota por página e mescla vizinhos curtos."""
    partes = []
    for pg in secao["paginas"]:
        unid = [{"cabecalho": secao["nome"], "texto": p, "termos": []} for p in pg["paragrafos"]]
        trechos, _ = T.empacotar(unid)
        for t in trechos:
            partes.append({"texto": t["texto"], "paginas": [pg["numero"]]})
    mesclados = []
    for t in partes:
        ant = mesclados[-1] if mesclados else None
        if (ant and (len(ant["texto"]) < T.MINIMO or len(t["texto"]) < T.MINIMO)
                and len(ant["texto"]) + 2 + len(t["texto"]) <= T.MAXIMO):
            ant["texto"] += "\n\n" + t["texto"]
            ant["paginas"] = sorted(set(ant["paginas"] + t["paginas"]))
        else:
            mesclados.append(t)
    return [t for t in mesclados if len(t["texto"]) >= T.MINIMO_ABSOLUTO]


def registros_do_livro(livro, secoes, hoje, autor=None, chaves_temas=None):
    """Registros de texto (DATA_CONTRACT §5) por trecho, com url da obra, página, licença, atribuição e temas."""
    regs = []
    autor = autor or livro.get("autor") or "Autoria da obra (ver ficha catalográfica)"
    ano = livro.get("ano")
    nome_fonte = f"{livro['titulo']} ({livro.get('mantenedor') or 'livro aberto'}{f', {ano}' if ano else ''})"
    slug_livro = WM.slug(livro["titulo"])[:40]
    idioma = (livro.get("idioma") or "pt-BR").split("-")[0]
    for secao in secoes:
        slug_sec = WM.slug(secao["nome"])[:40] or "secao"
        for i, t in enumerate(trechos_da_secao(secao), 1):
            paginas = t["paginas"]
            temas = SC.temas_do_texto(f"{secao['nome']} {t['texto'][:600]}", chaves_temas) if chaves_temas else []
            regs.append({
                "_arquivo": f"{slug_livro}-{slug_sec}-{i:03d}.json",
                "id": f"{livro['id']}-{slug_sec}-{i:03d}",
                "fonte": nome_fonte,
                "licenca": livro["licenca"],
                "url": livro["url"],
                "capitulo": secao["nome"],
                "secao": secao["nome"],
                "titulo": f"{livro['titulo']} — {secao['nome']}",
                "pagina": paginas[0],
                "paginas": paginas,
                "textoOriginal": t["texto"],
                "textoPt": t["texto"] if idioma == "pt" else None,
                "traducao": "não se aplica (original em português)" if idioma == "pt" else "pendente",
                "idioma": idioma,
                "autores": autor,
                "palavrasChave": T.palavras_chave([secao["nome"].lower(), livro["titulo"].lower()], secao["nome"]),
                "temas": temas,
                "entidades": {"elementos": [], "compostos": []},
                "fontes": [Q.fonte(f"{autor} — {livro['titulo']} ({livro.get('mantenedor') or 'livro aberto'}"
                                   f"{f', {ano}' if ano else ''}), p. {paginas[0]}–{paginas[-1]} (PDF)",
                                   livro["url"], livro["licenca"], hoje)],
                "tipo": "livro",
            })
    return regs


def coletar_livro(http, livro, hoje, chaves_temas=None, log=print):
    """(registros, stats) de um livro do catálogo. Recusa (com motivo) fora do gate, sem pypdf ou com licença divergente."""
    stats = {"trechos": 0, "secoes": 0, "paginas": 0, "motivo": ""}
    no_gate = livro.get("licenca") in LICENCAS_GATE or (livro.get("id"), livro.get("licenca")) in EXCECOES_POR_OBRA
    if livro.get("coleta", "trechos") != "trechos" or not no_gate:
        stats["motivo"] = f"fora do gate de trechos (licenca={livro.get('licenca')}, coleta={livro.get('coleta', 'trechos')})"
        log(f"  [{livro['id']}] pulado: {stats['motivo']}")
        return [], stats
    if PdfReader is None:
        stats["motivo"] = "pypdf indisponível (pip install pypdf); nenhum trecho extraído"
        log(f"  [{livro['id']}] {stats['motivo']}")
        return [], stats
    try:
        url_pdf = livro.get("urlPdf") or descobrir_pdf(http, livro)
        r = http.get(url_pdf)
    except Exception as exc:  # noqa: BLE001
        stats["motivo"] = f"download falhou: {exc}"
        log(f"  [{livro['id']}] {stats['motivo']}")
        return [], stats
    if r.status != 200:
        stats["motivo"] = f"PDF devolveu HTTP {r.status}"
        log(f"  [{livro['id']}] {stats['motivo']}")
        return [], stats
    try:
        paginas = extrair_paginas(r.corpo)
    except Exception as exc:  # noqa: BLE001
        stats["motivo"] = f"PDF ilegível: {exc}"
        log(f"  [{livro['id']}] {stats['motivo']}")
        return [], stats
    conf = conferir_licenca(paginas, livro["licenca"])
    if not conf["ok"]:
        stats["motivo"] = conf["motivo"]
        log(f"  [{livro['id']}] RECUSADO: {conf['motivo']}")
        return [], stats
    secoes = secoes_do_pdf(paginas)
    autor = livro.get("autor") or (metadados_pdf(r.corpo) or {}).get("autor")
    regs = registros_do_livro(livro, secoes, hoje, autor=autor, chaves_temas=chaves_temas)
    stats.update({"trechos": len(regs), "secoes": len(secoes), "paginas": len(paginas),
                  "licencaConferida": conf["detectada"], "paginaFicha": conf["pagina"]})
    log(f"  [{livro['id']}] {len(regs)} trechos de {len(secoes)} seções (licença conferida na p. {conf['pagina']})")
    return regs, stats


def coletar_livros(http, hoje, catalogo=None, topicos_json=None, log=print):
    """({fonte_id: [registros]}, {livro_id: stats}) do catálogo aprovado. A coleta real só roda no pipeline de textos."""
    livros = ler_catalogo(catalogo)
    chaves_temas = SC.ler_chaves_topicos(topicos_json) if topicos_json and Path(topicos_json).exists() else None
    if PdfReader is None:
        log("  [livros] pypdf indisponível (pip install pypdf); livros abertos não serão extraídos")
    por_fonte, stats = {}, {}
    for livro in livros:
        regs, st = coletar_livro(http, livro, hoje, chaves_temas=chaves_temas, log=log)
        stats[livro["id"]] = st
        if regs:
            por_fonte.setdefault(livro["fonte"], []).extend(regs)
    return por_fonte, stats