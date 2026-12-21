//! FFT radix-2 iterativa (Cooley–Tukey, decimação no tempo) e janela de Hann, em Rust puro.
//!
//! A [`Fft`] pré-calcula os fatores de giro e a tabela de inversão de bits na construção; depois disso
//! [`Fft::processar`] trabalha só sobre os buffers recebidos, sem alocar — pode rodar na thread de áudio.

use std::f64::consts::PI;

/// Transformada rápida de Fourier complexa de tamanho fixo (potência de dois).
#[derive(Clone, Debug)]
pub struct Fft {
    n: usize,
    cos: Vec<f32>,
    sin: Vec<f32>,
    inv_bits: Vec<u32>,
}

impl Fft {
    /// Cria uma FFT de tamanho `n` (potência de dois, `n >= 2`).
    ///
    /// # Panics
    /// Se `n` não for potência de dois ou for menor que 2.
    pub fn new(n: usize) -> Self {
        assert!(
            n >= 2 && n.is_power_of_two(),
            "o tamanho da FFT precisa ser potência de dois >= 2 (recebido {n})"
        );
        let metade = n / 2;
        let mut cos = Vec::with_capacity(metade);
        let mut sin = Vec::with_capacity(metade);
        for k in 0..metade {
            let angulo = -2.0 * PI * k as f64 / n as f64;
            cos.push(angulo.cos() as f32);
            sin.push(angulo.sin() as f32);
        }
        let bits = n.trailing_zeros();
        let inv_bits = (0..n as u32).map(|i| i.reverse_bits() >> (32 - bits)).collect();
        Fft {
            n,
            cos,
            sin,
            inv_bits,
        }
    }

    /// Tamanho da transformada.
    pub fn tamanho(&self) -> usize {
        self.n
    }

    /// FFT direta, no lugar. `re` e `im` precisam ter exatamente [`Fft::tamanho`] elementos.
    pub fn processar(&self, re: &mut [f32], im: &mut [f32]) {
        let n = self.n;
        assert!(re.len() == n && im.len() == n, "buffers da FFT com tamanho errado");

        for i in 0..n {
            let j = self.inv_bits[i] as usize;
            if j > i {
                re.swap(i, j);
                im.swap(i, j);
            }
        }

        let mut tam = 2;
        while tam <= n {
            let metade = tam / 2;
            let passo = n / tam;
            let mut inicio = 0;
            while inicio < n {
                for k in 0..metade {
                    let wr = self.cos[k * passo];
                    let wi = self.sin[k * passo];
                    let a = inicio + k;
                    let b = a + metade;
                    let xr = re[b] * wr - im[b] * wi;
                    let xi = re[b] * wi + im[b] * wr;
                    re[b] = re[a] - xr;
                    im[b] = im[a] - xi;
                    re[a] += xr;
                    im[a] += xi;
                }
                inicio += tam;
            }
            tam <<= 1;
        }
    }
}

/// Janela de Hann periódica de `n` pontos (a forma certa para STFT com sobreposição).
pub fn janela_hann(n: usize) -> Vec<f32> {
    if n <= 1 {
        return vec![1.0; n];
    }
    (0..n)
        .map(|i| (0.5 - 0.5 * (2.0 * PI * i as f64 / n as f64).cos()) as f32)
        .collect()
}

/// Janela de Hann simétrica de `n` pontos, escrita num buffer já existente (sem alocar).
pub fn preencher_hann_simetrica(destino: &mut [f32]) {
    let n = destino.len();
    if n <= 1 {
        destino.iter_mut().for_each(|v| *v = 1.0);
        return;
    }
    let den = (n - 1) as f64;
    for (i, v) in destino.iter_mut().enumerate() {
        *v = (0.5 - 0.5 * (2.0 * PI * i as f64 / den).cos()) as f32;
    }
}

/// Menor potência de dois maior ou igual a `n` (mínimo 2).
pub fn proxima_potencia_de_dois(n: usize) -> usize {
    n.max(2).next_power_of_two()
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn fft_de_senoide_concentra_energia_no_bin_certo() {
        let n = 256;
        let fft = Fft::new(n);
        let mut re: Vec<f32> = (0..n)
            .map(|i| (2.0 * PI * 8.0 * i as f64 / n as f64).cos() as f32)
            .collect();
        let mut im = vec![0.0f32; n];
        fft.processar(&mut re, &mut im);
        let mag: Vec<f32> = re.iter().zip(&im).map(|(r, i)| (r * r + i * i).sqrt()).collect();
        assert!((mag[8] - n as f32 / 2.0).abs() < 1e-2);
        assert!((mag[n - 8] - n as f32 / 2.0).abs() < 1e-2);
        for (k, m) in mag.iter().enumerate() {
            if k != 8 && k != n - 8 {
                assert!(*m < 1e-2, "vazamento no bin {k}: {m}");
            }
        }
    }

    #[test]
    fn fft_bate_com_dft_direta() {
        let n = 64;
        let fft = Fft::new(n);
        let sinal: Vec<f32> = (0..n).map(|i| ((i * 7 % 13) as f32 - 6.0) / 6.0).collect();
        let mut re = sinal.clone();
        let mut im = vec![0.0f32; n];
        fft.processar(&mut re, &mut im);
        for k in 0..n {
            let (mut dr, mut di) = (0.0f64, 0.0f64);
            for (t, x) in sinal.iter().enumerate() {
                let a = -2.0 * PI * (k * t) as f64 / n as f64;
                dr += *x as f64 * a.cos();
                di += *x as f64 * a.sin();
            }
            assert!((re[k] as f64 - dr).abs() < 1e-3);
            assert!((im[k] as f64 - di).abs() < 1e-3);
        }
    }

    #[test]
    fn hann_tem_bordas_zeradas_e_pico_no_centro() {
        let w = janela_hann(8);
        assert!(w[0].abs() < 1e-6);
        assert!((w[4] - 1.0).abs() < 1e-6);
        let mut s = vec![0.0f32; 9];
        preencher_hann_simetrica(&mut s);
        assert!(s[0].abs() < 1e-6 && s[8].abs() < 1e-6 && (s[4] - 1.0).abs() < 1e-6);
        assert_eq!(proxima_potencia_de_dois(441 * 2), 1024);
    }
}
