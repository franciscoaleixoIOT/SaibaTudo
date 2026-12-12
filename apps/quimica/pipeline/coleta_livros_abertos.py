# -*- coding: utf-8 -*-
"""
Trechos de livros abertos aprovados (docs/FONTES_E_LICENCAS.md §6; catálogo em livros_abertos.json).

PDF -> texto por página (pypdf) -> seções -> trechos de 400 a 1.200 caracteres (coleta_textos.empacotar).
Antes de extrair qualquer trecho, a licença é conferida DENTRO do PDF (ficha catalográfica/créditos das
primeiras páginas): sem licença legível, licença diferente da catalogada, ou cláusula NC/ND/anti-IA, o
livro é recusado e o motivo vai para as stats. O PDF nunca é re-hospedado: cada trecho leva a url da obra,
a página do PDF (1-based), a licença, a atribuição e os temas casados de dataset/topicos.json (leitura).

Desde 11/12/2026 (FONTES_E_LICENCAS §6.2): obras em inglês e francês (o trecho fica no idioma da obra, nunca
traduzido), domínio público declarado na própria obra, faixa de páginas por obra (`paginaInicial`/`paginaFinal`),
teto de trechos por obra (`maxTrechos`, padrão MAX_TRECHOS_POR_OBRA), filtro de prosa (sumário, tabelas e
equações quebradas pelo PDF ficam fora) e conferência do robots.txt do host do PDF: caminho proibido ou sinal
contra IA (`Content-Signal: ai-train=no`, ou GPTBot/ClaudeBot/CCBot/Google-Extended barrados no site inteiro)
recusam a obra, que então vale só como link.

Obra só link (`coleta: "link"` no catálogo): nada é baixado nem extraído, e o `motivoLink` do catálogo vai para as stats.
É o caso das obras NC/ND e, desde a decisão de 11/12/2026, das obras cujo PDF diz "todos os direitos reservados" (EDUNILA 73
e 67) ou não traz licença de reuso (USP 625), mesmo com a página do portal anunciando CC BY: vale o que está na obra.

Desde 12/12/2026 (FONTES_E_LICENCAS §6.3): (a) conflito na ficha — licença aberta E "todos os direitos reservados" nas primeiras
páginas do mesmo PDF — recusa a obra (só link), salvo exceção documentada no catálogo (`reservasAceitas`: a reserva é de marca,
logotipo ou material de terceiros e o PDF deixa claro que o texto está sob a licença aberta); (b) página do corpo da obra que
traz reserva de direitos (material de terceiro reproduzido com permissão, caso das páginas da Flinn Scientific no guia
CPSC/NIOSH) não rende trecho; (c) PDF vazio (HTTP 200 com 0 byte, caso do eduCAPES) tem motivo próprio nas stats.

Download pelo HttpCache (urllib, User-Agent identificado, cache em pipeline/.cache, espera por host).
pypdf é dependência opcional (import guardado): sem ele o coletor reporta e não extrai nada.
Este módulo não roda coleta sozinho; é chamado pelo pipeline de textos com o http do build.
"""
import io
import json
import logging
import re
import urllib.parse
from pathlib import Path

import coleta_scielo as SC
import coleta_textos as T
import coleta_wikimedia as WM
import quimica_util as Q

try:
    from pypdf import PdfReader
    logging.getLogger("pypdf").setLevel(logging.ERROR)  # avisos de fonte/objeto por página inundam o log do build
except ImportError:
    PdfReader = None

CATALOGO = Path(__file__).resolve().parent / "livros_abertos.json"
DOMINIO_PUBLICO = "domínio público"
LICENCAS_GATE = {"CC BY 4.0", "CC BY-SA 4.0", DOMINIO_PUBLICO}
# decisões do mantenedor, obra a obra (FONTES_E_LICENCAS §6.1): a licença só vale para o id listado
EXCECOES_POR_OBRA = {("educapes-203562", "CC BY 3.0 BR")}
PAGINAS_FICHA = 8
MAX_TRECHOS_POR_OBRA = 80  # teto por obra no pacote (o catálogo pode reduzir/aumentar com `maxTrechos`)
TAMANHO_MIN, TAMANHO_MAX = 30, 1600  # o mesmo intervalo do validador do build (build.validar)

_CC = re.compile(r"\b(?:creative\s+commons|cc)\b", re.I)
_BY = re.compile(r"\bby\b|atribui[cç][aã]o|attribution", re.I)
_SA = re.compile(r"by-sa|share\s*-?\s*alike|compartilha\s*-?\s*igual|compartilhamento pela mesma licen[cç]a", re.I)
_VERSAO = re.compile(r"\b(?:creative\s+commons|cc)\b.{0,100}?(\d\.\d)", re.I)
_NC_ND = re.compile(
    r"non\s*-?\s*commercial|n[aã]o\s*-?\s*comercial|by-nc|nc-sa|no\s*-?\s*derivatives|sem\s*-?\s*deriva|by-nd|noderiv", re.I)
_ANTI_IA = re.compile(
    r"training of (?:large )?language models|ingested into large language models|treinamento de modelos de linguagem|"
    r"modelos de linguagem de grande porte|intelig[eê]ncia artificial generativa", re.I)
# domínio público: só a declaração da PRÓPRIA obra ("This document is in the public domain..."); menção solta a "public domain" não vale
_DOMINIO_PUBLICO = re.compile(
    r"\b(?:this|the)\s+(?:document|publication|work|book|report|guide|manual)\b[^.]{0,80}?\bis\s+in\s+the\s+public\s+domain\b|"
    r"\bmaterial\s+contained\s+in\s+this\s+publication\s+is\s+in\s+the\s+public\s+domain\b|"
    r"\best(?:a|e)\s+(?:obra|documento|publica[cç][aã]o)\s+(?:est[aá]|encontra-se)\s+em\s+dom[ií]nio\s+p[uú]blico\b", re.I)
# espaços opcionais: a extração do PDF às vezes cola as palavras ("AllRightsReserved")
_RESERVADOS = re.compile(r"todos\s*os\s*direitos\s*reservados|all\s*rights\s*reserved|todos\s*los\s*derechos\s*reservados|"
                         r"alle\s*rechte\s*vorbehalten|tous\s*droits\s*r[eé]serv[eé]s", re.I)
CONTEXTO_RESERVA = 300  # caracteres antes e depois da frase de reserva, usados para casar a exceção documentada no catálogo
_BOILERPLATE = re.compile(
    r"creative commons|ficha catalogr[aá]fica|cataloga[cç][aã]o na fonte|\bisbn\b|todos os direitos reservados|"
    r"all rights reserved", re.I)
_SECOES_FORA = re.compile(
    r"^(?:sum[aá]rio|[ií]ndice|refer[eê]ncias|bibliografia|ficha catalogr[aá]fica|cr[eé]ditos|expediente|"
    r"agradecimentos|capa|folha de rosto|licen[cç]a|"
    r"(?:table of )?contents|references|bibliography|index|acknowledge?ments|foreword|disclaimer|copyright|"
    r"table des mati[eè]res|sommaire|r[eé]f[eé]rences|bibliographie|remerciements|"
    r"inhaltsverzeichnis|literatur(?:verzeichnis)?|danksagung|contenido|referencias|bibliograf[ií]a|agradecimientos)\b", re.I)
_CABECALHO = re.compile(r"^(?:cap[ií]tulo|unidade|se[cç][aã]o|parte|m[oó]dulo|tema|chapter|section|part|appendix|"
                        r"chapitre|partie|annexe|kapitel|abschnitt|anhang|unidad|secci[oó]n|ap[eé]ndice)\b", re.I)
# o que vem depois de um hífen de fim de linha e CONTINUA ligado por hífen (ênclise em pt/es, inversão em fr)
_ENCLITICOS = r"(?:se|lo|la|los|las|me|te|lhe|lhes|nos|vos|o|a|os|as|no|na|nos|nas|il|elle|on|ils|elles|je|tu|nous|vous|ce|ci|l[aà])"
_HIFEN_QUEBRA = re.compile(r"(\w)-\s+(?=[a-zà-ÿ])")
_HIFEN_ENCLISE = re.compile(r"(\w)-\s+(" + _ENCLITICOS + r")\b")
_LIGATURAS = {"\ufb00": "ff", "\ufb01": "fi", "\ufb02": "fl", "\ufb03": "ffi", "\ufb04": "ffl"}
_MARCADORES = re.compile(r"(?:[\u25a0-\u25ff\u2756\ufffd]\s*){2,}")  # fileira de marcadores gráficos ("◆ ◆ ◆") que sobra do leiaute
_PONTILHADO = re.compile(r"(?:\.\s?){5,}|(?:_\s?){5,}")
# linhas que não são texto da obra: cabeçalho corrido com o número da página ("122 • Introduction", "| 2 3 |") e legenda de figura/tabela
_LINHA_LIXO = re.compile(
    r"^(?:[\d\s|•·.\-–—]+|\d{1,4}\s*[•·|]\s*.{2,70}|.{2,70}\s*[•·|]\s*\d{1,4}|"
    r"(?:figure|fig\.|figura|abbildung|abb\.|table|tabela|tabla|tableau|tabelle)\s+\d[\d.]*\s*[:.].*)$", re.I)
# sinais de fórmula corrompida pela extração (fontes matemáticas sem mapa Unicode: "=" vira "D", "+" vira "C", "298.15" vira "298:15")
# crédito de figura/conteúdo de terceiro com licença própria ("... by Fulano is licensed under CC BY-SA 3.0"): o trecho fica fora,
# porque a licença da obra não cobre esse material e o crédito sem a figura não informa nada
_CREDITO_TERCEIRO = re.compile(r"(?i)\blicensed under\b|\blicenciad[oa]s? (?:sob|bajo)\b|\bsous licence\b|\blizenziert unter\b|"
                               r"\bpublic domain mark\b|\bCC (?:BY|0)\b|creativecommons\.org")
_MAT_DECIMAL = re.compile(r"\d:\d")
_MAT_LETRA_SOLTA = re.compile(r"(?<![\w.'’-])[B-HJ-Z](?![\w.'’-])")
_MAT_REFERENCIA = re.compile(r"\bEqs?\.\s*\(?\d|\(\d+\.\d+(?:\.\d+)?\)")
# robôs de IA cuja exclusão do site INTEIRO vale como sinal contra treino (FONTES_E_LICENCAS §5: cláusula contra IA = só link)
ROBOS_IA = ("gptbot", "claudebot", "anthropic-ai", "ccbot", "google-extended")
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


def detectar_dominio_publico(texto):
    """True só para a declaração da própria obra ("This document is in the public domain and may be freely copied or reprinted")."""
    return bool(_DOMINIO_PUBLICO.search(T.limpar(texto or "")))


def _so_letras(texto):
    return re.sub(r"[\W_]+", "", T.limpar(texto or "")).lower()


def reservas_de_direitos(paginas, aceitas=()):
    """[(página, contexto)] de cada frase de reserva de direitos ("todos os direitos reservados", "all rights reserved"…) nas páginas
    dadas, fora as exceções documentadas. `aceitas`: `reservasAceitas` do catálogo, [{"trecho": frase do PDF, "motivo": por quê}];
    a reserva é aceita quando o `trecho` aparece no contexto dela (comparação só por letras e algarismos, sem caixa). Outra frase
    de reserva, ou a mesma frase com outro contexto (PDF trocado), não é coberta pela exceção."""
    trechos = [_so_letras(a.get("trecho")) for a in aceitas or () if isinstance(a, dict) and len(_so_letras(a.get("trecho"))) >= 20]
    achadas = []
    for numero, texto in paginas:
        t = T.limpar(texto or "")
        for m in _RESERVADOS.finditer(t):
            contexto = t[max(0, m.start() - CONTEXTO_RESERVA):m.end() + CONTEXTO_RESERVA]
            if not any(x in _so_letras(contexto) for x in trechos):
                achadas.append((numero, contexto))
    return achadas


def conferir_licenca(paginas, esperada, reservas_aceitas=()):
    """Confere a licença nas primeiras páginas do PDF (ficha catalográfica). Devolve {ok, detectada, pagina, motivo}.

    Licença portada ("CC BY 3.0 BR"): a ficha costuma trazer "Atribuição 3.0 Brasil (CC BY 3.0)"; família e versão têm de bater,
    o sufixo do país do catálogo não é exigido no texto da ficha.
    Conflito (desde 12/12/2026): licença aberta e "todos os direitos reservados" nas primeiras páginas do mesmo PDF recusam a obra
    (`conflito: True`), a menos que cada reserva esteja documentada em `reservas_aceitas` (reservas_de_direitos)."""
    esperada_sem_pais = re.sub(r"\s+[A-Z]{2}$", "", esperada or "")
    reservas = reservas_de_direitos(paginas[:PAGINAS_FICHA], reservas_aceitas)
    paginas_reservadas = {n for n, _ in reservas}

    def aprovada(detectada, numero):
        if reservas:
            return {"ok": False, "detectada": detectada, "pagina": reservas[0][0], "conflito": True,
                    "motivo": f"conflito no PDF: licença {detectada} (p. {numero}) e \"todos os direitos reservados\" "
                              f"(p. {reservas[0][0]}) nas primeiras páginas, sem exceção documentada no catálogo: só link"}
        return {"ok": True, "detectada": detectada, "pagina": numero, "motivo": ""}

    publico = None
    for numero, texto in paginas[:PAGINAS_FICHA]:
        t = T.limpar(texto or "")
        if (_CC.search(t) and _NC_ND.search(t)) or _ANTI_IA.search(t):
            return {"ok": False, "detectada": None, "pagina": numero,
                    "motivo": "cláusula restritiva (NC/ND/anti-IA) dentro do PDF"}
        if esperada == DOMINIO_PUBLICO:
            # domínio público: a declaração tem de estar na obra e nenhuma página da ficha pode reservar direitos ou trazer uma CC
            if numero in paginas_reservadas:
                return {"ok": False, "detectada": None, "pagina": numero, "conflito": True,
                        "motivo": "\"todos os direitos reservados\" dentro do PDF (catálogo dizia domínio público)"}
            detectada = detectar_licenca(texto)
            if detectada:
                return {"ok": False, "detectada": detectada, "pagina": numero,
                        "motivo": f"licença do PDF ({detectada}) difere da catalogada ({esperada})"}
            if publico is None and detectar_dominio_publico(texto):
                publico = numero
            continue
        detectada = detectar_licenca(texto)
        if detectada is None:
            continue
        if detectada in (esperada, esperada_sem_pais):
            return aprovada(detectada, numero)
        return {"ok": False, "detectada": detectada, "pagina": numero,
                "motivo": f"licença do PDF ({detectada}) difere da catalogada ({esperada})"}
    if publico is not None:
        return aprovada(DOMINIO_PUBLICO, publico)
    # sem licença de reuso na obra = obra protegida (só link). Se a ficha reserva os direitos, o motivo diz isso e aponta a página.
    reserva = next((numero for numero, texto in paginas[:PAGINAS_FICHA] if _RESERVADOS.search(T.limpar(texto or ""))), None)
    if reserva is not None:
        return {"ok": False, "detectada": None, "pagina": reserva,
                "motivo": "licença não encontrada nas primeiras páginas do PDF, que traz \"todos os direitos reservados\" "
                          f"(p. {reserva}): obra protegida, só link"}
    return {"ok": False, "detectada": None, "pagina": None,
            "motivo": "licença não encontrada nas primeiras páginas do PDF: sem licença de reuso na obra, só link"}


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
    """Link de download do PDF na página da obra (OMP/OJS: catalog/download/...; DSpace: bitstream; ou .pdf).

    Portal OMP que só mostra o visualizador (`catalog/view/<obra>/<formato>/<arquivo>`, caso do Livros Abertos USP): o download do
    mesmo arquivo é o mesmo caminho com `download` no lugar de `view`."""
    r = http.get(livro["url"])
    if r.status != 200:
        raise RuntimeError(f"página da obra devolveu HTTP {r.status}")
    padrao = livro.get("padraoPdf")  # página com vários PDFs (pareceres, guias): só vale o href que casa o padrão da obra
    visualizador = None
    for m in re.finditer(r"href=[\"']([^\"']+)[\"']", r.texto("utf-8")):
        href = m.group(1)
        if padrao and not re.search(padrao, href, re.I):
            continue
        if re.search(r"catalog/download/|/bitstream/|\.pdf(?:$|[?#])", href, re.I):
            return urllib.parse.urljoin(livro["url"], href)
        if visualizador is None and re.search(r"catalog/view/\d+/\d+/\d+/?$", href):
            visualizador = href
    if visualizador:
        return urllib.parse.urljoin(livro["url"], visualizador.replace("catalog/view/", "catalog/download/"))
    raise RuntimeError("link de PDF não encontrado na página da obra")


def _eh_titulo(linha):
    l = linha.strip()
    if not 3 <= len(l) <= 90 or l.endswith((".", ",", ";")):
        return False
    if re.match(r"^(?:isbn|doi|issn)\b", l, re.I):
        return False
    if _CABECALHO.match(l):
        return True
    if _NUMERADO.match(l) and len(l.split()) <= 8:  # "2.3 Unidades derivadas"; passo numerado de roteiro (frase longa) não é título
        return True
    return l.isupper() and len(l.split()) <= 12 and bool(re.search(r"[A-ZÀ-Ú]", l))


def juntar_linhas(linhas):
    """Junta as linhas de um parágrafo do PDF desfazendo a hifenização de fim de linha ("Interna- tional" -> "International");
    a ênclise ("utiliza- se" -> "utiliza-se") mantém o hífen."""
    p = " ".join(linhas)
    for lig, letras in _LIGATURAS.items():  # "ﬁeld" -> "field"
        p = p.replace(lig, letras)
    p = T.limpar(_MARCADORES.sub(" ", p))
    p = _HIFEN_ENCLISE.sub(r"\1-\2", p)
    return _HIFEN_QUEBRA.sub(r"\1", p)


def prosa_ok(texto, estrito=False):
    """True se o trecho é prosa legível: sumário pontilhado, tabela de números e equação quebrada pela extração do PDF ficam fora.

    `estrito` (obras com muita matemática, `filtroMatematica` no catálogo): recusa também o trecho com sinal de fórmula corrompida
    ou que depende de equação numerada que não acompanha o texto — nenhum número de fórmula mal extraída chega ao pacote."""
    t = texto or ""
    if len(t) < T.MINIMO_ABSOLUTO or _PONTILHADO.search(t) or _CREDITO_TERCEIRO.search(t):
        return False
    if any(len(w) > 30 and "/" not in w for w in t.split()):  # palavras coladas pela extração ("Wewillconsiderasingleporouselectrode")
        return False
    if estrito and (_MAT_DECIMAL.search(t) or _MAT_REFERENCIA.search(t) or len(_MAT_LETRA_SOLTA.findall(t)) >= 2
                    or any(ord(c) >= 0x1D400 for c in t)):
        return False
    letras = sum(1 for c in t if c.isalpha())
    digitos = sum(1 for c in t if c.isdigit())
    if letras / len(t) < 0.70 or digitos / len(t) > 0.10:
        return False
    palavras = t.split()
    if len(palavras) < 25:
        return False
    soltas = sum(1 for w in palavras if len(w.strip(".,;:()[]")) <= 1)  # símbolos e letras soltas de fórmulas
    if soltas / len(palavras) > 0.18:
        return False
    # texto colado pelo PDF ("Theabovecopyrightlicense,whichTUDelftOPENuses"): palavras longas demais
    if sum(1 for w in palavras if len(w) > 28) / len(palavras) > 0.03:
        return False
    return len(t) / len(palavras) <= 11


def secoes_do_pdf(paginas):
    """[{nome, paginas: [{numero, paragrafos}]}] — agrupa o texto por título detectado; pula sumário/referências/ficha."""
    secoes, atual, buf = [], {"nome": "Abertura", "paginas": []}, []
    pagina_atual = None

    def fechar_paragrafo():
        if buf and pagina_atual is not None:
            p = juntar_linhas(buf)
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
            if _LINHA_LIXO.match(l):
                continue
            if _eh_titulo(l):
                nome = T.limpar(l)
                if nome == atual["nome"]:  # cabeçalho corrido repetido no alto de cada página: a seção continua
                    fechar_paragrafo()
                    continue
                nova_secao(nome)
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


def escolher_trechos(regs, maximo):
    """Até `maximo` registros de uma obra: primeiro os que casaram tema de topicos.json, depois os demais; quando há mais do que
    cabe, a amostra é espaçada ao longo do livro (todos os capítulos aparecem) e determinística (mesmo PDF = mesmos trechos)."""
    if maximo is None or len(regs) <= maximo:
        return list(regs)
    if maximo <= 0:
        return []

    def espacados(indices, n):
        if n >= len(indices):
            return list(indices)
        return [indices[int(i * len(indices) / n)] for i in range(n)]

    com_tema = [i for i, r in enumerate(regs) if r.get("temas")]
    sem_tema = [i for i, r in enumerate(regs) if not r.get("temas")]
    escolhidos = espacados(com_tema, maximo)
    if len(escolhidos) < maximo:
        escolhidos += espacados(sem_tema, maximo - len(escolhidos))
    return [regs[i] for i in sorted(escolhidos)]


def registros_do_livro(livro, secoes, hoje, autor=None, chaves_temas=None):
    """Registros de texto (DATA_CONTRACT §5) por trecho, com url da obra, página, licença, atribuição e temas."""
    regs = []
    autor = autor or livro.get("autor") or "Autoria da obra (ver ficha catalográfica)"
    ano = livro.get("ano")
    nome_fonte = f"{livro['titulo']} ({livro.get('mantenedor') or 'livro aberto'}{f', {ano}' if ano else ''})"
    slug_livro = WM.slug(livro["titulo"])[:40]
    idioma = (livro.get("idioma") or "pt-BR").split("-")[0]
    slugs_usados = set()
    for secao in secoes:
        base = WM.slug(secao["nome"])[:40] or "secao"
        slug_sec, n = base, 2
        while slug_sec in slugs_usados:  # duas seções com o mesmo título ("Exercícios", "Summary"): ids continuam únicos
            slug_sec = f"{base}-{n}"
            n += 1
        slugs_usados.add(slug_sec)
        for i, t in enumerate(trechos_da_secao(secao), 1):
            if not TAMANHO_MIN <= len(t["texto"]) <= TAMANHO_MAX or not prosa_ok(t["texto"], estrito=bool(livro.get("filtroMatematica"))):
                continue
            paginas = t["paginas"]
            if idioma == "pt":
                temas = SC.temas_do_texto(f"{secao['nome']} {t['texto'][:600]}", chaves_temas) if chaves_temas else []
            else:  # as chaves de topicos.json são em português: em obra de outro idioma valem os temas curados no catálogo
                temas = list(livro.get("temas") or [])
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
                # texto em outro idioma NUNCA é traduzido (docs/I18N.md §4): o trecho vai para o lote do idioma da obra
                "traducao": "não se aplica (original em português)" if idioma == "pt"
                else "não se aplica (texto no idioma da obra; sem tradução)",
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


def sinal_anti_ia(robots_txt):
    """Motivo (texto) se o robots.txt do host reserva o conteúdo contra IA; None se não há sinal.

    Vale como cláusula contra IA (FONTES_E_LICENCAS §5, mesma regra do NIST WebBook): `Content-Signal` com `ai-train=no`, ou um dos
    robôs de treino conhecidos (ROBOS_IA) barrado no site inteiro (`Disallow: /`). Regra parcial (ex.: GPTBot fora só da busca
    do portal) e bloqueio de robô abusivo (Bytespider) não contam."""
    agentes, novo_grupo = [], True
    for linha in (robots_txt or "").splitlines():
        linha = linha.split("#", 1)[0].strip()
        if not linha or ":" not in linha:
            continue
        campo, valor = (x.strip() for x in linha.split(":", 1))
        campo = campo.lower()
        if campo == "user-agent":
            if novo_grupo:
                agentes = []
            agentes.append(valor.lower())
            novo_grupo = False
            continue
        novo_grupo = True
        if campo == "content-signal" and re.search(r"ai-train\s*=\s*no\b", valor, re.I):
            return "robots.txt do host declara Content-Signal ai-train=no"
        if campo == "disallow" and valor == "/":
            barrados = sorted(a for a in agentes if a in ROBOS_IA)
            if barrados:
                return f"robots.txt do host barra robôs de IA no site inteiro ({', '.join(barrados)})"
    return None


def conferir_robots(http, robots, url):
    """Motivo (texto) para NÃO baixar `url`: caminho proibido ao nosso agente ou sinal contra IA no robots.txt; None = pode baixar.
    robots.txt ilegível não bloqueia (como em robots.Robots): a licença dentro do PDF continua sendo exigida."""
    if robots is None:
        return None
    if not robots.permitido(url):
        return "robots.txt do host não permite o caminho do PDF"
    p = urllib.parse.urlparse(url)
    try:
        r = http.get(f"{p.scheme}://{p.netloc}/robots.txt", ttl_s=24 * 3600)
        texto = r.texto("utf-8") if r.status == 200 else ""
    except Exception:  # noqa: BLE001
        texto = ""
    return sinal_anti_ia(texto)


def no_gate(livro):
    """True se a obra pode ter TRECHOS: coleta "trechos" e licença do gate (ou a exceção aprovada para a obra)."""
    aceita = livro.get("licenca") in LICENCAS_GATE or (livro.get("id"), livro.get("licenca")) in EXCECOES_POR_OBRA
    return livro.get("coleta", "trechos") == "trechos" and aceita


def so_link(livro):
    """True se a obra está catalogada só como link: nenhum download, nenhum trecho."""
    return livro.get("coleta") == "link"


def fontes_link(catalogo=None):
    """Ids de fonte das obras catalogadas só como link (`coleta: "link"`): entram em fontes.json sem nenhum trecho."""
    return sorted({l["fonte"] for l in ler_catalogo(catalogo) if l.get("coleta") == "link" and l.get("fonte")})


def coletar_livro(http, livro, hoje, chaves_temas=None, log=print, robots=None, max_trechos=None):
    """(registros, stats) de um livro do catálogo. Recusa (com motivo) fora do gate, sem pypdf, com robots.txt contrário ou com
    licença divergente. `max_trechos`: teto de trechos da obra (o `maxTrechos` do catálogo tem prioridade)."""
    stats = {"trechos": 0, "secoes": 0, "paginas": 0, "motivo": ""}
    if not no_gate(livro):
        stats["motivo"] = f"fora do gate de trechos (licenca={livro.get('licenca')}, coleta={livro.get('coleta', 'trechos')})"
        log(f"  [{livro['id']}] pulado: {stats['motivo']}")
        return [], stats
    if PdfReader is None:
        stats["motivo"] = "pypdf indisponível (pip install pypdf); nenhum trecho extraído"
        log(f"  [{livro['id']}] {stats['motivo']}")
        return [], stats
    try:
        url_pdf = livro.get("urlPdf") or descobrir_pdf(http, livro)
        barrado = conferir_robots(http, robots, url_pdf)
        if barrado:
            stats["motivo"] = barrado
            log(f"  [{livro['id']}] RECUSADO: {barrado}")
            return [], stats
        r = http.get(url_pdf)
    except Exception as exc:  # noqa: BLE001
        stats["motivo"] = f"download falhou: {exc}"
        log(f"  [{livro['id']}] {stats['motivo']}")
        return [], stats
    if r.status != 200:
        stats["motivo"] = f"PDF devolveu HTTP {r.status}"
        log(f"  [{livro['id']}] {stats['motivo']}")
        return [], stats
    if not r.corpo:  # eduCAPES 203562 (12/12/2026): HTTP 200, Content-Length 0, com qualquer cabeçalho legítimo
        stats["motivo"] = "PDF vazio (HTTP 200 com 0 byte): o servidor não entregou o arquivo; licença não conferida, nenhum trecho"
        log(f"  [{livro['id']}] {stats['motivo']}")
        return [], stats
    try:
        paginas = extrair_paginas(r.corpo)
    except Exception as exc:  # noqa: BLE001
        stats["motivo"] = f"PDF ilegível: {exc}"
        log(f"  [{livro['id']}] {stats['motivo']}")
        return [], stats
    conf = conferir_licenca(paginas, livro["licenca"], livro.get("reservasAceitas"))
    if not conf["ok"]:
        stats["motivo"] = conf["motivo"]
        log(f"  [{livro['id']}] RECUSADO: {conf['motivo']}")
        return [], stats
    # faixa de páginas da obra (ex.: PDF bilíngue em que só a primeira metade está no idioma catalogado); a ficha já foi conferida
    ini, fim = livro.get("paginaInicial") or 1, livro.get("paginaFinal") or len(paginas)
    corpo = [(n, t) for n, t in paginas if ini <= n <= fim]
    # página do corpo com reserva de direitos (material de terceiro reproduzido com permissão): a licença da obra não a cobre
    reservadas = sorted({n for n, _ in reservas_de_direitos(corpo)})
    if reservadas:
        log(f"  [{livro['id']}] páginas com reserva de direitos de terceiros, fora dos trechos: {reservadas}")
    secoes = secoes_do_pdf([(n, t) for n, t in corpo if n not in reservadas])
    autor = livro.get("autor") or (metadados_pdf(r.corpo) or {}).get("autor")
    todos = registros_do_livro(livro, secoes, hoje, autor=autor, chaves_temas=chaves_temas)
    teto = livro.get("maxTrechos") or max_trechos
    regs = escolher_trechos(todos, teto)
    stats.update({"trechos": len(regs), "trechosDisponiveis": len(todos), "secoes": len(secoes), "paginas": len(paginas),
                  "licencaConferida": conf["detectada"], "paginaFicha": conf["pagina"], "paginasComReservaDeTerceiros": reservadas,
                  "temas": sorted({t for r_ in regs for t in r_.get("temas") or []})})
    log(f"  [{livro['id']}] {len(regs)} trechos (de {len(todos)}) em {len(secoes)} seções (licença conferida na p. {conf['pagina']})")
    return regs, stats


def coletar_livros(http, hoje, catalogo=None, topicos_json=None, log=print, robots=None, max_por_obra=MAX_TRECHOS_POR_OBRA):
    """({fonte_id: [registros]}, {livro_id: stats}) do catálogo aprovado; é chamado por build.py (`--sem-livros` desliga).

    A falha de uma obra (rede, PDF ilegível, licença, robots.txt, erro de extração) fica nas stats daquela obra e não interrompe
    as outras. `robots`: robots.Robots do build (None = não confere, como nos testes de unidade)."""
    livros = ler_catalogo(catalogo)
    chaves_temas = SC.ler_chaves_topicos(topicos_json) if topicos_json and Path(topicos_json).exists() else None
    if PdfReader is None:
        log("  [livros] pypdf indisponível (pip install pypdf); livros abertos não serão extraídos")
    por_fonte, stats = {}, {}
    for livro in livros:
        if so_link(livro):  # só link: nada a baixar; o motivo do catálogo (obra rebaixada) fica registrado nas stats
            motivo = livro.get("motivoLink")
            stats[livro["id"]] = {"trechos": 0, "motivo": "só link (sem trechos)" + (f": {motivo}" if motivo else "")}
            continue
        try:
            regs, st = coletar_livro(http, livro, hoje, chaves_temas=chaves_temas, log=log, robots=robots, max_trechos=max_por_obra)
        except Exception as exc:  # noqa: BLE001
            regs, st = [], {"trechos": 0, "motivo": f"erro na extração: {type(exc).__name__}: {exc}"[:300]}
            log(f"  [{livro.get('id')}] {st['motivo']}")
        stats[livro["id"]] = st
        if regs:
            por_fonte.setdefault(livro["fonte"], []).extend(regs)
    return por_fonte, stats
