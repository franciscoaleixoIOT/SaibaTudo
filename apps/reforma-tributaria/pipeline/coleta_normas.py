# -*- coding: utf-8 -*-
"""Coleta metadados normativos e acompanhamento legislativo em tempo real das APIs oficiais abertas:
- Senado Federal (LC 214/2025, LC 227/2026 e matérias sobre IBS/CBS/IS)
- Câmara dos Deputados (proposições recentes sobre Reforma Tributária)
- IBGE (seções da CNAE 2.0)

Falhas passageiras em uma API caem graciosamente no último cache em disco (nunca derrubam o build).
"""
import json
import urllib.parse
import urllib.request
from pathlib import Path

USER_AGENT = "SaibaTudoReformaTributaria/0.1 (+https://saibatudo.net)"


def _get_json(url: str, cache_file: Path):
    cache_file.parent.mkdir(parents=True, exist_ok=True)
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


def coletar_normas_e_cnae(cache_dir: Path, log=print) -> dict:
    pasta = cache_dir / "apis_oficiais"
    novidades = []

    # 1. Senado Federal: normas principais (LC 214/2025 e LC 227/2026)
    normas_principais = []
    for codigo, rotulo, url_planalto in [
        ("40180341", "Lei Complementar nº 214/2025", "https://www.planalto.gov.br/ccivil_03/leis/lcp/Lcp214.htm"),
        ("42042119", "Lei Complementar nº 227/2026", "https://www.planalto.gov.br/ccivil_03/leis/lcp/Lcp227.htm"),
    ]:
        d = _get_json(f"https://legis.senado.leg.br/dadosabertos/legislacao/{codigo}", pasta / f"senado_{codigo}.json")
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
    camara = _get_json(
        "https://dadosabertos.camara.leg.br/api/v2/proposicoes?keywords="
        + urllib.parse.quote("reforma tributária")
        + "&itens=15&ordem=DESC&ordenarPor=id",
        pasta / "camara_proposicoes.json",
    )
    if camara and isinstance(camara.get("dados"), list):
        for p in camara["dados"]:
            sigla = f"{p.get('siglaTipo', '')} {p.get('numero', '')}/{p.get('ano', '')}".strip()
            novidades.append({
                "id": f"camara-{p.get('id')}",
                "orgao": "Câmara dos Deputados",
                "tipo": p.get("siglaTipo") or "Proposição",
                "identificacao": sigla,
                "titulo": sigla,
                "resumo": (p.get("ementa") or "").strip()[:360],
                "ano": p.get("ano"),
                "url": f"https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao={p.get('id')}",
            })

    # 3. Senado Federal: matérias 2025/2026 citando IBS ou CBS
    for ano in (2026, 2025):
        sen = _get_json(
            f"https://legis.senado.leg.br/dadosabertos/materia/pesquisa/lista?palavraChave=IBS&ano={ano}",
            pasta / f"senado_ibs_{ano}.json",
        )
        mats = (((sen or {}).get("PesquisaBasicaMateria") or {}).get("Materias") or {}).get("Materia") or []
        if isinstance(mats, dict):
            mats = [mats]
        for m in mats[:8]:
            ident = m.get("IdentificacaoMateria") or {}
            dados = m.get("DadosBasicosMateria") or {}
            cod = ident.get("CodigoMateria")
            sigla = f"{ident.get('SiglaSubtipoMateria', '')} {ident.get('NumeroMateria', '')}/{ident.get('AnoMateria', '')}".strip()
            if not cod:
                continue
            novidades.append({
                "id": f"senado-mat-{cod}",
                "orgao": "Senado Federal",
                "tipo": ident.get("SiglaSubtipoMateria") or "Matéria",
                "identificacao": sigla,
                "titulo": sigla,
                "resumo": (dados.get("EmentaMateria") or "").strip()[:360],
                "ano": ident.get("AnoMateria"),
                "url": f"https://www25.senado.leg.br/web/atividade/materias/-/materia/{cod}",
            })

    # 4. IBGE CNAE seções + IBGE Localidades (27 UFs)
    cnae_raw = _get_json("https://servicodados.ibge.gov.br/api/v2/cnae/secoes", pasta / "ibge_cnae_secoes.json") or []
    cnae = [{"id": x.get("id"), "descricao": x.get("descricao")} for x in cnae_raw if isinstance(x, dict)]

    ufs_raw = _get_json("https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome", pasta / "ibge_estados.json") or []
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
