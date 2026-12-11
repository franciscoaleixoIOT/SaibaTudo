# -*- coding: utf-8 -*-
"""Coleta de atos e publicações OFICIAIS que o pacote ainda não acompanhava:

- Comitê Gestor do IBS (cgibs.gov.br): resoluções, atos conjuntos, atos técnicos conjuntos, portarias conjuntas e o RSS de notícias;
- Receita Federal (gov.br/receitafederal): busca oficial em RSS, filtrada para a Reforma Tributária do Consumo;
- Portal Nacional da NF-e (nfe.fazenda.gov.br): notas técnicas e informes técnicos ligados à reforma.

Regras desta coleta (valem para qualquer fonte nova):
1. Só sites de órgãos públicos; nada de portal privado ou pago.
2. `robots.txt` é lido e respeitado antes de cada site (404 = sem restrição; erro de rede sem cópia em cache = não coleta).
3. Uma requisição por página, com intervalo entre requisições ao mesmo site e cache em disco com validade: dentro da
   validade não há rede nenhuma; se o site falhar, vale a última cópia (ou os atos do pacote anterior).
4. Guarda-se só o que identifica o ato: título, data, ementa/descrição oficial e o link para o original.
5. Nenhuma fonte derruba o build: falha vira aviso em `fontesAtos`.

Os parsers são funções puras, testadas com páginas reais recortadas em `pipeline/tests/fixtures/`.
"""
import hashlib
import html
import http.cookiejar
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from pathlib import Path

USER_AGENT = "SaibaTudoReformaTributaria/0.4 (+https://saibatudo.net)"
TTL_PAGINA_S = 6 * 3600
TTL_ROBOTS_S = 24 * 3600
INTERVALO_MESMO_SITE_S = 1.5
MAX_ATOS = 40
MAX_POR_FONTE = 12

MESES = {"janeiro": 1, "fevereiro": 2, "marco": 3, "março": 3, "abril": 4, "maio": 5, "junho": 6, "julho": 7,
         "agosto": 8, "setembro": 9, "outubro": 10, "novembro": 11, "dezembro": 12}
RE_REFORMA = re.compile(
    r"reforma\s+tribut|\bIBS\b|\bCBS\b|\bRTC\b|imposto\s+seletivo|split\s+payment|comit[êe]\s+gestor|\bCGIBS\b|"
    r"cashback|simples\s+nacional|nota\s+fiscal|NFS-?e|NF-?e|\bDeRE\b|al[íi]quotas?\s+de\s+refer[êe]ncia",
    re.I,
)

CGIBS = "https://www.cgibs.gov.br"
FONTES = [
    {"id": "cgibs-resolucoes", "orgao": "Comitê Gestor do IBS (CG-IBS)", "tipo": "Resolução", "url": f"{CGIBS}/resolucoes", "formato": "cgibs_atos", "paginaFonte": f"{CGIBS}/legislacoes"},
    {"id": "cgibs-atos-conjuntos", "orgao": "Comitê Gestor do IBS (CG-IBS)", "tipo": "Ato Conjunto RFB/CGIBS", "url": f"{CGIBS}/atos-conjuntos", "formato": "cgibs_atos", "paginaFonte": f"{CGIBS}/legislacoes"},
    {"id": "cgibs-atos-tecnicos", "orgao": "Comitê Gestor do IBS (CG-IBS)", "tipo": "Ato Técnico Conjunto RFB/CGIBS", "url": f"{CGIBS}/atos-tecnicos-conjuntos", "formato": "cgibs_atos", "paginaFonte": f"{CGIBS}/legislacoes"},
    {"id": "cgibs-portarias-conjuntas", "orgao": "Comitê Gestor do IBS (CG-IBS)", "tipo": "Portaria Conjunta", "url": f"{CGIBS}/portarias-conjuntas", "formato": "cgibs_atos", "paginaFonte": f"{CGIBS}/legislacoes"},
    {"id": "cgibs-noticias", "orgao": "Comitê Gestor do IBS (CG-IBS)", "tipo": "Notícia", "url": f"{CGIBS}/rss", "formato": "cgibs_rss", "paginaFonte": f"{CGIBS}/noticias-menu"},
    {"id": "rfb-reforma", "orgao": "Receita Federal", "tipo": "Publicação",
     "url": "https://www.gov.br/receitafederal/pt-br/search_rss?SearchableText=" + urllib.parse.quote("reforma tributária consumo") + "&sort_on=Date&sort_order=reverse",
     "formato": "rfb_rss", "paginaFonte": "https://www.gov.br/receitafederal/pt-br"},
    {"id": "nfe-notas-tecnicas", "orgao": "Portal Nacional da NF-e", "tipo": "Nota Técnica",
     "url": "https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=04BIflQt1aY=", "formato": "nfe_lista",
     "paginaFonte": "https://www.nfe.fazenda.gov.br/portal/", "cookies": True},
    {"id": "nfe-informes-tecnicos", "orgao": "Portal Nacional da NF-e", "tipo": "Informe Técnico",
     "url": "https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=hXzemuyNHW4=", "formato": "nfe_lista",
     "paginaFonte": "https://www.nfe.fazenda.gov.br/portal/", "cookies": True},
]


# ---------------------------------------------------------------- utilidades de texto e data
def _texto(fragmento: str) -> str:
    s = re.sub(r"<(script|style)\b.*?</\1>", " ", fragmento or "", flags=re.S | re.I)
    s = re.sub(r"<!\[CDATA\[(.*?)\]\]>", r"\1", s, flags=re.S)
    s = html.unescape(re.sub(r"<[^>]+>", " ", s))
    return re.sub(r"\s+", " ", s).strip()


def _data_br(s: str):
    m = re.search(r"\b(\d{1,2})/(\d{1,2})/(\d{4})\b", s or "")
    if not m:
        return None
    d, mes, a = (int(x) for x in m.groups())
    return f"{a:04d}-{mes:02d}-{d:02d}" if 1 <= d <= 31 and 1 <= mes <= 12 else None


def _data_extenso(s: str):
    m = re.search(r"\b(\d{1,2})[ºo°]?\s+DE\s+([A-Za-zçÇ]+)\s+DE\s+(\d{4})\b", s or "", re.I)
    if not m:
        return None
    mes = MESES.get(m.group(2).lower())
    return f"{int(m.group(3)):04d}-{mes:02d}-{int(m.group(1)):02d}" if mes else None


def _data_iso(s: str):
    m = re.search(r"(?<!\d)(\d{4})[-/](\d{2})[-/](\d{2})(?!\d)", s or "")
    return f"{m.group(1)}-{m.group(2)}-{m.group(3)}" if m else None


def _id(fonte_id: str, chave: str) -> str:
    return f"{fonte_id}-{hashlib.sha256(chave.encode('utf-8')).hexdigest()[:10]}"


def _item(fonte: dict, titulo: str, resumo: str, data, url: str) -> dict:
    return {
        "id": _id(fonte["id"], url or titulo),
        "orgao": fonte["orgao"],
        "tipo": fonte["tipo"],
        "titulo": titulo[:220],
        "resumo": resumo[:480],
        "data": data,
        "url": url,
        "fonteId": fonte["id"],
        "fonteUrl": fonte["paginaFonte"],
    }


# ---------------------------------------------------------------- parsers (puros)
def parse_cgibs_atos(pagina: str, fonte: dict) -> list:
    """Páginas de legislação do CG-IBS: um painel por ato (título, PDF, ementa em negrito, data de publicação)."""
    itens, vistos = [], set()
    for bloco in re.split(r'<div[^>]+class="panel panel-default"', pagina)[1:]:
        m_tit = re.search(r'class="panel-title"[^>]*>(.*?)</(?:h\d|p|div)>', bloco, re.S)
        m_link = re.search(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', bloco, re.S)
        titulo = _texto(m_tit.group(1)) if m_tit else ""
        if not titulo and m_link:
            titulo = re.sub(r"\(\.pdf[^)]*\)", "", _texto(m_link.group(2))).strip()
        if not titulo or not m_link:
            continue
        ementa = " ".join(t for t in (_texto(x) for x in re.findall(r"<strong[^>]*>(.*?)</strong>", bloco, re.S)) if t and t.upper() != titulo.upper())
        m_pub = re.search(r"Publicad[oa][^<]{0,80}?em\s+(\d{1,2}/\d{1,2}/\d{4})", _texto(bloco))
        data = _data_extenso(titulo) or (_data_br(m_pub.group(1)) if m_pub else None)
        url = urllib.parse.urljoin(fonte["url"], html.unescape(m_link.group(1)))
        chave = re.sub(r"\W+", "", titulo.upper())
        if chave in vistos:
            continue
        vistos.add(chave)
        itens.append(_item(fonte, titulo, ementa, data, url))
    return itens


def parse_cgibs_rss(xml: str, fonte: dict) -> list:
    itens = []
    for bloco in re.findall(r"<item>(.*?)</item>", xml, re.S):
        campo = lambda tag: _texto((re.search(rf"<{tag}>(.*?)</{tag}>", bloco, re.S) or [None, ""])[1])  # noqa: E731
        titulo, link = campo("title"), campo("link")
        if titulo and link.startswith(CGIBS):
            itens.append(_item(fonte, titulo, campo("description"), _data_iso(campo("dc:date")), link))
    return itens


def parse_rfb_rss(xml: str, fonte: dict) -> list:
    """Busca oficial do gov.br (RSS 1.0). Fica só o que fala da reforma do consumo; guarda título, data, descrição e link."""
    itens = []
    for bloco in re.findall(r"<item\b[^>]*>(.*?)</item>", xml, re.S):
        campo = lambda tag: _texto((re.search(rf"<{tag}>(.*?)</{tag}>", bloco, re.S) or [None, ""])[1])  # noqa: E731
        titulo, link, desc = campo("title"), campo("link"), campo("description")
        if not titulo or not link.startswith("https://www.gov.br/receitafederal/"):
            continue
        if not RE_REFORMA.search(f"{titulo} {desc}"):
            continue
        # conteúdo do gov.br é CC BY-ND: a descrição entra inteira ou não entra (nunca cortada/adaptada)
        itens.append(_item(fonte, titulo, desc if len(desc) <= 480 else "", _data_iso(campo("dc:date")), link))
    return itens


def parse_nfe_lista(pagina: str, fonte: dict) -> list:
    """Listas do Portal Nacional da NF-e: <a href=exibirArquivo…><span class=tituloConteudo>Título - Publicada em dd/mm/aaaa</span></a><br/>Descrição."""
    itens = []
    for m in re.finditer(r'<a[^>]+href="([^"]+)"[^>]*>\s*<span class="tituloConteudo">(.*?)</span>\s*</a>(.*?)</p>', pagina, re.S):
        bruto, desc = _texto(m.group(2)), _texto(m.group(3))
        if not RE_REFORMA.search(f"{bruto} {desc}"):
            continue
        titulo = re.sub(r"\s*-\s*Publicad[oa]\s+em\s+\d{1,2}/\d{1,2}/\d{4}\s*$", "", bruto).strip()
        url = urllib.parse.urljoin(fonte["url"], html.unescape(m.group(1)).replace(" ", "%20"))
        itens.append(_item(fonte, titulo, desc, _data_br(bruto), url))
    return itens


PARSERS = {"cgibs_atos": parse_cgibs_atos, "cgibs_rss": parse_cgibs_rss, "rfb_rss": parse_rfb_rss, "nfe_lista": parse_nfe_lista}


# ---------------------------------------------------------------- rede, cache e robots
class Rede:
    """Busca com cache em disco, intervalo por site e leitura do robots.txt. `abrir` é injetável nos testes."""

    def __init__(self, cache_dir: Path, force: bool = False, abrir=None, dormir=time.sleep, agora=time.time):
        self.pasta = Path(cache_dir) / "atos_oficiais"
        self.force = force
        self.abrir = abrir or self._abrir_urllib
        self.dormir = dormir
        self.agora = agora
        self.ultimo_por_site = {}
        self.requisicoes = 0
        self._robots = {}

    @staticmethod
    def _abrir_urllib(url: str, cookies: bool = False, encoding=None):
        """Retorna (status, texto). Cookies só para sites que exigem o teste de cookie do ASP.NET (Portal NF-e).
        O Portal NF-e declara ISO-8859-1 no HTML mas envia UTF-8: vale o charset do cabeçalho HTTP, senão UTF-8."""
        handlers = [urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar())] if cookies else []
        opener = urllib.request.build_opener(*handlers)
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xml,application/rss+xml,*/*;q=0.5", "Accept-Language": "pt-BR"})
        try:
            with opener.open(req, timeout=25) as r:
                bruto = r.read(3_000_000)
                return r.status, bruto.decode(encoding or r.headers.get_content_charset() or "utf-8", errors="replace")
        except urllib.error.HTTPError as e:
            return e.code, ""

    def _arquivo(self, url: str) -> Path:
        return self.pasta / (hashlib.sha256(url.encode("utf-8")).hexdigest()[:24] + ".txt")

    def _gravar(self, arq: Path, texto: str):
        arq.parent.mkdir(parents=True, exist_ok=True)
        arq.write_text(texto, encoding="utf-8")
        os.utime(arq, (self.agora(), self.agora()))  # a validade segue o relógio da coleta (injetável nos testes)

    def _fresco(self, arq: Path, ttl: int) -> bool:
        return arq.exists() and not self.force and (self.agora() - arq.stat().st_mtime) < ttl

    def _pedir(self, url: str, **kw):
        site = urllib.parse.urlsplit(url).netloc
        espera = INTERVALO_MESMO_SITE_S - (self.agora() - self.ultimo_por_site.get(site, 0))
        if espera > 0:
            self.dormir(espera)
        self.requisicoes += 1
        try:
            return self.abrir(url, **kw)
        finally:
            self.ultimo_por_site[site] = self.agora()

    def robots_permite(self, url: str) -> bool:
        partes = urllib.parse.urlsplit(url)
        raiz = f"{partes.scheme}://{partes.netloc}"
        if raiz not in self._robots:
            arq = self._arquivo(raiz + "/robots.txt")
            texto = None
            if self._fresco(arq, TTL_ROBOTS_S):
                texto = arq.read_text(encoding="utf-8")
            else:
                try:
                    status, corpo = self._pedir(raiz + "/robots.txt")
                    if status == 200 and not corpo.lstrip().lower().startswith(("<!doctype", "<html")):
                        texto = corpo
                    elif status in (404, 410) or status == 200:
                        texto = ""  # sem robots.txt (ou página HTML no lugar): nenhuma restrição declarada
                    elif status in (401, 403):
                        texto = "User-agent: *\nDisallow: /\n"  # acesso negado ao robots = não coletar
                except Exception:
                    texto = None
                if texto is not None:
                    self._gravar(arq, texto)
                elif arq.exists():
                    texto = arq.read_text(encoding="utf-8")
            if texto is None:
                self._robots[raiz] = None
            else:
                rp = urllib.robotparser.RobotFileParser()
                rp.parse(texto.splitlines())
                self._robots[raiz] = rp
        rp = self._robots[raiz]
        return bool(rp) and rp.can_fetch(USER_AGENT, url)

    def pagina(self, url: str, ttl: int = TTL_PAGINA_S, **kw):
        """Retorna (texto, origem): origem = 'cache', 'rede' ou 'cache-antigo'; (None, motivo) se não há o que usar."""
        arq = self._arquivo(url)
        if self._fresco(arq, ttl):
            return arq.read_text(encoding="utf-8"), "cache"
        try:
            status, corpo = self._pedir(url, **kw)
            if status == 200 and corpo.strip():
                self._gravar(arq, corpo)
                return corpo, "rede"
            motivo = f"http_{status}"
        except Exception as e:  # rede fora, TLS, tempo esgotado
            motivo = type(e).__name__
        if arq.exists():
            return arq.read_text(encoding="utf-8"), "cache-antigo"
        return None, motivo


def coletar_atos(cache_dir: Path, force: bool = False, log=print, anteriores=None, rede: Rede = None, fontes=None) -> dict:
    """Coleta todas as fontes. `anteriores` = atos do pacote publicado (usados quando uma fonte falha e não há cache)."""
    rede = rede or Rede(cache_dir, force=force)
    anteriores = anteriores or []
    atos, status = [], []
    for fonte in (fontes or FONTES):
        itens, situacao = None, ""
        if not rede.robots_permite(fonte["url"]):
            situacao = "robots"
        else:
            kw = {k: fonte[k] for k in ("cookies", "encoding") if k in fonte}
            texto, origem = rede.pagina(fonte["url"], **kw)
            if texto is None:
                situacao = f"falha:{origem}"
            else:
                try:
                    itens = PARSERS[fonte["formato"]](texto, fonte)
                    situacao = origem if itens else f"{origem}:vazio"
                except Exception as e:  # leiaute mudou: avisa e segue
                    situacao = f"parser:{type(e).__name__}"
        if not itens and situacao != "robots":
            itens = [a for a in anteriores if a.get("fonteId") == fonte["id"]]
            if itens:
                situacao += "+pacote-anterior"
        itens = sorted(itens or [], key=lambda a: (a.get("data") or "", a["id"]), reverse=True)[:MAX_POR_FONTE]
        atos.extend(itens)
        status.append({"id": fonte["id"], "orgao": fonte["orgao"], "tipo": fonte["tipo"], "url": fonte["paginaFonte"], "itens": len(itens), "situacao": situacao})
    vistos, unicos = set(), []
    for a in sorted(atos, key=lambda a: (a.get("data") or "", a["id"]), reverse=True):
        if a["url"] in vistos:
            continue
        vistos.add(a["url"])
        unicos.append(a)
    log(f"  [atos-oficiais] {len(unicos[:MAX_ATOS])} atos | " + " | ".join(f"{s['id']}={s['itens']} ({s['situacao']})" for s in status) + f" | requisições={rede.requisicoes}")
    return {"atos": unicos[:MAX_ATOS], "fontesAtos": status}


if __name__ == "__main__":
    import sys

    r = coletar_atos(Path(__file__).resolve().parent / ".cache", force="--forcar" in sys.argv)
    print(json.dumps(r, ensure_ascii=False, indent=1)[:6000])
