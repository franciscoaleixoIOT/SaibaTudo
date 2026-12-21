//! caux-rubato-cli — análise offline de um `.wav` com o núcleo do CauxRubato.
//!
//! Uso:
//! ```text
//! caux-rubato-cli <entrada.wav> [--saida DIR] [--bpm-min 35] [--bpm-max 220] [--sensibilidade 0.65]
//!                 [--trava-oitava 0.8] [--fermata 1.2] [--ppqn 960] [--curva]
//! ```
//! Gera `DIR/tempo_map.mid` (uma semínima por batida detectada — a grade do FL Studio encaixa no áudio;
//! com `--curva`, usa a curva suavizada a cada 0,25 s) e `DIR/analise.json`.
//!
//! Lê WAV PCM 8/16/24/32 bits, float 32/64 bits e WAVE_FORMAT_EXTENSIBLE; mistura os canais para mono.

use std::fmt::Write as _;
use std::path::PathBuf;
use std::process::ExitCode;

use caux_rubato_dsp::{analisar_offline, gerar_tempo_map_mid, pontos_por_batida, ResultadoAnalise, RubatoConfig};

struct Wav {
    taxa: u32,
    canais: u16,
    mono: Vec<f32>,
}

fn le_u16(b: &[u8], i: usize) -> u16 {
    u16::from_le_bytes([b[i], b[i + 1]])
}

fn le_u32(b: &[u8], i: usize) -> u32 {
    u32::from_le_bytes([b[i], b[i + 1], b[i + 2], b[i + 3]])
}

fn ler_wav(bytes: &[u8]) -> Result<Wav, String> {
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
    let ler = |b: &[u8]| -> Result<f32, String> {
        Ok(match (formato, bits) {
            (1, 8) => (b[0] as f32 - 128.0) / 128.0,
            (1, 16) => i16::from_le_bytes([b[0], b[1]]) as f32 / 32768.0,
            (1, 24) => (i32::from_le_bytes([0, b[0], b[1], b[2]]) >> 8) as f32 / 8_388_608.0,
            (1, 32) => i32::from_le_bytes([b[0], b[1], b[2], b[3]]) as f32 / 2_147_483_648.0,
            (3, 32) => f32::from_le_bytes([b[0], b[1], b[2], b[3]]),
            (3, 64) => f64::from_le_bytes([b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]]) as f32,
            _ => return Err(format!("formato WAV não suportado (formato {formato}, {bits} bits)")),
        })
    };
    let n = dados.len() / quadro;
    let mut mono = Vec::with_capacity(n);
    for q in 0..n {
        let mut soma = 0.0f32;
        for c in 0..canais as usize {
            let i = q * quadro + c * bytes_amostra;
            soma += ler(&dados[i..i + bytes_amostra])?;
        }
        mono.push(soma / canais as f32);
    }
    Ok(Wav { taxa, canais, mono })
}

fn num_json(v: f32) -> String {
    if v.is_finite() {
        format!("{v:.4}")
    } else {
        "null".into()
    }
}

fn json_analise(r: &ResultadoAnalise, arquivo: &str, wav: &Wav, cfg: &RubatoConfig) -> String {
    let mut s = String::new();
    let escapado: String = arquivo
        .chars()
        .flat_map(|c| match c {
            '"' => vec!['\\', '"'],
            '\\' => vec!['\\', '\\'],
            c if (c as u32) < 0x20 => vec![' '],
            c => vec![c],
        })
        .collect();
    let _ = writeln!(s, "{{");
    let _ = writeln!(s, "  \"versao\": \"{}\",", caux_rubato_dsp::VERSAO);
    let _ = writeln!(s, "  \"arquivo\": \"{escapado}\",");
    let _ = writeln!(s, "  \"taxa\": {},", wav.taxa);
    let _ = writeln!(s, "  \"canais\": {},", wav.canais);
    let _ = writeln!(s, "  \"duracao_s\": {},", num_json(wav.mono.len() as f32 / wav.taxa as f32));
    let _ = writeln!(
        s,
        "  \"config\": {{\"bpm_min\": {}, \"bpm_max\": {}, \"sensibilidade_rubato\": {}, \"trava_oitava\": {}, \"limiar_fermata_s\": {}, \"hop_ms\": {}}},",
        num_json(cfg.bpm_min),
        num_json(cfg.bpm_max),
        num_json(cfg.sensibilidade_rubato),
        num_json(cfg.trava_oitava),
        num_json(cfg.limiar_fermata_s),
        num_json(cfg.hop_ms)
    );
    let _ = writeln!(s, "  \"bpm_medio\": {},", num_json(r.bpm_medio));
    let _ = writeln!(s, "  \"bpm_min_det\": {},", num_json(r.bpm_min_det));
    let _ = writeln!(s, "  \"bpm_max_det\": {},", num_json(r.bpm_max_det));
    let fermatas: Vec<String> = r
        .fermatas
        .iter()
        .map(|(a, b)| format!("{{\"inicio_s\": {}, \"fim_s\": {}}}", num_json(*a), num_json(*b)))
        .collect();
    let _ = writeln!(s, "  \"fermatas\": [{}],", fermatas.join(", "));
    let batidas: Vec<String> = r.batidas_s.iter().map(|b| num_json(*b)).collect();
    let _ = writeln!(s, "  \"batidas_s\": [{}],", batidas.join(", "));
    let _ = writeln!(s, "  \"pontos\": [");
    for (i, p) in r.pontos.iter().enumerate() {
        let virgula = if i + 1 < r.pontos.len() { "," } else { "" };
        let _ = writeln!(
            s,
            "    {{\"tempo_s\": {}, \"bpm\": {}, \"confianca\": {}, \"em_fermata\": {}}}{virgula}",
            num_json(p.tempo_s),
            num_json(p.bpm),
            num_json(p.confianca),
            p.em_fermata
        );
    }
    let _ = writeln!(s, "  ]");
    let _ = writeln!(s, "}}");
    s
}

const AJUDA: &str = "\
caux-rubato-cli — análise de andamento com rubato (CauxRubato)

Uso: caux-rubato-cli <entrada.wav> [opções]

Opções:
  --saida DIR          pasta de saída (padrão: a pasta atual)
  --bpm-min X          menor BPM considerado (padrão 35)
  --bpm-max X          maior BPM considerado (padrão 220)
  --sensibilidade X    sensibilidade ao rubato 0..1 (padrão 0.65)
  --trava-oitava X     trava contra pulos x2 e /2, 0..1 (padrão 0.8)
  --fermata X          silêncio mínimo (s) para fermata (padrão 1.2)
  --ppqn N             resolução do .mid (padrão 960)
  --curva              tempo map pela curva suavizada (padrão: uma semínima por batida)
  -h, --help           esta ajuda

Saída: tempo_map.mid e analise.json.";

fn executar() -> Result<(), String> {
    let mut args = std::env::args().skip(1);
    let mut entrada: Option<PathBuf> = None;
    let mut saida = PathBuf::from(".");
    let mut cfg = RubatoConfig::default();
    let mut ppqn: u16 = 960;
    let mut por_curva = false;

    let numero = |nome: &str, v: Option<String>| -> Result<f32, String> {
        let v = v.ok_or_else(|| format!("{nome} precisa de um valor"))?;
        v.replace(',', ".")
            .parse::<f32>()
            .map_err(|_| format!("valor inválido para {nome}: {v}"))
    };

    while let Some(a) = args.next() {
        match a.as_str() {
            "-h" | "--help" => {
                println!("{AJUDA}");
                return Ok(());
            }
            "--saida" => saida = PathBuf::from(args.next().ok_or("--saida precisa de uma pasta")?),
            "--bpm-min" => cfg.bpm_min = numero("--bpm-min", args.next())?,
            "--bpm-max" => cfg.bpm_max = numero("--bpm-max", args.next())?,
            "--sensibilidade" => cfg.sensibilidade_rubato = numero("--sensibilidade", args.next())?,
            "--trava-oitava" => cfg.trava_oitava = numero("--trava-oitava", args.next())?,
            "--fermata" => cfg.limiar_fermata_s = numero("--fermata", args.next())?,
            "--ppqn" => ppqn = numero("--ppqn", args.next())?.clamp(24.0, 32767.0) as u16,
            "--curva" => por_curva = true,
            outro if outro.starts_with('-') => return Err(format!("opção desconhecida: {outro}\n\n{AJUDA}")),
            outro => entrada = Some(PathBuf::from(outro)),
        }
    }
    let entrada = entrada.ok_or_else(|| format!("informe o arquivo .wav\n\n{AJUDA}"))?;
    let bytes = std::fs::read(&entrada).map_err(|e| format!("não consegui ler {}: {e}", entrada.display()))?;
    let wav = ler_wav(&bytes)?;
    let cfg = cfg.normalizada();

    eprintln!(
        "Analisando {} ({} Hz, {} canal(is), {:.1} s)...",
        entrada.display(),
        wav.taxa,
        wav.canais,
        wav.mono.len() as f32 / wav.taxa as f32
    );
    let r = analisar_offline(&wav.mono, wav.taxa, &cfg);

    std::fs::create_dir_all(&saida).map_err(|e| format!("não consegui criar {}: {e}", saida.display()))?;
    let pontos_mid = if por_curva || r.batidas_s.len() < 2 {
        r.pontos.clone()
    } else {
        pontos_por_batida(&r.batidas_s)
    };
    let mid = gerar_tempo_map_mid(&pontos_mid, ppqn);
    let caminho_mid = saida.join("tempo_map.mid");
    std::fs::write(&caminho_mid, mid).map_err(|e| format!("não consegui gravar {}: {e}", caminho_mid.display()))?;
    let caminho_json = saida.join("analise.json");
    let json = json_analise(&r, &entrada.display().to_string(), &wav, &cfg);
    std::fs::write(&caminho_json, json).map_err(|e| format!("não consegui gravar {}: {e}", caminho_json.display()))?;

    println!("BPM médio: {:.3}", r.bpm_medio);
    println!("Faixa detectada: {:.2} – {:.2} BPM", r.bpm_min_det, r.bpm_max_det);
    println!("Batidas: {} | Fermatas: {}", r.batidas_s.len(), r.fermatas.len());
    for (a, b) in &r.fermatas {
        println!("  fermata {a:.2} s → {b:.2} s ({:.2} s)", b - a);
    }
    println!("Gravado: {}", caminho_mid.display());
    println!("Gravado: {}", caminho_json.display());
    Ok(())
}

fn main() -> ExitCode {
    match executar() {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("erro: {e}");
            ExitCode::FAILURE
        }
    }
}
