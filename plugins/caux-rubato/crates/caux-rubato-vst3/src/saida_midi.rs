//! Saída MIDI direta (midir → WinMM no Windows): manda o BPM direto para uma porta como a `loopMIDI Port`,
//! sem depender de o wrapper VST3 do host rotear a saída MIDI do plugin.
//!
//! Uma thread leve observa o [`Compartilhado`] a cada 15 ms: quando a thread de áudio incrementa `tx_seq`,
//! ela envia o BPM no protocolo escolhido. A thread de áudio nunca toca no `midir`.

use std::sync::atomic::Ordering;
use std::sync::{Arc, RwLock};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use caux_rubato_dsp::midi::{codificar_bpm_cc_7bit, codificar_bpm_fl_cc, codificar_bpm_sysex, CC_BPM_LSB, CC_BPM_MSB};
use midir::{MidiOutput, MidiOutputConnection};
use nih_plug::prelude::Enum;

use crate::compartilhado::Compartilhado;
use crate::Protocolo;

/// Nome do cliente MIDI aberto no Windows.
const NOME_CLIENTE: &str = "CauxRubato";
/// Período da thread.
const PERIODO: Duration = Duration::from_millis(15);
/// Espera mínima entre duas tentativas de abrir a mesma porta.
const NOVA_TENTATIVA: Duration = Duration::from_secs(2);
/// Sequência do botão "Testar MIDI": BPMs e intervalo entre eles.
pub const SEQUENCIA_TESTE: [f32; 4] = [100.0, 130.0, 100.0, 130.0];
const PASSO_TESTE: Duration = Duration::from_millis(300);

/// Bytes MIDI crus para um BPM no protocolo e canal (0..15) dados — uma mensagem por item.
pub fn mensagens_porta(bpm: f32, protocolo: Protocolo, canal: u8) -> Vec<Vec<u8>> {
    let status = 0xB0 | (canal & 0x0F);
    match protocolo {
        Protocolo::FLScript14Bit => {
            let (msb, lsb) = codificar_bpm_fl_cc(bpm);
            vec![vec![status, CC_BPM_MSB, msb], vec![status, CC_BPM_LSB, lsb]]
        }
        Protocolo::FLScriptSysEx => vec![codificar_bpm_sysex(bpm).to_vec()],
        Protocolo::LinkToController7Bit => vec![vec![status, CC_BPM_MSB, codificar_bpm_cc_7bit(bpm)]],
    }
}

/// Nomes das portas MIDI de saída do sistema (vazio se o MIDI não puder ser aberto).
pub fn listar_portas() -> Vec<String> {
    let Ok(saida) = MidiOutput::new(NOME_CLIENTE) else {
        return Vec::new();
    };
    saida.ports().iter().filter_map(|p| saida.port_name(p).ok()).collect()
}

fn conectar(nome: &str) -> Result<MidiOutputConnection, String> {
    let saida = MidiOutput::new(NOME_CLIENTE).map_err(|e| e.to_string())?;
    let portas = saida.ports();
    let porta = portas
        .iter()
        .find(|p| saida.port_name(p).map(|n| n == nome).unwrap_or(false))
        .ok_or_else(|| String::from("porta não encontrada (o loopMIDI está aberto?)"))?;
    saida.connect(porta, NOME_CLIENTE).map_err(|e| e.to_string())
}

/// Dona da thread MIDI: encerra e espera a thread ao ser descartada.
pub struct TrabalhadorMidi {
    comp: Arc<Compartilhado>,
    thread: Option<JoinHandle<()>>,
}

impl TrabalhadorMidi {
    /// Inicia a thread. `porta` é o nome da porta escolhida ("" = desligada), persistido com o projeto.
    pub fn iniciar(comp: Arc<Compartilhado>, porta: Arc<RwLock<String>>) -> Option<Self> {
        comp.encerrar.store(false, Ordering::Relaxed);
        let c = comp.clone();
        let thread = std::thread::Builder::new()
            .name(String::from("CauxRubato MIDI"))
            .spawn(move || laco(c, porta))
            .ok()?;
        Some(TrabalhadorMidi {
            comp,
            thread: Some(thread),
        })
    }
}

impl Drop for TrabalhadorMidi {
    fn drop(&mut self) {
        self.comp.encerrar.store(true, Ordering::Relaxed);
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
    }
}

struct Conexao {
    nome: String,
    con: MidiOutputConnection,
}

fn enviar(con: &mut Option<Conexao>, comp: &Compartilhado, bpm: f32) {
    let Some(c) = con.as_mut() else { return };
    let protocolo = Protocolo::from_index(comp.protocolo.load(Ordering::Relaxed) as usize);
    let canal = comp.canal.load(Ordering::Relaxed).min(15) as u8;
    for msg in mensagens_porta(bpm, protocolo, canal) {
        if let Err(e) = c.con.send(&msg) {
            comp.definir_estado_porta(format!("Erro ao enviar para {}: {e}", c.nome));
            return;
        }
    }
    comp.tx_contador.fetch_add(1, Ordering::Relaxed);
}

fn laco(comp: Arc<Compartilhado>, porta: Arc<RwLock<String>>) {
    let mut con: Option<Conexao> = None;
    let mut tentativa: Option<(String, Instant)> = None;
    let mut ultimo_seq = comp.tx_seq.load(Ordering::Acquire);
    let mut teste: Option<(Instant, usize)> = None;

    while !comp.encerrar.load(Ordering::Relaxed) {
        // 1. Porta escolhida na janela (ou restaurada do projeto).
        let desejada = porta.read().map(|s| s.clone()).unwrap_or_default();
        let atual = con.as_ref().map(|c| c.nome.as_str()).unwrap_or("");
        if desejada != atual {
            if let Some(c) = con.take() {
                c.con.close();
            }
            if desejada.is_empty() {
                tentativa = None;
                comp.definir_estado_porta("Desligada");
            } else {
                let pode = match &tentativa {
                    Some((nome, quando)) => *nome != desejada || quando.elapsed() >= NOVA_TENTATIVA,
                    None => true,
                };
                if pode {
                    tentativa = Some((desejada.clone(), Instant::now()));
                    match conectar(&desejada) {
                        Ok(c) => {
                            comp.definir_estado_porta(format!("Conectada: {desejada}"));
                            con = Some(Conexao {
                                nome: desejada,
                                con: c,
                            });
                        }
                        Err(e) => comp.definir_estado_porta(format!("{desejada}: {e}")),
                    }
                }
            }
        }

        // 2. Botão "Testar MIDI": 100 ↔ 130 BPM pela porta direta e pelo VST3 MIDI Out.
        if comp.teste_pedido.swap(false, Ordering::Relaxed) {
            teste = Some((Instant::now(), 0));
        }
        if let Some((inicio, passo)) = teste {
            if inicio.elapsed() >= PASSO_TESTE * passo as u32 {
                let bpm = SEQUENCIA_TESTE[passo];
                enviar(&mut con, &comp, bpm);
                comp.teste_vst3_bits.store(bpm.to_bits(), Ordering::Relaxed);
                teste = (passo + 1 < SEQUENCIA_TESTE.len()).then_some((inicio, passo + 1));
            }
        }

        // 3. Novo BPM do rastreador.
        let seq = comp.tx_seq.load(Ordering::Acquire);
        if seq != ultimo_seq {
            ultimo_seq = seq;
            let bpm = f32::from_bits(comp.tx_bpm_bits.load(Ordering::Relaxed));
            if bpm.is_finite() && bpm > 0.0 {
                enviar(&mut con, &comp, bpm);
            }
        }

        std::thread::sleep(PERIODO);
    }
    if let Some(c) = con.take() {
        c.con.close();
    }
}

#[cfg(test)]
mod testes {
    use super::*;
    use caux_rubato_dsp::{decodificar_bpm_cc_7bit, decodificar_bpm_fl_cc, decodificar_bpm_sysex};

    #[test]
    fn bytes_de_cada_protocolo() {
        let m = mensagens_porta(118.4, Protocolo::FLScript14Bit, 2);
        assert_eq!(m.len(), 2);
        assert_eq!(&m[0][..2], &[0xB2, 16]);
        assert_eq!(&m[1][..2], &[0xB2, 48]);
        assert!((decodificar_bpm_fl_cc(m[0][2], m[1][2]) - 118.4).abs() < 0.02);

        let m = mensagens_porta(118.437, Protocolo::FLScriptSysEx, 0);
        assert_eq!(m.len(), 1);
        assert_eq!(&m[0][..4], &[0xF0, 0x7D, 0x43, 0x52]);
        assert!((decodificar_bpm_sysex(&m[0]).unwrap() - 118.437).abs() < 0.0011);

        let m = mensagens_porta(160.0, Protocolo::LinkToController7Bit, 15);
        assert_eq!(m.len(), 1);
        assert_eq!(&m[0][..2], &[0xBF, 16]);
        assert!((decodificar_bpm_cc_7bit(m[0][2]) - 160.0).abs() < 1.2);
    }

    #[test]
    fn todos_os_bytes_de_dados_tem_7_bits() {
        for p in [Protocolo::FLScript14Bit, Protocolo::FLScriptSysEx, Protocolo::LinkToController7Bit] {
            for bpm in [0.0f32, 20.0, 99.9, 300.0, 1000.0, f32::NAN] {
                for msg in mensagens_porta(bpm, p, 0) {
                    let dados = if msg[0] == 0xF0 { &msg[1..msg.len() - 1] } else { &msg[1..] };
                    assert!(dados.iter().all(|b| *b <= 0x7F), "{p:?} {bpm} {msg:?}");
                }
            }
        }
    }

    #[test]
    fn thread_inicia_e_encerra_sem_porta() {
        let comp = Arc::new(Compartilhado::default());
        let porta = Arc::new(RwLock::new(String::new()));
        let t = TrabalhadorMidi::iniciar(comp.clone(), porta).expect("thread");
        comp.teste_pedido.store(true, Ordering::Relaxed);
        std::thread::sleep(Duration::from_millis(60));
        // Sem porta, o teste ainda chega à thread de áudio (VST3 MIDI Out).
        assert_eq!(f32::from_bits(comp.teste_vst3_bits.load(Ordering::Relaxed)), 100.0);
        drop(t);
        assert!(comp.encerrar.load(Ordering::Relaxed));
        assert_eq!(comp.texto_estado_porta(), "Desligada");
    }
}
