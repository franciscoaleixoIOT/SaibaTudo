# CauxRubato no FL Studio — instalação passo a passo

O CauxRubato é um efeito VST3 que **escuta** um sample (piano solo, rubato, ritardandos de 40 %, fermatas) sem
alterar o áudio e manda o BPM detectado pela saída MIDI do plugin. Um script de controlador do FL Studio recebe esse
BPM e muda o andamento do projeto em tempo real.

```
Sample no Mixer → CauxRubato (VST3) → MIDI Out → loopMIDI → device_CauxRubato.py → andamento do projeto
```

Conteúdo do pacote `CauxRubato-Windows-VST3.zip`:

| Arquivo | Para quê |
| --- | --- |
| `caux_rubato_vst3.vst3/` | o plugin |
| `device_CauxRubato.py` | script de MIDI Controller do FL Studio |
| `caux-rubato-cli.exe` | análise offline de `.wav` → `tempo_map.mid` + `analise.json` |
| `INSTALL_FL_STUDIO.md` | este guia |

## 1. Copiar o `.vst3`

1. Feche o FL Studio.
2. Copie a pasta inteira `caux_rubato_vst3.vst3` para `C:\Program Files\Common Files\VST3\`.
3. Abra o FL Studio → **Options > Manage plugins** → **Find installed plugins**. O CauxRubato aparece em
   *Effects* (fornecedor **Caux**). Marque a estrela para ele aparecer nos favoritos.

## 2. Instalar o loopMIDI e o script

1. Instale o [loopMIDI](https://www.tobias-erichsen.de/software/loopmidi.html) e crie uma porta com o nome
   `CauxRubato` (botão **+**). Deixe o loopMIDI aberto (ou configurado para iniciar com o Windows).
2. Crie a pasta e copie o script:
   ```
   Documents\Image-Line\FL Studio\Settings\Hardware\CauxRubato\device_CauxRubato.py
   ```
3. No FL Studio: **Options > MIDI settings**.
   - Em **Input**, selecione a porta `CauxRubato` do loopMIDI, clique em **Enable** e, em **Controller type**,
     escolha **CauxRubato Tempo Follower**.
   - Em **Output**, selecione a mesma porta `CauxRubato` e dê a ela um **Port** (por exemplo `10`).
4. Abra **View > Script output**: deve aparecer `[CauxRubato] pronto: CC 16 (MSB) + CC 48 (LSB) ...`.

## 3. Configurar a saída MIDI no Wrapper do plugin

1. Coloque o sample numa trilha do Mixer e insira o **CauxRubato** nessa trilha (o áudio passa intacto).
2. No wrapper do plugin, abra o menu (engrenagem / **Settings** do wrapper) → **MIDI** → **Output port** e use o
   **mesmo número de porta** escolhido no passo 2.3 (ex.: `10`). Assim o CC que o plugin envia sai pelo loopMIDI
   e volta para o script.
3. Ajuste os parâmetros no editor genérico:

| Parâmetro | Padrão | O que faz |
| --- | --- | --- |
| BPM Min / BPM Max | 35 / 220 | faixa de andamento procurada |
| Rubato Sensitivity | 65 % | maior = segue variações mais rápidas |
| Octave Lock | 80 % | resistência a pulos ×2 / ÷2 |
| Fermata Threshold | 1,2 s | silêncio mínimo para congelar o andamento |
| MIDI Channel | 1 | canal dos CCs |
| Protocol | FL Script 14-bit | `FL Script 14-bit (CC16+CC48)` para o script; `Link to Controller 7-bit (CC16)` sem script |
| Bypass | off | desliga análise e envio |
| Detected BPM / Confidence / Fermata | — | só leitura (o FL atualiza o texto quando redesenha o editor) |

4. Dê **Play**. Depois de ~1,5 s de música o andamento do projeto passa a seguir o sample. Numa fermata o
   andamento congela e volta a acompanhar no primeiro ataque da retomada.

> **Sem loop de realimentação:** o script só mexe no andamento; ele não reenvia MIDI. Se o FL Studio estiver
> ajustando o *sample* ao andamento (Stretch/Resample no Channel Settings), desligue isso no sample analisado —
> senão o áudio muda junto com o BPM e o rastreador persegue a si mesmo.

### Alternativa sem script: Link to controller (7 bits)

1. Mude **Protocol** para `Link to Controller 7-bit (CC16)`.
2. Clique com o botão direito no andamento do FL Studio → **Link to controller...** → toque o sample até o CC 16 ser
   reconhecido.
3. O valor 0..127 representa 20..300 BPM de forma linear. Como o andamento do FL vai de 10 a 522 BPM, use em
   **Mapping formula**: `Input*0.546875+0.01953`. A resolução é de ~2,2 BPM — para precisão use o script (14 bits).

## 4. Modo offline: arrastar o Tempo Map `.mid`

Para alinhar a grade do FL Studio a uma gravação inteira (sem tempo real):

```
caux-rubato-cli.exe "C:\caminho\Chopin_Nocturne.wav" --saida "C:\caminho\saida"
```

Opções: `--bpm-min`, `--bpm-max`, `--sensibilidade`, `--trava-oitava`, `--fermata`, `--ppqn`, `--curva`
(`caux-rubato-cli.exe --help`). O CLI lê WAV PCM 16/24/32 bits e float 32 bits.

Saídas:
- `tempo_map.mid` — Standard MIDI File (formato 0) com um evento de andamento por batida detectada: cada batida do
  áudio cai exatamente numa semínima da grade, inclusive nas fermatas (a semínima "estica"). Com `--curva`, usa a
  curva suavizada a cada 0,25 s.
- `analise.json` — curva de andamento, batidas, fermatas, BPM médio/mín./máx.

No FL Studio: arraste `tempo_map.mid` para a **Playlist** (ou **File > Import > MIDI file**) e marque a importação
de andamento (*Tempo / Import tempo changes*). O FL cria a automação de andamento do projeto; coloque o sample no
início da Playlist (tempo 0) para a grade bater com o áudio.

## Problemas comuns

- **O BPM não muda:** confira em *Script output* se chegam mensagens; confira se a porta de saída do wrapper é a
  mesma da porta de entrada do loopMIDI e se o **Protocol** está em `FL Script 14-bit`.
- **Pula para o dobro/metade:** aumente **Octave Lock** ou estreite **BPM Min/Max** em volta do andamento esperado.
- **Fermatas demais em música muito lenta:** aumente **Fermata Threshold**.
- **Segue devagar demais um rubato muito livre:** aumente **Rubato Sensitivity**.
