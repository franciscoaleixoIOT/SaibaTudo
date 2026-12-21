# name=CauxRubato Tempo Follower
# url=https://saibatudo.net
# receiveFrom=
#
# Script de MIDI Controller do FL Studio para o plugin VST3 CauxRubato.
#
# O CauxRubato analisa o áudio (rubato, ritardandos, fermatas) e manda o BPM pela saída MIDI do plugin:
#   CC 16 = MSB e CC 48 = LSB de um valor de 14 bits que mapeia 20..300 BPM (resolução ~0,017 BPM).
# Opcionalmente também aceita SysEx  F0 7D 43 52 b2 b1 b0 F7  (bpm*1000 em 21 bits, precisão de 0,001 BPM).
#
# Este script recebe essas mensagens (via loopMIDI), reconstrói o BPM e aplica no projeto com
#   general.processRECEvent(midi.REC_Tempo, round(bpm * 1000), midi.REC_Control | midi.REC_UpdateControl)
#
# Instalação: Documents\Image-Line\FL Studio\Settings\Hardware\CauxRubato\device_CauxRubato.py
# Depois: Options > MIDI settings > Input > porta do loopMIDI > Controller type "CauxRubato Tempo Follower".

import midi
import general

try:
    import time as _time
except ImportError:  # pragma: no cover - o Python do FL Studio sempre tem `time`
    _time = None

# ---------------------------------------------------------------------------------------------------------------
# Configuração
# ---------------------------------------------------------------------------------------------------------------

CC_MSB = 16
CC_LSB = 48
BPM_MIN = 20.0
BPM_MAX = 300.0
MAX_14BIT = 16383

# Canal MIDI aceito (0..15) ou None para aceitar qualquer canal.
CANAL = None
# Mudanças menores que isso são ignoradas (proteção contra jitter).
ZONA_MORTA_BPM = 0.02
# Intervalo mínimo entre duas aplicações de andamento (s); o valor mais recente fica pendente e sai no OnIdle.
INTERVALO_MIN_S = 0.03
# Um MSB sem LSB depois desse tempo é descartado (s).
VALIDADE_MSB_S = 0.25
# Só registra no Script Output mudanças a partir deste tamanho (BPM); 0 registra todas.
LOG_MIN_BPM = 0.5

SYSEX_CABECALHO = (0xF0, 0x7D, 0x43, 0x52)


def _relogio():
    if _time is None:
        return 0.0
    return _time.monotonic() if hasattr(_time, "monotonic") else _time.time()


def _log(texto):
    print("[CauxRubato] " + texto)


def decodificar_cc14(msb, lsb):
    """(MSB, LSB) de CC 16/48 -> BPM em 20..300."""
    valor = ((int(msb) & 0x7F) << 7) | (int(lsb) & 0x7F)
    return BPM_MIN + valor * (BPM_MAX - BPM_MIN) / MAX_14BIT


def codificar_cc14(bpm):
    """BPM -> (MSB, LSB), igual ao plugin (útil para testes)."""
    bpm = min(max(float(bpm), BPM_MIN), BPM_MAX)
    valor = int(round((bpm - BPM_MIN) / (BPM_MAX - BPM_MIN) * MAX_14BIT))
    valor = min(max(valor, 0), MAX_14BIT)
    return (valor >> 7) & 0x7F, valor & 0x7F


def decodificar_sysex(dados):
    """SysEx F0 7D 43 52 b2 b1 b0 F7 -> BPM, ou None se não for do CauxRubato."""
    if dados is None:
        return None
    b = bytes(dados)
    if len(b) != 8 or tuple(b[:4]) != SYSEX_CABECALHO or b[7] != 0xF7:
        return None
    if any(x > 0x7F for x in b[4:7]):
        return None
    n = (b[4] << 14) | (b[5] << 7) | b[6]
    return n / 1000.0


class SeguidorTempo:
    """Junta MSB/LSB, filtra jitter e aplica o andamento no FL Studio."""

    def __init__(self):
        self.reiniciar()

    def reiniciar(self):
        self.msb = None
        self.momento_msb = 0.0
        self.ultimo_aplicado = None
        self.momento_aplicado = None
        self.ultimo_logado = None
        self.pendente = None
        self.aplicacoes = 0

    def canal_aceito(self, canal):
        return CANAL is None or canal == CANAL

    def controle(self, cc, valor, canal, agora):
        """Trata um CC. Devolve True se a mensagem é do CauxRubato (o FL não deve repassá-la)."""
        if not self.canal_aceito(canal):
            return False
        if cc == CC_MSB:
            self.msb = int(valor) & 0x7F
            self.momento_msb = agora
            return True
        if cc == CC_LSB:
            if self.msb is None or agora - self.momento_msb > VALIDADE_MSB_S:
                self.msb = None
                return True
            bpm = decodificar_cc14(self.msb, valor)
            self.msb = None
            self.receber_bpm(bpm, agora)
            return True
        return False

    def sysex(self, dados, agora):
        bpm = decodificar_sysex(dados)
        if bpm is None:
            return False
        self.receber_bpm(bpm, agora)
        return True

    def receber_bpm(self, bpm, agora):
        bpm = min(max(float(bpm), BPM_MIN), BPM_MAX)
        if self.ultimo_aplicado is not None and abs(bpm - self.ultimo_aplicado) < ZONA_MORTA_BPM:
            self.pendente = None
            return
        if self.momento_aplicado is not None and agora - self.momento_aplicado < INTERVALO_MIN_S:
            self.pendente = bpm
            return
        self.aplicar(bpm, agora)

    def ocioso(self, agora):
        if self.pendente is None:
            return
        if self.momento_aplicado is None or agora - self.momento_aplicado >= INTERVALO_MIN_S:
            bpm = self.pendente
            self.pendente = None
            self.aplicar(bpm, agora)

    def aplicar(self, bpm, agora):
        valor = int(round(bpm * 1000))
        general.processRECEvent(midi.REC_Tempo, valor, midi.REC_Control | midi.REC_UpdateControl)
        self.ultimo_aplicado = bpm
        self.momento_aplicado = agora
        self.pendente = None
        self.aplicacoes += 1
        if self.ultimo_logado is None or abs(bpm - self.ultimo_logado) >= LOG_MIN_BPM:
            _log("andamento -> %.3f BPM" % bpm)
            self.ultimo_logado = bpm


seguidor = SeguidorTempo()


# ---------------------------------------------------------------------------------------------------------------
# Callbacks do FL Studio
# ---------------------------------------------------------------------------------------------------------------

def OnInit():
    seguidor.reiniciar()
    _log("pronto: CC %d (MSB) + CC %d (LSB), %g..%g BPM, canal %s" % (
        CC_MSB, CC_LSB, BPM_MIN, BPM_MAX, "qualquer" if CANAL is None else str(CANAL + 1)))


def OnDeInit():
    _log("encerrado (%d mudanças de andamento aplicadas)" % seguidor.aplicacoes)


def OnControlChange(event):
    canal = getattr(event, "midiChan", 0)
    if seguidor.controle(event.data1, event.data2, canal, _relogio()):
        event.handled = True


def OnSysEx(event):
    if seguidor.sysex(getattr(event, "sysex", None), _relogio()):
        event.handled = True


def OnIdle():
    seguidor.ocioso(_relogio())
