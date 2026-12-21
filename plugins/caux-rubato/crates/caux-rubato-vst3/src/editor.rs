//! Janela do CauxRubato (egui, 680 × 500, tema escuro de estúdio).
//!
//! A janela só lê atômicos do [`Compartilhado`], muda parâmetros pelo `ParamSetter` (automação e presets
//! continuam funcionando) e escreve o nome da porta MIDI escolhida (persistido com o projeto).

use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::{Duration, Instant};

use caux_rubato_dsp::midi::{codificar_bpm_cc_7bit, codificar_bpm_fl_cc};
use nih_plug::prelude::{Editor, Param, ParamSetter};
use nih_plug_egui::egui::{
    self, Align, Align2, Color32, CornerRadius, FontId, Layout, Pos2, Rect, RichText, Sense, Shape, Stroke, Vec2,
};
use nih_plug_egui::{create_egui_editor, widgets, EguiState};

use crate::compartilhado::Compartilhado;
use crate::offline::{self, EstadoCompartilhado, EstadoOffline};
use crate::saida_midi::listar_portas;
use crate::{CauxRubatoParams, Protocolo};

/// Tamanho da janela (pixels lógicos).
pub const LARGURA: u32 = 680;
/// Altura da janela (pixels lógicos).
pub const ALTURA: u32 = 500;

/// Pontos da curva desenhados no gráfico.
const PONTOS_GRAFICO: usize = 120;

const FUNDO: Color32 = Color32::from_rgb(0x16, 0x18, 0x1d);
const PAINEL: Color32 = Color32::from_rgb(0x1f, 0x23, 0x2a);
const BORDA: Color32 = Color32::from_rgb(0x30, 0x36, 0x40);
const TEXTO_FRACO: Color32 = Color32::from_rgb(0x8a, 0x93, 0xa0);
const DESTAQUE: Color32 = Color32::from_rgb(0x4f, 0xc3, 0xf7);
const VERDE: Color32 = Color32::from_rgb(0x4c, 0xd9, 0x64);
const AMARELO: Color32 = Color32::from_rgb(0xff, 0xd6, 0x0a);
const VERMELHO: Color32 = Color32::from_rgb(0xff, 0x45, 0x3a);
const LARANJA: Color32 = Color32::from_rgb(0xff, 0x9f, 0x0a);

/// Estado só da janela (vive enquanto o editor existir).
pub struct EstadoJanela {
    portas: Vec<String>,
    pico: f32,
    ultimo_tx: u64,
    tx_ate: Instant,
}

impl EstadoJanela {
    fn new() -> Self {
        EstadoJanela {
            portas: Vec::new(),
            pico: 0.0,
            ultimo_tx: 0,
            tx_ate: Instant::now(),
        }
    }
}

/// Nome curto de cada protocolo (o mesmo do parâmetro).
pub fn nome_protocolo(p: Protocolo) -> &'static str {
    match p {
        Protocolo::FLScript14Bit => "FL Script 14-bit (CC16+48)",
        Protocolo::FLScriptSysEx => "FL Script SysEx (0.001 BPM)",
        Protocolo::LinkToController7Bit => "Link to Controller 7-bit (CC16)",
    }
}

/// Cria o editor.
pub fn criar(
    params: Arc<CauxRubatoParams>,
    comp: Arc<Compartilhado>,
    offline: EstadoCompartilhado,
    egui_state: Arc<EguiState>,
) -> Option<Box<dyn Editor>> {
    create_egui_editor(
        egui_state,
        EstadoJanela::new(),
        |ctx, estado| {
            aplicar_tema(ctx);
            estado.portas = listar_portas();
        },
        move |ctx, setter, estado| {
            desenhar(ctx, setter, estado, &params, &comp, &offline);
            ctx.request_repaint_after(Duration::from_millis(33));
        },
    )
}

fn aplicar_tema(ctx: &egui::Context) {
    let mut v = egui::Visuals::dark();
    v.panel_fill = FUNDO;
    v.window_fill = PAINEL;
    v.extreme_bg_color = Color32::from_rgb(0x10, 0x12, 0x16);
    v.selection.bg_fill = Color32::from_rgb(0x1f, 0x6f, 0x9a);
    v.widgets.inactive.bg_fill = Color32::from_rgb(0x2a, 0x30, 0x3a);
    v.widgets.inactive.weak_bg_fill = Color32::from_rgb(0x2a, 0x30, 0x3a);
    v.widgets.hovered.bg_fill = Color32::from_rgb(0x34, 0x3c, 0x48);
    v.widgets.hovered.weak_bg_fill = Color32::from_rgb(0x34, 0x3c, 0x48);
    ctx.set_visuals(v);
    ctx.style_mut(|s| {
        s.spacing.item_spacing = Vec2::new(6.0, 4.0);
        s.spacing.button_padding = Vec2::new(8.0, 3.0);
    });
}

fn quadro() -> egui::Frame {
    egui::Frame::default()
        .fill(PAINEL)
        .stroke(Stroke::new(1.0_f32, BORDA))
        .corner_radius(CornerRadius::same(6))
        .inner_margin(egui::Margin::same(8))
}

fn titulo_secao(ui: &mut egui::Ui, texto: &str) {
    ui.label(RichText::new(texto).size(12.0).strong().color(DESTAQUE));
}

fn desenhar(
    ctx: &egui::Context,
    setter: &ParamSetter,
    estado: &mut EstadoJanela,
    params: &CauxRubatoParams,
    comp: &Compartilhado,
    offline: &EstadoCompartilhado,
) {
    // Pico com queda suave (~20 dB/s) e LED de transmissão.
    let dt = ctx.input(|i| i.stable_dt).clamp(0.0, 0.2);
    let pico_novo = comp.tomar_pico();
    estado.pico = pico_novo.max(estado.pico * (0.1f32).powf(dt));
    let tx = comp.tx_contador.load(Ordering::Relaxed);
    if tx != estado.ultimo_tx {
        estado.ultimo_tx = tx;
        estado.tx_ate = Instant::now() + Duration::from_millis(140);
    }
    let tx_ativo = Instant::now() < estado.tx_ate;

    egui::TopBottomPanel::top("cabecalho")
        .exact_height(42.0)
        .frame(egui::Frame::default().fill(Color32::from_rgb(0x11, 0x13, 0x17)).inner_margin(egui::Margin::symmetric(12, 6)))
        .show(ctx, |ui| cabecalho(ui, estado, comp, tx_ativo));

    egui::TopBottomPanel::bottom("rodape")
        .exact_height(62.0)
        .frame(egui::Frame::default().fill(FUNDO).inner_margin(egui::Margin::symmetric(10, 6)))
        .show(ctx, |ui| rodape(ui, params, offline));

    egui::CentralPanel::default()
        .frame(egui::Frame::default().fill(FUNDO).inner_margin(egui::Margin::symmetric(10, 8)))
        .show(ctx, |ui| {
            let largura = ui.available_width();
            let esquerda = (largura * 0.47).floor();
            ui.horizontal_top(|ui| {
                ui.allocate_ui_with_layout(
                    Vec2::new(esquerda, ui.available_height()),
                    Layout::top_down(Align::Min),
                    |ui| visor(ui, params, comp),
                );
                ui.allocate_ui_with_layout(
                    Vec2::new(ui.available_width(), ui.available_height()),
                    Layout::top_down(Align::Min),
                    |ui| {
                        egui::ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
                            conexao(ui, estado, params, comp);
                            ui.add_space(6.0);
                            controles(ui, setter, params);
                        });
                    },
                );
            });
        });
}

fn cabecalho(ui: &mut egui::Ui, estado: &EstadoJanela, comp: &Compartilhado, tx_ativo: bool) {
    ui.horizontal_centered(|ui| {
        ui.label(RichText::new("CauxRubato").size(22.0).strong().color(Color32::WHITE));
        ui.label(RichText::new(format!("v{}", env!("CARGO_PKG_VERSION"))).size(12.0).color(TEXTO_FRACO));
        ui.with_layout(Layout::right_to_left(Align::Center), |ui| {
            // Medidor de entrada.
            medidor_pico(ui, estado.pico);
            ui.label(RichText::new("IN").size(11.0).color(TEXTO_FRACO));
            ui.add_space(10.0);
            // LED MIDI TX.
            let (r, p) = ui.allocate_painter(Vec2::new(12.0, 12.0), Sense::hover());
            let cor = if tx_ativo { VERDE } else { Color32::from_rgb(0x2a, 0x3a, 0x2e) };
            p.circle_filled(r.rect.center(), 5.0, cor);
            if tx_ativo {
                p.circle_stroke(r.rect.center(), 6.5, Stroke::new(1.0_f32, VERDE.gamma_multiply(0.5)));
            }
            ui.label(RichText::new("MIDI TX").size(11.0).color(if tx_ativo { VERDE } else { TEXTO_FRACO }));
            ui.add_space(10.0);
            if comp.em_fermata() {
                let texto = RichText::new(" FERMATA ").size(11.0).strong().color(Color32::BLACK).background_color(LARANJA);
                ui.label(texto);
            }
        });
    });
}

fn medidor_pico(ui: &mut egui::Ui, pico: f32) {
    let (r, p) = ui.allocate_painter(Vec2::new(150.0, 12.0), Sense::hover());
    let rect = r.rect;
    p.rect_filled(rect, CornerRadius::same(2), Color32::from_rgb(0x0c, 0x0e, 0x11));
    let db = if pico > 1e-6 { 20.0 * pico.log10() } else { -120.0 };
    let norm = ((db + 60.0) / 60.0).clamp(0.0, 1.0);
    // Zonas: verde até −12 dB, amarelo até −3 dB, vermelho acima.
    let zonas = [(0.0, 48.0 / 60.0, VERDE), (48.0 / 60.0, 57.0 / 60.0, AMARELO), (57.0 / 60.0, 1.0, VERMELHO)];
    for (a, b, cor) in zonas {
        if norm <= a {
            break;
        }
        let x0 = rect.left() + rect.width() * a;
        let x1 = rect.left() + rect.width() * norm.min(b);
        p.rect_filled(
            Rect::from_min_max(Pos2::new(x0, rect.top() + 1.0), Pos2::new(x1, rect.bottom() - 1.0)),
            CornerRadius::ZERO,
            cor,
        );
    }
    let texto = if db > -100.0 { format!("{db:.0} dB") } else { String::from("sem sinal") };
    r.on_hover_text(format!("Entrada de áudio: {texto}"));
}

fn visor(ui: &mut egui::Ui, params: &CauxRubatoParams, comp: &Compartilhado) {
    quadro().show(ui, |ui| {
        ui.set_width(ui.available_width());
        let bpm = comp.bpm();
        let tem = bpm.is_finite() && bpm > 0.0;
        ui.horizontal(|ui| {
            let texto = if tem { format!("{bpm:.1}") } else { String::from("--.-") };
            ui.label(RichText::new(texto).size(46.0).strong().color(Color32::WHITE));
            ui.label(RichText::new("BPM").size(16.0).color(TEXTO_FRACO));
        });
        let conf = comp.confianca().clamp(0.0, 1.0);
        ui.add(
            egui::ProgressBar::new(conf)
                .desired_height(10.0)
                .fill(if conf > 0.6 { VERDE } else if conf > 0.3 { AMARELO } else { LARANJA })
                .text(RichText::new(format!("confiança {:.0} %", conf * 100.0)).size(10.0)),
        );
        let protocolo = params.protocol.value();
        let linha = if !tem {
            String::from("aguardando áudio…")
        } else {
            match protocolo {
                Protocolo::LinkToController7Bit => format!("CC16 = {}", codificar_bpm_cc_7bit(bpm)),
                Protocolo::FLScriptSysEx => {
                    let (msb, lsb) = codificar_bpm_fl_cc(bpm);
                    format!("SysEx {:.3} BPM · CC16 {msb} / CC48 {lsb}", bpm)
                }
                Protocolo::FLScript14Bit => {
                    let (msb, lsb) = codificar_bpm_fl_cc(bpm);
                    format!("CC16 = {msb} · CC48 = {lsb}")
                }
            }
        };
        ui.label(RichText::new(linha).monospace().size(12.0).color(DESTAQUE));
    });
    ui.add_space(6.0);
    quadro().show(ui, |ui| {
        ui.set_width(ui.available_width());
        titulo_secao(ui, "Curva de andamento");
        let altura = (ui.available_height() - 4.0).max(120.0);
        grafico(ui, &comp.historico(PONTOS_GRAFICO), altura);
    });
}

fn grafico(ui: &mut egui::Ui, pontos: &[(f32, bool)], altura: f32) {
    let (r, p) = ui.allocate_painter(Vec2::new(ui.available_width(), altura), Sense::hover());
    let rect = r.rect;
    p.rect_filled(rect, CornerRadius::same(4), Color32::from_rgb(0x12, 0x15, 0x1a));
    let validos: Vec<f32> = pontos.iter().map(|v| v.0).filter(|b| b.is_finite() && *b > 0.0).collect();
    if validos.len() < 2 {
        p.text(
            rect.center(),
            Align2::CENTER_CENTER,
            "toque o sample: a curva aparece aqui",
            FontId::proportional(12.0),
            TEXTO_FRACO,
        );
        return;
    }
    let mut lo = validos.iter().copied().fold(f32::INFINITY, f32::min);
    let mut hi = validos.iter().copied().fold(f32::NEG_INFINITY, f32::max);
    let meio = 0.5 * (lo + hi);
    let faixa = (hi - lo).max(20.0) * 1.15;
    lo = meio - faixa / 2.0;
    hi = meio + faixa / 2.0;
    let interno = rect.shrink2(Vec2::new(30.0, 8.0)).translate(Vec2::new(14.0, 0.0));
    let y = |bpm: f32| interno.bottom() - (bpm - lo) / (hi - lo) * interno.height();
    let passo_x = interno.width() / (PONTOS_GRAFICO - 1) as f32;
    let inicio = PONTOS_GRAFICO - pontos.len().min(PONTOS_GRAFICO);
    let x = |i: usize| interno.left() + (inicio + i) as f32 * passo_x;

    // Grade com rótulos.
    for k in 0..=3 {
        let bpm = lo + (hi - lo) * k as f32 / 3.0;
        let yy = y(bpm);
        p.line_segment(
            [Pos2::new(interno.left(), yy), Pos2::new(interno.right(), yy)],
            Stroke::new(1.0_f32, Color32::from_rgb(0x26, 0x2c, 0x35)),
        );
        p.text(
            Pos2::new(rect.left() + 4.0, yy),
            Align2::LEFT_CENTER,
            format!("{bpm:.0}"),
            FontId::monospace(9.0),
            TEXTO_FRACO,
        );
    }
    // Fermatas: faixas laranja.
    for (i, (_, f)) in pontos.iter().enumerate() {
        if *f {
            let r = Rect::from_min_max(
                Pos2::new(x(i) - passo_x / 2.0, interno.top()),
                Pos2::new(x(i) + passo_x / 2.0, interno.bottom()),
            );
            p.rect_filled(r, CornerRadius::ZERO, LARANJA.gamma_multiply(0.25));
        }
    }
    // Curva suavizada (média móvel de 3 pontos só para o desenho).
    let mut linha = Vec::with_capacity(pontos.len());
    for i in 0..pontos.len() {
        let a = pontos[i.saturating_sub(1)].0;
        let b = pontos[i].0;
        let c = pontos[(i + 1).min(pontos.len() - 1)].0;
        let v = (a + 2.0 * b + c) / 4.0;
        if v.is_finite() && v > 0.0 {
            linha.push(Pos2::new(x(i), y(v)));
        }
    }
    let ultimo = linha.last().copied();
    p.add(Shape::line(linha, Stroke::new(2.0_f32, DESTAQUE)));
    if let Some(ult) = ultimo {
        p.circle_filled(ult, 3.5, Color32::WHITE);
    }
}

fn conexao(
    ui: &mut egui::Ui,
    estado: &mut EstadoJanela,
    params: &CauxRubatoParams,
    comp: &Compartilhado,
) {
    quadro().show(ui, |ui| {
        ui.set_width(ui.available_width());
        titulo_secao(ui, "Conexão com FL Studio (Saída MIDI Direta)");
        let atual = params.porta_midi.read().map(|s| s.clone()).unwrap_or_default();
        let mut escolhida: Option<String> = None;
        ui.horizontal(|ui| {
            let rotulo = if atual.is_empty() {
                String::from("(Desligada)")
            } else if estado.portas.iter().any(|p| *p == atual) {
                atual.clone()
            } else {
                format!("{atual} (não encontrada)")
            };
            egui::ComboBox::from_id_salt("porta_midi")
                .width(200.0)
                .selected_text(rotulo)
                .show_ui(ui, |ui| {
                    if ui.selectable_label(atual.is_empty(), "(Desligada)").clicked() {
                        escolhida = Some(String::new());
                    }
                    for nome in &estado.portas {
                        if ui.selectable_label(*nome == atual, nome).clicked() {
                            escolhida = Some(nome.clone());
                        }
                    }
                });
            if ui.button("Atualizar portas").clicked() {
                estado.portas = listar_portas();
            }
        });
        if let Some(nova) = escolhida {
            if let Ok(mut g) = params.porta_midi.write() {
                *g = nova;
            }
        }
        let estado_porta = comp.texto_estado_porta();
        let cor = if estado_porta.starts_with("Conectada") { VERDE } else { TEXTO_FRACO };
        ui.label(RichText::new(estado_porta).size(11.0).color(cor));

        ui.horizontal(|ui| {
            let botao = egui::Button::new(RichText::new("Testar MIDI (100 <-> 130 BPM)").strong())
                .fill(Color32::from_rgb(0x1f, 0x5f, 0x86));
            if ui.add(botao).on_hover_text(
                "Envia 100, 130, 100, 130 BPM em ~1 s pela porta escolhida e pelo VST3 MIDI Out. \
                 Use também para o \"Link to controller\" do FL Studio reconhecer o CC 16.",
            ).clicked()
            {
                comp.teste_pedido.store(true, Ordering::Relaxed);
            }
        });
        if params.protocol.value() == Protocolo::LinkToController7Bit {
            ui.label(
                RichText::new("Link to controller (Tempo 10..522 BPM): (Input*280+10)/512\n= Input*0.546875+0.01953125")
                    .monospace()
                    .size(10.5)
                    .color(AMARELO),
            );
        } else {
            ui.label(
                RichText::new("loopMIDI Port → F10 MIDI Settings → Input com\n\"CauxRubato Tempo Follower\"")
                    .size(10.5)
                    .color(TEXTO_FRACO),
            );
        }
    });
}

fn mudar<P: Param>(setter: &ParamSetter, param: &P, valor: P::Plain) {
    setter.begin_set_parameter(param);
    setter.set_parameter(param, valor);
    setter.end_set_parameter(param);
}

fn controles(ui: &mut egui::Ui, setter: &ParamSetter, params: &CauxRubatoParams) {
    quadro().show(ui, |ui| {
        ui.set_width(ui.available_width());
        titulo_secao(ui, "Análise (DSP)");
        let largura = 170.0;
        egui::Grid::new("parametros")
            .num_columns(2)
            .spacing([8.0, 4.0])
            .show(ui, |ui| {
                ui.label("BPM Min");
                ui.add(widgets::ParamSlider::for_param(&params.bpm_min, setter).with_width(largura));
                ui.end_row();
                ui.label("BPM Max");
                ui.add(widgets::ParamSlider::for_param(&params.bpm_max, setter).with_width(largura));
                ui.end_row();
                ui.label("Rubato Sensitivity");
                ui.add(widgets::ParamSlider::for_param(&params.rubato_sensitivity, setter).with_width(largura));
                ui.end_row();
                ui.label("Octave Lock");
                ui.add(widgets::ParamSlider::for_param(&params.octave_lock, setter).with_width(largura));
                ui.end_row();
                ui.label("Fermata (s)");
                ui.add(widgets::ParamSlider::for_param(&params.fermata_sec, setter).with_width(largura));
                ui.end_row();
                ui.label("Canal MIDI");
                ui.add(widgets::ParamSlider::for_param(&params.midi_channel, setter).with_width(largura));
                ui.end_row();
                ui.label("Protocolo");
                let atual = params.protocol.value();
                egui::ComboBox::from_id_salt("protocolo")
                    .width(largura)
                    .selected_text(nome_protocolo(atual))
                    .show_ui(ui, |ui| {
                        for p in [Protocolo::FLScript14Bit, Protocolo::FLScriptSysEx, Protocolo::LinkToController7Bit] {
                            if ui.selectable_label(p == atual, nome_protocolo(p)).clicked() && p != atual {
                                mudar(setter, &params.protocol, p);
                            }
                        }
                    });
                ui.end_row();
                ui.label("Bypass");
                let mut bypass = params.bypass.value();
                if ui.checkbox(&mut bypass, "análise e envio desligados").changed() {
                    mudar(setter, &params.bypass, bypass);
                }
                ui.end_row();
            });
    });
}

fn rodape(ui: &mut egui::Ui, params: &CauxRubatoParams, estado: &EstadoCompartilhado) {
    let atual = offline::ler(estado);
    ui.horizontal(|ui| {
        let botao = egui::Button::new(RichText::new("Analisar WAV -> Exportar Tempo Map (.mid)").strong())
            .fill(Color32::from_rgb(0x2d, 0x6a, 0x3e));
        if ui
            .add_enabled(!atual.ocupado(), botao)
            .on_hover_text("Escolha um .wav, o CauxRubato analisa com os parâmetros atuais e salva um .mid para arrastar na Playlist.")
            .clicked()
        {
            offline::iniciar(estado.clone(), params.config());
        }
        if atual.ocupado() {
            ui.spinner();
        }
    });
    let (texto, cor) = match atual {
        EstadoOffline::Ocioso => (
            String::from("Offline, sem loopMIDI: gera um tempo map .mid (uma semínima por batida) para a Playlist."),
            TEXTO_FRACO,
        ),
        EstadoOffline::Escolhendo => (String::from("Escolha o arquivo .wav…"), TEXTO_FRACO),
        EstadoOffline::Analisando(n) => (format!("Analisando {n}…"), AMARELO),
        EstadoOffline::Salvando(r) => (format!("{r} — escolha onde salvar o .mid"), AMARELO),
        EstadoOffline::Pronto(r) => (r, VERDE),
        EstadoOffline::Erro(e) => (e, VERMELHO),
    };
    ui.add(egui::Label::new(RichText::new(texto).size(11.0).color(cor)).truncate());
}
