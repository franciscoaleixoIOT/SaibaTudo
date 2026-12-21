//! Exports `extern "C"` do núcleo CauxRubato para `wasm32-unknown-unknown` (sem wasm-bindgen).
//!
//! Uso a partir de JavaScript:
//! ```js
//! const { instance } = await WebAssembly.instantiate(bytes, {});
//! const e = instance.exports;
//! const ptr = e.caux_alloc(amostras.length);
//! new Float32Array(e.memory.buffer, ptr, amostras.length).set(amostras);
//! const bpmMedio = e.caux_analisar(ptr, amostras.length, 44100, 35, 220, 0.65, 0.8, 1.2);
//! e.caux_free(ptr, amostras.length);
//! for (let i = 0; i < e.caux_num_pontos(); i++) console.log(e.caux_ponto_tempo(i), e.caux_ponto_bpm(i));
//! ```
//! O último resultado fica guardado no módulo até a próxima chamada de `caux_analisar`.

use std::sync::Mutex;

use caux_rubato_dsp::{analisar_offline, codificar_bpm_fl_cc, ResultadoAnalise, RubatoConfig};

static ULTIMO: Mutex<Option<ResultadoAnalise>> = Mutex::new(None);

fn com_resultado<T>(padrao: T, f: impl FnOnce(&ResultadoAnalise) -> T) -> T {
    match ULTIMO.lock() {
        Ok(guarda) => guarda.as_ref().map_or(padrao, f),
        Err(_) => padrao,
    }
}

/// Versão do núcleo como `maior * 10000 + menor * 100 + correção`.
#[no_mangle]
pub extern "C" fn caux_versao() -> u32 {
    let mut partes = caux_rubato_dsp::VERSAO.split('.').map(|p| p.parse::<u32>().unwrap_or(0));
    let maior = partes.next().unwrap_or(0);
    let menor = partes.next().unwrap_or(0);
    let correcao = partes.next().unwrap_or(0);
    maior * 10_000 + menor * 100 + correcao
}

/// Reserva `n` floats na memória do módulo e devolve o ponteiro.
#[no_mangle]
pub extern "C" fn caux_alloc(n: usize) -> *mut f32 {
    let mut v: Vec<f32> = vec![0.0; n.max(1)];
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// Libera um buffer devolvido por [`caux_alloc`] com o mesmo `n`.
///
/// # Safety
/// `ptr` precisa ter vindo de `caux_alloc(n)` e não pode ser usado depois.
#[no_mangle]
pub unsafe extern "C" fn caux_free(ptr: *mut f32, n: usize) {
    if !ptr.is_null() {
        let n = n.max(1);
        drop(Vec::from_raw_parts(ptr, n, n));
    }
}

/// Analisa `n` amostras mono em `ptr` e devolve o BPM médio (0 se não houver resultado).
///
/// # Safety
/// `ptr` precisa apontar para `n` floats válidos.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn caux_analisar(
    ptr: *const f32,
    n: usize,
    taxa: u32,
    bpm_min: f32,
    bpm_max: f32,
    sensibilidade: f32,
    trava_oitava: f32,
    limiar_fermata_s: f32,
) -> f32 {
    if ptr.is_null() || n == 0 {
        return 0.0;
    }
    let amostras = std::slice::from_raw_parts(ptr, n);
    let cfg = RubatoConfig {
        bpm_min,
        bpm_max,
        sensibilidade_rubato: sensibilidade,
        trava_oitava,
        limiar_fermata_s,
        ..RubatoConfig::default()
    };
    let r = analisar_offline(amostras, taxa, &cfg);
    let medio = r.bpm_medio;
    if let Ok(mut guarda) = ULTIMO.lock() {
        *guarda = Some(r);
    }
    medio
}

/// Número de pontos da curva do último resultado.
#[no_mangle]
pub extern "C" fn caux_num_pontos() -> u32 {
    com_resultado(0, |r| r.pontos.len() as u32)
}

/// Instante (s) do ponto `i`.
#[no_mangle]
pub extern "C" fn caux_ponto_tempo(i: u32) -> f32 {
    com_resultado(0.0, |r| r.pontos.get(i as usize).map_or(0.0, |p| p.tempo_s))
}

/// BPM do ponto `i`.
#[no_mangle]
pub extern "C" fn caux_ponto_bpm(i: u32) -> f32 {
    com_resultado(0.0, |r| r.pontos.get(i as usize).map_or(0.0, |p| p.bpm))
}

/// Confiança do ponto `i`.
#[no_mangle]
pub extern "C" fn caux_ponto_confianca(i: u32) -> f32 {
    com_resultado(0.0, |r| r.pontos.get(i as usize).map_or(0.0, |p| p.confianca))
}

/// 1 se o ponto `i` está numa fermata.
#[no_mangle]
pub extern "C" fn caux_ponto_em_fermata(i: u32) -> u32 {
    com_resultado(0, |r| r.pontos.get(i as usize).map_or(0, |p| p.em_fermata as u32))
}

/// Número de batidas do último resultado.
#[no_mangle]
pub extern "C" fn caux_num_batidas() -> u32 {
    com_resultado(0, |r| r.batidas_s.len() as u32)
}

/// Instante (s) da batida `i`.
#[no_mangle]
pub extern "C" fn caux_batida(i: u32) -> f32 {
    com_resultado(0.0, |r| r.batidas_s.get(i as usize).copied().unwrap_or(0.0))
}

/// Número de fermatas do último resultado.
#[no_mangle]
pub extern "C" fn caux_num_fermatas() -> u32 {
    com_resultado(0, |r| r.fermatas.len() as u32)
}

/// Início (s) da fermata `i`.
#[no_mangle]
pub extern "C" fn caux_fermata_inicio(i: u32) -> f32 {
    com_resultado(0.0, |r| r.fermatas.get(i as usize).map_or(0.0, |f| f.0))
}

/// Fim (s) da fermata `i`.
#[no_mangle]
pub extern "C" fn caux_fermata_fim(i: u32) -> f32 {
    com_resultado(0.0, |r| r.fermatas.get(i as usize).map_or(0.0, |f| f.1))
}

/// Faixa detectada do último resultado: 0 = mínimo, 1 = máximo, outro = médio.
#[no_mangle]
pub extern "C" fn caux_bpm_estatistica(qual: u32) -> f32 {
    com_resultado(0.0, |r| match qual {
        0 => r.bpm_min_det,
        1 => r.bpm_max_det,
        _ => r.bpm_medio,
    })
}

/// BPM → valor de 14 bits do protocolo CC 16/48 (`(msb << 7) | lsb`).
#[no_mangle]
pub extern "C" fn caux_bpm_cc14(bpm: f32) -> u32 {
    let (msb, lsb) = codificar_bpm_fl_cc(bpm);
    ((msb as u32) << 7) | lsb as u32
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn exports_funcionam_no_nativo() {
        let n = 44_100;
        let p = caux_alloc(n);
        let bpm = unsafe {
            let buf = std::slice::from_raw_parts_mut(p, n);
            for (i, v) in buf.iter_mut().enumerate() {
                *v = if i % 22_050 < 200 { 0.5 } else { 0.0 };
            }
            let bpm = caux_analisar(p, n, 44_100, 35.0, 220.0, 0.65, 0.8, 1.2);
            caux_free(p, n);
            bpm
        };
        assert!(bpm.is_finite());
        assert_eq!(caux_bpm_cc14(300.0), 16_383);
        assert_eq!(caux_bpm_cc14(20.0), 0);
        assert!(caux_versao() >= 100);
        let _ = caux_num_pontos();
        assert_eq!(caux_ponto_bpm(u32::MAX), 0.0);
    }
}
