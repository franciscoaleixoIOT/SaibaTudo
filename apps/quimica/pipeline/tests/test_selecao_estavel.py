# -*- coding: utf-8 -*-
"""Composto já publicado não some quando o ranking de popularidade do Wikidata muda."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import build  # noqa: E402
import selecao_compostos as S  # noqa: E402


class PubChemFalso:
    def propriedades(self, cids):
        return {c: {"MolecularFormula": "C2H6O", "Charge": 0} for c in cids}


class SelecaoEstavelTest(unittest.TestCase):
    def setUp(self):
        self.originais = (S.lista_fixa.parse_lista, S.resolver_lista_fixa, S.varrer_wikidata)
        S.lista_fixa.parse_lista = lambda: []
        S.resolver_lista_fixa = lambda pubchem, itens, log: ([{"cid": 962, "nome": "Água", "classes": [], "origem": "lista_fixa"}], [])
        # o ranking desta semana não traz mais o CID 5426
        S.varrer_wikidata = lambda http, max_cid, log: ({"Q1": {"cids": {702}, "sl": 100}, "Q2": {"cids": {180}, "sl": 90},
                                                          "Q3": {"cids": {241}, "sl": 80}}, [])

    def tearDown(self):
        S.lista_fixa.parse_lista, S.resolver_lista_fixa, S.varrer_wikidata = self.originais

    def cids(self, **kw):
        sel, stats = S.selecionar(None, PubChemFalso(), log=lambda *a: None, **kw)
        return [s["cid"] for s in sel], sel, stats

    def test_mantem_os_anteriores_e_completa_pelo_ranking(self):
        cids, sel, stats = self.cids(alvo=4, anteriores=[962, 5426, 702])
        self.assertEqual(cids, [962, 702, 5426, 180])
        self.assertEqual(stats["mantidosDoPacoteAnterior"], 2)
        self.assertEqual(stats["wikidataAdicionados"], 1)
        # mantidos continuam sujeitos ao filtro de segurança (só a lista fixa é isenta)
        self.assertEqual({s["origem"] for s in sel if s["cid"] != 962}, {"wikidata"})

    def test_anteriores_acima_do_alvo_nao_somem(self):
        cids, _, stats = self.cids(alvo=2, anteriores=[5426, 702])
        self.assertEqual(cids, [962, 702, 5426])
        self.assertEqual(stats["wikidataAdicionados"], 0)

    def test_sem_pacote_anterior_fica_como_antes(self):
        self.assertEqual(self.cids(alvo=3)[0], [962, 702, 180])

    def test_cids_do_pacote(self):
        with tempfile.TemporaryDirectory() as d:
            pasta = Path(d)
            self.assertEqual(build.cids_do_pacote(pasta), [])
            (pasta / "compostos").mkdir()
            (pasta / "compostos" / "index.json").write_text(json.dumps({"porCid": {"962": "lote-001", "5426": "lote-002"}}), encoding="utf-8")
            self.assertEqual(sorted(build.cids_do_pacote(pasta)), [962, 5426])


if __name__ == "__main__":
    unittest.main()
