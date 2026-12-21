//! CauxRubato — VST3 (nih-plug) que acompanha o andamento de um sample com rubato extremo e envia o BPM
//! ao FL Studio.
//!
//! * O áudio passa intacto (o buffer de entrada já é o de saída; o plugin só lê).
//! * Cada bloco alimenta o [`RastreadorTempoReal`] (sem alocação na thread de áudio).
//! * Quando o BPM muda mais de 0,05 (no máximo a cada 50 ms), o BPM sai por **dois caminhos**:
//!   - **VST3 MIDI Out** (`NoteEvent::MidiCC`), para hosts que roteiam a saída MIDI do plugin;
//!   - **Saída MIDI Direta** ([`saida_midi`]): uma thread de fundo manda os bytes por uma porta do Windows
//!     (ex.: `loopMIDI Port`) — o caminho que funciona no FL Studio sem depender do wrapper.
//! * Protocolos: **FL Script 14-bit** (CC 16 + CC 48), **FL Script SysEx** (`F0 7D 43 52 … F7`, 0,001 BPM;
//!   pelo VST3 MIDI Out sai como 14-bit) e **Link to Controller 7-bit** (só CC 16).
//! * Janela própria ([`editor`], egui): BPM, confiança, curva ao vivo, medidor de entrada, escolha da porta,
//!   botão de teste e exportação offline de tempo map `.mid` ([`offline`]).
//! * A thread de áudio só toca em atômicos ([`compartilhado`]): sem `midir`, sem `Mutex`, sem alocação.

// A macro `nih_export_vst3!` (vst3-com, upstream) gera um `;` em posição de expressão.
#![allow(semicolon_in_expressions_from_non_local_macros)]

use std::num::NonZeroU32;
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex, RwLock};

use caux_rubato_dsp::midi::{codificar_bpm_cc_7bit, codificar_bpm_fl_cc, CC_BPM_LSB, CC_BPM_MSB};
use caux_rubato_dsp::{RastreadorTempoReal, RubatoConfig};
use nih_plug::prelude::*;
use nih_plug_egui::EguiState;

pub mod compartilhado;
pub mod editor;
pub mod offline;
pub mod saida_midi;

use compartilhado::Compartilhado;
use offline::{EstadoCompartilhado, EstadoOffline};
use saida_midi::TrabalhadorMidi;

/// Intervalo mínimo entre dois envios de BPM.
const INTERVALO_ENVIO_S: f32 = 0.05;
/// Variação mínima de BPM para um novo envio.
const LIMIAR_ENVIO_BPM: f32 = 0.05;
/// Um ponto do rastreador (a cada 50 ms) a cada tantos vai para a curva da janela (~200 ms por ponto).
const DECIMACAO_HISTORICO: u32 = 4;

/// Protocolo da saída MIDI.
#[derive(Enum, Debug, Clone, Copy, PartialEq, Eq)]
pub enum Protocolo {
    /// CC 16 (MSB) + CC 48 (LSB), lido pelo script `device_CauxRubato.py`.
    #[id = "fl-script-14bit"]
    #[name = "FL Script 14-bit (CC16+48)"]
    FLScript14Bit,
    /// SysEx `F0 7D 43 52 b2 b1 b0 F7` (0,001 BPM) pela saída direta; pelo VST3 MIDI Out vai como 14-bit.
    #[id = "fl-script-sysex"]
    #[name = "FL Script SysEx (0.001 BPM)"]
    FLScriptSysEx,
    /// Só CC 16 em 7 bits, para "Link to controller" no tempo do FL Studio.
    #[id = "link-controller-7bit"]
    #[name = "Link to Controller 7-bit (CC16)"]
    LinkToController7Bit,
}

/// Parâmetros do plugin (automatizáveis e salvos no preset/projeto).
#[derive(Params)]
pub struct CauxRubatoParams {
    /// Tamanho da janela (persistido).
    #[persist = "editor-state"]
    pub editor_state: Arc<EguiState>,
    /// Nome da porta da Saída MIDI Direta ("" = desligada), persistido com o projeto.
    #[persist = "midi-out-port"]
    pub porta_midi: Arc<RwLock<String>>,
    /// Menor andamento considerado.
    #[id = "bpm_min"]
    pub bpm_min: FloatParam,
    /// Maior andamento considerado.
    #[id = "bpm_max"]
    pub bpm_max: FloatParam,
    /// 0 = curva rígida; 1 = segue rubato rápido.
    #[id = "rubato_sensitivity"]
    pub rubato_sensitivity: FloatParam,
    /// Resistência a pulos ×2 / ÷2.
    #[id = "octave_lock"]
    pub octave_lock: FloatParam,
    /// Silêncio mínimo (s) para considerar fermata.
    #[id = "fermata_sec"]
    pub fermata_sec: FloatParam,
    /// Canal da saída MIDI (1..16).
    #[id = "midi_channel"]
    pub midi_channel: IntParam,
    /// Protocolo da saída MIDI.
    #[id = "protocol"]
    pub protocol: EnumParam<Protocolo>,
    /// Desliga análise e envio (o áudio passa igual de qualquer jeito).
    #[id = "bypass"]
    pub bypass: BoolParam,
    /// Mostrador: BPM detectado.
    #[id = "detected_bpm"]
    pub detected_bpm: FloatParam,
    /// Mostrador: confiança da estimativa.
    #[id = "confidence"]
    pub confidence: FloatParam,
    /// Mostrador: fermata em andamento.
    #[id = "fermata_active"]
    pub fermata_active: BoolParam,
}

impl CauxRubatoParams {
    fn new(medidores: Arc<Compartilhado>) -> Self {
        let padrao = RubatoConfig::default();
        let m_bpm = medidores.clone();
        let m_conf = medidores.clone();
        let m_ferm = medidores;
        CauxRubatoParams {
            editor_state: EguiState::from_size(editor::LARGURA, editor::ALTURA),
            porta_midi: Arc::new(RwLock::new(String::new())),
            bpm_min: FloatParam::new(
                "BPM Min",
                padrao.bpm_min,
                FloatRange::Linear {
                    min: 20.0,
                    max: 120.0,
                },
            )
            .with_unit(" BPM")
            .with_step_size(0.5),
            bpm_max: FloatParam::new(
                "BPM Max",
                padrao.bpm_max,
                FloatRange::Linear {
                    min: 100.0,
                    max: 400.0,
                },
            )
            .with_unit(" BPM")
            .with_step_size(0.5),
            rubato_sensitivity: FloatParam::new(
                "Rubato Sensitivity",
                padrao.sensibilidade_rubato,
                FloatRange::Linear { min: 0.0, max: 1.0 },
            )
            .with_unit(" %")
            .with_value_to_string(formatters::v2s_f32_percentage(0))
            .with_string_to_value(formatters::s2v_f32_percentage()),
            octave_lock: FloatParam::new(
                "Octave Lock",
                padrao.trava_oitava,
                FloatRange::Linear { min: 0.0, max: 1.0 },
            )
            .with_unit(" %")
            .with_value_to_string(formatters::v2s_f32_percentage(0))
            .with_string_to_value(formatters::s2v_f32_percentage()),
            fermata_sec: FloatParam::new(
                "Fermata Threshold",
                padrao.limiar_fermata_s,
                FloatRange::Linear { min: 0.3, max: 6.0 },
            )
            .with_unit(" s")
            .with_step_size(0.05),
            midi_channel: IntParam::new("MIDI Channel", 1, IntRange::Linear { min: 1, max: 16 }),
            protocol: EnumParam::new("Protocol", Protocolo::FLScript14Bit),
            bypass: BoolParam::new("Bypass", false),
            detected_bpm: FloatParam::new(
                "Detected BPM",
                0.0,
                FloatRange::Linear {
                    min: 0.0,
                    max: 400.0,
                },
            )
            .non_automatable()
            .with_value_to_string(Arc::new(move |_| {
                let bpm = m_bpm.bpm();
                if bpm > 0.0 {
                    format!("{bpm:.2} BPM")
                } else {
                    String::from("--")
                }
            })),
            confidence: FloatParam::new("Confidence", 0.0, FloatRange::Linear { min: 0.0, max: 1.0 })
                .non_automatable()
                .with_value_to_string(Arc::new(move |_| format!("{:.0} %", m_conf.confianca() * 100.0))),
            fermata_active: BoolParam::new("Fermata", false)
                .non_automatable()
                .with_value_to_string(Arc::new(move |_| {
                    if m_ferm.em_fermata() {
                        String::from("FERMATA")
                    } else {
                        String::from("-")
                    }
                })),
        }
    }

    /// Configuração do núcleo DSP a partir dos parâmetros.
    pub fn config(&self) -> RubatoConfig {
        RubatoConfig {
            bpm_min: self.bpm_min.value(),
            bpm_max: self.bpm_max.value(),
            sensibilidade_rubato: self.rubato_sensitivity.value(),
            trava_oitava: self.octave_lock.value(),
            limiar_fermata_s: self.fermata_sec.value(),
            ..RubatoConfig::default()
        }
    }
}

/// O plugin.
pub struct CauxRubato {
    params: Arc<CauxRubatoParams>,
    comp: Arc<Compartilhado>,
    offline: EstadoCompartilhado,
    trabalhador: Option<TrabalhadorMidi>,
    rastreador: Option<RastreadorTempoReal>,
    mono: Vec<f32>,
    taxa: f32,
    ultimo_bpm_enviado: Option<f32>,
    ultimo_canal: u8,
    ultimo_protocolo: Protocolo,
    amostras_desde_envio: u64,
    pontos_desde_historico: u32,
}

impl Default for CauxRubato {
    fn default() -> Self {
        let comp = Arc::new(Compartilhado::default());
        CauxRubato {
            params: Arc::new(CauxRubatoParams::new(comp.clone())),
            comp,
            offline: Arc::new(Mutex::new(EstadoOffline::Ocioso)),
            trabalhador: None,
            rastreador: None,
            mono: Vec::new(),
            taxa: 44_100.0,
            ultimo_bpm_enviado: None,
            ultimo_canal: 0,
            ultimo_protocolo: Protocolo::FLScript14Bit,
            amostras_desde_envio: 0,
            pontos_desde_historico: 0,
        }
    }
}

/// Mensagens MIDI (CC, valor 7 bits) para um BPM no protocolo dado. Pura, sem alocação.
fn mensagens_bpm(bpm: f32, protocolo: Protocolo) -> ([(u8, u8); 2], usize) {
    match protocolo {
        Protocolo::FLScript14Bit | Protocolo::FLScriptSysEx => {
            let (msb, lsb) = codificar_bpm_fl_cc(bpm);
            ([(CC_BPM_MSB, msb), (CC_BPM_LSB, lsb)], 2)
        }
        Protocolo::LinkToController7Bit => ([(CC_BPM_MSB, codificar_bpm_cc_7bit(bpm)), (0, 0)], 1),
    }
}

impl CauxRubato {
    fn intervalo_envio_amostras(&self) -> u64 {
        (INTERVALO_ENVIO_S * self.taxa).max(1.0) as u64
    }

    /// Inicia a thread da Saída MIDI Direta (fora da thread de áudio), se ainda não estiver rodando.
    fn garantir_trabalhador(&mut self) {
        if self.trabalhador.is_none() {
            self.trabalhador = TrabalhadorMidi::iniciar(self.comp.clone(), self.params.porta_midi.clone());
        }
    }

    /// Envia um BPM pelo VST3 MIDI Out (sem alocação).
    fn enviar_vst3(
        &self,
        context: &mut impl ProcessContext<Self>,
        bpm: f32,
        canal: u8,
        protocolo: Protocolo,
        timing: u32,
    ) {
        let (mensagens, quantas) = mensagens_bpm(bpm, protocolo);
        for &(cc, valor) in &mensagens[..quantas] {
            context.send_event(NoteEvent::MidiCC {
                timing,
                channel: canal,
                cc,
                value: valor as f32 / 127.0,
            });
        }
        self.comp.tx_contador.fetch_add(1, Ordering::Relaxed);
    }
}

impl Plugin for CauxRubato {
    const NAME: &'static str = "CauxRubato";
    const VENDOR: &'static str = "Caux";
    const URL: &'static str = "https://saibatudo.net";
    const EMAIL: &'static str = "";
    const VERSION: &'static str = env!("CARGO_PKG_VERSION");

    const AUDIO_IO_LAYOUTS: &'static [AudioIOLayout] = &[
        AudioIOLayout {
            main_input_channels: NonZeroU32::new(2),
            main_output_channels: NonZeroU32::new(2),
            ..AudioIOLayout::const_default()
        },
        AudioIOLayout {
            main_input_channels: NonZeroU32::new(1),
            main_output_channels: NonZeroU32::new(1),
            ..AudioIOLayout::const_default()
        },
    ];

    const MIDI_INPUT: MidiConfig = MidiConfig::None;
    const MIDI_OUTPUT: MidiConfig = MidiConfig::MidiCCs;
    const SAMPLE_ACCURATE_AUTOMATION: bool = false;

    type SysExMessage = ();
    type BackgroundTask = ();

    fn params(&self) -> Arc<dyn Params> {
        self.params.clone()
    }

    fn editor(&mut self, _async_executor: AsyncExecutor<Self>) -> Option<Box<dyn Editor>> {
        self.garantir_trabalhador();
        editor::criar(
            self.params.clone(),
            self.comp.clone(),
            self.offline.clone(),
            self.params.editor_state.clone(),
        )
    }

    fn initialize(
        &mut self,
        _audio_io_layout: &AudioIOLayout,
        buffer_config: &BufferConfig,
        _context: &mut impl InitContext<Self>,
    ) -> bool {
        self.taxa = buffer_config.sample_rate.max(1.0);
        let cfg = self.params.config();
        self.rastreador = Some(RastreadorTempoReal::new(self.taxa.round() as u32, &cfg));
        self.mono = vec![0.0; (buffer_config.max_buffer_size as usize).max(64)];
        self.ultimo_bpm_enviado = None;
        self.amostras_desde_envio = 0;
        self.pontos_desde_historico = 0;
        self.comp.publicar(0.0, 0.0, false);
        self.comp.limpar_historico();
        self.garantir_trabalhador();
        true
    }

    fn reset(&mut self) {
        if let Some(r) = self.rastreador.as_mut() {
            r.reiniciar();
        }
        self.ultimo_bpm_enviado = None;
        self.amostras_desde_envio = 0;
        self.pontos_desde_historico = 0;
        self.comp.publicar(0.0, 0.0, false);
        self.comp.limpar_historico();
    }

    fn process(
        &mut self,
        buffer: &mut Buffer,
        _aux: &mut AuxiliaryBuffers,
        context: &mut impl ProcessContext<Self>,
    ) -> ProcessStatus {
        let n = buffer.samples();
        let timing = (n as u32).saturating_sub(1);
        let canal = (self.params.midi_channel.value() - 1).clamp(0, 15) as u8;
        let protocolo = self.params.protocol.value();
        self.comp.canal.store(canal as u32, Ordering::Relaxed);
        self.comp.protocolo.store(protocolo.to_index() as u32, Ordering::Relaxed);

        // Medidor de entrada (mesmo em bypass: mostra se o áudio está chegando).
        let mut pico = 0.0f32;
        for canal_audio in buffer.as_slice_immutable().iter() {
            for x in canal_audio.iter() {
                let a = x.abs();
                if a > pico {
                    pico = a;
                }
            }
        }
        self.comp.registrar_pico(pico);

        // Botão "Testar MIDI" da janela: repete o BPM de teste pelo VST3 MIDI Out.
        let teste = self.comp.teste_vst3_bits.swap(0, Ordering::Relaxed);
        if teste != 0 {
            self.enviar_vst3(context, f32::from_bits(teste), canal, protocolo, timing);
        }

        // Pass-through: entrada e saída são o mesmo buffer; nada aqui escreve no áudio.
        if self.params.bypass.value() || self.mono.is_empty() {
            return ProcessStatus::Normal;
        }
        let intervalo = self.intervalo_envio_amostras();
        let cfg = self.params.config();
        let Some(rastreador) = self.rastreador.as_mut() else {
            return ProcessStatus::Normal;
        };
        rastreador.atualizar_config(&cfg);

        let canais = buffer.as_slice_immutable();
        let num_canais = canais.len();
        if num_canais == 0 {
            return ProcessStatus::Normal;
        }
        let ganho = 1.0 / num_canais as f32;
        let mut ultimo_ponto = None;
        let mut inicio = 0;
        while inicio < n {
            let fim = (inicio + self.mono.len()).min(n);
            let bloco = &mut self.mono[..fim - inicio];
            bloco.fill(0.0);
            for canal in canais.iter() {
                for (m, x) in bloco.iter_mut().zip(&canal[inicio..fim]) {
                    *m += *x;
                }
            }
            if num_canais > 1 {
                bloco.iter_mut().for_each(|m| *m *= ganho);
            }
            if let Some(p) = rastreador.processar_bloco(bloco) {
                self.pontos_desde_historico += 1;
                if self.pontos_desde_historico >= DECIMACAO_HISTORICO {
                    self.pontos_desde_historico = 0;
                    self.comp.empurrar_historico(p.bpm, p.em_fermata);
                }
                ultimo_ponto = Some(p);
            }
            inicio = fim;
        }

        if let Some(p) = ultimo_ponto {
            self.comp.publicar(p.bpm, p.confianca, p.em_fermata);
        }

        self.amostras_desde_envio = self.amostras_desde_envio.saturating_add(n as u64);
        if !rastreador.tem_estimativa() || self.amostras_desde_envio < intervalo {
            return ProcessStatus::Normal;
        }

        let bpm = rastreador.bpm_atual();
        let mudou_destino = canal != self.ultimo_canal || protocolo != self.ultimo_protocolo;
        let mudou_bpm = self
            .ultimo_bpm_enviado
            .map_or(true, |b| (b - bpm).abs() > LIMIAR_ENVIO_BPM);
        if !(mudou_bpm || mudou_destino) || !bpm.is_finite() {
            return ProcessStatus::Normal;
        }

        self.enviar_vst3(context, bpm, canal, protocolo, timing);
        // A thread da Saída MIDI Direta vê o novo `tx_seq` e manda os bytes pela porta escolhida.
        self.comp.pedir_envio(bpm);
        self.ultimo_bpm_enviado = Some(bpm);
        self.ultimo_canal = canal;
        self.ultimo_protocolo = protocolo;
        self.amostras_desde_envio = 0;

        ProcessStatus::Normal
    }
}

impl Vst3Plugin for CauxRubato {
    const VST3_CLASS_ID: [u8; 16] = *b"CauxRubatoVST301";
    const VST3_SUBCATEGORIES: &'static [Vst3SubCategory] = &[Vst3SubCategory::Fx, Vst3SubCategory::Analyzer];
}

nih_export_vst3!(CauxRubato);

#[cfg(test)]
mod testes {
    use super::*;
    use caux_rubato_dsp::{decodificar_bpm_cc_7bit, decodificar_bpm_fl_cc};

    #[test]
    fn id_da_classe_tem_16_bytes() {
        assert_eq!(&CauxRubato::VST3_CLASS_ID, b"CauxRubatoVST301");
    }

    #[test]
    fn mensagens_14bit_e_7bit() {
        let (m, n) = mensagens_bpm(97.5, Protocolo::FLScript14Bit);
        assert_eq!(n, 2);
        assert_eq!(m[0].0, 16);
        assert_eq!(m[1].0, 48);
        assert!((decodificar_bpm_fl_cc(m[0].1, m[1].1) - 97.5).abs() < 0.02);
        // O valor normalizado que vai para o nih-plug volta ao mesmo byte (value * 127, arredondado).
        for v in 0..=127u8 {
            assert_eq!(((v as f32 / 127.0) * 127.0).round() as u8, v);
        }

        let (m, n) = mensagens_bpm(160.0, Protocolo::LinkToController7Bit);
        assert_eq!(n, 1);
        assert_eq!(m[0].0, 16);
        assert!((decodificar_bpm_cc_7bit(m[0].1) - 160.0).abs() < 1.2);
    }

    #[test]
    fn parametros_padrao_viram_config_padrao() {
        let plugin = CauxRubato::default();
        let cfg = plugin.params.config();
        let padrao = RubatoConfig::default();
        assert_eq!(cfg.bpm_min, padrao.bpm_min);
        assert_eq!(cfg.bpm_max, padrao.bpm_max);
        assert!((cfg.sensibilidade_rubato - padrao.sensibilidade_rubato).abs() < 1e-6);
        assert!((cfg.trava_oitava - padrao.trava_oitava).abs() < 1e-6);
        assert!((cfg.limiar_fermata_s - padrao.limiar_fermata_s).abs() < 1e-6);
        assert_eq!(plugin.params.protocol.value(), Protocolo::FLScript14Bit);
        assert_eq!(plugin.params.midi_channel.value(), 1);
        assert!(plugin.params.porta_midi.read().unwrap().is_empty());
        assert_eq!(plugin.params.editor_state.size(), (editor::LARGURA, editor::ALTURA));
    }

    #[test]
    fn sysex_pelo_vst3_sai_como_14bit_e_indices_estaveis() {
        assert_eq!(mensagens_bpm(97.5, Protocolo::FLScriptSysEx), mensagens_bpm(97.5, Protocolo::FLScript14Bit));
        for p in [Protocolo::FLScript14Bit, Protocolo::FLScriptSysEx, Protocolo::LinkToController7Bit] {
            assert_eq!(Protocolo::from_index(p.to_index()), p);
            assert_eq!(editor::nome_protocolo(p), Protocolo::variants()[p.to_index()]);
        }
        assert_eq!(Protocolo::ids().unwrap()[1], "fl-script-sysex");
    }

    #[test]
    fn mostradores_leem_o_rastreador() {
        let plugin = CauxRubato::default();
        plugin.comp.publicar(87.25, 0.5, true);
        let p = &plugin.params;
        assert_eq!(p.detected_bpm.to_string(), "87.25 BPM");
        assert_eq!(p.confidence.to_string(), "50 %");
        assert_eq!(p.fermata_active.to_string(), "FERMATA");
    }
}
