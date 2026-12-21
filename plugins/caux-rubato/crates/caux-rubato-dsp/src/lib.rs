//! # caux-rubato-dsp
//!
//! Núcleo DSP do CauxRubato, em Rust puro e sem dependências (compila em x86_64 nativo e em
//! `wasm32-unknown-unknown`):
//!
//! * [`fft`] — FFT radix-2 iterativa e janela de Hann.
//! * [`rubato`] — análise de andamento com rubato extremo e fermatas: [`analisar_offline`] (Viterbi global)
//!   e [`RastreadorTempoReal`] (sem alocação, para a thread de áudio).
//! * [`midi`] — CC 14 bits / 7 bits e SysEx para o FL Studio, e exportador de tempo map `.mid` (SMF formato 0).
//! * [`wav`] — leitor de `.wav` (PCM/float) para mono, usado pelo CLI e pela janela do plugin.

#![forbid(unsafe_code)]

pub mod fft;
pub mod midi;
pub mod rubato;
pub mod wav;

pub use midi::{
    codificar_bpm_cc_7bit, codificar_bpm_fl_cc, codificar_bpm_sysex, decodificar_bpm_cc_7bit,
    decodificar_bpm_fl_cc, decodificar_bpm_sysex, gerar_tempo_map_mid, pontos_por_batida,
};
pub use rubato::{analisar_offline, PontoTempo, RastreadorTempoReal, ResultadoAnalise, RubatoConfig};
pub use wav::{ler_wav, tempo_map_da_analise, Wav};

/// Versão do núcleo DSP.
pub const VERSAO: &str = env!("CARGO_PKG_VERSION");

#[cfg(test)]
mod testes {
    use super::*;

    const TAXA: u32 = 22_050;

    /// Gerador pseudoaleatório determinístico (LCG) para o ruído de ataque.
    struct Lcg(u32);
    impl Lcg {
        fn proximo(&mut self) -> f32 {
            self.0 = self.0.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            ((self.0 >> 8) as f32 / (1u32 << 24) as f32) * 2.0 - 1.0
        }
    }

    /// Soma uma nota de "piano" sintético: ataque percussivo curto + parciais com decaimento exponencial.
    fn somar_nota(saida: &mut [f32], inicio_s: f32, freq: f32, amp: f32, decaimento_s: f32, rng: &mut Lcg) {
        let inicio = (inicio_s * TAXA as f32) as usize;
        let dur = ((decaimento_s * 5.0).min(6.0) * TAXA as f32) as usize;
        let ataque = (0.004 * TAXA as f32) as usize;
        for k in 0..dur {
            let i = inicio + k;
            if i >= saida.len() {
                break;
            }
            let t = k as f32 / TAXA as f32;
            let env = (-t / decaimento_s).exp() * (k as f32 / ataque as f32).min(1.0);
            let mut v = 0.0f32;
            for h in 1..=6 {
                let fh = freq * h as f32;
                if fh < TAXA as f32 / 2.0 {
                    v += (2.0 * std::f32::consts::PI * fh * t).sin() / h as f32
                        * (-t * h as f32 / (2.0 * decaimento_s)).exp();
                }
            }
            let ruido = if k < 3 * ataque { rng.proximo() * (1.0 - k as f32 / (3 * ataque) as f32) } else { 0.0 };
            saida[i] += amp * (0.35 * env * v + 0.5 * ruido);
        }
    }

    /// Renderiza uma lista de batidas (s) como notas de piano, alternando acordes graves/agudos.
    fn renderizar(batidas: &[f32], duracao_s: f32, decaimentos: &dyn Fn(usize) -> f32) -> Vec<f32> {
        let mut saida = vec![0.0f32; (duracao_s * TAXA as f32) as usize];
        let mut rng = Lcg(12345);
        let notas = [261.63f32, 329.63, 392.0, 220.0, 293.66, 349.23, 196.0, 246.94];
        for (i, b) in batidas.iter().enumerate() {
            let acento = if i % 4 == 0 { 1.0 } else { 0.75 };
            let f = notas[i % notas.len()];
            somar_nota(&mut saida, *b, f, 0.5 * acento, decaimentos(i), &mut rng);
            somar_nota(&mut saida, *b, f * 0.5, 0.3 * acento, decaimentos(i), &mut rng);
        }
        saida
    }

    /// BPM "verdadeiro" no instante t: o do intervalo entre batidas que contém t.
    fn bpm_verdadeiro(batidas: &[f32], t: f32) -> Option<f32> {
        batidas.windows(2).find(|p| t >= p[0] && t < p[1]).map(|p| 60.0 / (p[1] - p[0]))
    }

    #[test]
    fn andamento_constante_120_bpm() {
        let batidas: Vec<f32> = (0..40).map(|i| 0.5 + i as f32 * 0.5).collect();
        let audio = renderizar(&batidas, 21.0, &|_| 0.35);
        let r = analisar_offline(&audio, TAXA, &RubatoConfig::default());

        assert!(
            (r.bpm_medio - 120.0).abs() < 1.5,
            "bpm_medio = {} (esperado 120 ± 1,5)",
            r.bpm_medio
        );
        let erros: Vec<f32> = r
            .pontos
            .iter()
            .filter(|p| p.tempo_s > 2.0 && p.tempo_s < 18.0)
            .map(|p| (p.bpm - 120.0).abs())
            .collect();
        assert!(!erros.is_empty());
        let mut ordenados = erros.clone();
        ordenados.sort_by(|a, b| a.partial_cmp(b).unwrap());
        let mediana = ordenados[ordenados.len() / 2];
        assert!(mediana < 1.5, "erro mediano {mediana} BPM");
        assert!(ordenados.last().copied().unwrap_or(0.0) < 4.0, "erro máximo {:?}", ordenados.last());
        assert!(r.fermatas.is_empty(), "fermatas falsas: {:?}", r.fermatas);

        // Batidas: ~uma a cada 0,5 s, encaixadas nos ataques.
        assert!(r.batidas_s.len() >= 36, "poucas batidas: {}", r.batidas_s.len());
        let ibis: Vec<f32> = r.batidas_s.windows(2).map(|p| p[1] - p[0]).collect();
        let ibi_medio = ibis.iter().sum::<f32>() / ibis.len() as f32;
        assert!((ibi_medio - 0.5).abs() < 0.01, "intervalo médio {ibi_medio}");
        for b in &r.batidas_s {
            let mais_perto = batidas.iter().map(|v| (v - b).abs()).fold(f32::INFINITY, f32::min);
            assert!(mais_perto < 0.05, "batida {b} longe dos ataques ({mais_perto} s)");
        }
    }

    /// 120 BPM → ritardando até 72 BPM (−40 %) → fermata de 2 s → acelerando até 115 BPM.
    fn batidas_rubato_extremo() -> (Vec<f32>, f32, f32) {
        let mut batidas = Vec::new();
        let mut t = 0.5f32;
        for _ in 0..8 {
            batidas.push(t);
            t += 0.5;
        }
        let n_rit = 16;
        for k in 0..n_rit {
            batidas.push(t);
            let f = (k + 1) as f32 / n_rit as f32;
            let bpm = 120.0 * (72.0f32 / 120.0).powf(f);
            t += 60.0 / bpm;
        }
        // Nota sustentada: a fermata começa aqui e dura um tempo normal + 2,0 s.
        let inicio_fermata = t;
        batidas.push(t);
        t += 60.0 / 72.0 + 2.0;
        let fim_fermata = t;
        let n_acc = 16;
        for k in 0..n_acc {
            batidas.push(t);
            let f = (k + 1) as f32 / n_acc as f32;
            let bpm = 72.0 * (115.0f32 / 72.0).powf(f);
            t += 60.0 / bpm;
        }
        for _ in 0..6 {
            batidas.push(t);
            t += 60.0 / 115.0;
        }
        (batidas, inicio_fermata, fim_fermata)
    }

    #[test]
    fn rubato_extremo_sem_pulo_de_oitava_e_com_fermata() {
        let (batidas, inicio_fermata, fim_fermata) = batidas_rubato_extremo();
        let duracao = batidas.last().copied().unwrap() + 1.5;
        let idx_fermata = batidas.iter().position(|b| (*b - inicio_fermata).abs() < 1e-4).unwrap();
        let audio = renderizar(&batidas, duracao, &|i| if i == idx_fermata { 1.5 } else { 0.3 });
        let r = analisar_offline(&audio, TAXA, &RubatoConfig::default());

        // Fermata detectada perto do lugar certo.
        let achou = r
            .fermatas
            .iter()
            .any(|f| (f.0 - inicio_fermata).abs() < 0.4 && (f.1 - fim_fermata).abs() < 0.4);
        assert!(achou, "fermata não detectada: {:?} (esperado ~{inicio_fermata}..{fim_fermata})", r.fermatas);
        assert_eq!(r.fermatas.len(), 1, "fermatas: {:?}", r.fermatas);
        assert!(r.pontos.iter().any(|p| p.em_fermata));

        // Nenhum ponto perto de ×2 ou ÷2 do andamento real; a maioria a menos de 10 %.
        let mut avaliados = 0;
        let mut bons = 0;
        for p in &r.pontos {
            if p.em_fermata || p.tempo_s < 1.5 || p.tempo_s > duracao - 2.0 {
                continue;
            }
            // Ignora a vizinhança da fermata (onde o andamento "real" não está definido).
            if p.tempo_s > inicio_fermata - 1.0 && p.tempo_s < fim_fermata + 1.5 {
                continue;
            }
            let Some(real) = bpm_verdadeiro(&batidas, p.tempo_s) else { continue };
            let razao = (p.bpm / real).log2().abs();
            assert!(razao < 0.45, "pulo de oitava em {:.2}s: {:.1} BPM vs {:.1} real", p.tempo_s, p.bpm, real);
            avaliados += 1;
            if razao < (1.10f32).log2() {
                bons += 1;
            }
        }
        assert!(avaliados > 40, "poucos pontos avaliados: {avaliados}");
        assert!(bons as f32 >= 0.85 * avaliados as f32, "só {bons}/{avaliados} pontos a menos de 10 %");

        // A curva desce até perto de 72 e volta a subir.
        assert!(r.bpm_min_det < 82.0, "mínimo detectado {}", r.bpm_min_det);
        assert!(r.bpm_max_det > 108.0, "máximo detectado {}", r.bpm_max_det);

        // Batida da retomada encaixada no ataque depois da fermata.
        assert!(
            r.batidas_s.iter().any(|b| (b - fim_fermata).abs() < 0.05),
            "sem batida na retomada {fim_fermata}"
        );
    }

    #[test]
    fn rastreador_tempo_real_acompanha_sem_pulo_de_oitava() {
        let (batidas, inicio_fermata, fim_fermata) = batidas_rubato_extremo();
        let duracao = batidas.last().copied().unwrap() + 1.5;
        let idx_fermata = batidas.iter().position(|b| (*b - inicio_fermata).abs() < 1e-4).unwrap();
        let audio = renderizar(&batidas, duracao, &|i| if i == idx_fermata { 1.5 } else { 0.3 });

        let mut rt = RastreadorTempoReal::new(TAXA, &RubatoConfig::default());
        let mut pontos = Vec::new();
        for bloco in audio.chunks(512) {
            if let Some(p) = rt.processar_bloco(bloco) {
                pontos.push(p);
            }
        }
        assert!(pontos.len() > 100, "poucos pontos: {}", pontos.len());

        // Durante a fermata o rastreador congela.
        assert!(
            pontos.iter().any(|p| p.em_fermata && p.tempo_s > inicio_fermata && p.tempo_s < fim_fermata),
            "fermata não sinalizada em tempo real"
        );
        let mut avaliados = 0;
        let mut bons = 0;
        for p in &pontos {
            if p.em_fermata || p.tempo_s < 4.0 {
                continue;
            }
            if p.tempo_s > inicio_fermata - 1.0 && p.tempo_s < fim_fermata + 3.0 {
                continue;
            }
            let Some(real) = bpm_verdadeiro(&batidas, p.tempo_s) else { continue };
            let razao = (p.bpm / real).log2().abs();
            assert!(razao < 0.45, "pulo de oitava em {:.2}s: {:.1} vs {:.1}", p.tempo_s, p.bpm, real);
            avaliados += 1;
            if razao < (1.15f32).log2() {
                bons += 1;
            }
        }
        assert!(avaliados > 100);
        assert!(bons as f32 >= 0.75 * avaliados as f32, "só {bons}/{avaliados} pontos a menos de 15 %");

        // Andamento constante: converge perto de 120.
        let constantes: Vec<f32> = (0..40).map(|i| 0.5 + i as f32 * 0.5).collect();
        let audio = renderizar(&constantes, 21.0, &|_| 0.35);
        rt.reiniciar();
        let mut ultimo = None;
        for bloco in audio.chunks(300) {
            if let Some(p) = rt.processar_bloco(bloco) {
                if p.tempo_s < 19.0 {
                    ultimo = Some(p);
                }
            }
        }
        let p = ultimo.expect("sem estimativa");
        assert!((p.bpm - 120.0).abs() < 3.0, "tempo real: {} BPM", p.bpm);
    }

    #[test]
    fn rastreador_nao_aloca_depois_de_criado_e_aceita_mudanca_de_config() {
        let mut rt = RastreadorTempoReal::new(48_000, &RubatoConfig::default());
        let silencio = vec![0.0f32; 4800];
        assert!(rt.processar_bloco(&silencio).is_none());
        let cfg = RubatoConfig {
            bpm_min: 50.0,
            bpm_max: 180.0,
            ..RubatoConfig::default()
        };
        rt.atualizar_config(&cfg);
        assert_eq!(rt.config().bpm_min, 50.0);
        assert!(rt.processar_bloco(&[f32::NAN, f32::INFINITY, 0.5]).is_none());
        assert!(rt.bpm_atual().is_finite());
    }

    #[test]
    fn entradas_degeneradas_nao_quebram() {
        let r = analisar_offline(&[], 44_100, &RubatoConfig::default());
        assert!(r.pontos.is_empty());
        let r = analisar_offline(&vec![0.0; 44_100], 44_100, &RubatoConfig::default());
        assert!(r.batidas_s.is_empty());
        assert!(r.fermatas.is_empty());
        let cfg = RubatoConfig {
            bpm_min: f32::NAN,
            bpm_max: -3.0,
            sensibilidade_rubato: 7.0,
            trava_oitava: -1.0,
            limiar_fermata_s: 0.0,
            hop_ms: 0.0,
        };
        let r = analisar_offline(&vec![0.1; 1000], 0, &cfg);
        assert!(r.pontos.is_empty());
        let n = cfg.normalizada();
        assert!(n.bpm_min.is_finite() && n.bpm_max > n.bpm_min);
    }

    #[test]
    fn roundtrip_cc_14bit() {
        let mut bpm = 20.0f32;
        while bpm <= 300.0 {
            let (msb, lsb) = codificar_bpm_fl_cc(bpm);
            assert!(msb <= 127 && lsb <= 127);
            let volta = decodificar_bpm_fl_cc(msb, lsb);
            assert!((volta - bpm).abs() < 0.02, "{bpm} → {volta}");
            bpm += 0.37;
        }
        assert_eq!(codificar_bpm_fl_cc(20.0), (0, 0));
        assert_eq!(codificar_bpm_fl_cc(300.0), (127, 127));
        assert_eq!(codificar_bpm_fl_cc(1000.0), (127, 127));
        assert_eq!(codificar_bpm_fl_cc(f32::NAN), (0, 0));
        let v7 = codificar_bpm_cc_7bit(160.0);
        assert!((decodificar_bpm_cc_7bit(v7) - 160.0).abs() < 1.2);
    }

    #[test]
    fn roundtrip_sysex() {
        let mut bpm = 20.0f32;
        while bpm <= 300.0 {
            let msg = codificar_bpm_sysex(bpm);
            assert_eq!(&msg[..4], &[0xF0, 0x7D, 0x43, 0x52]);
            assert_eq!(msg[7], 0xF7);
            assert!(msg[4..7].iter().all(|b| *b <= 0x7F));
            let volta = decodificar_bpm_sysex(&msg).unwrap();
            assert!((volta - bpm).abs() < 0.002, "{bpm} → {volta}");
            bpm += 0.1234;
        }
        assert_eq!(decodificar_bpm_sysex(&codificar_bpm_sysex(87.654)), Some(87.654));
        assert_eq!(decodificar_bpm_sysex(&[0xF0, 0x7E, 0, 0, 0, 0, 0, 0xF7]), None);
        assert_eq!(decodificar_bpm_sysex(&[0xF0]), None);
    }

    /// Lê os eventos de andamento de um SMF formato 0 gerado aqui: (tick absoluto, µs por semínima).
    fn ler_tempos(smf: &[u8]) -> (u16, Vec<(u64, u32)>, bool) {
        assert_eq!(&smf[0..4], b"MThd");
        assert_eq!(u32::from_be_bytes([smf[4], smf[5], smf[6], smf[7]]), 6);
        assert_eq!(u16::from_be_bytes([smf[8], smf[9]]), 0, "formato 0");
        assert_eq!(u16::from_be_bytes([smf[10], smf[11]]), 1, "uma trilha");
        let ppqn = u16::from_be_bytes([smf[12], smf[13]]);
        assert_eq!(&smf[14..18], b"MTrk");
        let tam = u32::from_be_bytes([smf[18], smf[19], smf[20], smf[21]]) as usize;
        assert_eq!(smf.len(), 22 + tam, "tamanho da trilha");
        let trilha = &smf[22..];
        let mut i = 0;
        let mut tick = 0u64;
        let mut tempos = Vec::new();
        let mut fim = false;
        while i < trilha.len() {
            let mut delta = 0u64;
            loop {
                let b = trilha[i];
                i += 1;
                delta = (delta << 7) | (b & 0x7F) as u64;
                if b & 0x80 == 0 {
                    break;
                }
            }
            tick += delta;
            assert_eq!(trilha[i], 0xFF, "só meta-eventos");
            let tipo = trilha[i + 1];
            let len = trilha[i + 2] as usize;
            let dados = &trilha[i + 3..i + 3 + len];
            match tipo {
                0x51 => {
                    assert_eq!(len, 3);
                    tempos.push((tick, ((dados[0] as u32) << 16) | ((dados[1] as u32) << 8) | dados[2] as u32));
                }
                0x2F => {
                    assert_eq!(len, 0);
                    assert_eq!(i + 3, trilha.len(), "End of Track precisa ser o último evento");
                    fim = true;
                }
                _ => {}
            }
            i += 3 + len;
        }
        (ppqn, tempos, fim)
    }

    #[test]
    fn tempo_map_mid_valido() {
        let pontos = vec![
            PontoTempo { tempo_s: 0.0, bpm: 120.0, confianca: 1.0, em_fermata: false },
            PontoTempo { tempo_s: 2.0, bpm: 90.0, confianca: 1.0, em_fermata: false },
            PontoTempo { tempo_s: 4.0, bpm: 60.0, confianca: 1.0, em_fermata: false },
        ];
        let smf = gerar_tempo_map_mid(&pontos, 480);
        let janela = |seq: &[u8]| smf.windows(seq.len()).any(|w| w == seq);
        assert!(janela(b"MThd") && janela(b"MTrk"));
        assert!(janela(&[0xFF, 0x51, 0x03]));
        assert!(smf.ends_with(&[0x00, 0xFF, 0x2F, 0x00]));
        // 120 BPM = 500 000 µs = 07 A1 20.
        assert!(janela(&[0xFF, 0x51, 0x03, 0x07, 0xA1, 0x20]));

        let (ppqn, tempos, fim) = ler_tempos(&smf);
        assert!(fim);
        assert_eq!(ppqn, 480);
        assert_eq!(tempos, vec![(0, 500_000), (1920, 666_667), (3360, 1_000_000)]);

        // Batidas → tempo map que encaixa cada batida numa semínima.
        let batidas = [0.5f32, 1.0, 1.5, 2.25, 3.25];
        let smf = gerar_tempo_map_mid(&pontos_por_batida(&batidas), 960);
        let (_, tempos, fim) = ler_tempos(&smf);
        assert!(fim);
        let ticks: Vec<u64> = tempos.iter().map(|t| t.0).collect();
        // 0,5 s a 120 BPM = 1 semínima; depois cada batida cai exatamente uma semínima (960 ticks) adiante.
        assert_eq!(ticks, vec![0, 2880, 3840]);

        // Lista vazia ainda gera um arquivo válido a 120 BPM.
        let (_, tempos, fim) = ler_tempos(&gerar_tempo_map_mid(&[], 96));
        assert!(fim);
        assert_eq!(tempos, vec![(0, 500_000)]);
    }
}
