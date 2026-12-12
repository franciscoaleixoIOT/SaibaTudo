# -*- coding: utf-8 -*-
"""Artigo de composto da Wikipédia já publicado não é trocado quando o ranking de sitelinks muda (mesmo princípio de
test_selecao_estavel.py para os CIDs). Sem rede: `paginas_intro` e a consulta de títulos são substituídas por dicionários."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import build  # noqa: E402
import coleta_wikimedia as WM  # noqa: E402

NOMES = {1: "Alfa", 2: "Beta", 3: "Gama", 4: "Delta", 5: "Epsilon"}
HOJE = "2026-12-11"


def _compostos(cids=NOMES):
    return [{"cid": c, "nome": NOMES[c], "formula": "C2H6O", "nomes": {"en": NOMES[c]}} for c in cids]


def _meta(sl):
    return {c: {"sl": n, "ptwiki": NOMES[c], "qid": f"Q{c}", "artigos": {"en": NOMES[c]}} for c, n in sl.items()}


def _pagina(titulo, pageid):
    return {"title": titulo, "pageid": pageid, "revisions": [{"revid": 100 + pageid}],
            "extract": f"{titulo} é um composto químico usado como exemplo de teste. " * 10}


class _SemRede(unittest.TestCase):
    def setUp(self):
        self.originais = (WM.paginas_intro, WM.titulos_ptwiki_por_qid, WM.FIXOS_CONCEITOS)
        self.ausentes = set()  # títulos cujo artigo foi apagado
        self.pedidos = []

        def paginas_intro(http, titulos, idioma="pt-BR"):
            self.pedidos.append(sorted(titulos))
            por_titulo = {n: _pagina(n, c) for c, n in NOMES.items()}
            return {t: (None if t in self.ausentes else por_titulo.get(t)) for t in titulos}

        WM.paginas_intro = paginas_intro
        WM.titulos_ptwiki_por_qid = lambda http, qids: {}
        WM.FIXOS_CONCEITOS = []

    def tearDown(self):
        WM.paginas_intro, WM.titulos_ptwiki_por_qid, WM.FIXOS_CONCEITOS = self.originais

    def coletar_pt(self, sl, publicados=(), compostos=None, maximo=3):
        regs, st = WM.coletar_wikipedia(None, [], compostos or _compostos(), _meta(sl), None, HOJE, limites={"compostos": maximo},
                                        log=lambda m: None, publicados=publicados)
        return regs, st

    @staticmethod
    def cids(regs):
        return sorted({c for r in regs for c in r["entidades"]["compostos"]})

    @staticmethod
    def publicar(pasta, regs, fonte="wikipedia-pt", idioma="pt-BR"):
        build.escrever_lotes(Path(pasta), fonte, regs, idioma, build.novo_indice_textos())


class ArtigosDeCompostosEstaveisTest(_SemRede):
    SEMANA_1 = {1: 100, 2: 90, 3: 80, 4: 79, 5: 10}
    SEMANA_2 = {1: 100, 2: 90, 3: 80, 4: 81, 5: 10}  # Delta ganhou 2 sitelinks e passou Gama

    def test_duas_execucoes_com_ranking_levemente_diferente_dao_a_mesma_escolha(self):
        with tempfile.TemporaryDirectory() as d:
            regs1, st1 = self.coletar_pt(self.SEMANA_1, WM.compostos_publicados(d))  # primeira vez: não há pacote
            self.assertEqual(self.cids(regs1), [1, 2, 3])
            self.assertEqual(st1["compostosMantidos"], 0)
            self.publicar(d, regs1)
            publicados = WM.compostos_publicados(d)
            self.assertEqual(publicados, {1, 2, 3})
            regs2, st2 = self.coletar_pt(self.SEMANA_2, publicados)
        self.assertEqual(self.cids(regs2), [1, 2, 3])  # Gama continua, apesar de Delta ter mais sitelinks agora
        self.assertEqual([r["id"] for r in regs2], [r["id"] for r in regs1])
        self.assertEqual((st2["compostos"], st2["compostosMantidos"]), (3, 3))
        # o teste discrimina: sem a lista dos publicados, o ranking da semana 2 trocaria Gama por Delta
        sem_memoria, _ = self.coletar_pt(self.SEMANA_2)
        self.assertEqual(self.cids(sem_memoria), [1, 2, 4])

    def test_sem_pacote_anterior_fica_como_antes(self):
        regs, st = self.coletar_pt(self.SEMANA_2)
        self.assertEqual(self.cids(regs), [1, 2, 4])
        self.assertEqual(st["compostosMantidos"], 0)

    def test_artigo_apagado_sai_e_a_vaga_volta_para_o_ranking(self):
        self.ausentes.add("Beta")
        regs, st = self.coletar_pt(self.SEMANA_1, {1, 2, 3})
        self.assertEqual(self.cids(regs), [1, 3])  # Beta sai; nenhum trecho dele é reaproveitado do pacote anterior
        self.assertEqual([x["cid"] for x in st["descartados"]], [2])
        self.assertNotIn("Delta", [t for lote in self.pedidos for t in lote])
        # na execução seguinte Beta não está mais publicado: a vaga é de quem tem mais sitelinks entre os que têm artigo
        regs, st = self.coletar_pt(self.SEMANA_1, {1, 3}, compostos=_compostos([1, 3, 4, 5]))
        self.assertEqual(self.cids(regs), [1, 3, 4])
        self.assertEqual(st["compostosMantidos"], 2)

    def test_composto_que_saiu_do_pacote_ou_perdeu_o_sitelink_libera_a_vaga(self):
        # Beta saiu do núcleo (ex.: filtro de segurança): a vaga vai para Delta na mesma execução
        regs, st = self.coletar_pt(self.SEMANA_1, {1, 2, 3}, compostos=_compostos([1, 3, 4, 5]))
        self.assertEqual(self.cids(regs), [1, 3, 4])
        self.assertEqual(st["compostosMantidos"], 2)
        # Gama perdeu o artigo em português no Wikidata
        meta = _meta(self.SEMANA_1)
        meta[3]["ptwiki"] = None
        cand, mantidos = WM.escolher_compostos([c for c in _compostos() if meta[c["cid"]]["ptwiki"]], meta, 3, {1, 2, 3})
        self.assertEqual(([c["cid"] for c in cand], mantidos), ([1, 2, 4], 2))

    def test_limite_total_respeitado(self):
        meta = _meta(self.SEMANA_2)
        for maximo in (0, 1, 2, 3, 4, 5, 9):
            for publicados in ((), {3}, {1, 2, 3}, {3, 5}, {1, 2, 3, 4, 5}, {99}):
                cand, mantidos = WM.escolher_compostos(_compostos(), meta, maximo, publicados)
                cids = [c["cid"] for c in cand]
                self.assertLessEqual(len(cids), maximo)
                self.assertEqual(len(cids), min(maximo, 5))
                self.assertEqual(len(set(cids)), len(cids))
                self.assertLessEqual(mantidos, len(cids))
                self.assertEqual(cids, sorted(cids, key=lambda c: -meta[c]["sl"]))  # a ordem de emissão continua a do ranking
        # publicado tem prioridade sobre o ranking; o pior colocado (Epsilon) entra antes de qualquer vaga
        self.assertEqual([c["cid"] for c in WM.escolher_compostos(_compostos(), meta, 3, {3, 5})[0]], [1, 3, 5])
        # mais publicados do que o teto (teto reduzido): ficam os de mais sitelinks, nunca mais do que o teto
        self.assertEqual([c["cid"] for c in WM.escolher_compostos(_compostos(), meta, 2, {2, 3, 4, 5})[0]], [2, 4])
        regs, st = self.coletar_pt(self.SEMANA_2, {1, 2, 3, 4, 5}, maximo=2)
        self.assertEqual(self.cids(regs), [1, 2])
        self.assertEqual(st["compostos"], 2)

    def test_so_trecho_de_composto_com_a_licenca_vigente_segura_a_vaga(self):
        regs, _ = self.coletar_pt(self.SEMANA_1, maximo=5)
        for r in regs:
            if r["entidades"]["compostos"] == [2]:
                r["licenca"] = "CC BY-NC-SA 4.0"  # licença que deixou de valer: o artigo não segura a vaga
            if r["entidades"]["compostos"] == [3]:
                r["tipo"] = "conceito"  # artigo de conceito que cita o composto não é artigo do composto
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(WM.compostos_publicados(d), set())  # sem pacote
            self.publicar(d, regs)
            self.assertEqual(WM.compostos_publicados(d), {1, 4, 5})
            self.assertEqual(WM.compostos_publicados(d, "wikipedia-en"), set())  # cada idioma tem a própria lista
            (Path(d) / "textos" / "wikipedia-pt" / "lote-001.json").write_text("{quebrado", encoding="utf-8")
            avisos = []
            self.assertEqual(WM.compostos_publicados(d, log=avisos.append), set())  # ilegível: volta ao ranking, com aviso
            self.assertIn("ilegível", avisos[0])

    def test_outros_idiomas_seguem_a_mesma_regra(self):
        titulos = {f"Q{c}": n for c, n in NOMES.items()}

        def coletar(sl, publicados=()):
            regs, st = WM.coletar_wikipedia_idioma(None, "en", [], _compostos(), _meta(sl), [], titulos, {}, HOJE,
                                                   limites={"compostos": 3}, log=lambda m: None, publicados=publicados)
            return regs, st

        with tempfile.TemporaryDirectory() as d:
            regs1, _ = coletar(self.SEMANA_1)
            self.publicar(d, regs1, "wikipedia-en", "en")
            publicados = WM.compostos_publicados(d, "wikipedia-en")
            regs2, st2 = coletar(self.SEMANA_2, publicados)
        self.assertEqual(self.cids(regs1), [1, 2, 3])
        self.assertEqual(self.cids(regs2), [1, 2, 3])
        self.assertEqual(st2["compostosMantidos"], 3)
        self.assertEqual(self.cids(coletar(self.SEMANA_2)[0]), [1, 2, 4])
        self.ausentes.add("Gama")  # artigo apagado na Wikipédia em inglês
        regs3, st3 = coletar(self.SEMANA_2, publicados)
        self.assertEqual(self.cids(regs3), [1, 2])
        self.assertEqual([x["qid"] for x in st3["descartados"]], ["Q3"])


class UniaoComASementeTest(_SemRede):
    """Decisão do mantenedor (12/12/2026): lista = união, sem repetição, da lista de 07/12/2026 (semente) com a publicada."""
    SL = {1: 100, 2: 90, 3: 80, 4: 79, 5: 10}

    def semente(self, pasta, fontes, licenca="CC BY-SA 4.0"):
        arq = Path(pasta) / "semente.json"
        arq.write_text(json.dumps({"versao": 1, "licenca": licenca,
                                   "fontes": {f: [{"cid": c, "titulo": NOMES.get(c, "?")} for c in cids] for f, cids in fontes.items()}}),
                       encoding="utf-8")
        return arq

    def test_uniao_sem_duplicata(self):
        with tempfile.TemporaryDirectory() as d:
            regs, _ = self.coletar_pt(self.SL, maximo=2)  # publicado: Alfa e Beta
            self.publicar(d, regs)
            sem = self.semente(d, {"wikipedia-pt": [2, 5], "wikipedia-en": [4]})  # Beta está nas duas listas
            fixados = WM.compostos_fixados(d, "wikipedia-pt", semente=sem)
            self.assertEqual(fixados, {1, 2, 5})
            self.assertEqual(WM.compostos_fixados(d, "wikipedia-en", semente=sem), {4})  # cada idioma tem a sua lista
        cand, mantidos = WM.escolher_compostos(_compostos(), _meta(self.SL), 2, fixados, teto=4, artigo=lambda c: NOMES[c["cid"]])
        self.assertEqual(([c["cid"] for c in cand], mantidos), ([1, 2, 5], 3))  # a união inteira, cada composto uma vez, sem vaga do ranking

    def test_dois_compostos_no_mesmo_artigo_entram_uma_vez_so(self):
        meta = _meta(self.SL)
        meta[4]["ptwiki"] = "Gama"  # Delta e Gama apontam para o mesmo artigo
        artigo = lambda c: meta[c["cid"]]["ptwiki"]  # noqa: E731
        # fica o fixado, mesmo com menos sitelinks; sem fixado, o de mais sitelinks
        self.assertEqual([c["cid"] for c in WM.escolher_compostos(_compostos(), meta, 5, {4}, artigo=artigo)[0]], [1, 2, 4, 5])
        self.assertEqual([c["cid"] for c in WM.escolher_compostos(_compostos(), meta, 5, (), artigo=artigo)[0]], [1, 2, 3, 5])
        self.assertEqual([c["cid"] for c in WM.escolher_compostos(_compostos(), meta, 5, {3, 4}, artigo=artigo)[0]], [1, 2, 3, 5])
        # na coleta: o artigo sai uma vez, com um só composto, e não gasta duas vagas
        regs, st = WM.coletar_wikipedia(None, [], _compostos(), meta, None, HOJE, limites={"compostos": 4}, log=lambda m: None, publicados={4})
        self.assertEqual(self.cids(regs), [1, 2, 4, 5])
        self.assertEqual(len({r["capitulo"] for r in regs}), 4)
        self.assertEqual(st["compostos"], 4)

    def test_semente_so_vale_com_composto_no_pacote_artigo_existente_e_licenca_vigente(self):
        with tempfile.TemporaryDirectory() as d:
            sem = self.semente(d, {"wikipedia-pt": [3, 4, 5, 99]})
            fixados = WM.compostos_fixados(d, "wikipedia-pt", semente=sem)
            self.assertEqual(fixados, {3, 4, 5, 99})
            # 99 não está no pacote; Delta (4) perdeu o artigo no Wikidata; o artigo de Epsilon (5) foi apagado; Gama (3) entra
            meta = _meta(self.SL)
            meta[4]["ptwiki"] = None
            self.ausentes.add("Epsilon")
            regs, st = WM.coletar_wikipedia(None, [], _compostos(), meta, None, HOJE, limites={"compostos": 3}, log=lambda m: None,
                                            publicados=fixados)
            self.assertEqual(self.cids(regs), [1, 3])  # Gama pela semente, Alfa pelo ranking; Beta ficou sem vaga
            self.assertEqual([x["cid"] for x in st["descartados"]], [5])
            self.assertEqual({r["licenca"] for r in regs}, {WM.LICENCA})  # o trecho é sempre buscado de novo, com a licença vigente
            # artigo que virou desambiguação também sai
            pagina = _pagina("Gama", 3)
            pagina["pageprops"] = {"disambiguation": ""}
            orig = WM.paginas_intro
            WM.paginas_intro = lambda http, titulos, idioma="pt-BR": {t: (pagina if t == "Gama" else orig(http, [t])[t]) for t in titulos}
            regs, st = self.coletar_pt(self.SL, {3}, maximo=1)
            self.assertEqual(self.cids(regs), [])
            # licença da semente diferente da vigente: a semente inteira é ignorada, com aviso
            avisos = []
            outra = self.semente(d, {"wikipedia-pt": [3]}, licenca="CC BY-NC-SA 4.0")
            self.assertEqual(WM.semente_compostos("wikipedia-pt", outra, log=avisos.append), set())
            self.assertIn("licença", avisos[0])
            (Path(d) / "quebrada.json").write_text("{", encoding="utf-8")
            self.assertEqual(WM.semente_compostos("wikipedia-pt", Path(d) / "quebrada.json", log=avisos.append), set())
            self.assertEqual(WM.semente_compostos("wikipedia-pt", Path(d) / "nao-existe.json", log=avisos.append), set())
            self.assertEqual(len(avisos), 3)

    def test_teto_novo_respeitado(self):
        meta = _meta(self.SL)
        artigo = lambda c: NOMES[c["cid"]]  # noqa: E731
        for maximo in range(0, 7):
            for teto in range(maximo, 8):
                for fixados in ((), {5}, {3, 4, 5}, {1, 2, 3, 4, 5}):
                    cand, mantidos = WM.escolher_compostos(_compostos(), meta, maximo, fixados, teto=teto, artigo=artigo)
                    cids = [c["cid"] for c in cand]
                    self.assertLessEqual(len(cids), teto)
                    self.assertEqual(len(cids), min(5, max(maximo, min(len(fixados), teto))))
                    self.assertEqual(len(set(cids)), len(cids))
                    self.assertEqual(mantidos, min(len(fixados), teto))
        # fixados acima do teto: ficam os de mais sitelinks; abaixo do alvo: o ranking completa só até o alvo
        self.assertEqual([c["cid"] for c in WM.escolher_compostos(_compostos(), meta, 2, {2, 3, 4, 5}, teto=3)[0]], [2, 3, 4])
        self.assertEqual([c["cid"] for c in WM.escolher_compostos(_compostos(), meta, 3, {5}, teto=4)[0]], [1, 2, 5])
        self.assertEqual([c["cid"] for c in WM.escolher_compostos(_compostos(), meta, 2, {3, 4, 5}, teto=4)[0]], [3, 4, 5])

    def test_estabilidade_continua_valendo_com_a_semente(self):
        semana_2 = {1: 100, 2: 90, 3: 5, 4: 300, 5: 10}  # o ranking mudou bastante
        with tempfile.TemporaryDirectory() as d:
            sem = self.semente(d, {"wikipedia-pt": [5]})
            regs0, _ = self.coletar_pt(self.SL, maximo=2)
            self.publicar(d, regs0)  # publicado: Alfa e Beta; semente: Epsilon
            escolhas = []
            for sl in (self.SL, semana_2, self.SL):
                cand, _ = WM.escolher_compostos(_compostos(), _meta(sl), 2, WM.compostos_fixados(d, semente=sem), teto=4)
                regs, st = WM.coletar_wikipedia(None, [], cand, _meta(sl), None, HOJE, limites={"compostos": 4}, log=lambda m: None,
                                                publicados=WM.compostos_fixados(d, semente=sem))
                escolhas.append(self.cids(regs))
                import shutil
                shutil.rmtree(Path(d) / "textos")
                self.publicar(d, regs)
        self.assertEqual(escolhas, [[1, 2, 5]] * 3)

    def test_semente_versionada(self):
        d = json.loads(WM.SEMENTE.read_text(encoding="utf-8"))
        self.assertEqual(d["licenca"], WM.LICENCA)
        self.assertEqual((d["origem"]["commit"], d["origem"]["data"]), ("33352ce4", "2026-12-07"))
        self.assertEqual({f: len(a) for f, a in d["fontes"].items()},
                         {"wikipedia-pt": 499, "wikipedia-en": 499, "wikipedia-es": 454, "wikipedia-de": 489, "wikipedia-fr": 486})
        for fonte, artigos in d["fontes"].items():
            cids = [a["cid"] for a in artigos]
            self.assertEqual(len(set(cids)), len(cids), fonte)
            self.assertTrue(all(isinstance(a["cid"], int) and a["titulo"] for a in artigos), fonte)
            self.assertEqual(WM.semente_compostos(fonte, log=lambda m: None), set(cids))
            self.assertNotIn("texto", json.dumps(artigos))  # a semente não guarda texto de artigo
        self.assertGreaterEqual(WM.TETO_COMPOSTOS, WM.MAX_COMPOSTOS)

    def test_uniao_com_o_pacote_publicado_cabe_no_teto(self):
        pacote = Path(build.__file__).resolve().parent.parent / "data" / "quimica"
        if not (pacote / "textos" / "wikipedia-pt").is_dir():
            self.skipTest("pacote publicado ausente")
        indice = {int(c) for c in json.loads((pacote / "compostos" / "index.json").read_text(encoding="utf-8"))["porCid"]}
        for lang in ("pt", "en", "es", "de", "fr"):
            fixados = WM.compostos_fixados(pacote, f"wikipedia-{lang}", log=lambda m: None)
            self.assertGreater(len(fixados), WM.MAX_COMPOSTOS, lang)   # a união passa do alvo do ranking: nenhuma vaga nova
            self.assertLessEqual(len(fixados), WM.TETO_COMPOSTOS, lang)  # e cabe no teto: ninguém da união fica fora
            self.assertLessEqual(WM.semente_compostos(f"wikipedia-{lang}", log=lambda m: None), indice, lang)  # todos ainda no pacote


class BuildPassaOsPublicadosTest(unittest.TestCase):
    def test_build_le_o_pacote_anterior_para_cada_wikipedia(self):
        fonte = (Path(build.__file__).read_text(encoding="utf-8"))
        self.assertIn('publicados=fixados("wikipedia-pt")', fonte)
        self.assertIn('publicados=fixados(f"wikipedia-{lang}")', fonte)
        self.assertIn("coleta_wikimedia.compostos_fixados(out, fonte, log=log)", fonte)
        self.assertIn("coleta_wikimedia.compostos_publicados(out, fonte, log=log)", fonte)  # modo rápido: sem a semente

    def test_pacote_publicado_e_lido(self):
        pacote = Path(build.__file__).resolve().parent.parent / "data" / "quimica"
        if not (pacote / "textos" / "wikipedia-pt").is_dir():
            self.skipTest("pacote publicado ausente")
        cids = WM.compostos_publicados(pacote)
        self.assertTrue(cids)
        self.assertLessEqual(len(cids), WM.TETO_COMPOSTOS)
        indice = {int(c) for c in json.loads((pacote / "compostos" / "index.json").read_text(encoding="utf-8"))["porCid"]}
        self.assertLessEqual(cids, indice)


if __name__ == "__main__":
    unittest.main()
