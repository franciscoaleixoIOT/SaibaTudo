# -*- coding: utf-8 -*-
"""Coleta de atos oficiais e de tramitação: 100% offline, com páginas reais recortadas em fixtures/.
Nenhum teste abre conexão: a rede é substituída por uma função que devolve a fixture e conta as chamadas."""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import build as B  # noqa: E402
import coleta_atos as CA  # noqa: E402
import coleta_normas as CN  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures"
ler = lambda nome: (FIX / nome).read_text(encoding="utf-8")  # noqa: E731
FONTE = {f["id"]: f for f in CA.FONTES}

PAGINAS = {
    FONTE["cgibs-resolucoes"]["url"]: "cgibs_resolucoes.html",
    FONTE["cgibs-atos-tecnicos"]["url"]: "cgibs_atos_tecnicos_conjuntos.html",
    FONTE["cgibs-noticias"]["url"]: "cgibs_rss.xml",
    FONTE["rfb-reforma"]["url"]: "rfb_search.rss",
    FONTE["nfe-notas-tecnicas"]["url"]: "nfe_notas_tecnicas.html",
}


class RedeFalsa:
    """Substitui a rede: responde robots.txt e páginas a partir de dicionários e registra tudo o que foi pedido."""

    def __init__(self, robots=None, paginas=None, falhar=()):
        self.robots = robots or {}
        self.paginas = PAGINAS if paginas is None else paginas
        self.falhar = set(falhar)
        self.pedidos = []

    def __call__(self, url, **kw):
        self.pedidos.append((url, kw))
        if url in self.falhar:
            raise OSError("rede fora")
        if url.endswith("/robots.txt"):
            return self.robots.get(url, (404, ""))
        if url in self.paginas:
            return 200, ler(self.paginas[url])
        return 404, ""


class ColetaAtosTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="reforma-atos-"))
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        self.relogio = [1_000_000.0]

    def rede(self, falsa, force=False):
        def dormir(s):
            self.relogio[0] += s
        return CA.Rede(self.tmp, force=force, abrir=falsa, dormir=dormir, agora=lambda: self.relogio[0])

    def test_parser_cgibs_resolucoes_e_atos_tecnicos(self):
        res = CA.parse_cgibs_atos(ler("cgibs_resolucoes.html"), FONTE["cgibs-resolucoes"])
        self.assertGreaterEqual(len(res), 3)
        r1 = next(x for x in res if "Nº 1," in x["titulo"])
        self.assertEqual(r1["data"], "2026-02-23")
        self.assertEqual(r1["orgao"], "Comitê Gestor do IBS (CG-IBS)")
        self.assertIn("Comissões de Trabalho", r1["resumo"])
        self.assertTrue(r1["url"].startswith("https://www.cgibs.gov.br/upload/arquivos/") and r1["url"].endswith(".pdf"))
        self.assertEqual(len({x["id"] for x in res}), len(res), "painel repetido na página não vira ato repetido")
        atc = CA.parse_cgibs_atos(ler("cgibs_atos_tecnicos_conjuntos.html"), FONTE["cgibs-atos-tecnicos"])
        self.assertTrue(any(x["titulo"].startswith("ATO TÉCNICO CONJUNTO RFB/CGIBS Nº 1") and x["data"] == "2026-07-31" for x in atc))
        self.assertTrue(all(x["tipo"] == "Ato Técnico Conjunto RFB/CGIBS" and x["resumo"] for x in atc))

    def test_parser_rss_cgibs_e_receita_filtra_o_que_nao_e_reforma(self):
        noticias = CA.parse_cgibs_rss(ler("cgibs_rss.xml"), FONTE["cgibs-noticias"])
        self.assertEqual(len(noticias), 3)
        self.assertRegex(noticias[0]["data"], r"^2026-\d\d-\d\d$")
        self.assertTrue(all(n["url"].startswith("https://www.cgibs.gov.br/") for n in noticias))
        bruto = ler("rfb_search.rss")
        self.assertIn("Prêmio Tesouro Nacional", bruto, "a fixture tem um item fora do tema")
        rfb = CA.parse_rfb_rss(bruto, FONTE["rfb-reforma"])
        self.assertGreaterEqual(len(rfb), 2)
        self.assertFalse(any("Prêmio Tesouro" in x["titulo"] for x in rfb))
        self.assertTrue(all(x["url"].startswith("https://www.gov.br/receitafederal/") and x["data"] for x in rfb))

    def test_parser_portal_nfe_notas_tecnicas(self):
        nts = CA.parse_nfe_lista(ler("nfe_notas_tecnicas.html"), FONTE["nfe-notas-tecnicas"])
        self.assertGreaterEqual(len(nts), 3)
        nt = nts[0]
        self.assertRegex(nt["titulo"], r"^Nota Técnica 20\d\d\.\d{3}")
        self.assertNotIn("Publicada em", nt["titulo"])
        self.assertRegex(nt["data"], r"^20\d\d-\d\d-\d\d$")
        self.assertIn("exibirArquivo.aspx?conteudo=", nt["url"])
        self.assertNotIn("Ã", json.dumps(nts, ensure_ascii=False), "sem texto com codificação trocada")

    def test_robots_bloqueia_fonte_e_404_libera(self):
        robots = {"https://www.cgibs.gov.br/robots.txt": (200, "User-agent: *\nDisallow: /resolucoes\n")}
        falsa = RedeFalsa(robots=robots)
        r = CA.coletar_atos(self.tmp, rede=self.rede(falsa), log=lambda *_: None)
        st = {s["id"]: s for s in r["fontesAtos"]}
        self.assertEqual(st["cgibs-resolucoes"]["situacao"], "robots")
        self.assertEqual(st["cgibs-resolucoes"]["itens"], 0)
        self.assertNotIn(FONTE["cgibs-resolucoes"]["url"], [u for u, _ in falsa.pedidos], "página proibida pelo robots nunca é pedida")
        self.assertGreater(st["cgibs-atos-tecnicos"]["itens"], 0, "o resto do site continua permitido")
        self.assertGreater(st["nfe-notas-tecnicas"]["itens"], 0, "robots.txt 404 = sem restrição")
        # 403 no robots = não coleta; robots inalcançável e sem cache = não coleta
        negado = RedeFalsa(robots={"https://www.gov.br/robots.txt": (403, "")}, falhar={"https://www.nfe.fazenda.gov.br/robots.txt"})
        shutil.rmtree(self.tmp / "atos_oficiais")
        r2 = {s["id"]: s for s in CA.coletar_atos(self.tmp, rede=self.rede(negado), log=lambda *_: None)["fontesAtos"]}
        self.assertEqual(r2["rfb-reforma"]["situacao"], "robots")
        self.assertEqual(r2["nfe-notas-tecnicas"]["situacao"], "robots")

    def test_cache_evita_rede_e_intervalo_entre_pedidos_ao_mesmo_site(self):
        falsa = RedeFalsa()
        t0 = self.relogio[0]
        r1 = CA.coletar_atos(self.tmp, rede=self.rede(falsa), log=lambda *_: None)
        pedidos_1 = len(falsa.pedidos)
        self.assertGreater(pedidos_1, 5)
        cgibs = [u for u, _ in falsa.pedidos if "cgibs.gov.br" in u]
        self.assertGreaterEqual(self.relogio[0] - t0, (len(cgibs) - 1) * CA.INTERVALO_MESMO_SITE_S, "pedidos ao mesmo site são espaçados")
        self.assertEqual({kw.get("cookies") for u, kw in falsa.pedidos if "listaConteudo" in u}, {True})
        # segunda coleta dentro da validade: nenhuma requisição, mesmo resultado
        boas = lambda: [u for u, _ in falsa.pedidos if u in PAGINAS or u.endswith("/robots.txt")]  # noqa: E731
        n_boas = len(boas())
        r2 = CA.coletar_atos(self.tmp, rede=self.rede(falsa), log=lambda *_: None)
        self.assertEqual(len(boas()), n_boas, "página e robots dentro da validade não voltam à rede")
        self.assertEqual(r1["atos"], r2["atos"])
        self.assertTrue(all(s["situacao"].startswith("cache") or s["itens"] == 0 for s in r2["fontesAtos"]))
        # validade vencida: busca de novo; --forcar também
        self.relogio[0] += CA.TTL_ROBOTS_S + 10
        CA.coletar_atos(self.tmp, rede=self.rede(falsa), log=lambda *_: None)
        self.assertGreater(len(boas()), n_boas)
        antes = len(falsa.pedidos)
        CA.coletar_atos(self.tmp, rede=self.rede(falsa, force=True), log=lambda *_: None)
        self.assertGreater(len(falsa.pedidos), antes)

    def test_falha_de_rede_usa_cache_antigo_ou_pacote_anterior_e_nunca_derruba(self):
        CA.coletar_atos(self.tmp, rede=self.rede(RedeFalsa()), log=lambda *_: None)
        self.relogio[0] += CA.TTL_PAGINA_S + 10
        caiu = RedeFalsa(falhar=set(PAGINAS))
        r = CA.coletar_atos(self.tmp, rede=self.rede(caiu), log=lambda *_: None)
        st = {s["id"]: s for s in r["fontesAtos"]}
        self.assertEqual(st["cgibs-resolucoes"]["situacao"], "cache-antigo")
        self.assertGreater(len(r["atos"]), 5)
        # sem cache nenhum: vale o que já estava publicado para aquela fonte
        shutil.rmtree(self.tmp / "atos_oficiais")
        anterior = [{"id": "x", "fonteId": "rfb-reforma", "orgao": "Receita Federal", "tipo": "Publicação", "titulo": "Já publicado", "resumo": "", "data": "2026-01-02", "url": "https://www.gov.br/receitafederal/x", "fonteUrl": ""}]
        r = CA.coletar_atos(self.tmp, rede=self.rede(RedeFalsa(falhar=set(PAGINAS))), log=lambda *_: None, anteriores=anterior)
        st = {s["id"]: s for s in r["fontesAtos"]}
        self.assertTrue(st["rfb-reforma"]["situacao"].endswith("+pacote-anterior"))
        self.assertEqual([a["titulo"] for a in r["atos"]], ["Já publicado"])
        # leiaute irreconhecível: zero itens e aviso, sem exceção
        r = CA.coletar_atos(self.tmp, rede=self.rede(RedeFalsa(paginas={u: "senado_processo.json" for u in PAGINAS}), force=True), log=lambda *_: None)
        self.assertEqual(r["atos"], [])
        self.assertTrue(all(s["situacao"].endswith(":vazio") for s in r["fontesAtos"] if s["id"] in ("cgibs-resolucoes", "rfb-reforma")))

    def test_resultado_ordenado_limitado_e_so_de_dominios_oficiais(self):
        r = CA.coletar_atos(self.tmp, rede=self.rede(RedeFalsa()), log=lambda *_: None)
        atos = r["atos"]
        self.assertLessEqual(len(atos), CA.MAX_ATOS)
        datas = [a["data"] or "" for a in atos]
        self.assertEqual(datas, sorted(datas, reverse=True))
        self.assertEqual(len({a["url"] for a in atos}), len(atos))
        for a in atos:
            self.assertRegex(a["url"], r"^https://(www\.cgibs\.gov\.br|www\.gov\.br/receitafederal|www\.nfe\.fazenda\.gov\.br)/")
            self.assertEqual(set(a), {"id", "orgao", "tipo", "titulo", "resumo", "data", "url", "fonteId", "fonteUrl"})
        for f in CA.FONTES:
            self.assertRegex(f["url"], r"^https://[a-z.]+\.gov\.br/", f"fonte não oficial: {f['id']}")
        ids_fontes = {f["id"] for f in B.fontes_oficiais("2026-12-11")}
        self.assertTrue({"cgibs-site", "rfb-portal", "portal-nfe"} <= ids_fontes, "fontes novas declaradas em fontes.json")


class TramitacaoTest(unittest.TestCase):
    def test_situacao_camara_e_materias_senado_nos_dois_formatos(self):
        det = json.loads(ler("camara_proposicao.json"))
        sit = CN.situacao_camara(det)
        self.assertEqual(sit["dataSituacao"], "2026-12-08")
        self.assertIn("Pronta para Pauta", sit["situacao"])
        self.assertEqual(CN.situacao_camara(None), {"situacao": None, "dataSituacao": None})
        mats = CN.materias_senado(json.loads(ler("senado_processo.json")))
        self.assertGreaterEqual(len(mats), 3)
        plp = next(m for m in mats if m["identificacao"] == "PLP 16/2026")
        self.assertEqual(plp["situacao"], "Matéria com a relatoria")
        self.assertEqual(plp["dataSituacao"], "2026-11-17")
        self.assertTrue(plp["tramitando"])
        self.assertTrue(plp["url"].endswith("/materia/172575"))
        antigo = {"PesquisaBasicaMateria": {"Materias": {"Materia": {"Codigo": "1", "DescricaoIdentificacao": "PLP 1/2026", "Sigla": "PLP", "Ano": "2026", "Ementa": "x"}}}}
        self.assertEqual(CN.materias_senado(antigo)[0]["identificacao"], "PLP 1/2026")
        self.assertEqual(CN.materias_senado(None), [])

    def test_coleta_de_normas_offline_traz_situacao_e_senado(self):
        chamadas = []

        def get_json(url, cache_file, max_age_s=None):
            chamadas.append(url)
            if "/proposicoes?" in url:
                return {"dados": [{"id": 2659011, "siglaTipo": "PLP", "numero": 317, "ano": 2026, "ementa": "Altera a LC 214."}]}
            if "/proposicoes/2659011" in url:
                return json.loads(ler("camara_proposicao.json"))
            if "/dadosabertos/processo" in url:
                return json.loads(ler("senado_processo.json"))
            return None

        r = CN.coletar_normas_e_cnae(Path(tempfile.gettempdir()) / "reforma-normas-teste", log=lambda *_: None, get_json=get_json)
        camara = [x for x in r["novidades"] if x["orgao"] == "Câmara dos Deputados"]
        senado = [x for x in r["novidades"] if x["orgao"] == "Senado Federal"]
        self.assertEqual(camara[0]["dataSituacao"], "2026-12-08")
        self.assertTrue(senado and all(x["situacao"] for x in senado))
        self.assertEqual(len({x["id"] for x in r["novidades"]}), len(r["novidades"]), "matéria repetida nas buscas IBS e CBS entra uma vez só")
        self.assertTrue(all("gov.br" in u or "leg.br" in u for u in chamadas))


if __name__ == "__main__":
    unittest.main()
