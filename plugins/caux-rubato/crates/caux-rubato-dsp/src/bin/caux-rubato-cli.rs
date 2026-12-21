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

use caux_rubato_dsp::{analisar_offline, ler_wav, tempo_map_da_analise, ResultadoAnalise, RubatoConfig, Wav};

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
    let mid = tempo_map_da_analise(&r, ppqn, por_curva);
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
