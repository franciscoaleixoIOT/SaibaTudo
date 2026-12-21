//! Estado trocado entre a thread de áudio, a thread da saída MIDI direta e a janela.
//!
//! A thread de áudio **só** escreve/lê atômicos aqui (nada de `Mutex`, nada de alocação). O único `Mutex`
//! (`estado_porta`) é usado apenas pela thread MIDI e pela janela.

use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use std::sync::Mutex;

/// Tamanho do anel de histórico da curva de BPM.
pub const HIST_LEN: usize = 128;

/// Ponto do histórico: BPM (bits do `f32`) nos 32 bits baixos, bit 32 = fermata, bit 33 = válido.
const BIT_FERMATA: u64 = 1 << 32;
const BIT_VALIDO: u64 = 1 << 33;

/// Estado compartilhado do plugin.
pub struct Compartilhado {
    /// BPM atual do rastreador.
    pub bpm_bits: AtomicU32,
    /// Confiança atual (0..1).
    pub confianca_bits: AtomicU32,
    /// Fermata em andamento.
    pub fermata: AtomicBool,
    /// Pico absoluto da entrada desde a última leitura da janela (`fetch_max` em bits de `f32` ≥ 0).
    pub pico_bits: AtomicU32,
    /// Incrementado pela thread de áudio a cada novo BPM a enviar; a thread MIDI observa.
    pub tx_seq: AtomicU64,
    /// BPM do último pedido de envio (válido quando `tx_seq` muda).
    pub tx_bpm_bits: AtomicU32,
    /// Contador de mensagens efetivamente enviadas (VST3 MIDI Out + porta direta): faz o LED "MIDI TX" piscar.
    pub tx_contador: AtomicU64,
    /// Canal MIDI (0..15) publicado pela thread de áudio.
    pub canal: AtomicU32,
    /// Índice do protocolo (`Enum::to_index`) publicado pela thread de áudio.
    pub protocolo: AtomicU32,
    /// Pedido de teste vindo da janela (a thread MIDI conduz a sequência 100 ↔ 130 BPM).
    pub teste_pedido: AtomicBool,
    /// BPM de teste para a thread de áudio repetir pelo VST3 MIDI Out (0 = nada pendente).
    pub teste_vst3_bits: AtomicU32,
    /// Anel com a curva de BPM recente.
    historico: [AtomicU64; HIST_LEN],
    /// Total de pontos já escritos no anel.
    hist_n: AtomicU64,
    /// Pede o fim da thread MIDI.
    pub encerrar: AtomicBool,
    /// Texto de estado da porta MIDI direta (thread MIDI → janela).
    pub estado_porta: Mutex<String>,
}

impl Default for Compartilhado {
    fn default() -> Self {
        Compartilhado {
            bpm_bits: AtomicU32::new(0),
            confianca_bits: AtomicU32::new(0),
            fermata: AtomicBool::new(false),
            pico_bits: AtomicU32::new(0),
            tx_seq: AtomicU64::new(0),
            tx_bpm_bits: AtomicU32::new(0),
            tx_contador: AtomicU64::new(0),
            canal: AtomicU32::new(0),
            protocolo: AtomicU32::new(0),
            teste_pedido: AtomicBool::new(false),
            teste_vst3_bits: AtomicU32::new(0),
            historico: std::array::from_fn(|_| AtomicU64::new(0)),
            hist_n: AtomicU64::new(0),
            encerrar: AtomicBool::new(false),
            estado_porta: Mutex::new(String::from("Desligada")),
        }
    }
}

impl Compartilhado {
    /// BPM atual (0 sem estimativa).
    pub fn bpm(&self) -> f32 {
        f32::from_bits(self.bpm_bits.load(Ordering::Relaxed))
    }

    /// Confiança atual (0..1).
    pub fn confianca(&self) -> f32 {
        f32::from_bits(self.confianca_bits.load(Ordering::Relaxed))
    }

    /// Fermata em andamento.
    pub fn em_fermata(&self) -> bool {
        self.fermata.load(Ordering::Relaxed)
    }

    /// Publica a estimativa atual (thread de áudio; sem alocação).
    pub fn publicar(&self, bpm: f32, confianca: f32, fermata: bool) {
        self.bpm_bits.store(bpm.to_bits(), Ordering::Relaxed);
        self.confianca_bits.store(confianca.to_bits(), Ordering::Relaxed);
        self.fermata.store(fermata, Ordering::Relaxed);
    }

    /// Registra o pico absoluto de um bloco (thread de áudio; sem alocação).
    pub fn registrar_pico(&self, pico: f32) {
        // Para f32 ≥ 0 finitos, a ordem dos bits é a mesma dos valores.
        let p = if pico.is_finite() { pico.clamp(0.0, 16.0) } else { 0.0 };
        self.pico_bits.fetch_max(p.to_bits(), Ordering::Relaxed);
    }

    /// Lê e zera o pico (janela).
    pub fn tomar_pico(&self) -> f32 {
        f32::from_bits(self.pico_bits.swap(0, Ordering::Relaxed))
    }

    /// Pede à thread MIDI que envie este BPM pela porta direta (thread de áudio; sem alocação).
    pub fn pedir_envio(&self, bpm: f32) {
        self.tx_bpm_bits.store(bpm.to_bits(), Ordering::Relaxed);
        self.tx_seq.fetch_add(1, Ordering::Release);
    }

    /// Acrescenta um ponto à curva (um único escritor: a thread de áudio).
    pub fn empurrar_historico(&self, bpm: f32, fermata: bool) {
        let n = self.hist_n.load(Ordering::Relaxed);
        let mut v = bpm.to_bits() as u64 | BIT_VALIDO;
        if fermata {
            v |= BIT_FERMATA;
        }
        self.historico[(n % HIST_LEN as u64) as usize].store(v, Ordering::Relaxed);
        self.hist_n.store(n + 1, Ordering::Release);
    }

    /// Esvazia a curva (reset do transporte).
    pub fn limpar_historico(&self) {
        self.hist_n.store(0, Ordering::Release);
    }

    /// Últimos `max` pontos da curva, do mais antigo ao mais recente: (BPM, fermata). Só para a janela.
    pub fn historico(&self, max: usize) -> Vec<(f32, bool)> {
        let n = self.hist_n.load(Ordering::Acquire);
        let k = (n as usize).min(max).min(HIST_LEN);
        let mut saida = Vec::with_capacity(k);
        for i in (n - k as u64)..n {
            let v = self.historico[(i % HIST_LEN as u64) as usize].load(Ordering::Relaxed);
            if v & BIT_VALIDO != 0 {
                saida.push((f32::from_bits(v as u32), v & BIT_FERMATA != 0));
            }
        }
        saida
    }

    /// Troca o texto de estado da porta.
    pub fn definir_estado_porta(&self, texto: impl Into<String>) {
        let mut g = self.estado_porta.lock().unwrap_or_else(|e| e.into_inner());
        *g = texto.into();
    }

    /// Texto de estado da porta.
    pub fn texto_estado_porta(&self) -> String {
        self.estado_porta.lock().unwrap_or_else(|e| e.into_inner()).clone()
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn historico_em_anel_guarda_os_mais_recentes() {
        let c = Compartilhado::default();
        assert!(c.historico(120).is_empty());
        for i in 0..200 {
            c.empurrar_historico(i as f32, i % 10 == 0);
        }
        let h = c.historico(120);
        assert_eq!(h.len(), 120);
        assert_eq!(h.first().unwrap().0, 80.0);
        assert_eq!(h.last().unwrap().0, 199.0);
        assert!(h.iter().any(|p| p.1));
        c.limpar_historico();
        assert!(c.historico(120).is_empty());
    }

    #[test]
    fn pico_fetch_max_e_zera_na_leitura() {
        let c = Compartilhado::default();
        c.registrar_pico(0.25);
        c.registrar_pico(0.75);
        c.registrar_pico(0.5);
        c.registrar_pico(f32::NAN);
        assert_eq!(c.tomar_pico(), 0.75);
        assert_eq!(c.tomar_pico(), 0.0);
    }

    #[test]
    fn pedido_de_envio_incrementa_sequencia() {
        let c = Compartilhado::default();
        c.pedir_envio(118.4);
        c.pedir_envio(119.0);
        assert_eq!(c.tx_seq.load(Ordering::Acquire), 2);
        assert_eq!(f32::from_bits(c.tx_bpm_bits.load(Ordering::Relaxed)), 119.0);
    }
}
