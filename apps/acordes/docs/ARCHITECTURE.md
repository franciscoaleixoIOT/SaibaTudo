# SaibaTudo Acordes — arquitetura

Site estático (PWA) em HTML, CSS e JavaScript puros, sem dependência em tempo de execução. Tudo o que a tela mostra, menos o texto do Professor IA (função `api/explicar.js`), é
calculado no aparelho por um núcleo determinístico.

```
apps/acordes/
  vercel.json            rotas (/acordes/…), CSP, cabeçalhos e a função `api/explicar.js`
  brand/                 ícone (SVG e PNGs gerados) e fonte Poppins (OFL)
  tools/test_workflows.py  validador de .github/workflows/acordes-*.yml
  web/
    build.mjs, serve.mjs   build para web/dist e servidor local com os cabeçalhos do vercel.json
    tools/                 minify.mjs, gerar_icones.mjs, gerar_manifestos.mjs, medir_gerador.mjs
    src/acordes/
      index.html, offline.html, sw.js, manifest[.<idioma>].webmanifest
      css/base.css, css/app.css
      js/nucleo/           notas, afinacao, cifra, posicoes, identificar, tensao, banco   ← sem DOM, sem rede, sem idioma
      js/i18n/             idiomas.js, index.js, catalogos/{pt-BR,en,es,de,fr}.js
      js/                  prefs, historico, diagrama, audio, banco-local, dom, icons, install, theme-init, app, main
      js/ui/               componentes, acordes, afinacoes, banco, sobre, config
    test/                  12 arquivos, 105 testes; fixtures/ com os gabaritos
```

## Núcleo (`js/nucleo/`)
| Módulo | O que faz |
|---|---|
| `notas.js` | Classes de altura, oitavas científicas (C4 = MIDI 60, A4 = 440 Hz), enarmonia com grafia (a nota do grau: a terça de Ab é C, a de G# é B#), leitura e escrita em letras, sílabas (com ou sem acento) e notação alemã (H/B, -is/-es). |
| `afinacao.js` | Leitor de afinação: qualquer número de cordas (até 18 ordens), ordens duplas ou triplas escritas juntas (`G3G3`), com ou sem oitava (sem oitava: reconhece as predefinidas ou presume oitavas crescentes e avisa), reentrantes. 24 predefinições em 9 instrumentos. Erros com código (`vazia`, `nota`, `oitavas`, `ordem`, `limite`, `faixa`). |
| `cifra.js` | Leitor de cifras brasileiras e internacionais (C7M = Cmaj7, Cm7(b5) = Cm7b5 = Cø, C° = Cdim, sus, add, 6/9, alterações, baixo com barra) e escritor nas duas escritas. Erros com código (`vazia`, `tonica`, `sufixo`, `ambigua`, `naoSuportado`, `baixo`). Recusa o ambíguo em vez de adivinhar: `C7+` e `C2` pedem a forma explícita. |
| `posicoes.js` | Gerador de posições por busca com poda, ordenadas pelo modelo de conforto (abaixo). Casas e capotraste configuráveis. |
| `identificar.js` | Caminho inverso: das casas ao nome do acorde (inversões e acordes incompletos marcados). |
| `tensao.js` | Afinações para um acorde nas cordas soltas e a conta de tensão (abaixo). |
| `banco.js` | Banco de acordes como dado puro: adicionar sem repetir, renomear, mover, apagar, agrupar por afinação, exportar e importar JSON com saneamento (limite de 500 itens). |

## Música (`nucleo/musica.js`, `js/receber.js`, `ui/musica.js`)
O texto vem de quem usa (colar, compartilhar, favorito); o app não busca nada. `analisarMusica` classifica cada linha (acordes, letra,
tablatura, seção), converte ChordPro e devolve os acordes únicos; `transporMusica` e `reescreverPartes` cuidam do tom e das colunas.
A tela desenha a letra com `textContent` e, para cada acorde, a primeira posição de `gerarPosicoes` na afinação em uso. O service
worker atende o POST de `/acordes/compartilhar` sem rede. Regras de classificação: comentário do topo de `nucleo/musica.js`.

## Acervo (`acervo/`, `web/tools/gerar_acervo.mjs`, `js/acervo.js`, `js/acervo/dados.js`)
`apps/acordes/acervo/` é a fonte de verdade: um `.cho` (ChordPro) por música e o `FONTES.md` com autoria, datas, provas e a coluna
"No app". O gerador lê os dois e grava `js/acervo/dados.js` (`ACERVO`: id, título, ano, música, letra, versão, tom, origem, fonte da
letra e o texto só com letra, cifra e marcas de refrão). `js/acervo.js` carrega o pacote por `import()` e faz a busca
(`normalizarBusca`, `buscarNoAcervo`). A tela Música põe o texto da obra no mesmo campo da cifra colada; o que muda é o cabeçalho
da folha (autoria, origem, marca da harmonização, crédito da letra). A pasta `acervo/` e o gerador não vão para a Vercel.

## Áudio (`nucleo/audio/`, `js/audio-analise.js`)
Estimativa de acordes de uma gravação, no aparelho. Núcleo puro: `fft.js` (FFT, janela, mistura para mono, decimação para ~11 kHz),
`croma.js` (picos acima do piso de ruído, desvio de afinação, cromagrama, suavização), `gabaritos.js` (sete tipos de acorde por
cosseno, Viterbi com penalidade de troca, duração mínima), `tom.js` (tom provável e grafia) e `reconhecer.js`, que junta tudo
num gerador de etapas com progresso (`etapasDoReconhecimento`, `reconhecerAcordes`, `reconhecerAcordesAsync`).
`trabalhador.js` é o Web Worker de módulo (mensagens `analisar`/`cancelar`; respostas `progresso`/`resultado`/`erro`).
`js/audio-analise.js` é a ponte com o navegador: `decodificarArquivo` (`decodeAudioData`), `analisarAmostras` (worker com as
amostras transferidas, ou a própria tela em fatias) e `trechosDoResultado` (nomes com ou sem inversão). `analiseDeTrechos`
(`nucleo/musica.js`) transforma os trechos numa música só de acordes, e `ui/musica.js` desenha como desenha a cifra colada.
Nada do áudio é enviado ou guardado; os erros são códigos (`ErroAudio`, `ErroDeAnalise`) que a tela traduz.

## Modelo de conforto
Escrito por extenso no topo de `nucleo/posicoes.js` e resumido na tela Sobre. Custo menor = mais confortável.

**Regras duras** (a posição nem entra): só notas do acorde; presentes as notas exigidas (a quinta justa é opcional em acordes de 4
notas ou mais; com menos cordas do que notas, sai primeiro o menos importante e a tela avisa); no máximo 4 dedos, com pestana do
indicador quando possível; abertura medida em **milímetros** pela escala do instrumento, `d(k) = L·(1 − 2^(−k/12))`, limite de
115 mm e de 5 casas; no máximo uma corda abafada no meio (nenhuma até 4 ordens); com baixo na cifra (C/E), o baixo é a nota mais
grave (se não houver, a busca é refeita sem a exigência e a tela avisa).

**Custo:** dedos (+1 cada), pestana (+0,5 e +0,25 por ordem; ×1,5 em cordas duplas), abertura (leve até 85 mm, forte daí a 115 mm),
dedos apertados em casa estreita, cordas abafadas (meio +3, grave +1, aguda +2,5), cordas soltas (−0,5 cada, perto da pestana),
baixo (tônica 0, quinta +5, terça +7, outra nota +9; em afinação reentrante ou aguda, só 35% da base: +0,9, +1,2, +1,6), notas opcionais ausentes, região do braço
(+0,35 por casa até a 12ª, +1 depois). Os 12 primeiros resultados cobrem regiões diferentes do braço (no máximo 5 por faixa de 4 casas).

**Aferição:** `test/fixtures/gabarito_digitacoes.json` (71 acordes de violão, ukulele, cavaquinho e bandolim, escrito no projeto):
49 saem em 1º lugar, 65 entre os 3 primeiros, 70 entre os 8; o teste trava esses pisos.

**Inversões:** quando a nota mais grave que soa não é a tônica (nem o baixo pedido na cifra), o cartão diz "baixo em Mi (F#m7/E)" e o
texto alternativo do diagrama também (`inversaoDaPosicao` em `diagrama.js`). No violão, em 168 acordes (12 tônicas × 14 tipos), só 1
tem inversão entre as cinco primeiras posições havendo cinco com a tônica no baixo (eram 96 com o peso antigo); o teste aceita até 2.

**Velocidade** (`web/tools/medir_gerador.mjs`, Node 26, 12 cifras por instrumento; mediana / pior): 4 e 5 cordas ≤ 1 ms / ≤ 2 ms;
violão 5,5 / 10 ms; 7 cordas 13 / 43 ms; 8 cordas 14 / 63 ms; 10 cordas 22 / 96 ms; 12 cordas simples 34 / 107 ms; violão de 12
(6 ordens duplas) 3 / 8 ms. Acima de 400 mil nós a busca para e o resultado vem marcado `truncada` (a tela avisa); isso ocorre em
parte das cifras de 7 cordas simples em diante.

**Topo no celular:** até 800 px a barra é compacta, como nos outros apps: o nome do app inteiro (quebra em duas linhas, sem
reticências), controles só com ícone de 40 px, ícone do app de 28 px (some até 380 px) e, até 340 px, sem o botão de instalar.

## Tensão e afinações abertas
Corda ideal: `T = μ·(2·L·f)²`. Com a mesma corda na mesma escala, μ e L se cancelam e `T'/T = 2^(n/6)` para n semitons
(+1 = +12,2 %; −1 = −10,9 %; −4 = −37,0 %). Por isso o app mostra a **variação** por corda sem precisar da massa da corda.

- Padrão: `subirMax = 0` (nunca subir) e `descerMax = 4`. Tetos fixos: subir 2, descer 7.
- Cada ordem vai a uma nota do acorde dentro da faixa; as cordas de uma ordem dupla andam juntas.
- Ordenação: `custo = semitons alterados (soma) + 3 por nota do acorde ausente + 2 se o baixo não fica na ordem mais grave`.
  Com cifra de baixo (C/G), o baixo pedido vale no lugar da tônica.
- A busca percorre por soma de semitons crescente e para com as melhores: resultado exato; orçamento de 200 mil nós (`truncada`).
- Cada candidata traz, por corda: nota de origem, nota nova, semitons e variação percentual; e as notas do acorde que faltam.
- `tensaoNewtons()` existe e é testada, mas a tela não mostra tensão absoluta (falta fonte aberta de densidades: `PENDENCIAS.md`).

## Telas (`js/ui/`)
Rotas: `/acordes/` (Acordes, com "Que acorde é este?"), `/acordes/afinacoes`, `/acordes/banco`, `/acordes/sobre`,
`/acordes/configuracoes`. Estado compartilhável na URL: `?c=<cifra>&a=<afinação>&capo=<n>` e `?lang=<idioma>`.

- `diagrama.js` separa a **descrição** do desenho (lista de formas com classe, testável sem navegador) da criação do SVG. O SVG tem
  `role="img"`, `aria-label` e `<title>` com o texto alternativo: corda a corda, casa, dedo e nota, no idioma.
- `historico.js` é a regra do histórico do campo (sem DOM). `audio.js` toca o acorde com Web Audio (síntese; nenhum arquivo de som).
- Preferências (`prefs.js`): tema (do site), tamanho de texto, idioma, notação, escrita das cifras, rótulo do diagrama (notas, graus
  ou nada), canhoto, som, afinação, escala, capotraste, casas, limites de tensão e os três históricos.

## PWA e segurança
`sw.js`: pré-cache versionado da casca inteira (o app não tem dados nem API), navegação devolve a casca, `/acordes/offline` de
último recurso. CSP: `default-src 'self'`, sem `unsafe-inline`; `connect-src 'self'`; `worker-src 'self'` (worker do áudio);
`media-src blob:` (o player toca só o arquivo que a pessoa escolheu). `Permissions-Policy` nega microfone e autoplay: o áudio vem de
arquivo e só toca quando a pessoa aperta o botão. Teste de build (`test/site.test.mjs`) confere
o dist, o service worker, a CSP, a ausência de URL externa, de `fetch` no app e de `innerHTML` fora de `icons.js`.

## Idiomas
`i18n/index.js` detecta (URL, preferência, navegador, pt-BR), traduz (`t`, `tl`) e define a notação e a escrita de cifras de cada
idioma (`notas.padrao`, `notas.silabas`, `notas.escrita` no catálogo). pt-BR, es e fr usam sílabas; en usa letras; de usa a notação
alemã. pt-BR escreve cifras à brasileira (C7M); os outros, à internacional (Cmaj7). Tudo pode ser trocado em Configurações.
