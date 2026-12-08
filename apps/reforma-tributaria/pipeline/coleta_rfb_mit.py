# -*- coding: utf-8 -*-
"""Coleta e executa localmente (via sqlite3 nativo) as migrações oficiais sob licença MIT da
Receita Federal do Brasil (`github.com/ReceitaFederal/calculadora-rtc-regime-regular`, Portaria COTEC 342/2026),
extraindo tabelas estruturadas oficiais: CST, cClassTrib, Anexos da LC 214/2025, NCMs com benefícios/IS,
NBS/LC 116, Simples Nacional, DF-e, Fundamentação Legal e Alíquotas de Referência."""
import json
import re
import sqlite3
import urllib.request
from pathlib import Path

REPO = "ReceitaFederal/calculadora-rtc-regime-regular"
API_BASE = f"https://api.github.com/repos/{REPO}"
USER_AGENT = "SaibaTudoReformaTributaria/0.1 (+https://saibatudo.net)"


def _get_cached(url: str, cache_path: Path, force: bool = False) -> str:
    if cache_path.exists() and not force:
        return cache_path.read_text(encoding="utf-8", errors="replace")
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json,*/*"})
    with urllib.request.urlopen(req, timeout=30) as r:
        txt = r.read().decode("utf-8", errors="replace")
    cache_path.write_text(txt, encoding="utf-8")
    return txt


def _ver_key(name: str) -> int:
    m = re.match(r"^[BV](\d+)", name)
    return int(m.group(1)) if m else 999999


def montar_banco_rfb(cache_dir: Path, force: bool = False, log=print):
    """Baixa as migrações MIT (apenas arquivos novos) e executa todas em sqlite3 em memória."""
    sql_dir = cache_dir / "rfb_mit_sql"
    sql_dir.mkdir(parents=True, exist_ok=True)
    criacao = json.loads(_get_cached(f"{API_BASE}/contents/flyway/sql/criacao", sql_dir / "_criacao.json", force=force))
    manutencao = json.loads(_get_cached(f"{API_BASE}/contents/flyway/sql/manutencao", sql_dir / "_manutencao.json", force=force))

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
    log(f"  [rfb-mit] {executados}/{len(arquivos)} migrações SQL oficiais aplicadas (última: {arquivos[-1][1]})")
    return con, {"total": len(arquivos), "executados": executados, "ultimaMigracao": arquivos[-1][1], "avisos": avisos}


def _rows(con, sql, params=()):
    return [dict(r) for r in con.execute(sql, params).fetchall()]


def _ativo(fim):
    return fim is None or str(fim).strip() == "" or str(fim) >= "2026-01-01"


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

    # 4. Anexos da LC 214/2025 (Cesta Básica, Saúde, Educação, etc.)
    anexos_mapa = {}
    anexo_por_id = {}
    for r in _rows(con, "SELECT * FROM ANEXO ORDER BY ANXO_NUMERO, ANXO_NUMERO_ITEM"):
        if not _ativo(r.get("ANXO_FIM_VIGENCIA")):
            continue
        num = str(r["ANXO_NUMERO"])
        anexo_por_id[r["ANXO_ID"]] = {"numero": num, "descricao": r["ANXO_DESCRICAO"], "item": r["ANXO_NUMERO_ITEM"], "texto": r["ANXO_TEXTO_ITEM"]}
        g = anexos_mapa.setdefault(num, {"numero": num, "descricao": r["ANXO_DESCRICAO"], "itens": []})
        g["itens"].append({"item": r["ANXO_NUMERO_ITEM"], "texto": r["ANXO_TEXTO_ITEM"]})
    anexos = sorted(anexos_mapa.values(), key=lambda x: (int(x["numero"]) if x["numero"].isdigit() else 999, x["numero"]))

    # 5. NCMs com benefícios/reduções/alíquota zero + NCMs de Imposto Seletivo
    ncm_desc = {r["NCM_CD"]: r["NCM_DESCRICAO"] for r in _rows(con, "SELECT NCM_CD, NCM_DESCRICAO FROM NCM")}
    ncm_beneficios = []
    vistos_ncm = set()
    for r in _rows(
        con,
        """SELECT NCMA_NCM_CD AS ncm, NCMA_CLTR_ID AS cl_id, NCMA_ANXO_ID AS anxo_id
           FROM NCM_APLICAVEL
           WHERE NCMA_FIM_VIGENCIA IS NULL OR NCMA_FIM_VIGENCIA >= '2026-01-01'
           ORDER BY NCMA_NCM_CD""",
    ):
        chave = (r["ncm"], r["cl_id"])
        if chave in vistos_ncm or r["cl_id"] not in cl_by_id:
            continue
        vistos_ncm.add(chave)
        cl = cl_by_id[r["cl_id"]]
        anx = anexo_por_id.get(r["anxo_id"])
        ncm_beneficios.append({
            "ncm": r["ncm"],
            "descricao": ncm_desc.get(r["ncm"]) or (anx["texto"] if anx else ""),
            "cClassTrib": cl["codigo"],
            "cst": cl["cst"],
            "tratamento": cl["descricao"],
            "reducao": cl["reducao"],
            "anexo": anx["numero"] if anx else None,
            "anexoDescricao": anx["descricao"] if anx else None,
        })

    # Imposto Seletivo (alíquotas ad valorem por NCM)
    is_ncms = []
    for r in _rows(
        con,
        """SELECT p.AAVP_NCM_CD AS ncm, a.AADV_VALOR AS aliquota, a.AADV_CLTR_ID AS cl_id
           FROM ALIQUOTA_AD_VALOREM_PRODUTO p
           JOIN ALIQUOTA_AD_VALOREM a ON a.AADV_ID = p.AAVP_AADV_ID
           WHERE p.AAVP_FIM_VIGENCIA IS NULL OR p.AAVP_FIM_VIGENCIA >= '2026-01-01'
           ORDER BY p.AAVP_NCM_CD""",
    ):
        is_ncms.append({
            "ncm": r["ncm"],
            "descricao": ncm_desc.get(r["ncm"]) or "",
            "aliquota": float(r["aliquota"]) if r["aliquota"] is not None else None,
            "cClassTrib": cl_by_id[r["cl_id"]]["codigo"] if r["cl_id"] in cl_by_id else None,
        })

    # 6. NBS & LC 116 (Serviços)
    lc116_desc = {r["LSLC_CD"]: r["LSLC_DESCRICAO"] for r in _rows(con, "SELECT LSLC_CD, LSLC_DESCRICAO FROM LISTA_SERVICOS_LC_116")}
    nbs_cl = {}
    for r in _rows(con, "SELECT NBSA_NBS_CD AS nbs, NBSA_CLTR_ID AS cl_id, NBSA_ANXO_ID AS anxo_id FROM NBS_APLICAVEL WHERE NBSA_FIM_VIGENCIA IS NULL OR NBSA_FIM_VIGENCIA >= '2026-01-01'"):
        if r["cl_id"] in cl_by_id:
            cl = cl_by_id[r["cl_id"]]
            anx = anexo_por_id.get(r["anxo_id"])
            nbs_cl.setdefault(r["nbs"], []).append({
                "cClassTrib": cl["codigo"], "tratamento": cl["descricao"], "reducao": cl["reducao"], "anexo": anx["numero"] if anx else None
            })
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

    # 7. Simples Nacional + DF-e + Alíquotas de Referência
    simples = {
        "atividades": _rows(con, "SELECT ATSN_ORDEM AS ordem, ATSN_ROTULO AS rotulo, ATSN_DESCRICAO AS descricao, ATSN_ANEXO_SEM_FATOR_R AS anexoSemFatorR, ATSN_ANEXO_COM_FATOR_R AS anexoComFatorR FROM ATIVIDADE_SIMPLES_NACIONAL ORDER BY ATSN_ORDEM"),
        "regimes": _rows(con, "SELECT RASN_CD AS codigo, RASN_DESCRICAO AS descricao, RASN_IN_CALCULA_TRIBUTOS AS calculaTributos, RASN_IN_GERA_IBS AS geraIbs FROM REGIME_APURACAO_SIMPLES_NACIONAL ORDER BY RASN_ID"),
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
