"""Testes do script device_CauxRubato.py sem abrir o FL Studio (simula os módulos `midi` e `general`).

Rodar:  python -m unittest discover -s plugins/caux-rubato/fl-studio -p "test_*.py" -v
"""

import importlib.util
import os
import sys
import types
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(AQUI, "device_CauxRubato.py")


class GeneralFalso(types.ModuleType):
    def __init__(self):
        super().__init__("general")
        self.chamadas = []

    def processRECEvent(self, evento, valor, flags):  # noqa: N802 (nome da API do FL Studio)
        self.chamadas.append((evento, valor, flags))
        return valor


def carregar_script():
    midi = types.ModuleType("midi")
    midi.REC_Tempo = 0x5F
    midi.REC_Control = 0x10000
    midi.REC_UpdateControl = 0x20000
    general = GeneralFalso()
    sys.modules["midi"] = midi
    sys.modules["general"] = general
    spec = importlib.util.spec_from_file_location("device_CauxRubato_teste", SCRIPT)
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    modulo._log = lambda texto: None  # silencia o Script Output nos testes
    return modulo, midi, general


class Evento:
    def __init__(self, data1=0, data2=0, canal=0, sysex=None):
        self.data1 = data1
        self.data2 = data2
        self.midiChan = canal
        self.sysex = sysex
        self.handled = False


def codificar_como_plugin(bpm):
    """Mesma conta do crate Rust (midi::codificar_bpm_fl_cc)."""
    bpm = min(max(bpm, 20.0), 300.0)
    v = int(round((bpm - 20.0) / 280.0 * 16383))
    return (v >> 7) & 0x7F, v & 0x7F


class TestDeviceCauxRubato(unittest.TestCase):
    def setUp(self):
        self.m, self.midi, self.general = carregar_script()
        self.agora = 100.0
        self.m._relogio = lambda: self.agora
        self.m.OnInit()

    def enviar(self, bpm, canal=0):
        msb, lsb = codificar_como_plugin(bpm)
        e1, e2 = Evento(16, msb, canal), Evento(48, lsb, canal)
        self.m.OnControlChange(e1)
        self.m.OnControlChange(e2)
        return e1, e2

    def ultimo_bpm(self):
        return self.general.chamadas[-1][1] / 1000.0

    def test_cabecalho_do_script(self):
        with open(SCRIPT, encoding="utf-8") as f:
            self.assertEqual(f.readline().strip(), "# name=CauxRubato Tempo Follower")

    def test_aplica_bpm_14bit_com_flags_certas(self):
        e1, e2 = self.enviar(97.5)
        self.assertTrue(e1.handled and e2.handled)
        self.assertEqual(len(self.general.chamadas), 1)
        evento, valor, flags = self.general.chamadas[0]
        self.assertEqual(evento, self.midi.REC_Tempo)
        self.assertEqual(flags, self.midi.REC_Control | self.midi.REC_UpdateControl)
        self.assertAlmostEqual(valor / 1000.0, 97.5, delta=0.02)
        self.assertIsInstance(valor, int)

    def test_roundtrip_em_toda_a_faixa(self):
        for i in range(0, 281):
            bpm = 20.0 + i * 0.999
            msb, lsb = codificar_como_plugin(bpm)
            self.assertLess(abs(self.m.decodificar_cc14(msb, lsb) - min(bpm, 300.0)), 0.02)
            self.assertEqual(self.m.codificar_cc14(bpm), (msb, lsb))
        self.assertEqual(self.m.decodificar_cc14(0, 0), 20.0)
        self.assertEqual(self.m.decodificar_cc14(127, 127), 300.0)

    def test_lsb_sem_msb_e_msb_vencido_sao_ignorados(self):
        e = Evento(48, 10)
        self.m.OnControlChange(e)
        self.assertTrue(e.handled)
        self.assertEqual(self.general.chamadas, [])
        self.m.OnControlChange(Evento(16, 40))
        self.agora += 1.0
        self.m.OnControlChange(Evento(48, 10))
        self.assertEqual(self.general.chamadas, [])

    def test_outros_ccs_passam_adiante(self):
        e = Evento(7, 100)
        self.m.OnControlChange(e)
        self.assertFalse(e.handled)
        self.assertEqual(self.general.chamadas, [])

    def test_zona_morta_contra_jitter(self):
        self.enviar(120.0)
        self.agora += 0.1
        self.enviar(120.017)  # um passo de 14 bits: dentro da zona morta
        self.assertEqual(len(self.general.chamadas), 1)
        self.agora += 0.1
        self.enviar(120.5)
        self.assertEqual(len(self.general.chamadas), 2)
        self.assertAlmostEqual(self.ultimo_bpm(), 120.5, delta=0.02)

    def test_limite_de_taxa_com_pendente_no_idle(self):
        self.enviar(100.0)
        self.agora += 0.005
        self.enviar(101.0)
        self.agora += 0.005
        self.enviar(102.0)
        self.assertEqual(len(self.general.chamadas), 1)
        self.m.OnIdle()  # ainda dentro do intervalo mínimo
        self.assertEqual(len(self.general.chamadas), 1)
        self.agora += 0.05
        self.m.OnIdle()
        self.assertEqual(len(self.general.chamadas), 2)
        self.assertAlmostEqual(self.ultimo_bpm(), 102.0, delta=0.02)
        self.m.OnIdle()
        self.assertEqual(len(self.general.chamadas), 2)

    def test_filtro_de_canal(self):
        self.m.CANAL = 2
        self.enviar(90.0, canal=0)
        self.assertEqual(self.general.chamadas, [])
        self.enviar(90.0, canal=2)
        self.assertEqual(len(self.general.chamadas), 1)

    def test_ritardando_e_fermata_simulados(self):
        bpms = [120.0 * (0.6 ** (k / 20.0)) for k in range(21)] + [72.0] * 10 + [72.0 + k * 2.15 for k in range(21)]
        for bpm in bpms:
            self.agora += 0.25
            self.enviar(bpm)
        aplicados = [v / 1000.0 for (_, v, _) in self.general.chamadas]
        self.assertAlmostEqual(aplicados[0], 120.0, delta=0.02)
        self.assertAlmostEqual(min(aplicados), 72.0, delta=0.02)
        self.assertAlmostEqual(aplicados[-1], 115.0, delta=0.02)
        # A fermata (BPM congelado) não gera aplicações repetidas.
        self.assertEqual(sum(1 for a in aplicados if abs(a - 72.0) < 0.01), 1)

    def test_sysex_precisao_milesimal(self):
        n = int(round(87.654 * 1000))
        msg = bytes([0xF0, 0x7D, 0x43, 0x52, (n >> 14) & 0x7F, (n >> 7) & 0x7F, n & 0x7F, 0xF7])
        e = Evento(sysex=msg)
        self.m.OnSysEx(e)
        self.assertTrue(e.handled)
        self.assertEqual(self.general.chamadas[-1][1], 87654)
        outro = Evento(sysex=bytes([0xF0, 0x7E, 0, 0, 0, 0, 0, 0xF7]))
        self.m.OnSysEx(outro)
        self.assertFalse(outro.handled)
        self.assertIsNone(self.m.decodificar_sysex(None))

    def test_ondeinit_nao_quebra(self):
        self.enviar(110.0)
        self.m.OnDeInit()


if __name__ == "__main__":
    unittest.main()
