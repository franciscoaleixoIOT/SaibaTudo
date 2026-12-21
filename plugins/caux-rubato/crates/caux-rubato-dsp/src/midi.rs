//! Codificação do andamento para o FL Studio e exportação de Standard MIDI File (tempo map).
//!
//! * **CC 14 bits** (CC 16 = MSB, CC 48 = LSB): `20..=300 BPM` em `0..=16383` (resolução ≈ 0,0171 BPM).
//!   É o protocolo lido pelo script `device_CauxRubato.py` no FL Studio.
//! * **CC 7 bits** (só CC 16): para o "Link to controller" do FL Studio, sem script (resolução ≈ 2,2 BPM).
//! * **SysEx**: `F0 7D 43 52 b2 b1 b0 F7`, com `bpm × 1000` em três bytes de 7 bits (precisão exata de 0,001 BPM).
//! * **SMF formato 0**: `MThd` + uma trilha `MTrk` com meta-eventos de andamento `FF 51 03 tt tt tt`.

use crate::rubato::PontoTempo;

/// Menor BPM representável nos protocolos de CC.
pub const BPM_MIN_FL: f32 = 20.0;
/// Maior BPM representável nos protocolos de CC.
pub const BPM_MAX_FL: f32 = 300.0;
/// CC do byte mais significativo (e do modo 7 bits).
pub const CC_BPM_MSB: u8 = 16;
/// CC do byte menos significativo (MSB + 32, como no padrão MIDI).
pub const CC_BPM_LSB: u8 = 48;
/// Maior valor de 14 bits.
pub const MAX_14BIT: u16 = 16383;
/// Cabeçalho do SysEx: início, ID não comercial (0x7D), 'C', 'R'.
pub const SYSEX_CABECALHO: [u8; 4] = [0xF0, 0x7D, 0x43, 0x52];
/// Fim de SysEx.
pub const SYSEX_FIM: u8 = 0xF7;

fn bpm_limitado(bpm: f32) -> f32 {
    if bpm.is_finite() {
        bpm.clamp(BPM_MIN_FL, BPM_MAX_FL)
    } else {
        BPM_MIN_FL
    }
}

/// BPM → valor de 14 bits (`0..=16383`).
pub fn codificar_bpm_14bit(bpm: f32) -> u16 {
    let x = (bpm_limitado(bpm) as f64 - BPM_MIN_FL as f64) / (BPM_MAX_FL as f64 - BPM_MIN_FL as f64);
    (x * MAX_14BIT as f64).round().clamp(0.0, MAX_14BIT as f64) as u16
}

/// Valor de 14 bits → BPM.
pub fn decodificar_bpm_14bit(valor: u16) -> f32 {
    let v = valor.min(MAX_14BIT) as f64;
    (BPM_MIN_FL as f64 + v * (BPM_MAX_FL as f64 - BPM_MIN_FL as f64) / MAX_14BIT as f64) as f32
}

/// BPM → (MSB, LSB) para CC 16 e CC 48.
pub fn codificar_bpm_fl_cc(bpm: f32) -> (u8, u8) {
    let v = codificar_bpm_14bit(bpm);
    (((v >> 7) & 0x7F) as u8, (v & 0x7F) as u8)
}

/// (MSB, LSB) de CC 16 e CC 48 → BPM.
pub fn decodificar_bpm_fl_cc(msb: u8, lsb: u8) -> f32 {
    decodificar_bpm_14bit((((msb & 0x7F) as u16) << 7) | (lsb & 0x7F) as u16)
}

/// BPM → valor de 7 bits (CC 16 no modo "Link to controller").
pub fn codificar_bpm_cc_7bit(bpm: f32) -> u8 {
    let x = (bpm_limitado(bpm) - BPM_MIN_FL) / (BPM_MAX_FL - BPM_MIN_FL);
    (x * 127.0).round().clamp(0.0, 127.0) as u8
}

/// Valor de 7 bits → BPM.
pub fn decodificar_bpm_cc_7bit(valor: u8) -> f32 {
    BPM_MIN_FL + (valor.min(127) as f32) * (BPM_MAX_FL - BPM_MIN_FL) / 127.0
}

/// BPM → SysEx `F0 7D 43 52 b2 b1 b0 F7` com `round(bpm × 1000)` em 21 bits.
pub fn codificar_bpm_sysex(bpm: f32) -> [u8; 8] {
    let b = if bpm.is_finite() { bpm.max(0.0) as f64 } else { 0.0 };
    let n = (b * 1000.0).round().clamp(0.0, ((1u32 << 21) - 1) as f64) as u32;
    [
        SYSEX_CABECALHO[0],
        SYSEX_CABECALHO[1],
        SYSEX_CABECALHO[2],
        SYSEX_CABECALHO[3],
        ((n >> 14) & 0x7F) as u8,
        ((n >> 7) & 0x7F) as u8,
        (n & 0x7F) as u8,
        SYSEX_FIM,
    ]
}

/// SysEx do CauxRubato → BPM (`None` se a mensagem não for nossa).
pub fn decodificar_bpm_sysex(msg: &[u8]) -> Option<f32> {
    if msg.len() != 8 || msg[..4] != SYSEX_CABECALHO || msg[7] != SYSEX_FIM {
        return None;
    }
    if msg[4..7].iter().any(|b| *b > 0x7F) {
        return None;
    }
    let n = ((msg[4] as u32) << 14) | ((msg[5] as u32) << 7) | msg[6] as u32;
    Some((n as f64 / 1000.0) as f32)
}

/// Microssegundos por semínima de um BPM (limitado a 24 bits).
pub fn microssegundos_por_seminima(bpm: f32) -> u32 {
    let b = if bpm.is_finite() && bpm > 0.0 { bpm as f64 } else { 120.0 };
    (60_000_000.0 / b).round().clamp(1.0, 0xFF_FFFF as f64) as u32
}

fn escrever_vlq(destino: &mut Vec<u8>, mut valor: u32) {
    let mut pilha = [0u8; 5];
    let mut n = 0;
    loop {
        pilha[n] = (valor & 0x7F) as u8;
        n += 1;
        valor >>= 7;
        if valor == 0 {
            break;
        }
    }
    for i in (0..n).rev() {
        let mut b = pilha[i];
        if i != 0 {
            b |= 0x80;
        }
        destino.push(b);
    }
}

/// Gera um Standard MIDI File (formato 0) com o mapa de andamento da curva.
///
/// O andamento de cada ponto vale do seu instante até o próximo ponto; o primeiro também cobre o trecho
/// de 0 s até ele. Pontos fora de ordem ou inválidos são ignorados. `ppqn` vai para `1..=32767`.
pub fn gerar_tempo_map_mid(pontos: &[PontoTempo], ppqn: u16) -> Vec<u8> {
    let ppqn = ppqn.clamp(1, 0x7FFF);

    // (tick absoluto, µs por semínima)
    let mut eventos: Vec<(u64, u32)> = Vec::new();
    let validos: Vec<(f64, f64)> = pontos
        .iter()
        .filter(|p| p.tempo_s.is_finite() && p.bpm.is_finite() && p.bpm > 0.0)
        .map(|p| (p.tempo_s.max(0.0) as f64, p.bpm as f64))
        .collect();
    if validos.is_empty() {
        eventos.push((0, microssegundos_por_seminima(120.0)));
    } else {
        let mut t_ant = 0.0f64;
        let mut bpm_ant = validos[0].1;
        let mut ticks = 0.0f64;
        eventos.push((0, microssegundos_por_seminima(bpm_ant as f32)));
        for &(t, bpm) in &validos {
            if t < t_ant {
                continue;
            }
            ticks += (t - t_ant) * bpm_ant / 60.0 * ppqn as f64;
            t_ant = t;
            bpm_ant = bpm;
            let us = microssegundos_por_seminima(bpm as f32);
            let tick = ticks.round() as u64;
            match eventos.last_mut() {
                Some(ultimo) if ultimo.0 == tick => ultimo.1 = us,
                Some(ultimo) if ultimo.1 == us => {}
                _ => eventos.push((tick, us)),
            }
        }
    }

    let mut trilha: Vec<u8> = Vec::new();
    // Nome da trilha.
    let nome = b"CauxRubato Tempo Map";
    trilha.extend_from_slice(&[0x00, 0xFF, 0x03, nome.len() as u8]);
    trilha.extend_from_slice(nome);
    // Fórmula de compasso 4/4 (24 clocks por clique, 8 fusas por semínima).
    trilha.extend_from_slice(&[0x00, 0xFF, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08]);
    let mut tick_ant = 0u64;
    for (tick, us) in &eventos {
        let delta = (tick - tick_ant).min(0x0FFF_FFFF) as u32;
        escrever_vlq(&mut trilha, delta);
        trilha.extend_from_slice(&[0xFF, 0x51, 0x03, (us >> 16) as u8, (us >> 8) as u8, *us as u8]);
        tick_ant = *tick;
    }
    // Fim da trilha.
    trilha.extend_from_slice(&[0x00, 0xFF, 0x2F, 0x00]);

    let mut smf = Vec::with_capacity(22 + trilha.len());
    smf.extend_from_slice(b"MThd");
    smf.extend_from_slice(&6u32.to_be_bytes());
    smf.extend_from_slice(&0u16.to_be_bytes()); // formato 0
    smf.extend_from_slice(&1u16.to_be_bytes()); // uma trilha
    smf.extend_from_slice(&ppqn.to_be_bytes());
    smf.extend_from_slice(b"MTrk");
    smf.extend_from_slice(&(trilha.len() as u32).to_be_bytes());
    smf.extend_from_slice(&trilha);
    smf
}

/// Converte batidas em pontos de andamento (um por batida, BPM = 60 / intervalo até a próxima).
///
/// Um tempo map feito assim encaixa a grade do FL Studio exatamente nas batidas do áudio — inclusive
/// esticando a semínima de uma fermata.
pub fn pontos_por_batida(batidas_s: &[f32]) -> Vec<PontoTempo> {
    let mut pontos = Vec::with_capacity(batidas_s.len());
    for par in batidas_s.windows(2) {
        let ibi = par[1] - par[0];
        if ibi > 1e-3 && ibi.is_finite() {
            pontos.push(PontoTempo {
                tempo_s: par[0],
                bpm: 60.0 / ibi,
                confianca: 1.0,
                em_fermata: false,
            });
        }
    }
    if let (Some(ultima), Some(ultimo)) = (batidas_s.last(), pontos.last().copied()) {
        pontos.push(PontoTempo {
            tempo_s: *ultima,
            ..ultimo
        });
    }
    pontos
}
