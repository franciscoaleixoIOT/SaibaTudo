# SaibaTudo Acordes — memória do projeto

## Interface mobile por toque (18/12/2026, sem commit nem deploy)
Pedido: melhorar a interface para ficar mais bonita e prática no celular, permitindo selecionar tudo por toque sem precisar digitar.
- **Instrumento e afinação (`ui/componentes.js`, `seletorDeAfinacao`):** faixa horizontal de botões de toque por instrumento (violão, ukulele, cavaquinho, bandolim, viola caipira, violão 7/12, baixo, banjo) + faixa de variações de afinação do instrumento ativo; afinador interativo corda a corda (`+`/`−` semitom por ordem) junto da lista/campo recolhidos em "Ajustar cordas ou digitar afinação".
- **Montador visual de acordes (`ui/componentes.js`, `seletorDeAcorde`):** usado nas telas **Acordes** (com baixo alternativo `/`) e **Afinações** (sem baixo): grade tátil de 12 tônicas (6×2 no celular, 12×1 no desktop) com botão `♯ / ♭`, qualidades essenciais (10) + expansível "Mais tipos" (12), baixo `/` opcional, prévia destacada da cifra atual e atualização imediata dos diagramas a cada toque (respeitando escrita brasileira/internacional e notação alemã `H`/`B`). A caixa de digitação/histórico continua acessível e sincronizada em `<details>`. Na abertura sem `?c=`, a tela Acordes já exibe Dó maior (`C`) pronto para tocar.
- **Capotraste rápido por toque (`ui/acordes.js`):** controle `−` / `Sem capo` (`Casa N`) / `+` direto no painel do instrumento, sincronizado com `#op-capo` e a URL.
- **Braço interativo em "Que acorde é este?" (`ui/acordes.js`):** grade tocável com as cordas do instrumento em uso (respeita modo canhoto), cabeçalho para alternar corda solta (`○`) / abafada (`×`), deslocamento de faixa de casas (`−`/`+`) e botão Limpar, identificando o acorde ao vivo sem digitar `x32010` (mantém `#campo-casas` sincronizado).
- **Visual e i18n:** `css/app.css` renovado (cartões, botões táteis ≥ 44 px, distinção visual de acidentes claro/escuro, setas em `<details>`, barras horizontais sem barra de rolagem aparente); novas chaves nos cinco catálogos (`pt-BR`, `en`, `es`, `de`, `fr`).
- **Persistência do resultado do áudio (`musica-local.js`, `ui/musica.js`):** guarda em `sta:musica` apenas os acordes estimados (`nome`, `tom`, `inversoes`, `resultado: { tom, afinacao, acordes }`, limite 2.000 trechos) — nunca o arquivo de áudio nem a URL `blob:`. Recarregar ou trocar de idioma restaura a linha do tempo, o tom, as inversões e os diagramas (sem player); "Limpar", abrir outra cifra ou apagar os dados em Configurações limpa tudo.
- **Conferido:** 172/172 testes do Acordes (`ui.test.mjs`, `audio-tela.test.mjs`, `musica-tela.test.mjs`, `i18n.test.mjs`, `site.test.mjs`, build, CSP, manifestos, tema) e 40/40 da raiz; conferido no Chrome headless (360×780, 320×640 e 1280×800, claro e escuro, telas Acordes e Afinações) com toques reais no instrumento, capo, montador (`Gm7/D`) e braço interativo (`x32010` → `C`): 0 erros de console/CSP e 0 rolagem horizontal.

## Estado em 13/12/2026
Primeira versão do site, **funcionando localmente e ainda não publicada**. A ligação ao domínio e à home está pronta no repositório
(seção "Ligação ao domínio e à home"); falta a primeira publicação (`PENDENCIAS.md`). O que existe:

- Núcleo determinístico completo (notas, afinações, cifras, posições por conforto, identificação, afinações abertas com tensão,
  banco de acordes).
- Site/PWA com as telas Acordes, Música, Afinações, Meu banco, Sobre e Configurações, em pt-BR, en, es, de e fr, tema claro e escuro com o
  topo comum do SaibaTudo, offline depois da primeira visita.
- 170 testes em 19 arquivos (`node --test "web/test/*.test.mjs"`), validador de workflows (9 testes), `acordes-ci.yml` (só testes) e
  `acordes-deploy.yml` (publicação manual).

## Tela Música (13/12/2026)
Pedido: ver uma música (letra com cifra) com os diagramas dos acordes no instrumento e na afinação em uso. **Regra: o app não raspa
nem copia site de cifras** (Cifra Club e semelhantes são privados, sem API pública, e letras e cifras são protegidas): só link que abre
o site em outra aba e texto trazido por quem usa. Sem commit, push nem deploy nesta rodada.
- **Entrada:** colar no campo; "Compartilhar" do celular (Web Share Target: `share_target` no manifesto, POST multipart para
  `/acordes/compartilhar`, atendido pelo service worker, que guarda o texto na Cache API `acordes-recebido` e responde 303 para
  `/acordes/musica?compartilhado=1`; a tela lê, apaga e limpa o endereço); favorito do navegador (link `javascript:` para arrastar,
  que pega a seleção ou o maior `<pre>` da página e abre `/acordes/musica#cifra=…`; o fragmento não vai ao servidor e é limpo com
  `history.replaceState`). Se chega só um endereço, a tela pede o texto: o app não baixa página.
- **Busca:** dois links (Cifra Club `/?q=`, Ultimate Guitar `search.php?search_type=title&value=`), `target=_blank rel="noopener noreferrer"`.
  A CSP não mudou (navegação por link não passa por `connect-src`).
- **Leitor** (`nucleo/musica.js`, puro): linhas de acordes, letra, tablatura, seção; ChordPro convertido para "acordes em cima";
  acordes únicos na ordem; cifra recusada (C7+, C2) fica sinalizada com a mensagem do leitor de cifras. `interpretarCifra` ganhou as
  opções `silabas` e `minusculas` e `cifra.js` ganhou `transporAcorde`.
- **Transposição:** −/+ semitom; a grafia segue o tom de chegada, tomado do primeiro acorde (armadura com sustenidos → sustenidos;
  com bemóis → bemóis; dó maior e lá menor → grafia usual). Na letra, o acorde fica na coluna enquanto há espaços para gastar.
- **Guardado:** `sta:musica` (nome, texto, transposição), com botão Limpar e dentro de "Apagar os dados deste aparelho". Limite de
  60 mil caracteres; diagramas para os 60 primeiros acordes diferentes.
- **Conferido no Chrome headless** (1280, 360 e 320 px): fragmento, transposição, foco, "Mais posições", troca de instrumento, POST do
  compartilhamento pelo service worker (por `fetch` e por formulário), GET direto em `/acordes/compartilhar`; sem rolagem horizontal,
  sem erro de console nem violação de CSP; cifra em negrito com a mesma largura da letra.
- **Não conferido** (precisa de aparelho ou de mão): o "Compartilhar" de um Android com o PWA instalado; arrastar o favorito para a
  barra em cada navegador; iOS (o Safari não tem Web Share Target). Ver `PENDENCIAS.md`.
- **Limites conhecidos do leitor:** linha de letra feita só de A, E, Am, Em ou Ab em maiúscula vira linha de acordes; linha só com
  Sol, La, Si… sem dois espaços e sem outra pista de sílabas fica como letra; "C7+" brasileiro (= C7M) é recusado, como no resto do app;
  linha de acordes com mais palavras do que acordes fica como letra; "[A]" sozinho é seção, salvo em ChordPro; o tom é palpite pelo
  primeiro acorde.

## Acordes a partir de um áudio (13/12/2026)
- Seção "A partir de um áudio" na tela Música: `<input type="file" accept="audio/*">` → `decodificarArquivo` (`AudioContext` a
  22,05 kHz, `decodeAudioData`, `misturarMono`) → `analisarAmostras` (Worker de módulo `nucleo/audio/trabalhador.js`, amostras
  transferidas) → resultado. Tudo em `js/audio-analise.js`; o reconhecimento em si (`nucleo/audio/`) foi escrito por outro agente
  na mesma data e é processamento de sinal clássico, sem modelo treinado.
- Barra de progresso (indeterminada ao abrir o arquivo, depois as três etapas do núcleo), botão Cancelar (encerra o worker na hora).
  Se o worker não pode ser criado, ou não carrega, o arquivo é aberto de novo e a conta roda na tela com `reconhecerAcordesAsync`.
- Erros com texto próprio: arquivo que não é áudio, navegador sem decodificador, arquivo acima de 150 MB, gravação curta (< 0,5 s) ou
  longa (> 25 min), taxa fora da faixa, nenhum acorde, cancelado, falha interna.
- Resultado: `analiseDeTrechos` (`nucleo/musica.js`) monta uma "música" só de acordes ("m:ss Acorde", 4 por linha; 2 em tela
  estreita) com a mesma forma de `analisarMusica`, e a tela reaproveita o desenho inteiro: transposição, diagramas, salvar no banco,
  "Mais posições". Mostra tom provável, afinação (lá em Hz e cents), opção "Mostrar inversões" (recalcula os nomes sem analisar de
  novo) e um player do próprio arquivo que destaca o acorde do momento (`aria-current`).
- Decisões: o resultado do áudio **não** é guardado (nem em `sta:musica`): some ao recarregar, ao trocar de idioma ou ao mostrar uma
  cifra colada; a transposição guardada continua sendo a do texto colado. O endereço `blob:` do player é revogado ao limpar, ao
  mostrar outra música e ao sair da tela. CSP: `media-src 'none'` virou `media-src blob:`; `worker-src 'self'` já existia.
- Conferido no Chrome headless com WAV sintetizado (14 acordes, 28 s): progresso, resultado e 10 diagramas em 1280, 360 e 320 px sem
  rolagem lateral; player toca e destaca; transposição, salvar no banco, cancelar numa gravação de 18 min, arquivo que não é áudio,
  gravação curta, queda sem worker (construtor que lança e worker que não carrega), alemão; nenhum erro de console nem de CSP.
  A gravação de 18 min (22 kHz mono) levou 2,7 s do arquivo ao resultado, com 521 trechos.
- Limites conhecidos: só sete tipos de acorde (maior, menor, 7, maj7, m7, dim, sus4); no som sintetizado dos testes o acerto é
  670/672 (os dois erros são maj7 lido como maior). **Não foi medido com gravações reais** (ver `PENDENCIAS.md`).

## Acervo de domínio público na tela Música (13/12/2026)
- **Mudança de regra, pedida pelo dono do projeto:** a regra 2 do `CLAUDE.md` deixou de proibir toda letra e cifra. Agora o app
  pode trazer obra em domínio público ou tradicional, com autoria e datas conferidas em `acervo/FONTES.md` e cifra escrita pela
  equipe. Copiar de site de cifras e incluir obra protegida continuam proibidos.
- A pasta `acervo/` (pesquisa e `.cho` de outro agente, na mesma data) tem 32 músicas; **entram 25**. Ficam de fora, com o motivo
  na coluna "No app" do `FONTES.md`: Luar do Sertão (estrofe de memória), Fita Amarela e Capelinha de Melão (dúvida de autoria ou
  de versão), Hino Nacional, Hino da Proclamação da República, Lua Branca e Três Apitos (sem cifra).
- Entram: A Barata Diz que Tem, Amazing Grace, Atirei o Pau no Gato, Auld Lang Syne, Boi da Cara Preta, Ciranda Cirandinha, Escravos de
  Jó, Fui no Tororó, Greensleeves, Hino à Bandeira Nacional, Hino da Independência do Brasil, La Cucaracha, Marcha Soldado, Noite
  Feliz, Ó Abre Alas, O Cravo e a Rosa, Pai Francisco, Palpite Infeliz, Peixe Vivo, Pirulito Que Bate Bate, Samba Lelê, Sapo Cururu,
  Se Esta Rua Fosse Minha, Terezinha de Jesus e Último Desejo.
- `web/tools/gerar_acervo.mjs` lê a coluna "No app" e os `.cho` e grava `web/src/acordes/js/acervo/dados.js` (19 KB, versionado;
  a Vercel não recebe `acervo/`). Recusa arquivo sem `{key}`, sem cifra, sem a marca "harmonização própria, a revisar", sem o
  comentário de domínio público ou com letra de fonte fora da lista. Nos `.cho` com autor foram acrescentados o ano da morte
  depois do nome ("†1937", o mesmo do `FONTES.md`), `{year}` e, em Noite Feliz, `{x_versao}`.
- Tela: o campo "Nome da música" procura primeiro no acervo (sem acento nem caixa, por título e autor), com lista de resultados
  anunciada e navegável por setas; Enter abre o primeiro resultado e, sem resultado, o Cifra Club como antes. Abaixo, a lista
  "Músicas em domínio público (25)" e os dois links dos sites. Abrir uma música põe o texto ChordPro no campo e segue o caminho
  da cifra colada. Em cima da folha: título com o ano, autores com o ano da morte, "Domínio público" ou "Tradicional", a marca
  "Harmonização própria, a revisar" com aviso, e "Letra conferida em: Wikisource" (link em outra aba).
- `sta:musica` ganhou o campo `acervo` (id da música aberta); editar o texto apaga o id, e a música deixa de ser mostrada como obra
  do acervo.
- O pacote é carregado por `import()` quando a tela Música abre e está no pré-cache; não há `fetch`.
- **Harmonizações não revisadas:** todas foram escritas de memória por um agente, sem instrumento. Ver `PENDENCIAS.md`.

## Ligação ao domínio e à home (13/12/2026)
Feito no molde do SaibaTudo LLMs, sem commit, push nem deploy:
- **Publicação:** `acordes-deploy.yml`, só `workflow_dispatch`, concorrência `acordes-deploy`, segredos `VERCEL_ORG_ID`,
  `VERCEL_PROJECT_ID_ACORDES` e `VERCEL_TOKEN_TIME`. O app não tem `/api/health`: depois do deploy o workflow confere a página, a
  CSP, o manifesto e a versão de `js/build-info.js` (tem de ser a mesma do service worker publicado). A comparação com o build do
  runner só avisa: a Vercel refaz o build e outra versão do Node pode comprimir a fonte de outro jeito.
- **Rotas:** três regras de proxy em `apps/eleicoes2026/vercel.json` para `https://saibatudo-acordes.vercel.app/acordes/`.
- **Home:** sexto cartão fixo (depois do LLMs), botão no topo e na seção Instalar, exclusão no service worker, ícone com cópia
  própria. Nome no cartão: "SaibaTudo — Acordes" (a home escreve todas as marcas com travessão; no app é "SaibaTudo Acordes").
  A página `zh` da home leva a `?lang=en` e a nota do cartão diz que o app não tem chinês.
- **Diferenças do LLMs, de propósito:** sem botão nem linha de bot do Telegram, sem linha em "Fontes oficiais" (o app não tem
  dados de terceiros), `frame-ancestors 'none'`, sem funções na Vercel, sem variável do GitHub.
- **Conferido:** 39 testes da raiz, 12 do portal, 9 do validador; home construída no Chrome headless em 360 e 1280 px, pt-BR e en
  (seis cartões com a mesma largura, ícone e botão; sem rolagem horizontal nem erro de console).
- **Falta:** primeira publicação e conferência ao vivo, aparelho de verdade, Android, bot, revisão humana das traduções.

## Pedido original (dono do projeto)
Gerar e mostrar diagramas de acordes para violão, bandolim, ukulele, cavaquinho e outros, para qualquer número de cordas e qualquer
afinação; a pessoa digita a afinação e o acorde e vê as posições mais confortáveis; banco próprio de acordes; ajuda para criar
afinações alternativas (ex.: afinar o violão para dó menor nas cordas soltas) achando a nota de cada corda dentro do acorde sem
aumentar a tensão além do indicado. No padrão dos outros projetos, multilíngue.

## Decisões
1. **Sem banco de diagramas e sem IA.** Posições são geradas por busca; é o que permite qualquer afinação. Nenhum diagrama, tabela ou
   cifra de música de terceiros entrou no repositório; os gabaritos de teste foram escritos no projeto.
2. **Conforto é um modelo escrito** (regras duras + custo), com a abertura da mão em milímetros pela escala do instrumento, e não em
   casas. Detalhe em `ARCHITECTURE.md` e no topo de `nucleo/posicoes.js`. Fica fora: cruzamento de dedos, distância entre cordas,
   tamanho real da mão, técnica.
3. **Tensão só como variação.** `T = μ·(2·L·f)²`; com a mesma corda e a mesma escala, a razão é `2^(n/6)`. Padrão: nunca subir,
   descer até 4 semitons; tetos fixos de 2 para cima e 7 para baixo. Tensão absoluta (kgf) ficou de fora por falta de fonte de
   densidade de cordas com licença aberta.
4. **Ordenação das afinações:** menor mudança total primeiro, com penalidade por nota do acorde ausente (+3) e por baixo fora da
   corda mais grave (+2). Por isso uma opção com outra nota no grave pode vir antes de uma com a tônica no grave: cada cartão diz
   qual é o caso.
5. **Notação:** oitavas científicas (C4 = dó central; 6ª corda do violão = E2). Nomes de notas pelo idioma, cifras sempre em letras.
   Alemão: H = si, B = si bemol, na leitura e na escrita. Escrita de cifras brasileira (C7M) em pt-BR e internacional nos demais.
6. **Cifra ambígua é recusada**, com sugestão: `C7+` (sétima maior ou quinta aumentada) e `C2` (sus2 ou add9).
7. **Capotraste:** a cifra é o acorde que soa; as casas do diagrama contam a partir do capotraste.
8. **Campo de entrada:** limpo ao enviar (o resultado mostra o nome do acorde); se a cifra é recusada, o texto fica para corrigir.
   Histórico com ↑/↓ e botões; item recuperado deixa o envio habilitado; o X volta ao fim do histórico.
9. **Diagrama em 360 px:** duas colunas, com o SVG reduzido à largura do cartão; instrumentos com mais de 7 ordens ocupam a linha
   inteira.
10. **Inversões e peso do baixo (ajuste de 13/12):** no violão e em outras afinações não reentrantes, a posição com outra nota no baixo
    custava pouco (quinta +2,5, terça +3,5, outra +4,5) e aparecia entre as cinco primeiras em 96 de 168 acordes. O peso dobrou
    (+5, +7, +9); sobrou 1 caso. O gabarito de 71 acordes foi de 49 / 64 / 69 (1º, top 3, top 8) para 49 / 65 / 70. Afinações
    reentrantes e agudas não mudaram. O cartão e o texto alternativo passaram a dizer a nota do baixo e a cifra resultante.
11. **Topo no celular:** faixa compacta até 800 px, com o nome do app inteiro em duas linhas (antes aparecia "SaibaT…").
12. **Armazenamento:** `sta:prefs`, `sta:banco` e `sta:musica` (localStorage); tema do site em `st26:prefs`, como nos outros apps.

## Outros agentes consultados (13/12/2026)
O resultado de outro agente foi tratado como material a conferir; só entrou o que passou pelos testes. Nenhum dado pessoal nem
segredo foi enviado; os prompts levaram só o trecho técnico.

| Agente (modelo) | Pedido | Voltou | Aproveitado |
|---|---|---|---|
| agy (Gemini 4 Neon, Medium) | Crítica do modelo de conforto e ideias de interface | Lista de ajustes e ideias | Abertura 115/85 mm, mínimo de 2 cordas em instrumentos graves e acordes de duas notas, custo de dedos apertados, pestana ×1,5 em cordas duplas, corda curta do banjo, custo maior acima da 12ª casa, variedade por região, botões de histórico, opções recolhidas, canhoto, semântica do capotraste, som em arpejo, `storage.persist`, URL compartilhável. Não entrou: geometria 2D e cruzamento de dedos, limite de intervalos graves, seletor de técnica, progressões, IndexedDB, repertório, grade para impressão. |
| agy | Revisão das traduções en, es, de, fr (4 chamadas) | 15 achados por idioma, em JSON | 57 de 60 aplicados (alguns com redação própria): "im {n}. Bund", "reentrante Stimmung", "{nota} im Bass", "root note", "tuned to C", "cuerda silenciada", "menos cómoda", "par ordre croissant" etc. Não entraram como vieram: "réentrant" em francês (não confirmado; ficou "rentrant") e duas trocas por "à portée de la main" (mudavam o sentido; as frases foram reescritas de outro jeito). `ogLocale` do inglês passou a `en_GB` (a grafia do catálogo é britânica). |
| Codex (gpt-6.2-sol) | Casos de teste de cifras e cenários do gerador | 70 cifras válidas, 25 inválidas, 20 cenários | Viraram `test/fixtures/cifras_externas.json` (70 válidas, 22 inválidas); 3 divergências mantidas de propósito (`H7`, `C7/H`, `Cmaj`). |
| Codex | Revisão adversarial de `cifra.js`, `posicoes.js`, `tensao.js` | 12 achados | 9 corrigidos com teste em `test/revisao.test.mjs` (teto de tensão que podia ser ultrapassado por opção, busca de afinações que estourava com muitas ordens, baixo da cifra ignorado nas afinações, poda com ordem de alturas diferentes, nomes `Cdim7(add9)`, `Cdim7(#5)`, `C5(add9)`, casa de dois dígitos em instrumento de uma corda). Descartados: recursão com 20 mil ordens (o leitor limita a 18) e perda da marca de "9 explícito" em C7(9,11) (mesmas notas). |
| Kilo (Qwen4 Max) | Conferência de fórmulas, afinações e digitações | k1: 31 fórmulas; k2: 19 afinações; k3: falhou sem texto; k4: 29 digitações de violão | k1 31/31 e k4 29/29 iguais ao que o núcleo calcula (nada a mudar). k2: 16/19 iguais; as 3 diferentes (ordens da viola caipira) foram julgadas erradas e as do projeto ficaram, com a oitava dos pares marcada para conferência em `PENDENCIAS.md`. Dois prompts longos falharam por tamanho, não por cota. |

Nenhum dos agentes bateu em cota nesta rodada.

## Conferência no navegador (13/12/2026)
Chrome headless por CDP sobre `web/dist` servido por `web/serve.mjs`: início nos cinco idiomas, claro e escuro, em 1280 e 360 px;
ukulele, violão de 12 cordas, identificação, afinações, banco, sobre e configurações em 1280, 360 e 320 px. Sem rolagem horizontal,
sem erro de console e sem violação de CSP em nenhuma tela; service worker com 51 arquivos no pré-cache e a tela de afinações abrindo
sem rede; ciclo do tema Auto → Claro → Escuro gravando em `st26:prefs`.

Erros achados nessa conferência e corrigidos: campo da cifra sem a classe da caixa; diagramas cortados em 360 px; texto "nullnull" na
tela de afinações (lista com vazios passada direto ao DOM); exemplos em letras internacionais com a notação alemã ativa (`Bb7M` seria
lido errado).
