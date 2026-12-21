//! Leitor de WAV mínimo (sem dependências), usado pelo CLI e pela janela do plugin.
//!
//! Lê PCM 8/16/24/32 bits, float 32/64 bits e `WAVE_FORMAT_EXTENSIBLE`, e mistura os canais para mono.

use crate::midi::{gerar_tempo_map_mid, pontos_por_batida};
use crate::rubato::ResultadoAnalise;

/// Áudio lido de um `.wav`, já em mono.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Wav {
    /// Taxa de amostragem (Hz).
    pub taxa: u32,
    /// Número de canais do arquivo original.
    pub canais: u16,
    /// Amostras mono (média dos canais).
    pub mono: Vec<f32>,
}

impl Wav {
    /// Duração em segundos.
    pub fn duracao_s(&self) -> f32 {
        if self.taxa == 0 {
            0.0
        } else {
            self.mono.len() as f32 / self.taxa as f32
        }
    }
}

fn le_u16(b: &[u8], i: usize) -> u16 {
    u16::from_le_bytes([b[i], b[i + 1]])
}

fn le_u32(b: &[u8], i: usize) -> u32 {
    u32::from_le_bytes([b[i], b[i + 1], b[i + 2], b[i + 3]])
}

/// Lê um arquivo RIFF/WAVE inteiro (bytes) e devolve o áudio em mono.
pub fn ler_wav(bytes: &[u8]) -> Result<Wav, String> {
    if bytes.len() < 12 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
        return Err("não é um arquivo RIFF/WAVE".into());
    }
    let mut pos = 12usize;
    let mut fmt: Option<(u16, u16, u32, u16)> = None; // (formato, canais, taxa, bits)
    let mut dados: Option<&[u8]> = None;
    while pos + 8 <= bytes.len() {
        let id = &bytes[pos..pos + 4];
        let tam = le_u32(bytes, pos + 4) as usize;
        let inicio = pos + 8;
        let fim = inicio.saturating_add(tam).min(bytes.len());
        let corpo = &bytes[inicio..fim];
        if id == b"fmt " {
            if corpo.len() < 16 {
                return Err("bloco fmt curto demais".into());
            }
            let mut formato = le_u16(corpo, 0);
            let canais = le_u16(corpo, 2);
            let taxa = le_u32(corpo, 4);
            let bits = le_u16(corpo, 14);
            if formato == 0xFFFE {
                if corpo.len() < 26 {
                    return Err("WAVE_FORMAT_EXTENSIBLE sem subformato".into());
                }
                formato = le_u16(corpo, 24);
            }
            fmt = Some((formato, canais, taxa, bits));
        } else if id == b"data" {
            dados = Some(corpo);
        }
        // Blocos têm tamanho par (byte de preenchimento).
        pos = inicio.saturating_add(tam).saturating_add(tam & 1);
    }
    let (formato, canais, taxa, bits) = fmt.ok_or("bloco fmt ausente")?;
    let dados = dados.ok_or("bloco data ausente")?;
    if canais == 0 || taxa == 0 {
        return Err("número de canais ou taxa inválidos".into());
    }
    let bytes_amostra = (bits as usize).div_ceil(8);
    let quadro = bytes_amostra * canais as usize;
    if quadro == 0 {
        return Err("tamanho de amostra inválido".into());
    }
    match (formato, bits) {
        (1, 8) | (1, 16) | (1, 24) | (1, 32) | (3, 32) | (3, 64) => {}
        _ => return Err(format!("formato WAV não suportado (formato {formato}, {bits} bits)")),
    }
    let ler = |b: &[u8]| -> f32 {
        match (formato, bits) {
            (1, 8) => (b[0] as f32 - 128.0) / 128.0,
            (1, 16) => i16::from_le_bytes([b[0], b[1]]) as f32 / 32768.0,
            (1, 24) => (i32::from_le_bytes([0, b[0], b[1], b[2]]) >> 8) as f32 / 8_388_608.0,
            (1, 32) => i32::from_le_bytes([b[0], b[1], b[2], b[3]]) as f32 / 2_147_483_648.0,
            (3, 32) => f32::from_le_bytes([b[0], b[1], b[2], b[3]]),
            _ => f64::from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]) as f32,
        }
    };
    let n = dados.len() / quadro;
    let mut mono = Vec::with_capacity(n);
    for q in 0..n {
        let mut soma = 0.0f32;
        for c in 0..canais as usize {
            let i = q * quadro + c * bytes_amostra;
            soma += ler(&dados[i..i + bytes_amostra]);
        }
        mono.push(soma / canais as f32);
    }
    Ok(Wav { taxa, canais, mono })
}

/// Tempo map `.mid` de uma análise: uma semínima por batida detectada (a grade do FL Studio encaixa no
/// áudio) ou, com `por_curva` (ou menos de duas batidas), a curva suavizada a cada 0,25 s.
pub fn tempo_map_da_analise(r: &ResultadoAnalise, ppqn: u16, por_curva: bool) -> Vec<u8> {
    if por_curva || r.batidas_s.len() < 2 {
        gerar_tempo_map_mid(&r.pontos, ppqn)
    } else {
        gerar_tempo_map_mid(&pontos_por_batida(&r.batidas_s), ppqn)
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    fn wav_pcm16(taxa: u32, canais: u16, amostras: &[i16]) -> Vec<u8> {
        let dados: Vec<u8> = amostras.iter().flat_map(|a| a.to_le_bytes()).collect();
        let mut b = Vec::new();
        b.extend_from_slice(b"RIFF");
        b.extend_from_slice(&(36 + dados.len() as u32).to_le_bytes());
        b.extend_from_slice(b"WAVE");
        b.extend_from_slice(b"fmt ");
        b.extend_from_slice(&16u32.to_le_bytes());
        b.extend_from_slice(&1u16.to_le_bytes());
        b.extend_from_slice(&canais.to_le_bytes());
        b.extend_from_slice(&taxa.to_le_bytes());
        b.extend_from_slice(&(taxa * 2 * canais as u32).to_le_bytes());
        b.extend_from_slice(&(2 * canais).to_le_bytes());
        b.extend_from_slice(&16u16.to_le_bytes());
        b.extend_from_slice(b"data");
        b.extend_from_slice(&(dados.len() as u32).to_le_bytes());
        b.extend_from_slice(&dados);
        b
    }

    #[test]
    fn le_pcm16_estereo_e_mistura_para_mono() {
        let w = ler_wav(&wav_pcm16(8000, 2, &[16384, 0, -16384, -16384, 32767, 32767])).unwrap();
        assert_eq!(w.taxa, 8000);
        assert_eq!(w.canais, 2);
        assert_eq!(w.mono.len(), 3);
        assert!((w.mono[0] - 0.25).abs() < 1e-4);
        assert!((w.mono[1] + 0.5).abs() < 1e-4);
        assert!((w.duracao_s() - 3.0 / 8000.0).abs() < 1e-7);
    }

    #[test]
    fn rejeita_lixo_e_formato_desconhecido() {
        assert!(ler_wav(b"").is_err());
        assert!(ler_wav(b"RIFF\0\0\0\0WAVEjunk").is_err());
        let mut b = wav_pcm16(8000, 1, &[0, 1, 2]);
        b[20] = 2; // ADPCM
        assert!(ler_wav(&b).is_err());
    }

    #[test]
    fn tempo_map_da_analise_sempre_valido() {
        let vazio = tempo_map_da_analise(&ResultadoAnalise::default(), 960, false);
        assert!(vazio.starts_with(b"MThd") && vazio.ends_with(&[0x00, 0xFF, 0x2F, 0x00]));
        let r = ResultadoAnalise {
            batidas_s: vec![0.5, 1.0, 1.5],
            ..ResultadoAnalise::default()
        };
        let mid = tempo_map_da_analise(&r, 960, false);
        assert!(mid.windows(3).any(|w| w == [0xFF, 0x51, 0x03]));
    }
}
