# CauxRubato

Plugin VST3 (Rust + [nih-plug](https://github.com/robbert-vdh/nih-plug)) que acompanha o andamento de samples com
**rubato extremo** — piano solo clássico, ritardandos de 40 %, fermatas — e envia o BPM ao **FL Studio** por MIDI CC,
mudando o andamento do projeto em tempo real. Também há um CLI offline que exporta um tempo map `.mid`.

Instalação no FL Studio: [`fl-studio/INSTALL_FL_STUDIO.md`](fl-studio/INSTALL_FL_STUDIO.md).

## Estrutura

| Caminho | Conteúdo |
| --- | --- |
| `crates/caux-rubato-dsp/` | núcleo DSP em Rust puro, **sem dependências** (nativo e `wasm32-unknown-unknown`): FFT, análise offline (Viterbi), rastreador em tempo real sem alocação, codificação MIDI e SMF; binário `caux-rubato-cli` |
| `crates/caux-rubato-vst3/` | o plugin (`cdylib`, saída MIDI CC, editor genérico do host) |
| `crates/caux-rubato-wasm/` | o mesmo núcleo em WebAssembly com exports `extern "C"` |
| `xtask/` | `nih_plug_xtask` para gerar o bundle `.vst3` |
| `fl-studio/` | script de controlador `device_CauxRubato.py`, testes e guia |

## Como funciona

1. **Onsets:** STFT (hop ~10 ms), fluxo espectral log-comprimido em três bandas (grave < 250 Hz, médio < 2 kHz,
   agudo), cada banda com peso igual; linha de base local (±0,1 s) subtraída e escala local (±1,5 s) normalizada.
2. **Tempograma multirresolução:** autocorrelação com janela de Hann em janelas de 3 s e 6 s, a cada 0,25 s,
   avaliada em 128 posições de `log2(BPM)` entre `bpm_min` e `bpm_max` (pente fundamental + 2º múltiplo).
3. **Viterbi em `log2(BPM)`:** custo `-ln P(onset|b) + λ1·Δb² + λ3·I_oitava` — `λ1` vem de `sensibilidade_rubato`,
   `λ3` de `trava_oitava` (saltos ≥ ×1,74 pagam a multa de oitava). Desacelerações graduais de 40 % passam livres.
4. **Fermatas:** silêncio entre ataques maior que `max(limiar_fermata_s, 1,75 × período local)` congela o
   andamento; a curva ressincroniza no primeiro ataque da retomada.
5. **Batidas:** integração da curva com encaixe de cada batida no ataque mais próximo (±25 % do período).

Em tempo real (`RastreadorTempoReal`) a mesma cadeia roda causalmente: buffer circular de onsets de 3 s, filtro
progressivo com o mesmo custo do Viterbi a cada 50 ms, histerese anti-oitava e congelamento em fermatas — sem
alocar depois de `new()` (o plugin usa `assert_process_allocs` nos builds de debug).

## Protocolos MIDI

| Protocolo | Mensagens | Faixa / resolução |
| --- | --- | --- |
| FL Script 14-bit | CC 16 = MSB, CC 48 = LSB | 20..300 BPM em 0..16383 (≈ 0,017 BPM) |
| Link to Controller 7-bit | CC 16 | 20..300 BPM em 0..127 (≈ 2,2 BPM) |
| SysEx (script e CLI/WASM) | `F0 7D 43 52 b2 b1 b0 F7` | `bpm × 1000` em 21 bits (0,001 BPM) |

## Desenvolvimento

Tudo roda de dentro de `plugins/caux-rubato`:

```sh
cargo test --workspace
cargo run --package xtask --release -- bundle caux_rubato_vst3 --release   # = cargo xtask bundle ... (alias no CI)
cargo build -p caux-rubato-wasm --target wasm32-unknown-unknown --release
cargo run -p caux-rubato-dsp --release --bin caux-rubato-cli -- sample.wav --saida saida/
python -m unittest discover -s fl-studio -p "test_*.py" -v
```

`cargo xtask` precisa do alias `xtask = "run --package xtask --release --"`: o CI define pela variável
`CARGO_ALIAS_XTASK`; localmente, exporte a mesma variável ou crie `.cargo/config.toml` com `[alias]`.
No Windows use o toolchain MSVC: `assert_process_allocs` não funciona com `x86_64-pc-windows-gnu`.

CI: [`.github/workflows/caux-vst3-ci.yml`](../../.github/workflows/caux-vst3-ci.yml) (windows-latest) roda os
testes, gera o bundle, o `.wasm`, o CLI, testa o script e publica `CauxRubato-Windows-VST3.zip` como artifact.
