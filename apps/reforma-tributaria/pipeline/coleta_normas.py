# -*- coding: utf-8 -*-
"""Coleta metadados normativos e acompanhamento legislativo em tempo real das APIs oficiais abertas:
- Senado Federal (LC 214/2025, LC 227/2026 e matérias sobre IBS/CBS/IS)
- Câmara dos Deputados (proposições recentes sobre Reforma Tributária)
- IBGE (seções da CNAE 2.0)

Falhas passageiras em uma API caem graciosamente no último cache em disco (nunca derrubam o build).
"""
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

USER_AGENT = "SaibaTudoReformaTributaria/0.1 (+https://saibatudo.net)"


def _get_json(url: str, cache_file: Path, max_age_s: int | None = None):
    """JSON de API oficial com cache: dentro de `max_age_s` usa a cópia em disco sem tocar a rede;
    se a rede falhar, vale a última cópia válida."""
    cache_file.parent.mkdir(parents=True, exist_ok=True)
    if max_age_s is not None and cache_file.exists() and (time.time() - cache_file.stat().st_mtime) < max_age_s:
        try:
            return json.loads(cache_file.read_text(encoding="utf-8"))
        except Exception:
            pass
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            txt = r.read().decode("utf-8", errors="replace")
        parsed = json.loads(txt)  # valida JSON ANTES de sobrescrever o cache!
        cache_file.write_text(txt, encoding="utf-8")
        return parsed
    except Exception:
        if cache_file.exists():
            try:
                return json.loads(cache_file.read_text(encoding="utf-8"))
            except Exception:
                return None
        return None


def situacao_camara(detalhe) -> dict:
    """Situação atual de uma proposição (GET /proposicoes/{id} da API de Dados Abertos da Câmara)."""
    st = ((detalhe or {}).get("dados") or {}).get("statusProposicao") or {}
    partes = [st.get("descricaoSituacao"), st.get("descricaoTramitacao")]
    texto = " — ".join(dict.fromkeys(p.strip() for p in partes if p and p.strip()))
    if st.get("siglaOrgao"):
        texto = f"{texto} ({st['siglaOrgao']})" if texto else st["siglaOrgao"]
    return {"situacao": texto[:200] or None, "dataSituacao": (st.get("dataHora") or "")[:10] or None}


def materias_senado(resposta) -> list:
    """Matérias do Senado nos dois formatos da API: `/processo` (atual, já traz a situação) e a pesquisa
    antiga `/materia/pesquisa/lista` (desativada pelo Senado; o formato antigo fica só para ler cache velho)."""
    itens = []
    if isinstance(resposta, list):  # /dadosabertos/processo
        for m in resposta:
            cod = m.get("codigoMateria")
            if not cod or not m.get("identificacao"):
                continue
            itens.append({
                "id": f"senado-mat-{cod}",
                "orgao": "Senado Federal",
                "tipo": str(m["identificacao"]).split(" ")[0],
                "identificacao": m["identificacao"],
                "titulo": m["identificacao"],
                "resumo": (m.get("ementa") or "").strip()[:360],
                "ano": int(str(m.get("dataApresentacao") or "0")[:4] or 0) or None,
                "url": f"https://www25.senado.leg.br/web/atividade/materias/-/materia/{cod}",
                "situacao": (m.get("situacaoAtual") or "").strip().capitalize()[:200] or None,
                "dataSituacao": (m.get("dataSituacaoAtual") or "")[:10] or None,
                "tramitando": m.get("tramitando") == "Sim",
            })
        return itens
    mats = (((resposta or {}).get("PesquisaBasicaMateria") or {}).get("Materias") or {}).get("Materia") or []
    if isinstance(mats, dict):
        mats = [mats]
    for m in mats:
        cod = m.get("Codigo") or (m.get("IdentificacaoMateria") or {}).get("CodigoMateria")
        sigla = m.get("DescricaoIdentificacao")
        if not cod or not sigla:
            continue
        itens.append({
            "id": f"senado-mat-{cod}", "orgao": "Senado Federal", "tipo": m.get("Sigla") or "Matéria", "identificacao": sigla,
            "titulo": sigla, "resumo": (m.get("Ementa") or "").strip()[:360], "ano": int(m["Ano"]) if str(m.get("Ano") or "").isdigit() else None,
            "url": f"https://www25.senado.leg.br/web/atividade/materias/-/materia/{cod}", "situacao": None, "dataSituacao": None, "tramitando": None,
        })
    return itens


TTL_TRAMITACAO_S = 6 * 3600


def coletar_normas_e_cnae(cache_dir: Path, log=print, get_json=None) -> dict:
    get_json = get_json or _get_json
    pasta = cache_dir / "apis_oficiais"
    novidades = []

    # 1. Senado Federal: normas principais (LC 214/2025 e LC 227/2026)
    normas_principais = []
    for codigo, rotulo, url_planalto in [
        ("40180341", "Lei Complementar nº 214/2025", "https://www.planalto.gov.br/ccivil_03/leis/lcp/Lcp214.htm"),
        ("42042119", "Lei Complementar nº 227/2026", "https://www.planalto.gov.br/ccivil_03/leis/lcp/Lcp227.htm"),
    ]:
        d = get_json(f"https://legis.senado.leg.br/dadosabertos/legislacao/{codigo}", pasta / f"senado_{codigo}.json")
        if d:
            docs = ((d.get("DetalheDocumento") or {}).get("documentos") or {}).get("documento") or []
            doc = docs[0] if isinstance(docs, list) and docs else (docs if isinstance(docs, dict) else {})
            ident = doc.get("identificacao") or {}
            normas_principais.append({
                "id": f"senado-{codigo}",
                "titulo": rotulo,
                "sigla": ident.get("tipo") or "LCP",
                "numero": ident.get("numero"),
                "dataPublicacao": ident.get("dataAssinatura") or ident.get("dataPublicacao"),
                "ementa": (doc.get("ementa") or "").strip(),
                "atualizadoEm": doc.get("dataAtualizacao"),
                "urlOficial": url_planalto,
                "fonte": "Senado Federal — Dados Abertos",
            })

    # 2. Câmara dos Deputados: proposições recentes sobre reforma tributária / IBS / CBS
    camara = get_json(
        "https://dadosabertos.camara.leg.br/api/v2/proposicoes?keywords="
        + urllib.parse.quote("reforma tributária")
        + "&itens=15&ordem=DESC&ordenarPor=id",
        pasta / "camara_proposicoes.json",
    )
    if camara and isinstance(camara.get("dados"), list):
        for p in camara["dados"]:
            sigla = f"{p.get('siglaTipo', '')} {p.get('numero', '')}/{p.get('ano', '')}".strip()
            # situação da tramitação: uma chamada por proposição, com cache de 6 h (não repete a cada push)
            sit = situacao_camara(get_json(f"https://dadosabertos.camara.leg.br/api/v2/proposicoes/{p.get('id')}", pasta / f"camara_prop_{p.get('id')}.json", max_age_s=TTL_TRAMITACAO_S))
            novidades.append({
                **sit,
                "id": f"camara-{p.get('id')}",
                "orgao": "Câmara dos Deputados",
                "tipo": p.get("siglaTipo") or "Proposição",
                "identificacao": sigla,
                "titulo": sigla,
                "resumo": (p.get("ementa") or "").strip()[:360],
                "ano": p.get("ano"),
                "url": f"https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao={p.get('id')}",
            })

    # 3. Senado Federal: matérias do ano corrente e do anterior que citam IBS ou CBS, com a situação atual.
    #    O serviço antigo (/materia/pesquisa/lista) foi descontinuado pelo Senado e mudou de formato; vale /processo.
    ano_atual = time.gmtime().tm_year
    vistos_senado = set()
    for ano in (ano_atual, ano_atual - 1):
        for termo in ("IBS", "CBS"):
            sen = get_json(
                f"https://legis.senado.leg.br/dadosabertos/processo?termo={termo}&ano={ano}&v=1",
                pasta / f"senado_processo_{termo.lower()}_{ano}.json",
                max_age_s=TTL_TRAMITACAO_S,
            )
            mats = sorted(materias_senado(sen), key=lambda m: m.get("dataSituacao") or "", reverse=True)
            for m in mats[:6]:
                if m["id"] not in vistos_senado and len(vistos_senado) < 12:
                    vistos_senado.add(m["id"])
                    novidades.append(m)

    # 4. IBGE CNAE seções + IBGE Localidades (27 UFs)
    cnae_raw = get_json("https://servicodados.ibge.gov.br/api/v2/cnae/secoes", pasta / "ibge_cnae_secoes.json") or []
    cnae = [{"id": x.get("id"), "descricao": x.get("descricao")} for x in cnae_raw if isinstance(x, dict)]

    ufs_raw = get_json("https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome", pasta / "ibge_estados.json") or []
    estados = [
        {
            "id": x.get("id"),
            "sigla": x.get("sigla"),
            "nome": x.get("nome"),
            "regiao": ((x.get("regiao") or {}).get("sigla") or ""),
        }
        for x in ufs_raw
        if isinstance(x, dict) and x.get("sigla")
    ]

    log(f"  [apis-oficiais] normas={len(normas_principais)} | novidades={len(novidades)} | cnae={len(cnae)} | estados={len(estados)}")
    return {"normasPrincipais": normas_principais, "novidades": novidades, "cnae": cnae, "estados": estados}
