# -*- coding: utf-8 -*-
"""Constrói, valida e assina (ECDSA P-256) o pacote oficial `data/reforma-tributaria/`."""
import argparse
import hashlib
import json
import os
import shutil
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import coleta_atos as CA  # noqa: E402
import coleta_normas as CN  # noqa: E402
import coleta_rfb_mit as RFB  # noqa: E402
import regras as R  # noqa: E402
import sign as S  # noqa: E402

RAIZ = Path(__file__).resolve().parent.parent
OUT_PADRAO = RAIZ / "data" / "reforma-tributaria"
CACHE_PADRAO = Path(__file__).resolve().parent / ".cache"
PUB_PADRAO = Path(__file__).resolve().parent / "data_signing_public.pem"
IDIOMAS = ["pt-BR", "en", "es", "de", "fr"]
SCHEMA_VERSION = 1


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for blk in iter(lambda: f.read(65536), b""):
            h.update(blk)
    return h.hexdigest()


def escrever_json(root: Path, rel: str, obj, indent=None) -> str:
    p = root / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    txt = json.dumps(obj, ensure_ascii=False, indent=indent, separators=(",", ":") if indent is None else None) + "\n"
    p.write_text(txt, encoding="utf-8", newline="\n")  # mesmos bytes no Windows e no GitHub
    return rel


def fontes_oficiais(hoje: str) -> list:
    return [
        {
            "id": "rfb-calculadora-mit",
            "nome": "Receita Federal do Brasil — Calculadora RTC Regime Regular (Portaria COTEC 342/2026)",
            "mantenedor": "Receita Federal do Brasil / Serpro",
            "url": "https://github.com/ReceitaFederal/calculadora-rtc-regime-regular",
            "licenca": "MIT",
            "uso": "dados",
            "acessadoEm": hoje,
        },
        {
            "id": "rfb-simples-mit",
            "nome": "Receita Federal do Brasil — Calculadora RTC Simples Nacional (Portaria COTEC 342/2026)",
            "mantenedor": "Receita Federal do Brasil / Serpro",
            "url": "https://github.com/ReceitaFederal/calculadora-rtc-simples-nacional",
            "licenca": "MIT",
            "uso": "dados",
            "acessadoEm": hoje,
        },
        {
            "id": "rfb-danfse-mit",
            "nome": "Receita Federal do Brasil — Gerador DANFSe (Portaria COTEC 342/2026)",
            "mantenedor": "Receita Federal do Brasil / Serpro",
            "url": "https://github.com/ReceitaFederal/calculadora-rtc-gerador-danfse",
            "licenca": "MIT",
            "uso": "link",
            "acessadoEm": hoje,
        },
        {
            "id": "tcu-aliquota-ref",
            "nome": "Tribunal de Contas da União — Cálculo da Alíquota de Referência da CBS 2027",
            "mantenedor": "TCU",
            "url": "https://sites.tcu.gov.br/reforma-tributaria/visao-cbs-2027.html",
            "licenca": "domínio público",
            "uso": "referencia",
            "acessadoEm": hoje,
        },
        {
            "id": "planalto-legislacao",
            "nome": "Legislação Oficial (EC 132/2023, LC 214/2025 e LC 227/2026)",
            "mantenedor": "Presidência da República / Congresso Nacional",
            "url": "https://legis.senado.leg.br/norma/40180341",
            "licenca": "domínio público",
            "uso": "textos",
            "acessadoEm": hoje,
        },
        {
            "id": "senado-dados-abertos",
            "nome": "Senado Federal — Dados Abertos Legislativos",
            "mantenedor": "Senado Federal",
            "url": "https://www12.senado.leg.br/hpsenado",
            "licenca": "domínio público",
            "uso": "dados",
            "acessadoEm": hoje,
        },
        {
            "id": "camara-dados-abertos",
            "nome": "Câmara dos Deputados — Dados Abertos",
            "mantenedor": "Câmara dos Deputados",
            "url": "https://dadosabertos.camara.leg.br/",
            "licenca": "domínio público",
            "uso": "dados",
            "acessadoEm": hoje,
        },
        {
            "id": "ibge-cnae",
            "nome": "IBGE — Classificação CNAE e Localidades (27 UFs)",
            "mantenedor": "IBGE",
            "url": "https://servicodados.ibge.gov.br/api/v1/localidades/estados",
            "licenca": "domínio público",
            "uso": "dados",
            "acessadoEm": hoje,
        },
        {
            "id": "cgibs-site",
            "nome": "Comitê Gestor do IBS — legislação (resoluções, atos conjuntos, atos técnicos, portarias) e notícias",
            "mantenedor": "Comitê Gestor do IBS (CG-IBS)",
            "url": "https://www.cgibs.gov.br/legislacoes",
            "licenca": "atos oficiais (domínio público); notícias: título, data e link",
            "uso": "dados",
            "acessadoEm": hoje,
        },
        {
            "id": "rfb-portal",
            "nome": "Receita Federal — publicações sobre a Reforma Tributária do Consumo (busca oficial em RSS)",
            "mantenedor": "Receita Federal do Brasil",
            "url": "https://www.gov.br/receitafederal/pt-br",
            "licenca": "CC BY-ND 3.0 (gov.br): título, data, descrição sem alteração e link",
            "uso": "dados",
            "acessadoEm": hoje,
        },
        {
            "id": "portal-nfe",
            "nome": "Portal Nacional da NF-e — notas técnicas e informes técnicos",
            "mantenedor": "ENCAT / Receita Federal do Brasil",
            "url": "https://www.nfe.fazenda.gov.br/portal/",
            "licenca": "documentos técnicos oficiais: título, data, descrição e link",
            "uso": "dados",
            "acessadoEm": hoje,
        },
        {
            "id": "portal-tributos-cgibs",
            "nome": "Portal Nacional da Tributação sobre o Consumo & CG-IBS",
            "mantenedor": "Ministério da Fazenda / RFB / CG-IBS",
            "url": "https://consumo.tributos.gov.br/",
            "licenca": "link oficial",
            "uso": "link",
            "acessadoEm": hoje,
        },
    ]


def validar(out: Path) -> list:
    erros = []
    mp = out / "manifest.json"
    if not mp.exists():
        return ["manifest.json ausente"]
    m = json.loads(mp.read_text(encoding="utf-8"))
    for rel, info in m["files"].items():
        p = out / rel
        if not p.exists():
            erros.append(f"arquivo ausente: {rel}")
        elif sha256_file(p) != info["sha256"] or p.stat().st_size != info["bytes"]:
            erros.append(f"checksum divergente: {rel}")
    c = m.get("contagens") or {}
    if c.get("csts", 0) < 10:
        erros.append(f"poucos CSTs: {c.get('csts')}")
    if c.get("cClassTrib", 0) < 50:
        erros.append(f"poucos cClassTrib: {c.get('cClassTrib')}")
    if c.get("anexos", 0) < 5:
        erros.append(f"poucos anexos: {c.get('anexos')}")
    if c.get("ncmBeneficios", 0) < 100:
        erros.append(f"poucos NCMs com benefício: {c.get('ncmBeneficios')}")
    if c.get("textos", 0) < 8:
        erros.append(f"poucos textos oficiais: {c.get('textos')}")
    return erros


def trocar_atomicamente(novo: Path, destino: Path):
    antigo = destino.with_name(destino.name + ".antigo")
    if antigo.exists():
        shutil.rmtree(antigo)
    tinha = destino.exists()
    if tinha:
        os.replace(destino, antigo)
    try:
        os.replace(novo, destino)
    except OSError:
        if tinha:
            os.replace(antigo, destino)
        raise
    if antigo.exists():
        shutil.rmtree(antigo, ignore_errors=True)


def construir(args):
    t0 = time.time()
    out = Path(args.out)
    cache = Path(args.cache)
    novo = out.with_name(out.name + ".novo")
    if novo.exists():
        shutil.rmtree(novo)
    novo.mkdir(parents=True, exist_ok=True)
    agora = datetime.now(timezone.utc)
    hoje = agora.strftime("%Y-%m-%d")

    try:
        print("== 1/3 Coletando base oficial MIT da Receita Federal (sqlite3)", flush=True)
        con, meta_rfb = RFB.montar_banco_rfb(cache, force=args.forcar, log=print)
        tabelas = RFB.extrair_tabelas(con)
        con.close()

        print("== 2/3 Coletando APIs oficiais (Senado, Câmara, IBGE)", flush=True)
        normas = CN.coletar_normas_e_cnae(cache, log=print)

        print("== 2b/3 Coletando atos oficiais (CG-IBS, Receita Federal, Portal NF-e)", flush=True)
        try:
            anteriores = json.loads((out / "novidades.json").read_text(encoding="utf-8")).get("atos") or []
        except Exception:
            anteriores = []
        atos = CA.coletar_atos(cache, force=args.forcar, log=print, anteriores=anteriores)

        print("== 3/3 Montando regras, textos oficiais e manifesto assinado", flush=True)
        rels = []
        rels.append(escrever_json(novo, "regras.json", R.montar_regras(hoje), indent=2))
        rels.append(escrever_json(novo, "fontes.json", {"fontes": fontes_oficiais(hoje)}, indent=2))
        rels.append(escrever_json(novo, "tabelas/csts.json", tabelas["csts"]))
        rels.append(escrever_json(novo, "tabelas/cclasstrib.json", tabelas["cclasstrib"]))
        rels.append(escrever_json(novo, "tabelas/anexos.json", tabelas["anexos"]))
        rels.append(escrever_json(novo, "tabelas/ncm_beneficios.json", tabelas["ncm_beneficios"]))
        rels.append(escrever_json(novo, "tabelas/imposto_seletivo_ncm.json", tabelas["imposto_seletivo_ncm"]))
        rels.append(escrever_json(novo, "tabelas/nbs_servicos.json", tabelas["nbs_servicos"]))
        rels.append(escrever_json(novo, "tabelas/simples_nacional.json", tabelas["simples_nacional"]))
        rels.append(escrever_json(novo, "tabelas/dfe.json", tabelas["dfe"]))
        rels.append(escrever_json(novo, "tabelas/aliquotas_referencia.json", tabelas["aliquotas_referencia"]))
        rels.append(escrever_json(novo, "tabelas/cnae.json", normas["cnae"]))
        rels.append(escrever_json(novo, "tabelas/estados_ibge.json", normas["estados"]))
        rels.append(escrever_json(novo, "novidades.json", {
            "atualizadoEm": agora.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "normasPrincipais": normas["normasPrincipais"],
            "itens": normas["novidades"],
            "atos": atos["atos"],
            # sem o campo "situacao" (cache/rede): ele muda a cada execução e fica em stats.json
            "fontesAtos": [{k: v for k, v in f.items() if k != "situacao"} for f in atos["fontesAtos"]],
        }, indent=2))

        textos = R.montar_textos_oficiais(hoje)
        textos_anexos = [
            {
                "id": f"oficial-anexo-{str(a.get('numero', '')).lower().replace(' ', '-')}",
                "titulo": f"Anexo {a.get('numero')} da LC 214/2025",
                "referenciaLegal": f"LC 214/2025, Anexo {a.get('numero')}",
                "palavrasChave": [f"anexo {str(a.get('numero', '')).lower()}", "lc 214", "reducao"],
                "textoPt": (
                    f"Anexo {a.get('numero')} da LC 214/2025: {a.get('descricao', '')} "
                    f"({len(a.get('itens') or [])} itens oficiais). "
                    + "Exemplos: "
                    + "; ".join(f"{it.get('item')}. {it.get('texto')}" for it in (a.get("itens") or [])[:6])
                )[:1150],
                "atualizadoEm": hoje,
            }
            for a in (tabelas.get("anexos") or [])
            if a.get("numero")
        ]
        textos_atos = [
            {
                "id": f"oficial-ato-{idx:03d}",
                "titulo": str(at.get("titulo") or f"Ato oficial {idx}")[:160],
                "referenciaLegal": f"{at.get('orgao') or 'Órgão oficial'} ({at.get('data') or hoje})",
                "palavrasChave": [str(at.get("orgao") or "").lower(), "ato", "nota tecnica"],
                "textoPt": f"{at.get('titulo', '')} — {at.get('resumo') or at.get('descricao') or ''} ({at.get('url', '')})"[:1150],
                "atualizadoEm": str(at.get("data") or hoje)[:10],
            }
            for idx, at in enumerate((atos.get("atos") or [])[:25], 1)
            if at.get("titulo")
        ]
        rels.append(escrever_json(novo, "textos/oficial/lote-001.json", textos))
        lotes_idx = [{
            "caminho": "textos/oficial/lote-001.json",
            "fonte": "oficial",
            "idioma": "pt-BR",
            "trechos": [{"id": t["id"], "titulo": t["titulo"], "chave": t["id"], "palavrasChave": t["palavrasChave"]} for t in textos],
        }]
        if textos_anexos:
            rels.append(escrever_json(novo, "textos/oficial/lote-002-anexos.json", textos_anexos))
            lotes_idx.append({
                "caminho": "textos/oficial/lote-002-anexos.json",
                "fonte": "oficial-anexos",
                "idioma": "pt-BR",
                "trechos": [{"id": t["id"], "titulo": t["titulo"], "chave": t["id"], "palavrasChave": t["palavrasChave"]} for t in textos_anexos],
            })
        if textos_atos:
            rels.append(escrever_json(novo, "textos/oficial/lote-003-atos.json", textos_atos))
            lotes_idx.append({
                "caminho": "textos/oficial/lote-003-atos.json",
                "fonte": "oficial-atos",
                "idioma": "pt-BR",
                "trechos": [{"id": t["id"], "titulo": t["titulo"], "chave": t["id"], "palavrasChave": t["palavrasChave"]} for t in textos_atos],
            })
        rels.append(escrever_json(novo, "textos/index.json", {"versao": 1, "lotes": lotes_idx}))

        arquivos = {}
        for rel in sorted(set(rels)):
            p = novo / rel
            arquivos[rel] = {"bytes": p.stat().st_size, "sha256": sha256_file(p)}
        h = hashlib.sha256("".join(f"{k}:{v['sha256']}" for k, v in arquivos.items()).encode()).hexdigest()[:12]

        contagens = {
            "csts": len(tabelas["csts"]),
            "cClassTrib": len(tabelas["cclasstrib"]),
            "anexos": len(tabelas["anexos"]),
            "anexosItens": sum(len(a["itens"]) for a in tabelas["anexos"]),
            "ncmBeneficios": len(tabelas["ncm_beneficios"]),
            "ncmComExcecoes": sum(1 for x in tabelas["ncm_beneficios"] if x.get("excecoes")),
            "impostoSeletivoNcm": len(tabelas["imposto_seletivo_ncm"]),
            "nbsServicos": len(tabelas["nbs_servicos"]),
            "tiposDfe": len(tabelas["dfe"]["tipos"]),
            "novidades": len(normas["novidades"]),
            "atosOficiais": len(atos["atos"]),
            "cnaeSecoes": len(normas["cnae"]),
            "estadosIbge": len(normas["estados"]),
            "textos": len(textos) + len(textos_anexos) + len(textos_atos),
        }

        # Gera diff.json ("O que mudou nesta versão") comparando com o manifest.json anterior
        anterior = None
        if (out / "manifest.json").exists():
            try:
                anterior = json.loads((out / "manifest.json").read_text(encoding="utf-8"))
            except Exception:
                anterior = None
        ant_c = (anterior or {}).get("contagens") or {}
        deltas = {k: contagens[k] - ant_c.get(k, contagens[k]) for k in contagens if contagens[k] != ant_c.get(k, contagens[k])}
        diff_obj = {
            "geradoEm": agora.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "versaoAnterior": (anterior or {}).get("version"),
            "ultimaMigracaoAnterior": ((anterior or {}).get("baseRfb") or {}).get("ultimaMigracao"),
            "ultimaMigracaoAtual": meta_rfb["ultimaMigracao"],
            "alteracoesContagens": deltas,
            "repositoriosMit": meta_rfb.get("repositoriosMit") or [],
        }
        rels.append(escrever_json(novo, "diff.json", diff_obj, indent=2))
        arquivos["diff.json"] = {"bytes": (novo / "diff.json").stat().st_size, "sha256": sha256_file(novo / "diff.json")}
        h = hashlib.sha256("".join(f"{k}:{v['sha256']}" for k, v in sorted(arquivos.items())).encode()).hexdigest()[:12]
        manifest = {
            "version": f"{agora.strftime('%Y%m%dT%H%M%SZ')}-{h}",
            "generatedAt": agora.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "schemaVersion": SCHEMA_VERSION,
            "idiomas": IDIOMAS,
            "baseRfb": {
                "versao": (tabelas["versaoRfb"] or {}).get("versao"),
                "data": (tabelas["versaoRfb"] or {}).get("data"),
                "ultimaMigracao": meta_rfb["ultimaMigracao"],
            },
            "contagens": contagens,
            "files": arquivos,
            "sources": fontes_oficiais(hoje),
            "cliente": {
                "pollIntervalMinutes": 1440,
                "baseUrl": "https://saibatudo.net/reforma-tributaria/data/",
                "ask": {"enabled": os.environ.get("SAIBATUDO_ASK_ENABLED", "1") == "1"},
            },
        }
        escrever_json(novo, "manifest.json", manifest, indent=2)

        if args.assinar_com:
            S.assinar(novo / "manifest.json", Path(args.assinar_com))
            if PUB_PADRAO.exists() and not S.verificar(novo / "manifest.json", PUB_PADRAO):
                raise RuntimeError("Falha na verificação da assinatura ECDSA recém-gerada")

        erros = validar(novo)
        if erros:
            print("VALIDAÇÃO FALHOU:", erros)
            return 2

        escrever_json(novo, "stats.json", {
            "geradoEm": agora.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "duracaoSegundos": round(time.time() - t0, 2),
            "rfb": meta_rfb,
            "atosFontes": atos["fontesAtos"],
            "contagens": contagens,
        }, indent=2)

        trocar_atomicamente(novo, out)
        print(f"OK! Pacote Reforma Tributária assinado: {manifest['version']} | {contagens}")
        return 0
    finally:
        if novo.exists():
            shutil.rmtree(novo, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(OUT_PADRAO))
    ap.add_argument("--cache", default=str(CACHE_PADRAO))
    ap.add_argument("--assinar-com", default=str(RAIZ / "secrets" / "data_signing_key.pem"))
    ap.add_argument("--forcar", action="store_true")
    return construir(ap.parse_args())


if __name__ == "__main__":
    sys.exit(main())
