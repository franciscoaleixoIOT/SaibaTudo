# CauxRubato no FL Studio — instalação passo a passo (v0.2.0)

O CauxRubato é um efeito VST3 que **escuta** um sample (piano solo, rubato, ritardandos de 40 %, fermatas) sem
alterar o áudio e manda o BPM detectado para o FL Studio, que muda o andamento do projeto em tempo real.

A partir da v0.2.0 o plugin tem **janela própria** e uma **Saída MIDI Direta**: ele mesmo abre a porta do
loopMIDI pelo Windows. Não é mais preciso configurar a porta de saída MIDI no wrapper do FL Studio (o wrapper VST3
do FL não repassa a saída MIDI do plugin para o "Link to controller" nem para o andamento sem uma porta externa).

```
Sample no Mixer → CauxRubato (janela: porta "loopMIDI Port") → loopMIDI → FL Studio (Input) → andamento do projeto
```

Conteúdo do pacote `CauxRubato-Windows-VST3.zip`:

| Arquivo | Para quê |
| --- | --- |
| `caux_rubato_vst3.vst3/` | o plugin |
| `device_CauxRubato.py` | script de MIDI Controller do FL Studio (opção A) |
| `caux-rubato-cli.exe` | análise offline de `.wav` pela linha de comando (a janela do plugin faz o mesmo) |
| `INSTALL_FL_STUDIO.md` | este guia |

## 0. Instalar o plugin (uma vez)

1. Feche o FL Studio.
2. Copie a pasta inteira `caux_rubato_vst3.vst3` para `C:\Program Files\Common Files\VST3\` (substitua a v0.1.0,
   se existir).
3. Abra o FL Studio → **Options > Manage plugins** → **Find installed plugins**. O CauxRubato aparece em
   *Effects* (fornecedor **Caux**).
4. Coloque o sample numa trilha do Mixer e insira o **CauxRubato** nessa trilha (o áudio passa intacto). A janela
   abre com o medidor **IN** no topo: se ele mexe quando o sample toca, o áudio está chegando ao plugin.

## A janela

| Área | O que mostra / faz |
| --- | --- |
| Cabeçalho | versão, medidor de entrada **IN** (verde/amarelo/vermelho), LED **MIDI TX** (pisca a cada envio) e selo **FERMATA** |
| Visor | BPM atual em fonte grande, barra de confiança, valores `CC16 / CC48` que estão saindo e a **curva de andamento** ao vivo (fermatas em laranja) |
| Conexão com FL Studio | lista de portas MIDI de saída do Windows (`(Desligada)`, `loopMIDI Port`…), **Atualizar portas**, estado da conexão e **Testar MIDI (100 <-> 130 BPM)** |
| Análise (DSP) | BPM Min/Max, Rubato Sensitivity, Octave Lock, Fermata (s), Canal MIDI, Protocolo, Bypass — são os parâmetros do plugin (automação e presets funcionam) |
| Rodapé | **Analisar WAV -> Exportar Tempo Map (.mid)** |

A porta escolhida é salva junto com o projeto do FL Studio.

## Opção A — precisão de 0,001 BPM com o script (recomendado)

1. **loopMIDI:** instale o [loopMIDI](https://www.tobias-erichsen.de/software/loopmidi.html) e crie uma porta
   (botão **+**; o nome padrão é `loopMIDI Port`). Deixe o loopMIDI aberto (ou iniciando com o Windows).
2. **Script:** copie `device_CauxRubato.py` para
   `Documents\Image-Line\FL Studio\Settings\Hardware\CauxRubato\device_CauxRubato.py`.
   No FL Studio, **F10 (MIDI Settings)** → em **Input** selecione `loopMIDI Port`, clique em **Enable** e em
   **Controller type** escolha **CauxRubato Tempo Follower**. (Não precisa ativar a porta em *Output*.)
3. **Plugin:** na janela do CauxRubato, em *Conexão com FL Studio*, escolha `loopMIDI Port` (o estado fica
   `Conectada: loopMIDI Port`). Em **Protocolo**, use `FL Script SysEx (0.001 BPM)` (ou `FL Script 14-bit
   (CC16+48)`, ≈ 0,017 BPM). Clique em **Testar MIDI**: o BPM do FL Studio vai para 100, 130, 100, 130 na hora.

Dê **Play**: depois de ~1,5 s de música o andamento do projeto passa a seguir o sample. Numa fermata o andamento
congela e volta a acompanhar no primeiro ataque da retomada. Em **View > Script output** aparecem as mensagens do
script.

## Opção B — "Link to controller", sem script

1. Instale o loopMIDI e crie a `loopMIDI Port` (passo A.1).
2. Na janela do plugin escolha `loopMIDI Port` e o protocolo **`Link to Controller 7-bit (CC16)`**.
3. No FL Studio, **F10** → **Input** `loopMIDI Port` → **Enable**, com **Controller type** `(generic controller)`.
4. Clique com o botão direito no BPM do FL Studio → **Link to controller...** e, com essa janela aberta, clique em
   **Testar MIDI** no plugin: o FL reconhece o CC 16 na hora.
5. Em **Mapping formula** cole:
   ```
   Input*0.546875+0.01953125
   ```
   O plugin manda 20..300 BPM em 0..127; o andamento do FL vai de 10 a 522 BPM, então a fórmula é
   `(Input*280+10)/512`, que dá 20..300 BPM exatos. A resolução é de ~2,2 BPM — para precisão use a opção A.

## Opção C — offline, sem loopMIDI: tempo map `.mid`

1. Na janela do plugin, clique em **Analisar WAV -> Exportar Tempo Map (.mid)** e escolha o `.wav` (PCM 8/16/24/32
   bits ou float 32/64 bits). A análise usa os parâmetros atuais da janela e mostra o resumo (`BPM min..max`,
   batidas, fermatas).
2. Escolha onde salvar o `.mid` (padrão: `<nome>_tempo_map.mid` na pasta do `.wav`). Cancelar não trava nada.
3. Arraste o `.mid` para a **Playlist** do FL Studio (ou **File > Import > MIDI file**) com a importação de
   andamento marcada. Coloque o sample no início da Playlist (tempo 0): cada batida do áudio cai exatamente numa
   semínima da grade, inclusive nas fermatas.

Pela linha de comando, o mesmo resultado:

```
caux-rubato-cli.exe "C:\caminho\Chopin_Nocturne.wav" --saida "C:\caminho\saida"
```

Opções: `--bpm-min`, `--bpm-max`, `--sensibilidade`, `--trava-oitava`, `--fermata`, `--ppqn`, `--curva`
(`caux-rubato-cli.exe --help`). Gera `tempo_map.mid` e `analise.json`.

## Parâmetros

| Parâmetro | Padrão | O que faz |
| --- | --- | --- |
| BPM Min / BPM Max | 35 / 220 | faixa de andamento procurada |
| Rubato Sensitivity | 65 % | maior = segue variações mais rápidas |
| Octave Lock | 80 % | resistência a pulos ×2 / ÷2 |
| Fermata (s) | 1,2 s | silêncio mínimo para congelar o andamento |
| Canal MIDI | 1 | canal dos CCs |
| Protocolo | FL Script 14-bit | `FL Script 14-bit (CC16+48)` e `FL Script SysEx (0.001 BPM)` para o script; `Link to Controller 7-bit (CC16)` sem script |
| Bypass | off | desliga análise e envio (o medidor IN continua) |

O BPM também continua saindo pelo **VST3 MIDI Out** do plugin (CC 16/48; no protocolo SysEx sai como 14-bit),
para quem preferir rotear pelo wrapper. Se usar os dois caminhos para a mesma porta, o valor chega duas vezes
(é o mesmo número, então não atrapalha).

> **Sem loop de realimentação:** o script só mexe no andamento; ele não reenvia MIDI. Se o FL Studio estiver
> ajustando o *sample* ao andamento (Stretch/Resample no Channel Settings), desligue isso no sample analisado —
> senão o áudio muda junto com o BPM e o rastreador persegue a si mesmo.

## Problemas comuns

- **A janela não mostra a `loopMIDI Port`:** abra o loopMIDI, crie a porta e clique em **Atualizar portas**.
- **Estado "porta não encontrada":** o loopMIDI foi fechado ou a porta mudou de nome; o plugin tenta de novo a
  cada 2 s.
- **Testar MIDI não muda o BPM:** confira em F10 se `loopMIDI Port` está **Enable** em *Input* e o
  *Controller type* (opção A: CauxRubato Tempo Follower; opção B: generic + Link to controller).
- **O medidor IN não mexe:** o plugin não está na trilha do Mixer por onde o sample toca.
- **Pula para o dobro/metade:** aumente **Octave Lock** ou estreite **BPM Min/Max** em volta do andamento esperado.
- **Fermatas demais em música muito lenta:** aumente **Fermata (s)**.
- **Segue devagar demais um rubato muito livre:** aumente **Rubato Sensitivity**.
