//! "Analisar WAV → Exportar Tempo Map (.mid)" de dentro da janela do plugin.
//!
//! Tudo roda numa thread separada (diálogos nativos do `rfd` + `analisar_offline`): a janela e o host nunca
//! travam. Cancelar, arquivo inexistente ou WAV inválido só mudam o texto de estado.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use caux_rubato_dsp::{analisar_offline, ler_wav, tempo_map_da_analise, ResultadoAnalise, RubatoConfig, Wav};

/// Resolução do `.mid` exportado.
const PPQN: u16 = 960;

/// Estado da exportação, mostrado na janela.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum EstadoOffline {
    /// Nada em andamento.
    Ocioso,
    /// Diálogo de abrir aberto.
    Escolhendo,
    /// Analisando o arquivo (nome).
    Analisando(String),
    /// Diálogo de salvar aberto (resumo).
    Salvando(String),
    /// Concluído (resumo e onde foi salvo).
    Pronto(String),
    /// Erro (mensagem curta).
    Erro(String),
}

impl EstadoOffline {
    /// Há uma exportação em andamento (o botão fica desabilitado).
    pub fn ocupado(&self) -> bool {
        matches!(
            self,
            EstadoOffline::Escolhendo | EstadoOffline::Analisando(_) | EstadoOffline::Salvando(_)
        )
    }
}

/// Estado compartilhado entre a janela e a thread da exportação.
pub type EstadoCompartilhado = Arc<Mutex<EstadoOffline>>;

fn definir(estado: &EstadoCompartilhado, novo: EstadoOffline) {
    *estado.lock().unwrap_or_else(|e| e.into_inner()) = novo;
}

/// Lê o estado atual.
pub fn ler(estado: &EstadoCompartilhado) -> EstadoOffline {
    estado.lock().unwrap_or_else(|e| e.into_inner()).clone()
}

/// Resumo de uma análise em uma linha.
pub fn resumo(r: &ResultadoAnalise, wav: &Wav) -> String {
    if r.pontos.is_empty() {
        return format!("{:.1} s de áudio, nenhum andamento detectado", wav.duracao_s());
    }
    format!(
        "{:.1} s | BPM {:.1}..{:.1} (médio {:.2}) | {} batidas | {} fermata(s)",
        wav.duracao_s(),
        r.bpm_min_det,
        r.bpm_max_det,
        r.bpm_medio,
        r.batidas_s.len(),
        r.fermatas.len()
    )
}

/// Lê e analisa um `.wav`; devolve o resumo e o `.mid` pronto.
pub fn analisar_arquivo(caminho: &Path, cfg: &RubatoConfig) -> Result<(String, Vec<u8>), String> {
    let bytes = std::fs::read(caminho).map_err(|e| format!("não consegui ler o arquivo: {e}"))?;
    let wav = ler_wav(&bytes)?;
    let r = analisar_offline(&wav.mono, wav.taxa, &cfg.normalizada());
    Ok((resumo(&r, &wav), tempo_map_da_analise(&r, PPQN, false)))
}

/// Abre o diálogo, analisa e salva — em outra thread. Não faz nada se já houver uma exportação em curso.
pub fn iniciar(estado: EstadoCompartilhado, cfg: RubatoConfig) {
    {
        let mut g = estado.lock().unwrap_or_else(|e| e.into_inner());
        if g.ocupado() {
            return;
        }
        *g = EstadoOffline::Escolhendo;
    }
    let e2 = estado.clone();
    let iniciou = std::thread::Builder::new()
        .name(String::from("CauxRubato WAV"))
        .spawn(move || executar(&e2, &cfg));
    if iniciou.is_err() {
        definir(&estado, EstadoOffline::Erro(String::from("não consegui iniciar a análise")));
    }
}

fn executar(estado: &EstadoCompartilhado, cfg: &RubatoConfig) {
    let Some(wav) = rfd::FileDialog::new()
        .set_title("CauxRubato — escolha o .wav")
        .add_filter("Áudio WAV", &["wav", "wave"])
        .pick_file()
    else {
        definir(estado, EstadoOffline::Ocioso);
        return;
    };
    let nome = wav
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    definir(estado, EstadoOffline::Analisando(nome.clone()));
    let (texto, mid) = match analisar_arquivo(&wav, cfg) {
        Ok(v) => v,
        Err(e) => {
            definir(estado, EstadoOffline::Erro(format!("{nome}: {e}")));
            return;
        }
    };
    definir(estado, EstadoOffline::Salvando(texto.clone()));
    let mut dialogo = rfd::FileDialog::new()
        .set_title("CauxRubato — salvar tempo map")
        .add_filter("MIDI", &["mid"])
        .set_file_name(nome_mid(&wav));
    if let Some(pasta) = wav.parent() {
        dialogo = dialogo.set_directory(pasta);
    }
    let Some(destino) = dialogo.save_file() else {
        definir(estado, EstadoOffline::Pronto(format!("{texto} — não salvo")));
        return;
    };
    let destino = com_extensao_mid(destino);
    match std::fs::write(&destino, mid) {
        Ok(()) => definir(
            estado,
            EstadoOffline::Pronto(format!("{texto} — salvo em {}", destino.display())),
        ),
        Err(e) => definir(estado, EstadoOffline::Erro(format!("não consegui gravar: {e}"))),
    }
}

/// `Piano.wav` → `Piano_tempo_map.mid`.
fn nome_mid(wav: &Path) -> String {
    match wav.file_stem() {
        Some(s) => format!("{}_tempo_map.mid", s.to_string_lossy()),
        None => String::from("tempo_map.mid"),
    }
}

fn com_extensao_mid(p: PathBuf) -> PathBuf {
    let tem = p
        .extension()
        .map(|e| e.eq_ignore_ascii_case("mid") || e.eq_ignore_ascii_case("midi"))
        .unwrap_or(false);
    if tem {
        p
    } else {
        p.with_extension("mid")
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn arquivo_inexistente_vira_erro_sem_panico() {
        let r = analisar_arquivo(Path::new("nao/existe/CauxRubato.wav"), &RubatoConfig::default());
        assert!(r.is_err());
    }

    #[test]
    fn nomes_de_saida() {
        assert_eq!(nome_mid(Path::new("C:/x/Noturno.wav")), "Noturno_tempo_map.mid");
        assert_eq!(com_extensao_mid(PathBuf::from("a/b")), PathBuf::from("a/b.mid"));
        assert_eq!(com_extensao_mid(PathBuf::from("a/b.MID")), PathBuf::from("a/b.MID"));
    }

    #[test]
    fn analisa_wav_temporario() {
        // 4 s de cliques a 120 BPM, PCM 16 bits mono.
        let taxa = 22_050u32;
        let mut amostras = vec![0i16; (taxa * 4) as usize];
        for b in 0..8 {
            let i = (b as f32 * 0.5 * taxa as f32) as usize;
            for k in 0..200 {
                if let Some(a) = amostras.get_mut(i + k) {
                    *a = if k % 2 == 0 { 20_000 } else { -20_000 };
                }
            }
        }
        let dados: Vec<u8> = amostras.iter().flat_map(|a| a.to_le_bytes()).collect();
        let mut b = Vec::new();
        b.extend_from_slice(b"RIFF");
        b.extend_from_slice(&(36 + dados.len() as u32).to_le_bytes());
        b.extend_from_slice(b"WAVEfmt ");
        b.extend_from_slice(&16u32.to_le_bytes());
        b.extend_from_slice(&1u16.to_le_bytes());
        b.extend_from_slice(&1u16.to_le_bytes());
        b.extend_from_slice(&taxa.to_le_bytes());
        b.extend_from_slice(&(taxa * 2).to_le_bytes());
        b.extend_from_slice(&2u16.to_le_bytes());
        b.extend_from_slice(&16u16.to_le_bytes());
        b.extend_from_slice(b"data");
        b.extend_from_slice(&(dados.len() as u32).to_le_bytes());
        b.extend_from_slice(&dados);
        let caminho = std::env::temp_dir().join(format!("caux_rubato_teste_{}.wav", std::process::id()));
        std::fs::write(&caminho, b).unwrap();
        let r = analisar_arquivo(&caminho, &RubatoConfig::default());
        let _ = std::fs::remove_file(&caminho);
        let (texto, mid) = r.expect("análise");
        assert!(texto.contains("4.0 s"), "{texto}");
        assert!(mid.starts_with(b"MThd"));
    }
}
