# -*- coding: utf-8 -*-
"""Coleta e executa localmente (via sqlite3 nativo) as migrações oficiais sob licença MIT da
Receita Federal do Brasil (`github.com/ReceitaFederal/calculadora-rtc-regime-regular`, Portaria COTEC 342/2026),
extraindo tabelas estruturadas oficiais: CST, cClassTrib, Anexos da LC 214/2025, NCMs com benefícios/IS,
NBS/LC 116, Simples Nacional, DF-e, Fundamentação Legal e Alíquotas de Referência."""
import json
import re
import sqlite3
import time
import urllib.request
from datetime import date
from pathlib import Path

REPO = "ReceitaFederal/calculadora-rtc-regime-regular"
REPOS_OFICIAIS_MIT = [
    ("regime-regular", "ReceitaFederal/calculadora-rtc-regime-regular"),
    ("simples-nacional", "ReceitaFederal/calculadora-rtc-simples-nacional"),
    ("gerador-danfse", "ReceitaFederal/calculadora-rtc-gerador-danfse"),
]
API_BASE = f"https://api.github.com/repos/{REPO}"
USER_AGENT = "SaibaTudoReformaTributaria/0.3 (+https://saibatudo.net)"
LIST_TTL_SECONDS = 86400

ROMANOS_ORDEM = {
    "I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8,
    "IX": 9, "X": 10, "XI": 11, "XII": 12, "XIII": 13, "XIV": 14, "XV": 15,
}
NOMES_ANEXO_LC214 = {
    "I": "Cesta Básica Nacional de Alimentos (Alíquota Zero)",
    "II": "Serviços de Educação (Redução de 60%)",
    "III": "Serviços de Saúde (Redução de 60%)",
    "IV": "Dispositivos Médicos (Redução de 60%)",
    "V": "Dispositivos de Acessibilidade para PCD (Redução de 60%)",
    "VI": "Composições para Nutrição Enteral e Parenteral (Redução de 60%)",
    "VII": "Alimentos Destinados ao Consumo Humano (Redução de 60%)",
    "VIII": "Produtos de Higiene Pessoal e Limpeza (Redução de 60%)",
    "IX": "Insumos Agropecuários e Aquícolas (Redução de 60%)",
    "X": "Produções Artísticas, Culturais, Jornalísticas e Audiovisuais (Redução de 60%)",
    "XI": "Bens e Serviços de Soberania e Segurança Nacional (Redução de 60%)",
    "XII": "Dispositivos Médicos (Alíquota Zero)",
    "XIII": "Dispositivos de Acessibilidade para PCD (Alíquota Zero)",
    # A base da Receita ainda traz a lista original; a LC 227/2026 revogou o anexo e passou a alíquota zero para o art. 146
    "XIV": "Medicamentos (lista original, revogada pela LC 227/2026: a alíquota zero agora segue o art. 146)",
    "XV": "Produtos Hortícolas, Frutas e Ovos (Alíquota Zero)",
}


def _get_cached(url: str, cache_path: Path, force: bool = False, max_age_s: int | None = None) -> str:
    if cache_path.exists() and not force:
        if max_age_s is None or (time.time() - cache_path.stat().st_mtime) < max_age_s:
            return cache_path.read_text(encoding="utf-8", errors="replace")
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json,*/*"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            txt = r.read().decode("utf-8", errors="replace")
        cache_path.write_text(txt, encoding="utf-8")
        return txt
    except Exception:
        if cache_path.exists():
            return cache_path.read_text(encoding="utf-8", errors="replace")
        raise


def _ver_key(name: str) -> int:
    m = re.match(r"^[BV](\d+)", name)
    return int(m.group(1)) if m else 999999


def montar_banco_rfb(cache_dir: Path, force: bool = False, log=print):
    """Baixa as migrações MIT (apenas arquivos novos) e executa todas em sqlite3 em memória."""
    sql_dir = cache_dir / "rfb_mit_sql"
    sql_dir.mkdir(parents=True, exist_ok=True)
    criacao = json.loads(_get_cached(f"{API_BASE}/contents/flyway/sql/criacao", sql_dir / "_criacao.json", force=force, max_age_s=LIST_TTL_SECONDS))
    manutencao = json.loads(_get_cached(f"{API_BASE}/contents/flyway/sql/manutencao", sql_dir / "_manutencao.json", force=force, max_age_s=LIST_TTL_SECONDS))

    arquivos = []
    for it in criacao:
        if it["name"].startswith("B") and it["name"].endswith(".sql"):
            arquivos.append((0, it["name"], it["download_url"]))
    for it in sorted(manutencao, key=lambda x: _ver_key(x["name"])):
        if it["name"].startswith("V") and it["name"].endswith(".sql"):
            arquivos.append((_ver_key(it["name"]), it["name"], it["download_url"]))

    con = sqlite3.connect(":memory:")
    con.row_factory = sqlite3.Row
    executados, avisos = 0, []
    for _, nome, url in arquivos:
        sql = _get_cached(url, sql_dir / nome, force=False)  # migrações Flyway são imutáveis por versão
        try:
            con.executescript("PRAGMA foreign_keys = OFF;\n" + sql)
            executados += 1
        except Exception as exc:
            avisos.append({"arquivo": nome, "erro": str(exc)[:180]})
    if avisos:
        raise RuntimeError(f"Falha ao aplicar {len(avisos)} migração(ões) RFB MIT: {avisos[:3]}")
    repos_meta = []
    for slug, repo_slug in REPOS_OFICIAIS_MIT:
        try:
            raw = _get_cached(
                f"https://api.github.com/repos/{repo_slug}",
                sql_dir / f"_repo_{slug}.json",
                force=force,
                max_age_s=LIST_TTL_SECONDS,
            )
            info = json.loads(raw)
            repos_meta.append({
                "id": slug,
                "repo": repo_slug,
                "url": f"https://github.com/{repo_slug}",
                "licenca": ((info.get("license") or {}).get("spdx_id") or "MIT"),
                "pushedAt": info.get("pushed_at"),
                "defaultBranch": info.get("default_branch") or "main",
            })
        except Exception:
            repos_meta.append({"id": slug, "repo": repo_slug, "url": f"https://github.com/{repo_slug}", "licenca": "MIT"})
    log(f"  [rfb-mit] {executados}/{len(arquivos)} migrações SQL oficiais aplicadas (última: {arquivos[-1][1]}) | repos MIT={len(repos_meta)}")
    return con, {
        "total": len(arquivos),
        "executados": executados,
        "ultimaMigracao": arquivos[-1][1],
        "avisos": avisos,
        "repositoriosMit": repos_meta,
    }


def _rows(con, sql, params=()):
    return [dict(r) for r in con.execute(sql, params).fetchall()]


def _ativo(fim, ref_iso: str | None = None):
    corte = ref_iso or date.today().isoformat()
    return fim is None or str(fim).strip() == "" or str(fim)[:10] >= corte


def _item_sort_key(item_str):
    parts = [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", str(item_str or ""))]
    return parts


def grupo_da_ncm(ncm: str, descricoes: dict) -> str | None:
    """Descrição da posição de 4 dígitos para o código cuja descrição não se entende sozinha ("- Outros", "-- Outras, congeladas").
    Sem ela, quem busca "óleo de soja" não acha a 1507.90, que na tabela oficial se chama só "- Outros"."""
    codigo = re.sub(r"\D", "", str(ncm or ""))
    propria = re.sub(r"<[^>]+>", "", descricoes.get(ncm) or "").strip()
    if len(codigo) <= 4 or not re.match(r"-|outr[oa]s?\b", propria, re.I):
        return None
    grupo = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", descricoes.get(codigo[:4]) or "")).strip().rstrip(".:")
    if len(grupo) > 160:
        grupo = grupo[:160].rsplit(" ", 1)[0].rstrip(",;") + "…"
    return grupo or None


def extrair_tabelas(con) -> dict:
    """Extrai tabelas enxutas e auditáveis para o pacote assinado do SaibaTudo Reforma Tributária."""
    versoes = _rows(con, "SELECT VRBD_VERSAO_BASE_DADO AS versao, VRBD_DATA AS data, VRBD_DESCRICAO AS descricao FROM VERSAO_BASE_DADO ORDER BY VRBD_ID DESC LIMIT 5")
    tributos = _rows(con, "SELECT TBTO_ID AS id, TBTO_SIGLA AS sigla, TBTO_NOME AS nome, TBTO_ENTE_FEDERATIVO AS ente FROM TRIBUTO ORDER BY TBTO_ID")
    trib_sigla = {t["id"]: t["sigla"] for t in tributos}

    # 1. CSTs oficiais
    csts = [
        {
            "codigo": r["SITR_CD"],
            "descricao": r["SITR_DESCRICAO"],
            "indIBSCBS": bool(r["SITR_IND_GIBSCBS"]),
            "inicioVigencia": r["SITR_INICIO_VIGENCIA"],
            "fimVigencia": r["SITR_FIM_VIGENCIA"],
        }
        for r in _rows(con, "SELECT * FROM SITUACAO_TRIBUTARIA ORDER BY SITR_CD")
        if _ativo(r.get("SITR_FIM_VIGENCIA"))
    ]

    # 2. Fundamentações legais + percentuais de redução por cClassTrib
    fund_por_cl = {}
    for r in _rows(
        con,
        """SELECT fc.FDCL_CLTR_ID AS cl_id, fl.FDLG_TEXTO_CURTO AS curto, fl.FDLG_REFERENCIA_NORMATIVA AS ref, fl.FDLG_TEXTO AS texto
           FROM FUNDAMENTACAO_CLASSIFICACAO fc
           JOIN FUNDAMENTACAO_LEGAL fl ON fl.FDLG_ID = fc.FDCL_FDLG_ID
           WHERE fc.FDCL_FIM_VIGENCIA IS NULL OR fc.FDCL_FIM_VIGENCIA >= '2026-01-01'""",
    ):
        fund_por_cl.setdefault(r["cl_id"], []).append({
            "referencia": r["ref"] or r["curto"] or "",
            "resumo": (r["curto"] or r["texto"] or "")[:240],
        })

    red_por_cl = {}
    for r in _rows(
        con,
        """SELECT PERE_CLTR_ID AS cl_id, PERE_TBTO_ID AS tb_id, PERE_VALOR AS valor
           FROM PERCENTUAL_REDUCAO
           WHERE PERE_FIM_VIGENCIA IS NULL OR PERE_FIM_VIGENCIA >= '2026-01-01'""",
    ):
        sig = trib_sigla.get(r["tb_id"], str(r["tb_id"]))
        red_por_cl.setdefault(r["cl_id"], {})[sig] = float(r["valor"])

    # 3. Classificações Tributárias (cClassTrib)
    cclasstrib = []
    cl_by_id = {}
    for r in _rows(con, "SELECT * FROM CLASSIFICACAO_TRIBUTARIA ORDER BY CLTR_CD"):
        if not _ativo(r.get("CLTR_FIM_VIGENCIA")):
            continue
        item = {
            "id": r["CLTR_ID"],
            "codigo": r["CLTR_CD"],
            "cst": str(r["CLTR_CD"])[:3],
            "descricao": r["CLTR_DESCRICAO"],
            "memoriaCalculo": r.get("CLTR_MEMORIA_CALCULO") or "",
            "creditoAdquirenteCBS": bool(r.get("CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_CBS")),
            "creditoAdquirenteIBS": bool(r.get("CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_IBS")),
            "reducao": red_por_cl.get(r["CLTR_ID"], {}),
            "fundamentacao": fund_por_cl.get(r["CLTR_ID"], [])[:3],
            "inicioVigencia": r.get("CLTR_INICIO_VIGENCIA"),
        }
        cclasstrib.append(item)
        cl_by_id[r["CLTR_ID"]] = item

    # 4. Anexos da LC 214/2025 (ordenados por romano I..XV e itens numericamente 1, 2, ..., 10)
    anexos_mapa = {}
    anexo_por_id = {}
    for r in _rows(con, "SELECT * FROM ANEXO"):
        if not _ativo(r.get("ANXO_FIM_VIGENCIA")):
            continue
        num = str(r["ANXO_NUMERO"]).strip().upper()
        desc_raw = (r["ANXO_DESCRICAO"] or "").strip()
        desc = NOMES_ANEXO_LC214.get(num) or (desc_raw if desc_raw.lower() != "descrição" else f"Anexo {num} (LC 214/2025)")
        anexo_por_id[r["ANXO_ID"]] = {"numero": num, "descricao": desc, "item": r["ANXO_NUMERO_ITEM"], "texto": r["ANXO_TEXTO_ITEM"]}
        g = anexos_mapa.setdefault(num, {"numero": num, "descricao": desc, "itens": []})
        g["itens"].append({"item": str(r["ANXO_NUMERO_ITEM"]), "texto": r["ANXO_TEXTO_ITEM"]})
    for g in anexos_mapa.values():
        g["itens"].sort(key=lambda it: _item_sort_key(it["item"]))
    anexos = sorted(anexos_mapa.values(), key=lambda x: (ROMANOS_ORDEM.get(x["numero"], 999), x["numero"]))

    # 5. NCMs com benefícios/reduções/alíquota zero + Exceções oficiais (EXCECAO_NCM_APLICAVEL) + Imposto Seletivo
    ncm_desc = {r["NCM_CD"]: r["NCM_DESCRICAO"] for r in _rows(con, "SELECT NCM_CD, NCM_DESCRICAO FROM NCM")}
    excecoes_ncm_por_ncma = {}
    for r in _rows(con, "SELECT ENCM_NCMA_ID AS ncma_id, ENCM_NCM_CD AS ncm_ex, ENCM_FIM_VIGENCIA AS fim FROM EXCECAO_NCM_APLICAVEL"):
        if _ativo(r.get("fim")):
            excecoes_ncm_por_ncma.setdefault(r["ncma_id"], []).append(r["ncm_ex"])

    ncm_beneficios = []
    vistos_ncm = {}
    for r in _rows(
        con,
        """SELECT NCMA_ID AS ncma_id, NCMA_NCM_CD AS ncm, NCMA_CLTR_ID AS cl_id, NCMA_ANXO_ID AS anxo_id,
                  NCMA_INICIO_VIGENCIA AS inicio, NCMA_FIM_VIGENCIA AS fim
           FROM NCM_APLICAVEL
           ORDER BY NCMA_NCM_CD""",
    ):
        if not _ativo(r.get("fim")) or r["cl_id"] not in cl_by_id:
            continue
        exs = sorted(set(excecoes_ncm_por_ncma.get(r["ncma_id"], [])))
        chave = (r["ncm"], r["cl_id"])
        if chave in vistos_ncm:
            if exs:
                vistos_ncm[chave]["excecoes"] = sorted(set(vistos_ncm[chave].get("excecoes", []) + exs))
            continue
        cl = cl_by_id[r["cl_id"]]
        anx = anexo_por_id.get(r["anxo_id"])
        item_ncm = {
            "ncm": r["ncm"],
            "descricao": ncm_desc.get(r["ncm"]) or (anx["texto"] if anx else ""),
            "cClassTrib": cl["codigo"],
            "cst": cl["cst"],
            "tratamento": cl["descricao"],
            "reducao": cl["reducao"],
            "anexo": anx["numero"] if anx else None,
            "anexoDescricao": anx["descricao"] if anx else None,
            **({"itemAnexo": str(anx["item"])} if anx and anx["item"] else {}),
            "inicioVigencia": r.get("inicio"),
            "fimVigencia": r.get("fim"),
        }
        grupo = grupo_da_ncm(r["ncm"], ncm_desc)
        if grupo:
            item_ncm["grupo"] = grupo
        if exs:
            item_ncm["excecoes"] = exs
        vistos_ncm[chave] = item_ncm
        ncm_beneficios.append(item_ncm)

    # Imposto Seletivo (alíquotas ad valorem por NCM + EXCECAO_AD_VALOREM_PRODUTO)
    exc_is_por_aavp = {}
    for r in _rows(con, "SELECT EAVP_AAVP_ID AS aavp_id, EAVP_NCM_CD AS ncm_ex, EAVP_FIM_VIGENCIA AS fim FROM EXCECAO_AD_VALOREM_PRODUTO"):
        if _ativo(r.get("fim")):
            exc_is_por_aavp.setdefault(r["aavp_id"], []).append(r["ncm_ex"])

    is_ncms = []
    for r in _rows(
        con,
        """SELECT p.AAVP_ID AS aavp_id, p.AAVP_NCM_CD AS ncm, p.AAVP_INICIO_VIGENCIA AS inicio, p.AAVP_FIM_VIGENCIA AS fim,
                  a.AADV_VALOR AS aliquota, a.AADV_CLTR_ID AS cl_id
           FROM ALIQUOTA_AD_VALOREM_PRODUTO p
           JOIN ALIQUOTA_AD_VALOREM a ON a.AADV_ID = p.AAVP_AADV_ID
           ORDER BY p.AAVP_NCM_CD""",
    ):
        if not _ativo(r.get("fim")):
            continue
        item_is = {
            "ncm": r["ncm"],
            "descricao": ncm_desc.get(r["ncm"]) or "",
            "aliquota": float(r["aliquota"]) if r["aliquota"] is not None else None,
            "cClassTrib": cl_by_id[r["cl_id"]]["codigo"] if r["cl_id"] in cl_by_id else None,
            "inicioVigencia": r.get("inicio"),
        }
        grupo = grupo_da_ncm(r["ncm"], ncm_desc)
        if grupo:
            item_is["grupo"] = grupo
        exs_is = sorted(set(exc_is_por_aavp.get(r["aavp_id"], [])))
        if exs_is:
            item_is["excecoes"] = exs_is
        is_ncms.append(item_is)

    # 6. NBS & LC 116 (Serviços) + EXCECAO_NBS_APLICAVEL
    lc116_desc = {r["LSLC_CD"]: r["LSLC_DESCRICAO"] for r in _rows(con, "SELECT LSLC_CD, LSLC_DESCRICAO FROM LISTA_SERVICOS_LC_116")}
    exc_nbs_por_nbsa = {}
    for r in _rows(con, "SELECT ENBS_NBSA_ID AS nbsa_id, ENBS_NBS_CD AS nbs_ex, ENBS_FIM_VIGENCIA AS fim FROM EXCECAO_NBS_APLICAVEL"):
        if _ativo(r.get("fim")):
            exc_nbs_por_nbsa.setdefault(r["nbsa_id"], []).append(r["nbs_ex"])
    nbs_cl = {}
    for r in _rows(con, "SELECT NBSA_ID AS nbsa_id, NBSA_NBS_CD AS nbs, NBSA_CLTR_ID AS cl_id, NBSA_ANXO_ID AS anxo_id, NBSA_FIM_VIGENCIA AS fim FROM NBS_APLICAVEL"):
        if _ativo(r.get("fim")) and r["cl_id"] in cl_by_id:
            cl = cl_by_id[r["cl_id"]]
            anx = anexo_por_id.get(r["anxo_id"])
            entry = {
                "cClassTrib": cl["codigo"], "tratamento": cl["descricao"], "reducao": cl["reducao"], "anexo": anx["numero"] if anx else None
            }
            exs_nbs = sorted(set(exc_nbs_por_nbsa.get(r["nbsa_id"], [])))
            if exs_nbs:
                entry["excecoes"] = exs_nbs
            nbs_cl.setdefault(r["nbs"], []).append(entry)
    nbs_servicos = [
        {
            "nbs": r["NBS_CD"],
            "descricao": r["NBS_DESCRICAO"],
            "lc116": r.get("NBS_LC_116") or None,
            "lc116Descricao": lc116_desc.get(r.get("NBS_LC_116") or ""),
            "beneficios": nbs_cl.get(r["NBS_CD"], []),
        }
        for r in _rows(con, "SELECT * FROM NBS ORDER BY NBS_CD")
        if _ativo(r.get("NBS_FIM_VIGENCIA"))
    ]

    # 7. Simples Nacional (completo com enquadramento e receitas da base RFB) + DF-e + Alíquotas de Referência
    simples = {
        "atividades": _rows(con, "SELECT ATSN_ORDEM AS ordem, ATSN_ROTULO AS rotulo, ATSN_DESCRICAO AS descricao, ATSN_ANEXO_SEM_FATOR_R AS anexoSemFatorR, ATSN_ANEXO_COM_FATOR_R AS anexoComFatorR FROM ATIVIDADE_SIMPLES_NACIONAL ORDER BY ATSN_ORDEM"),
        "regimes": _rows(con, "SELECT RASN_CD AS codigo, RASN_DESCRICAO AS descricao, RASN_IN_CALCULA_TRIBUTOS AS calculaTributos, RASN_IN_GERA_IBS AS geraIbs FROM REGIME_APURACAO_SIMPLES_NACIONAL ORDER BY RASN_ID"),
        "enquadramentos": _rows(con, "SELECT ERSN_VOCABULARIO_REGIME AS vocabulario, ERSN_CRT AS crt, ERSN_TPREGIMEIBSCBS AS tpRegimeIbsCbs, ERSN_OPSIMPNAC AS opSimpNac, ERSN_REGAPIBSCBSSN AS regApIbsCbsSn FROM ENQUADRAMENTO_REGIME_SIMPLES_NACIONAL ORDER BY ERSN_ID"),
        "tiposReceitaBruta": _rows(con, "SELECT TRBS_CD AS codigo, TRBS_DESCRICAO AS descricao, TRBS_IN_COMPOE_RECEITA AS compoeReceita, TRBS_FATOR_RECEITA AS fatorReceita FROM TIPO_RECEITA_BRUTA_SIMPLES_NACIONAL ORDER BY TRBS_ID"),
    }
    dfe = {
        "tipos": [
            {"sigla": r["TPDF_SIGLA"], "descricao": r["TPDF_DESCRICAO"]}
            for r in _rows(con, "SELECT * FROM TIPO_DFE ORDER BY TPDF_SIGLA")
            if _ativo(r.get("TPDF_FIM_VIGENCIA"))
        ],
        "indicadoresOperacao": [
            {"codigo": r["IOIC_CD"], "tipoOperacao": r["IOIC_TIPO_OPERACAO"], "localIncidencia": r["IOIC_LOCAL_INCIDENCIA"]}
            for r in _rows(con, "SELECT * FROM INDICADOR_OPERACAO_IBS_CBS ORDER BY IOIC_CD")
            if _ativo(r.get("IOIC_FIM_VIGENCIA"))
        ],
    }
    aliquotas_ref = [
        {"tributo": trib_sigla.get(r["ALRE_TBTO_ID"], str(r["ALRE_TBTO_ID"])), "valor": float(r["ALRE_VALOR"]), "inicio": r["ALRE_INICIO_VIGENCIA"], "fim": r["ALRE_FIM_VIGENCIA"]}
        for r in _rows(con, "SELECT * FROM ALIQUOTA_REFERENCIA ORDER BY ALRE_TBTO_ID, ALRE_INICIO_VIGENCIA")
    ]

    return {
        "versaoRfb": versoes[0] if versoes else {"versao": "desconhecida"},
        "tributos": tributos,
        "csts": csts,
        "cclasstrib": cclasstrib,
        "anexos": anexos,
        "ncm_beneficios": ncm_beneficios,
        "imposto_seletivo_ncm": is_ncms,
        "nbs_servicos": nbs_servicos,
        "simples_nacional": simples,
        "dfe": dfe,
        "aliquotas_referencia": aliquotas_ref,
    }
