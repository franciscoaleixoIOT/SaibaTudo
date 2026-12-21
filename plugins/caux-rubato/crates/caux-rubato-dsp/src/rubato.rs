//! Análise de andamento com rubato extremo: offline (Viterbi global) e em tempo real (filtro sem alocação).
//!
//! Cadeia comum aos dois modos:
//! 1. STFT com hop de ~10 ms e fluxo espectral em três bandas (grave < 250 Hz, médio < 2 kHz, agudo), com
//!    compressão logarítmica e normalização adaptativa local (média móvel) — o envelope de onsets.
//! 2. Tempograma por autocorrelação ponderada (janela de Hann) em janelas deslizantes de ~3 s, avaliada numa
//!    grade de [`NUM_BINS_TEMPO`] posições em `log2(BPM)` entre `bpm_min` e `bpm_max`.
//! 3. Decodificação em `log2(BPM)`: custo `-ln P(onset|b) + λ1·Δb² + λ3·I_oitava`. Offline é um Viterbi global;
//!    em tempo real é o mesmo custo num filtro progressivo, com histerese anti-oitava.
//! 4. Fermatas: intervalos sem onsets maiores que `max(limiar_fermata_s, 1,75 × período local)` congelam o
//!    andamento, que ressincroniza no primeiro onset da retomada.

use crate::fft::{preencher_hann_simetrica, proxima_potencia_de_dois, Fft};

/// Número de posições da grade de andamento (espaçadas igualmente em `log2(BPM)`).
pub const NUM_BINS_TEMPO: usize = 128;

/// Passo do tempograma offline (segundos entre pontos da curva).
const PASSO_TEMPOGRAMA_S: f32 = 0.25;
/// Passo de análise do rastreador em tempo real.
const PASSO_TEMPO_REAL_S: f32 = 0.05;
/// Janelas do tempograma multirresolução (segundos) e seus pesos.
const JANELAS_S: [(f32, f32); 2] = [(3.0, 0.65), (6.0, 0.35)];
/// Janela do rastreador em tempo real.
const JANELA_TEMPO_REAL_S: f32 = 3.0;
/// Prior perceptivo de andamento (log-normal suave), só para desempatar oitavas.
const BPM_PRIOR: f32 = 105.0;
const LARGURA_PRIOR_OITAVAS: f32 = 1.3;
/// Compressão logarítmica do espectro: `ln(1 + GAMA·|X|)`.
const GAMA_LOG: f32 = 100.0;
/// Teto do envelope normalizado (evita que um único ataque domine a autocorrelação).
const TETO_ENVELOPE: f32 = 8.0;
/// Fator do período local acima do qual um silêncio conta como fermata.
const FATOR_PERIODO_FERMATA: f32 = 1.75;
/// Distância mínima entre dois onsets.
const DISTANCIA_MIN_ONSET_S: f32 = 0.06;
/// Passo de referência para a penalidade de variação (λ1 é dado "por 0,25 s").
const PASSO_REF_LAMBDA_S: f32 = 0.25;

/// Configuração da análise.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct RubatoConfig {
    /// Menor andamento considerado (BPM).
    pub bpm_min: f32,
    /// Maior andamento considerado (BPM).
    pub bpm_max: f32,
    /// 0 = curva rígida; 1 = acompanha variações rápidas de andamento.
    pub sensibilidade_rubato: f32,
    /// 0 = livre para trocar de oitava (×2, ÷2); 1 = praticamente travado na oitava inicial.
    pub trava_oitava: f32,
    /// Silêncio mínimo (s) sem onsets para considerar fermata.
    pub limiar_fermata_s: f32,
    /// Hop da STFT em milissegundos.
    pub hop_ms: f32,
}

impl Default for RubatoConfig {
    fn default() -> Self {
        RubatoConfig {
            bpm_min: 35.0,
            bpm_max: 220.0,
            sensibilidade_rubato: 0.65,
            trava_oitava: 0.8,
            limiar_fermata_s: 1.2,
            hop_ms: 10.0,
        }
    }
}

impl RubatoConfig {
    /// Cópia com todos os campos em faixas seguras (NaN volta ao padrão).
    pub fn normalizada(&self) -> RubatoConfig {
        let padrao = RubatoConfig::default();
        let ou = |v: f32, p: f32| if v.is_finite() { v } else { p };
        let bpm_min = ou(self.bpm_min, padrao.bpm_min).clamp(10.0, 400.0);
        // Pelo menos meia oitava de faixa para a grade fazer sentido.
        let bpm_max = ou(self.bpm_max, padrao.bpm_max).clamp(bpm_min * 1.414, 800.0);
        RubatoConfig {
            bpm_min,
            bpm_max,
            sensibilidade_rubato: ou(self.sensibilidade_rubato, padrao.sensibilidade_rubato)
                .clamp(0.0, 1.0),
            trava_oitava: ou(self.trava_oitava, padrao.trava_oitava).clamp(0.0, 1.0),
            limiar_fermata_s: ou(self.limiar_fermata_s, padrao.limiar_fermata_s).clamp(0.2, 30.0),
            hop_ms: ou(self.hop_ms, padrao.hop_ms).clamp(2.0, 50.0),
        }
    }

    /// λ1: custo por oitava² de variação a cada 0,25 s.
    fn lambda_suavidade(&self) -> f32 {
        4.0 + 60.0 * (1.0 - self.sensibilidade_rubato)
    }

    /// λ3: custo fixo de um salto de oitava (×2, ÷2 ou maior).
    fn lambda_oitava(&self) -> f32 {
        2.0 + 40.0 * self.trava_oitava
    }
}

/// Um ponto da curva de andamento.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct PontoTempo {
    /// Instante (s) desde o início do áudio.
    pub tempo_s: f32,
    /// Andamento estimado (BPM).
    pub bpm: f32,
    /// Confiança da estimativa (0..1).
    pub confianca: f32,
    /// Verdadeiro dentro de uma fermata (andamento congelado).
    pub em_fermata: bool,
}

/// Resultado da análise offline.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct ResultadoAnalise {
    /// Curva de andamento (um ponto a cada 0,25 s).
    pub pontos: Vec<PontoTempo>,
    /// Batidas (s), alinhadas aos onsets mais próximos.
    pub batidas_s: Vec<f32>,
    /// Andamento médio (média geométrica ponderada pela confiança, sem fermatas).
    pub bpm_medio: f32,
    /// Menor andamento detectado (fora de fermatas).
    pub bpm_min_det: f32,
    /// Maior andamento detectado (fora de fermatas).
    pub bpm_max_det: f32,
    /// Fermatas detectadas: (início, fim) em segundos.
    pub fermatas: Vec<(f32, f32)>,
}

// ---------------------------------------------------------------------------------------------------------------
// Grade de andamento
// ---------------------------------------------------------------------------------------------------------------

#[derive(Clone, Debug)]
struct GradeTempo {
    log_min: f32,
    passo_log: f32,
    prior: [f32; NUM_BINS_TEMPO],
}

impl GradeTempo {
    fn new(cfg: &RubatoConfig) -> Self {
        let log_min = cfg.bpm_min.log2();
        let log_max = cfg.bpm_max.log2();
        let passo_log = (log_max - log_min) / (NUM_BINS_TEMPO - 1) as f32;
        let mut prior = [0.0f32; NUM_BINS_TEMPO];
        for (j, p) in prior.iter_mut().enumerate() {
            let d = (log_min + j as f32 * passo_log) - BPM_PRIOR.log2();
            let z = d / LARGURA_PRIOR_OITAVAS;
            *p = (-0.5 * z * z).exp();
        }
        GradeTempo {
            log_min,
            passo_log,
            prior,
        }
    }

    /// BPM de uma posição (fracionária) da grade.
    fn bpm(&self, posicao: f32) -> f32 {
        (self.log_min + posicao * self.passo_log).exp2()
    }

    /// Posição (fracionária) de um BPM na grade.
    fn posicao(&self, bpm: f32) -> f32 {
        ((bpm.max(1e-3).log2() - self.log_min) / self.passo_log).clamp(0.0, (NUM_BINS_TEMPO - 1) as f32)
    }

    /// Atraso (em quadros do envelope) de cada posição da grade.
    fn lags(&self, taxa_quadros: f32) -> [f32; NUM_BINS_TEMPO] {
        let mut l = [0.0f32; NUM_BINS_TEMPO];
        for (j, v) in l.iter_mut().enumerate() {
            *v = 60.0 * taxa_quadros / self.bpm(j as f32);
        }
        l
    }

    /// Custo de transição entre duas posições, para um passo de `dt` segundos.
    fn custo_transicao(&self, de: usize, para: usize, lambda1: f32, lambda3: f32) -> f32 {
        let d = (para as f32 - de as f32).abs() * self.passo_log;
        let mut c = lambda1 * d * d;
        if d > 0.8 {
            c += lambda3;
        }
        c
    }
}

/// Matriz de transição K×K (linha = origem), já escalada para o passo `dt`.
fn preencher_transicoes(grade: &GradeTempo, cfg: &RubatoConfig, dt: f32, destino: &mut [f32]) {
    let lambda1 = cfg.lambda_suavidade() * (PASSO_REF_LAMBDA_S / dt.max(1e-3));
    let lambda3 = cfg.lambda_oitava();
    for i in 0..NUM_BINS_TEMPO {
        for j in 0..NUM_BINS_TEMPO {
            destino[i * NUM_BINS_TEMPO + j] = grade.custo_transicao(i, j, lambda1, lambda3);
        }
    }
}

// ---------------------------------------------------------------------------------------------------------------
// Fluxo espectral multibanda
// ---------------------------------------------------------------------------------------------------------------

#[derive(Clone, Debug)]
struct ExtratorFluxo {
    fft: Fft,
    janela: Vec<f32>,
    re: Vec<f32>,
    im: Vec<f32>,
    log_ant: Vec<f32>,
    limites: [usize; 4],
    escala_mag: f32,
    tem_anterior: bool,
}

impl ExtratorFluxo {
    fn new(n_fft: usize, taxa: u32) -> Self {
        let janela = crate::fft::janela_hann(n_fft);
        let soma: f32 = janela.iter().sum();
        let metade = n_fft / 2;
        let bin_de = |hz: f32| ((hz * n_fft as f32 / taxa as f32).round() as usize).min(metade);
        let l0 = 1usize;
        let l1 = bin_de(250.0).max(l0 + 1).min(metade - 1);
        let l2 = bin_de(2000.0).max(l1 + 1).min(metade);
        let l3 = bin_de(11000.0).max(l2 + 1).min(metade + 1);
        ExtratorFluxo {
            fft: Fft::new(n_fft),
            janela,
            re: vec![0.0; n_fft],
            im: vec![0.0; n_fft],
            log_ant: vec![0.0; metade + 1],
            limites: [l0, l1, l2, l3],
            escala_mag: 2.0 / soma.max(1e-9),
            tem_anterior: false,
        }
    }

    fn reiniciar(&mut self) {
        self.tem_anterior = false;
        self.log_ant.iter_mut().for_each(|v| *v = 0.0);
    }

    /// Fluxo espectral médio por banda (grave, médio, agudo) do quadro em relação ao anterior. Não aloca.
    fn processar(&mut self, quadro: &[f32]) -> [f32; 3] {
        let n = self.re.len();
        for i in 0..n {
            let x = quadro.get(i).copied().unwrap_or(0.0);
            self.re[i] = x * self.janela[i];
            self.im[i] = 0.0;
        }
        self.fft.processar(&mut self.re, &mut self.im);
        let mut fluxo = [0.0f32; 3];
        for (b, f) in fluxo.iter_mut().enumerate() {
            let (a, z) = (self.limites[b], self.limites[b + 1]);
            let mut soma = 0.0f32;
            for k in a..z {
                let mag = (self.re[k] * self.re[k] + self.im[k] * self.im[k]).sqrt() * self.escala_mag;
                let l = (1.0 + GAMA_LOG * mag).ln();
                if self.tem_anterior {
                    let d = l - self.log_ant[k];
                    if d > 0.0 {
                        soma += d;
                    }
                }
                self.log_ant[k] = l;
            }
            *f = soma / (z - a).max(1) as f32;
        }
        self.tem_anterior = true;
        fluxo
    }
}

/// Hop (amostras) e tamanho da FFT para uma taxa e um hop em ms.
fn geometria_stft(taxa: u32, hop_ms: f32) -> (usize, usize) {
    let hop = ((taxa as f32 * hop_ms / 1000.0).round() as usize).max(1);
    let n_fft = proxima_potencia_de_dois(hop * 2).max(512);
    (hop, n_fft)
}

// ---------------------------------------------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------------------------------------------

/// Média móvel centrada (±`raio` amostras), com bordas pela contagem real.
fn media_movel(x: &[f32], raio: usize) -> Vec<f32> {
    let n = x.len();
    let mut acum = Vec::with_capacity(n + 1);
    acum.push(0.0f64);
    for v in x {
        let ultimo = *acum.last().unwrap_or(&0.0);
        acum.push(ultimo + *v as f64);
    }
    (0..n)
        .map(|i| {
            let a = i.saturating_sub(raio);
            let z = (i + raio + 1).min(n);
            ((acum[z] - acum[a]) / (z - a) as f64) as f32
        })
        .collect()
}

fn mediana(valores: &[f32]) -> f32 {
    let mut v: Vec<f32> = valores.iter().copied().filter(|x| x.is_finite()).collect();
    if v.is_empty() {
        return 0.0;
    }
    v.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let m = v.len() / 2;
    if v.len() % 2 == 1 {
        v[m]
    } else {
        0.5 * (v[m - 1] + v[m])
    }
}

/// Autocorrelação interpolada linearmente num atraso fracionário.
fn acf_interp(r: &[f32], lag: f32) -> f32 {
    if lag < 0.0 {
        return 0.0;
    }
    let i = lag.floor() as usize;
    if i + 1 >= r.len() {
        return 0.0;
    }
    let f = lag - i as f32;
    r[i] * (1.0 - f) + r[i + 1] * f
}

/// Autocorrelação de `seg` para atrasos `0..destino.len()`. Não aloca.
fn autocorrelacao(seg: &[f32], destino: &mut [f32]) {
    let n = seg.len();
    for (lag, d) in destino.iter_mut().enumerate() {
        if lag >= n {
            *d = 0.0;
            continue;
        }
        let mut s = 0.0f32;
        for k in 0..n - lag {
            s += seg[k] * seg[k + lag];
        }
        *d = s;
    }
}

/// Pontuação da grade a partir da autocorrelação normalizada: pente com fundamental + 2º múltiplo do período.
fn pontuar_grade(r: &[f32], lags: &[f32; NUM_BINS_TEMPO], peso: f32, destino: &mut [f32; NUM_BINS_TEMPO]) {
    let r0 = r.first().copied().unwrap_or(0.0);
    if r0 <= 1e-9 {
        return;
    }
    for j in 0..NUM_BINS_TEMPO {
        let s = acf_interp(r, lags[j]) + 0.5 * acf_interp(r, 2.0 * lags[j]);
        destino[j] += peso * (s / r0).max(0.0);
    }
}

/// Custo de observação `-ln P(onset|b)` (distribuição aguçada com prior perceptivo).
fn custo_observacao(score: &[f32; NUM_BINS_TEMPO], prior: &[f32; NUM_BINS_TEMPO], destino: &mut [f32; NUM_BINS_TEMPO]) {
    let mut maximo = 0.0f32;
    for j in 0..NUM_BINS_TEMPO {
        maximo = maximo.max(score[j] * prior[j]);
    }
    if maximo <= 1e-9 {
        destino.iter_mut().for_each(|c| *c = 0.0);
        return;
    }
    let mut soma = 0.0f32;
    for j in 0..NUM_BINS_TEMPO {
        let q = score[j] * prior[j] / maximo;
        let p = q * q + 0.01;
        destino[j] = p;
        soma += p;
    }
    for c in destino.iter_mut() {
        *c = -(*c / soma).ln();
    }
}

/// Refina uma posição da grade: sobe até o máximo local (±2) e interpola parabolicamente.
fn refinar_pico(score: &[f32; NUM_BINS_TEMPO], j: usize) -> f32 {
    let lo = j.saturating_sub(2);
    let hi = (j + 2).min(NUM_BINS_TEMPO - 1);
    let mut melhor = j.min(NUM_BINS_TEMPO - 1);
    for k in lo..=hi {
        if score[k] > score[melhor] {
            melhor = k;
        }
    }
    if melhor == 0 || melhor == NUM_BINS_TEMPO - 1 {
        return melhor as f32;
    }
    let (a, b, c) = (score[melhor - 1], score[melhor], score[melhor + 1]);
    let den = a - 2.0 * b + c;
    if den >= -1e-12 {
        return melhor as f32;
    }
    melhor as f32 + (0.5 * (a - c) / den).clamp(-0.5, 0.5)
}

/// Confiança de um quadro do tempograma: proeminência do pico.
fn proeminencia(score: &[f32; NUM_BINS_TEMPO]) -> f32 {
    let mut maximo = 0.0f32;
    let mut soma = 0.0f32;
    for s in score.iter() {
        maximo = maximo.max(*s);
        soma += *s;
    }
    if maximo <= 1e-9 {
        return 0.0;
    }
    let media = soma / NUM_BINS_TEMPO as f32;
    ((maximo - media) / maximo).clamp(0.0, 1.0)
}

/// Interpola o BPM da curva no instante `t` (pontos em ordem crescente de tempo).
fn bpm_em(pontos: &[PontoTempo], t: f32) -> f32 {
    if pontos.is_empty() {
        return BPM_PRIOR;
    }
    let i = pontos.partition_point(|p| p.tempo_s < t);
    if i == 0 {
        return pontos[0].bpm;
    }
    if i >= pontos.len() {
        return pontos[pontos.len() - 1].bpm;
    }
    let (a, b) = (pontos[i - 1], pontos[i]);
    let dt = b.tempo_s - a.tempo_s;
    if dt <= 1e-6 {
        return b.bpm;
    }
    let f = (t - a.tempo_s) / dt;
    (a.bpm.log2() * (1.0 - f) + b.bpm.log2() * f).exp2()
}

// ---------------------------------------------------------------------------------------------------------------
// Análise offline
// ---------------------------------------------------------------------------------------------------------------

/// Envelope de onsets normalizado (um valor por quadro de `hop` amostras).
struct EnvelopeOnsets {
    valores: Vec<f32>,
    taxa_quadros: f32,
}

fn calcular_envelope(amostras: &[f32], taxa: u32, cfg: &RubatoConfig) -> EnvelopeOnsets {
    let (hop, n_fft) = geometria_stft(taxa, cfg.hop_ms);
    let taxa_quadros = taxa as f32 / hop as f32;
    let mut extrator = ExtratorFluxo::new(n_fft, taxa);
    let n_quadros = amostras.len() / hop + 1;
    // O quadro i cobre [i·hop − 3N/4, i·hop + N/4): o pico do fluxo de um ataque cai perto de i·hop.
    let atraso = (3 * n_fft / 4) as isize;
    let mut quadro = vec![0.0f32; n_fft];
    let mut bandas: Vec<[f32; 3]> = Vec::with_capacity(n_quadros);
    for i in 0..n_quadros {
        let inicio = (i * hop) as isize - atraso;
        for (k, q) in quadro.iter_mut().enumerate() {
            let idx = inicio + k as isize;
            *q = if idx >= 0 && (idx as usize) < amostras.len() {
                let v = amostras[idx as usize];
                if v.is_finite() {
                    v
                } else {
                    0.0
                }
            } else {
                0.0
            };
        }
        bandas.push(extrator.processar(&quadro));
    }

    // Cada banda pesa igual (normalizada pela própria média), sem amplificar bandas quase vazias.
    let mut medias = [0.0f32; 3];
    for f in &bandas {
        for b in 0..3 {
            medias[b] += f[b];
        }
    }
    for m in medias.iter_mut() {
        *m /= n_quadros.max(1) as f32;
    }
    let maior = medias.iter().fold(0.0f32, |a, b| a.max(*b));
    let mut den = [0.0f32; 3];
    for b in 0..3 {
        den[b] = medias[b].max(0.05 * maior).max(1e-12);
    }
    let fluxo: Vec<f32> = bandas
        .iter()
        .map(|f| (f[0] / den[0] + f[1] / den[1] + f[2] / den[2]) / 3.0)
        .collect();

    EnvelopeOnsets {
        valores: normalizar_adaptativo(&fluxo, taxa_quadros),
        taxa_quadros,
    }
}

/// Remove a linha de base local (±0,1 s), normaliza pela escala local (±1,5 s) e suaviza levemente.
fn normalizar_adaptativo(fluxo: &[f32], taxa_quadros: f32) -> Vec<f32> {
    if fluxo.is_empty() {
        return Vec::new();
    }
    let base = media_movel(fluxo, ((0.1 * taxa_quadros).round() as usize).max(1));
    let d: Vec<f32> = fluxo.iter().zip(&base).map(|(f, b)| (f - b).max(0.0)).collect();
    let escala = media_movel(&d, ((1.5 * taxa_quadros).round() as usize).max(1));
    let media_global = d.iter().sum::<f32>() / d.len() as f32;
    let piso = (0.1 * media_global).max(1e-9);
    let o: Vec<f32> = d
        .iter()
        .zip(&escala)
        .map(|(v, e)| (v / e.max(piso)).min(TETO_ENVELOPE))
        .collect();
    let n = o.len();
    (0..n)
        .map(|i| {
            let a = if i > 0 { o[i - 1] } else { o[i] };
            let c = if i + 1 < n { o[i + 1] } else { o[i] };
            0.25 * a + 0.5 * o[i] + 0.25 * c
        })
        .collect()
}

/// Tempograma: pontuação da grade a cada passo, confiança e energia do envelope.
struct Tempograma {
    tempos: Vec<f32>,
    scores: Vec<[f32; NUM_BINS_TEMPO]>,
    confianca: Vec<f32>,
    dt: f32,
}

fn calcular_tempograma(env: &EnvelopeOnsets, grade: &GradeTempo) -> Tempograma {
    let o = &env.valores;
    let fr = env.taxa_quadros;
    let n = o.len();
    let passo = ((PASSO_TEMPOGRAMA_S * fr).round() as usize).max(1);
    let lags = grade.lags(fr);
    let lag_max = lags.iter().fold(0.0f32, |a, b| a.max(*b));
    let n_acf = (2.0 * lag_max).ceil() as usize + 3;

    let janelas: Vec<(usize, f32, Vec<f32>)> = JANELAS_S
        .iter()
        .map(|(seg, peso)| {
            let w = ((seg * fr).round() as usize).max((2.2 * lag_max).ceil() as usize).max(8);
            let mut h = vec![0.0f32; w];
            preencher_hann_simetrica(&mut h);
            (w, *peso, h)
        })
        .collect();

    let mut tempos = Vec::new();
    let mut scores = Vec::new();
    let mut energias = Vec::new();
    let mut proem = Vec::new();
    let mut seg = Vec::new();
    let mut r = vec![0.0f32; n_acf];

    let mut c = 0usize;
    while c < n {
        let mut score = [0.0f32; NUM_BINS_TEMPO];
        let mut energia = 0.0f32;
        for (w, peso, hann) in &janelas {
            seg.clear();
            let inicio = c as isize - (*w as isize) / 2;
            let mut soma = 0.0f32;
            for (k, h) in hann.iter().enumerate() {
                let idx = inicio + k as isize;
                let v = if idx >= 0 && (idx as usize) < n { o[idx as usize] } else { 0.0 };
                soma += v;
                seg.push(v * h);
            }
            autocorrelacao(&seg, &mut r);
            pontuar_grade(&r, &lags, *peso, &mut score);
            energia += peso * soma / *w as f32;
        }
        tempos.push(c as f32 / fr);
        proem.push(proeminencia(&score));
        energias.push(energia);
        scores.push(score);
        c += passo;
    }

    let ref_energia = 0.5 * mediana(&energias.iter().copied().filter(|e| *e > 1e-6).collect::<Vec<_>>());
    let confianca = proem
        .iter()
        .zip(&energias)
        .map(|(p, e)| {
            let fator = if ref_energia > 1e-9 { (e / ref_energia).clamp(0.0, 1.0) } else { 0.0 };
            p * fator
        })
        .collect();

    Tempograma {
        tempos,
        scores,
        confianca,
        dt: passo as f32 / fr,
    }
}

/// Viterbi global em `log2(BPM)`. Devolve uma posição da grade por quadro do tempograma.
fn viterbi(tg: &Tempograma, grade: &GradeTempo, cfg: &RubatoConfig) -> Vec<usize> {
    let t_total = tg.scores.len();
    if t_total == 0 {
        return Vec::new();
    }
    let mut trans = vec![0.0f32; NUM_BINS_TEMPO * NUM_BINS_TEMPO];
    preencher_transicoes(grade, cfg, tg.dt, &mut trans);

    let mut obs = [0.0f32; NUM_BINS_TEMPO];
    let mut custo = [0.0f32; NUM_BINS_TEMPO];
    custo_observacao(&tg.scores[0], &grade.prior, &mut custo);
    let mut volta: Vec<[u16; NUM_BINS_TEMPO]> = vec![[0u16; NUM_BINS_TEMPO]; t_total];

    for t in 1..t_total {
        custo_observacao(&tg.scores[t], &grade.prior, &mut obs);
        let mut novo = [0.0f32; NUM_BINS_TEMPO];
        for j in 0..NUM_BINS_TEMPO {
            let mut melhor = f32::INFINITY;
            let mut arg = j;
            for i in 0..NUM_BINS_TEMPO {
                let c = custo[i] + trans[i * NUM_BINS_TEMPO + j];
                if c < melhor {
                    melhor = c;
                    arg = i;
                }
            }
            novo[j] = melhor + obs[j];
            volta[t][j] = arg as u16;
        }
        let minimo = novo.iter().fold(f32::INFINITY, |a, b| a.min(*b));
        for (c, v) in custo.iter_mut().zip(novo.iter()) {
            *c = v - minimo;
        }
    }

    let mut caminho = vec![0usize; t_total];
    let mut atual = 0usize;
    for j in 1..NUM_BINS_TEMPO {
        if custo[j] < custo[atual] {
            atual = j;
        }
    }
    caminho[t_total - 1] = atual;
    for t in (1..t_total).rev() {
        atual = volta[t][atual] as usize;
        caminho[t - 1] = atual;
    }
    caminho
}

/// Picos do envelope de onsets: (tempo em s, força).
fn detectar_picos(o: &[f32], fr: f32) -> Vec<(f32, f32)> {
    let n = o.len();
    if n < 3 {
        return Vec::new();
    }
    let media = media_movel(o, ((0.5 * fr).round() as usize).max(1));
    let dist_min = ((DISTANCIA_MIN_ONSET_S * fr).ceil() as usize).max(1);
    let mut picos: Vec<(usize, f32)> = Vec::new();
    for i in 1..n - 1 {
        if o[i] > o[i - 1] && o[i] >= o[i + 1] && o[i] > 1.2 * media[i] + 0.25 {
            match picos.last_mut() {
                Some(ultimo) if i - ultimo.0 < dist_min => {
                    if o[i] > ultimo.1 {
                        *ultimo = (i, o[i]);
                    }
                }
                _ => picos.push((i, o[i])),
            }
        }
    }
    picos.into_iter().map(|(i, f)| (i as f32 / fr, f)).collect()
}

/// Fermatas: silêncios entre onsets fortes maiores que `max(limiar, 1,75 × período local)`.
fn detectar_fermatas(picos_fortes: &[(f32, f32)], curva: &[PontoTempo], cfg: &RubatoConfig) -> Vec<(f32, f32)> {
    let mut fermatas = Vec::new();
    for par in picos_fortes.windows(2) {
        let (a, b) = (par[0].0, par[1].0);
        let periodo = 60.0 / bpm_em(curva, (a - PASSO_TEMPOGRAMA_S).max(0.0)).max(1.0);
        let limiar = cfg.limiar_fermata_s.max(FATOR_PERIODO_FERMATA * periodo);
        if b - a > limiar {
            fermatas.push((a, b));
        }
    }
    fermatas
}

/// Batidas: integra a curva de andamento e encaixa cada batida prevista no onset forte mais próximo.
fn extrair_batidas(picos_fortes: &[(f32, f32)], pontos: &[PontoTempo], fermatas: &[(f32, f32)], duracao: f32) -> Vec<f32> {
    let mut batidas = Vec::new();
    let primeiro = match picos_fortes.first() {
        Some(p) => p.0,
        None => return batidas,
    };
    if pontos.is_empty() {
        return batidas;
    }
    let ultimo_onset = picos_fortes.last().map_or(primeiro, |p| p.0);
    batidas.push(primeiro);
    let mut atual = primeiro;
    let mut guarda = 0usize;
    while guarda < 1_000_000 {
        guarda += 1;
        let periodo = 60.0 / bpm_em(pontos, atual).max(1.0);
        let mut alvo = atual + periodo;
        // A batida atual abre uma fermata: a próxima é a retomada.
        if let Some(f) = fermatas
            .iter()
            .find(|f| (f.0 - atual).abs() < 0.3 * periodo || (f.0 > atual && f.0 < alvo && f.1 > alvo))
        {
            alvo = f.1;
        }
        if alvo > duracao {
            break;
        }
        let tol = 0.25 * periodo;
        let inicio = picos_fortes.partition_point(|p| p.0 < alvo - tol);
        let mut melhor: Option<f32> = None;
        for p in &picos_fortes[inicio..] {
            if p.0 > alvo + tol {
                break;
            }
            if melhor.map_or(true, |m| (p.0 - alvo).abs() < (m - alvo).abs()) {
                melhor = Some(p.0);
            }
        }
        // Depois do último ataque não há mais música para marcar.
        if melhor.is_none() && alvo > ultimo_onset + tol {
            break;
        }
        let mut proxima = melhor.unwrap_or(alvo);
        if proxima <= atual + 0.4 * periodo {
            proxima = alvo.max(atual + 0.4 * periodo);
        }
        batidas.push(proxima);
        atual = proxima;
    }
    batidas
}

/// Analisa um áudio inteiro (mono) e devolve curva de andamento, batidas e fermatas.
pub fn analisar_offline(amostras: &[f32], taxa: u32, cfg: &RubatoConfig) -> ResultadoAnalise {
    let cfg = cfg.normalizada();
    if taxa == 0 || amostras.is_empty() {
        return ResultadoAnalise::default();
    }
    let duracao = amostras.len() as f32 / taxa as f32;
    let env = calcular_envelope(amostras, taxa, &cfg);
    let grade = GradeTempo::new(&cfg);
    let tg = calcular_tempograma(&env, &grade);
    let caminho = viterbi(&tg, &grade, &cfg);

    // Curva bruta: posição do Viterbi refinada no pico local da pontuação.
    let mut pontos: Vec<PontoTempo> = caminho
        .iter()
        .enumerate()
        .map(|(t, j)| PontoTempo {
            tempo_s: tg.tempos[t],
            bpm: grade.bpm(refinar_pico(&tg.scores[t], *j)),
            confianca: tg.confianca[t],
            em_fermata: false,
        })
        .collect();

    // Onsets e fermatas.
    let picos = detectar_picos(&env.valores, env.taxa_quadros);
    let forca_ref = mediana(&picos.iter().map(|p| p.1).collect::<Vec<_>>());
    let picos_fortes: Vec<(f32, f32)> = picos.iter().copied().filter(|p| p.1 >= 0.3 * forca_ref).collect();
    let fermatas = detectar_fermatas(&picos_fortes, &pontos, &cfg);

    // Congela o andamento dentro das fermatas.
    for &(a, b) in &fermatas {
        let congelado = bpm_em(&pontos, (a - PASSO_TEMPOGRAMA_S).max(0.0));
        for p in pontos.iter_mut() {
            if p.tempo_s >= a && p.tempo_s < b {
                p.bpm = congelado;
                p.confianca = 0.0;
                p.em_fermata = true;
            }
        }
    }

    // Suavização leve em log2(BPM) (±2 pontos), sem atravessar fermatas.
    let logs: Vec<f32> = pontos.iter().map(|p| p.bpm.log2()).collect();
    let n = pontos.len();
    for i in 0..n {
        if pontos[i].em_fermata {
            continue;
        }
        let mut soma = 0.0f32;
        let mut pesos = 0.0f32;
        let a = i.saturating_sub(2);
        let z = (i + 2).min(n.saturating_sub(1));
        for k in a..=z {
            if pontos[k].em_fermata {
                continue;
            }
            let distancia = (k as isize - i as isize).unsigned_abs() as f32;
            let w = (pontos[k].confianca + 0.05) * (1.0 / (1.0 + distancia));
            soma += w * logs[k];
            pesos += w;
        }
        if pesos > 0.0 {
            pontos[i].bpm = (soma / pesos).exp2();
        }
    }
    for p in pontos.iter_mut() {
        p.bpm = p.bpm.clamp(cfg.bpm_min, cfg.bpm_max);
    }

    let batidas_s = extrair_batidas(&picos_fortes, &pontos, &fermatas, duracao);

    // Estatísticas (fora de fermatas; prefere pontos confiáveis).
    let validos: Vec<&PontoTempo> = pontos.iter().filter(|p| !p.em_fermata).collect();
    let confiaveis: Vec<&PontoTempo> = validos.iter().copied().filter(|p| p.confianca >= 0.2).collect();
    let base: &[&PontoTempo] = if confiaveis.is_empty() { &validos } else { &confiaveis };
    let (mut soma, mut pesos) = (0.0f64, 0.0f64);
    let (mut minimo, mut maximo) = (f32::INFINITY, 0.0f32);
    for p in base {
        let w = (p.confianca as f64).max(0.05);
        soma += w * (p.bpm as f64).log2();
        pesos += w;
        minimo = minimo.min(p.bpm);
        maximo = maximo.max(p.bpm);
    }
    let bpm_medio = if pesos > 0.0 { (soma / pesos).exp2() as f32 } else { 0.0 };
    if !minimo.is_finite() {
        minimo = 0.0;
    }

    ResultadoAnalise {
        pontos,
        batidas_s,
        bpm_medio,
        bpm_min_det: minimo,
        bpm_max_det: maximo,
        fermatas,
    }
}

// ---------------------------------------------------------------------------------------------------------------
// Rastreador em tempo real
// ---------------------------------------------------------------------------------------------------------------

/// Rastreador causal de andamento. Toda a memória é reservada em [`RastreadorTempoReal::new`]:
/// [`RastreadorTempoReal::processar_bloco`] não aloca e pode rodar na thread de áudio.
#[derive(Clone, Debug)]
pub struct RastreadorTempoReal {
    cfg: RubatoConfig,
    taxa: u32,
    hop: usize,
    n_fft: usize,
    taxa_quadros: f32,
    extrator: ExtratorFluxo,

    entrada: Vec<f32>,
    pos_entrada: usize,
    amostras_desde_quadro: usize,
    amostras_totais: u64,
    quadro: Vec<f32>,

    // Normalização adaptativa causal.
    media_banda: [f32; 3],
    base: f32,
    escala: f32,
    escala_longa: f32,
    o_ant: f32,
    o_ant2: f32,
    tem_o_ant: bool,

    // Envelope suavizado em buffer circular.
    onsets: Vec<f32>,
    pos_onsets: usize,
    quadros_validos: usize,
    quadros_totais: u64,
    s_ant: f32,
    s_ant2: f32,
    media_s: f32,
    ultimo_onset_q: Option<u64>,
    num_onsets: u32,

    // Tempograma e filtro.
    grade: GradeTempo,
    lags: [f32; NUM_BINS_TEMPO],
    trans: Vec<f32>,
    janela_quadros: usize,
    hann: Vec<f32>,
    seg: Vec<f32>,
    acf: Vec<f32>,
    n_acf: usize,
    custo: [f32; NUM_BINS_TEMPO],
    score: [f32; NUM_BINS_TEMPO],
    obs: [f32; NUM_BINS_TEMPO],
    quadros_por_passo: usize,
    quadros_desde_analise: usize,
    estado: usize,
    candidato: usize,
    contagem_candidato: u32,
    log_bpm: f32,
    tem_estimativa: bool,
    confianca: f32,
    em_fermata: bool,
}

impl RastreadorTempoReal {
    /// Cria o rastreador para a taxa de amostragem dada. Aloca tudo o que vai usar.
    pub fn new(taxa: u32, cfg: &RubatoConfig) -> Self {
        let cfg = cfg.normalizada();
        let taxa = taxa.max(1000);
        let (hop, n_fft) = geometria_stft(taxa, cfg.hop_ms);
        let taxa_quadros = taxa as f32 / hop as f32;
        // Capacidade para a maior janela possível (bpm_min = 10 → 2,5 períodos de 6 s ficam em 15 s).
        let cap = ((16.0 * taxa_quadros).ceil() as usize).max(64);
        let grade = GradeTempo::new(&cfg);
        let mut r = RastreadorTempoReal {
            cfg,
            taxa,
            hop,
            n_fft,
            taxa_quadros,
            extrator: ExtratorFluxo::new(n_fft, taxa),
            entrada: vec![0.0; n_fft],
            pos_entrada: 0,
            amostras_desde_quadro: 0,
            amostras_totais: 0,
            quadro: vec![0.0; n_fft],
            media_banda: [0.0; 3],
            base: 0.0,
            escala: 0.0,
            escala_longa: 0.0,
            o_ant: 0.0,
            o_ant2: 0.0,
            tem_o_ant: false,
            onsets: vec![0.0; cap],
            pos_onsets: 0,
            quadros_validos: 0,
            quadros_totais: 0,
            s_ant: 0.0,
            s_ant2: 0.0,
            media_s: 0.0,
            ultimo_onset_q: None,
            num_onsets: 0,
            lags: grade.lags(taxa_quadros),
            grade,
            trans: vec![0.0; NUM_BINS_TEMPO * NUM_BINS_TEMPO],
            janela_quadros: 0,
            hann: vec![0.0; cap],
            seg: vec![0.0; cap],
            acf: vec![0.0; 2 * cap + 4],
            n_acf: 0,
            custo: [0.0; NUM_BINS_TEMPO],
            score: [0.0; NUM_BINS_TEMPO],
            obs: [0.0; NUM_BINS_TEMPO],
            quadros_por_passo: ((PASSO_TEMPO_REAL_S * taxa_quadros).round() as usize).max(1),
            quadros_desde_analise: 0,
            estado: 0,
            candidato: 0,
            contagem_candidato: 0,
            log_bpm: BPM_PRIOR.log2(),
            tem_estimativa: false,
            confianca: 0.0,
            em_fermata: false,
        };
        r.configurar_grade();
        r.reiniciar();
        r
    }

    /// Recalcula grade, atrasos, transições e janela a partir de `self.cfg` (sem alocar).
    fn configurar_grade(&mut self) {
        self.grade = GradeTempo::new(&self.cfg);
        self.lags = self.grade.lags(self.taxa_quadros);
        let dt = self.quadros_por_passo as f32 / self.taxa_quadros;
        preencher_transicoes(&self.grade, &self.cfg, dt, &mut self.trans);
        let lag_max = self.lags.iter().fold(0.0f32, |a, b| a.max(*b));
        let cap = self.onsets.len();
        self.janela_quadros = ((JANELA_TEMPO_REAL_S * self.taxa_quadros).round() as usize)
            .max((2.2 * lag_max).ceil() as usize)
            .min(cap);
        self.n_acf = ((2.0 * lag_max).ceil() as usize + 3).min(self.acf.len());
    }

    /// Troca a configuração sem alocar. `hop_ms` é fixado na construção e ignorado aqui.
    pub fn atualizar_config(&mut self, cfg: &RubatoConfig) {
        let mut nova = cfg.normalizada();
        nova.hop_ms = self.cfg.hop_ms;
        if nova == self.cfg {
            return;
        }
        let mudou_grade = nova.bpm_min != self.cfg.bpm_min || nova.bpm_max != self.cfg.bpm_max;
        self.cfg = nova;
        self.configurar_grade();
        if mudou_grade {
            self.custo = [0.0; NUM_BINS_TEMPO];
            if self.tem_estimativa {
                let bpm = self.log_bpm.exp2().clamp(self.cfg.bpm_min, self.cfg.bpm_max);
                self.log_bpm = bpm.log2();
                self.estado = self.grade.posicao(bpm).round() as usize;
            }
        }
    }

    /// Configuração em uso.
    pub fn config(&self) -> &RubatoConfig {
        &self.cfg
    }

    /// Volta ao estado inicial (sem alocar).
    pub fn reiniciar(&mut self) {
        self.extrator.reiniciar();
        self.entrada.iter_mut().for_each(|v| *v = 0.0);
        self.pos_entrada = 0;
        self.amostras_desde_quadro = 0;
        self.amostras_totais = 0;
        self.media_banda = [0.0; 3];
        self.base = 0.0;
        self.escala = 0.0;
        self.escala_longa = 0.0;
        self.o_ant = 0.0;
        self.o_ant2 = 0.0;
        self.tem_o_ant = false;
        self.onsets.iter_mut().for_each(|v| *v = 0.0);
        self.pos_onsets = 0;
        self.quadros_validos = 0;
        self.quadros_totais = 0;
        self.s_ant = 0.0;
        self.s_ant2 = 0.0;
        self.media_s = 0.0;
        self.ultimo_onset_q = None;
        self.num_onsets = 0;
        self.custo = [0.0; NUM_BINS_TEMPO];
        self.score = [0.0; NUM_BINS_TEMPO];
        self.quadros_desde_analise = 0;
        self.estado = self.grade.posicao(BPM_PRIOR).round() as usize;
        self.candidato = self.estado;
        self.contagem_candidato = 0;
        self.log_bpm = BPM_PRIOR.clamp(self.cfg.bpm_min, self.cfg.bpm_max).log2();
        self.tem_estimativa = false;
        self.confianca = 0.0;
        self.em_fermata = false;
    }

    /// Último andamento estimado (BPM).
    pub fn bpm_atual(&self) -> f32 {
        self.log_bpm.exp2()
    }

    /// Confiança da última estimativa (0..1).
    pub fn confianca(&self) -> f32 {
        self.confianca
    }

    /// Verdadeiro enquanto uma fermata congela o andamento.
    pub fn em_fermata(&self) -> bool {
        self.em_fermata
    }

    /// Já existe estimativa (passou o aquecimento de ~1,5 s com onsets)?
    pub fn tem_estimativa(&self) -> bool {
        self.tem_estimativa
    }

    /// Taxa de amostragem em uso.
    pub fn taxa(&self) -> u32 {
        self.taxa
    }

    /// Alimenta um bloco mono. Devolve o último ponto calculado neste bloco (um a cada ~50 ms), se houver.
    /// Não aloca.
    pub fn processar_bloco(&mut self, amostras: &[f32]) -> Option<PontoTempo> {
        let mut saida = None;
        let n = self.entrada.len();
        for &x in amostras {
            self.entrada[self.pos_entrada] = if x.is_finite() { x } else { 0.0 };
            self.pos_entrada += 1;
            if self.pos_entrada >= n {
                self.pos_entrada = 0;
            }
            self.amostras_totais += 1;
            self.amostras_desde_quadro += 1;
            if self.amostras_desde_quadro >= self.hop {
                self.amostras_desde_quadro = 0;
                if let Some(p) = self.processar_quadro() {
                    saida = Some(p);
                }
            }
        }
        saida
    }

    fn alfa(&self, tau_s: f32) -> f32 {
        1.0 - (-1.0 / (tau_s * self.taxa_quadros)).exp()
    }

    fn processar_quadro(&mut self) -> Option<PontoTempo> {
        let n = self.n_fft;
        for k in 0..n {
            let mut idx = self.pos_entrada + k;
            if idx >= n {
                idx -= n;
            }
            self.quadro[k] = self.entrada[idx];
        }
        let f = self.extrator.processar(&self.quadro);

        // Normalização por banda (média lenta, ~4 s).
        let a_lenta = self.alfa(4.0);
        let maior = self.media_banda.iter().fold(0.0f32, |a, b| a.max(*b));
        let mut soma = 0.0f32;
        for b in 0..3 {
            if self.media_banda[b] <= 1e-12 {
                self.media_banda[b] = f[b];
            }
            self.media_banda[b] += a_lenta * (f[b] - self.media_banda[b]);
            let den = self.media_banda[b].max(0.05 * maior).max(1e-12);
            soma += f[b] / den;
        }
        let fluxo = soma / 3.0;

        // Linha de base (~0,1 s) e escala local (~1,5 s), como no modo offline.
        let d = (fluxo - self.base).max(0.0);
        self.base += self.alfa(0.1) * (fluxo - self.base);
        self.escala += self.alfa(1.5) * (d - self.escala);
        self.escala_longa += self.alfa(10.0) * (d - self.escala_longa);
        let piso = (0.1 * self.escala_longa).max(1e-9);
        let o = (d / self.escala.max(piso)).min(TETO_ENVELOPE);

        // Suavização [¼ ½ ¼] com um quadro de atraso.
        if !self.tem_o_ant {
            self.o_ant = o;
            self.o_ant2 = o;
            self.tem_o_ant = true;
        }
        let s = 0.25 * self.o_ant2 + 0.5 * self.o_ant + 0.25 * o;
        self.o_ant2 = self.o_ant;
        self.o_ant = o;

        let cap = self.onsets.len();
        self.onsets[self.pos_onsets] = s;
        self.pos_onsets += 1;
        if self.pos_onsets >= cap {
            self.pos_onsets = 0;
        }
        self.quadros_validos = (self.quadros_validos + 1).min(cap);
        self.quadros_totais += 1;

        // Detecção de pico (no quadro anterior ao atual).
        let limiar = 1.2 * self.media_s + 0.25;
        if self.s_ant > self.s_ant2 && self.s_ant >= s && self.s_ant > limiar {
            let q = self.quadros_totais - 1;
            let dist_min = ((DISTANCIA_MIN_ONSET_S * self.taxa_quadros).ceil() as u64).max(1);
            let longe = self.ultimo_onset_q.map_or(true, |u| q.saturating_sub(u) >= dist_min);
            if longe {
                self.ultimo_onset_q = Some(q);
                self.num_onsets = self.num_onsets.saturating_add(1);
                if self.em_fermata {
                    // Retomada: sai da fermata e deixa o filtro ressincronizar.
                    self.em_fermata = false;
                }
            }
        }
        self.media_s += self.alfa(0.5) * (s - self.media_s);
        self.s_ant2 = self.s_ant;
        self.s_ant = s;

        self.quadros_desde_analise += 1;
        if self.quadros_desde_analise < self.quadros_por_passo {
            return None;
        }
        self.quadros_desde_analise = 0;
        self.analisar()
    }

    /// Tempo (s) do quadro mais recente do envelope.
    fn tempo_atual(&self) -> f32 {
        let fim = self.amostras_totais as f64 - (self.n_fft / 4) as f64 - self.hop as f64;
        (fim.max(0.0) / self.taxa as f64) as f32
    }

    fn analisar(&mut self) -> Option<PontoTempo> {
        let tempo_s = self.tempo_atual();
        let minimo = (1.5 * self.taxa_quadros) as usize;
        if self.quadros_validos < minimo || self.num_onsets < 2 {
            return None;
        }

        // Fermata: silêncio de onsets maior que max(limiar, 1,75 × período).
        if self.tem_estimativa {
            let periodo = 60.0 / self.bpm_atual();
            let limiar = self.cfg.limiar_fermata_s.max(FATOR_PERIODO_FERMATA * periodo);
            let desde = self
                .ultimo_onset_q
                .map_or(f32::INFINITY, |u| (self.quadros_totais.saturating_sub(u)) as f32 / self.taxa_quadros);
            if desde > limiar {
                self.em_fermata = true;
            }
        }
        if self.em_fermata {
            self.confianca = 0.0;
            return Some(PontoTempo {
                tempo_s,
                bpm: self.bpm_atual(),
                confianca: 0.0,
                em_fermata: true,
            });
        }

        // Segmento com janela de Hann sobre os últimos `w` quadros.
        let cap = self.onsets.len();
        let w = self.janela_quadros.min(self.quadros_validos).max(2);
        preencher_hann_simetrica(&mut self.hann[..w]);
        let inicio = (self.pos_onsets + cap - w) % cap;
        let mut soma = 0.0f32;
        for k in 0..w {
            let mut idx = inicio + k;
            if idx >= cap {
                idx -= cap;
            }
            let v = self.onsets[idx];
            soma += v;
            self.seg[k] = v * self.hann[k];
        }
        let n_acf = self.n_acf;
        autocorrelacao(&self.seg[..w], &mut self.acf[..n_acf]);
        self.score = [0.0; NUM_BINS_TEMPO];
        pontuar_grade(&self.acf[..n_acf], &self.lags, 1.0, &mut self.score);
        custo_observacao(&self.score, &self.grade.prior, &mut self.obs);

        // Filtro progressivo com o mesmo custo do Viterbi.
        let mut novo = [0.0f32; NUM_BINS_TEMPO];
        let mut melhor_j = 0usize;
        for j in 0..NUM_BINS_TEMPO {
            let mut melhor = f32::INFINITY;
            for i in 0..NUM_BINS_TEMPO {
                let c = self.custo[i] + self.trans[i * NUM_BINS_TEMPO + j];
                if c < melhor {
                    melhor = c;
                }
            }
            novo[j] = melhor + self.obs[j];
            if novo[j] < novo[melhor_j] {
                melhor_j = j;
            }
        }
        let minimo_custo = novo[melhor_j];
        for (c, v) in self.custo.iter_mut().zip(novo.iter()) {
            *c = v - minimo_custo;
        }

        // Histerese anti-oitava: um salto ≥ ~×1,74 só vale se persistir ~0,6 s × trava.
        let dt = self.quadros_por_passo as f32 / self.taxa_quadros;
        if !self.tem_estimativa {
            self.estado = melhor_j;
        } else {
            let salto = (melhor_j as f32 - self.estado as f32).abs() * self.grade.passo_log;
            if salto > 0.8 {
                if (melhor_j as isize - self.candidato as isize).abs() <= 2 {
                    self.contagem_candidato += 1;
                } else {
                    self.candidato = melhor_j;
                    self.contagem_candidato = 1;
                }
                let necessario = ((0.2 + 1.2 * self.cfg.trava_oitava) / dt).ceil() as u32;
                if self.contagem_candidato >= necessario.max(1) {
                    self.estado = melhor_j;
                    self.contagem_candidato = 0;
                }
            } else {
                self.estado = melhor_j;
                self.contagem_candidato = 0;
            }
        }

        let alvo = self.grade.bpm(refinar_pico(&self.score, self.estado)).log2();
        if self.tem_estimativa {
            let a = 1.0 - (-dt / 0.3).exp();
            self.log_bpm += a * (alvo - self.log_bpm);
        } else {
            self.log_bpm = alvo;
            self.tem_estimativa = true;
        }

        let energia = soma / w as f32;
        let fator_energia = (energia / 0.05).clamp(0.0, 1.0);
        self.confianca = proeminencia(&self.score) * fator_energia;

        Some(PontoTempo {
            tempo_s,
            bpm: self.bpm_atual(),
            confianca: self.confianca,
            em_fermata: false,
        })
    }
}
