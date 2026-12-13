# SaibaTudo Acordes — pendências

Estado em 13/12/2026: o site funciona localmente e **ainda não foi publicado**. A ligação ao domínio e à home está pronta no
repositório (sem commit); falta executar a primeira publicação, na ordem abaixo.

## Feito em 13/12/2026 (ligação ao domínio e à home)
- [x] Projeto `saibatudo-acordes` criado na Vercel e segredo `VERCEL_PROJECT_ID_ACORDES` gravado no GitHub (pelo dono).
- [x] Workflow `.github/workflows/acordes-deploy.yml`: só manual; testes, manifestos, build, `vercel deploy --prod` de dentro de
  `apps/acordes` e conferência do site publicado (página, CSP, manifesto, versão de `js/build-info.js` igual à do service worker).
  `tools/test_workflows.py` aceita Vercel e segredos só nesse arquivo, e só os três de publicação.
- [x] `vercel.json` e `.vercelignore` conferidos contra os do LLMs (diferenças propositais: sem funções nem regra de `/api`,
  `frame-ancestors 'none'` porque não há Mini App do Telegram, `media-src 'none'`).
- [x] Rotas `/acordes`, `/acordes/` e `/acordes/:path*` em `apps/eleicoes2026/vercel.json`, antes do SPA de eleições.
- [x] Home: exclusão no service worker (`portal/src/sw.js`), botão no topo, cartão `card app-principal app-acordes`, botão na seção
  Instalar, textos nos seis catálogos, ícone copiado para `portal/src/portal/brand/svg/acordes-icon.svg` e `?lang=` no build
  (`zh` → `en`). O manifesto da home não ganhou atalho (só Eleições e Química têm; LLMs e Reforma também não).
- [x] Testes: `tests/rotas.test.mjs`, `tests/tema.test.mjs` e `portal/test/portal.test.mjs`.
- [x] Guia da raiz (`CLAUDE.md`) e `portal/README.md`.

## Primeira publicação (nesta ordem)
A home publica a cada push que toca `portal/`, e as rotas só valem depois do `eleicoes-data-refresh.yml`. Para o cartão não
apontar para um 404, o push tem de ser seguido logo dos passos 2 e 3 (ou o commit de `portal/` fica para depois do passo 3).
1. **Commit e push** (app, workflows, rotas, home, testes). Conferir `gh run list --limit 10`: `acordes-ci.yml`, `repo-ci.yml`,
   `portal-ci.yml`, `eleicoes-web-ci.yml` e `eleicoes-congelamento.yml` verdes.
2. **Publicar o app:** medir a cota (`python apps/quimica/tools/vercel_cota.py --minimo 100`; o dist tem cerca de 53 arquivos) e
   `gh workflow run acordes-deploy.yml`. Conferir: `curl -sI https://saibatudo-acordes.vercel.app/acordes/` (200 e CSP) e
   `curl -s https://saibatudo-acordes.vercel.app/acordes/js/build-info.js`.
3. **Ligar a rota:** `gh workflow run eleicoes-data-refresh.yml` (publica o `vercel.json` de eleições). Conferir as três formas:
   `curl -sI https://saibatudo.net/acordes`, `.../acordes/` e `https://saibatudo.net/acordes/js/build-info.js` (mesma versão do
   passo 2), e `curl -s https://saibatudo.net/api/health` (eleições continua no ar).
4. **Home:** já publicada pelo push do passo 1 (`portal-ci.yml`). Conferir `https://saibatudo.net/` e `/en/`: cartão, link
   `/acordes/?lang=en`, e em `/zh/` o link `?lang=en`. Quem já tinha a home aberta recebe o service worker novo na visita seguinte.
5. **Conferir em aparelho de verdade** antes de divulgar: instalação do PWA (Android e iPhone), som (o iPhone no modo silencioso não
   toca Web Audio) e o toque nos botões pequenos do banco.

## Revisão humana
- **Cartão da home** (`portal/src/portal/i18n/*.js`, chaves `acordes.*`, `hero.abrirAcordes`, `instalar.abrirAcordes`): en, es, de,
  fr e zh escritos por agente, sem revisão de falante nativo (termos musicais: "double courses", "cifrado", "Chöre", "chœurs", 复弦).
- **Traduções en, es, de, fr:** escritas por agente e revisadas por outro agente; falta falante nativo que toque. Atenção a:
  francês "accordage rentrant" (a revisão sugeriu "réentrant"), "chœurs" para ordens de cordas; espanhol "cuerda silenciada" e
  "capo" (em vez de "cejilla", que ficou só para a pestana de dedo); alemão "Chöre", "Mensur", "reentrante Stimmung".
- **Viola caipira:** as três afinações (cebolão em ré, cebolão em mi, rio abaixo) estão com os pares oitavados como
  `A3A2 D4D3 F#4F#3 A3A3 D4D4`. Um agente externo deu outra ordem; a do projeto ficou, mas **a oitava de cada par precisa de
  conferência por violeiro** (há variação regional). Mesma conferência para o violão de 12 (`E3E2 A3A2 D4D3 G4G3 B3B3 E4E4`).
- **Gabarito de digitações** (`web/test/fixtures/gabarito_digitacoes.json`): 71 acordes escritos no projeto. Um músico deve olhar os
  22 casos em que a posição mais usada não sai em 1º lugar e dizer se o modelo ou o gabarito está errado.
- **Escala padrão de cada instrumento** (mm) nas predefinições: valores típicos; conferir cavaquinho, bandolim e viola.

## Ficou de fora desta rodada
- **Tensão absoluta (kgf ou N).** A função existe (`tensaoNewtons`), mas não há fonte de densidade linear de cordas com licença
  aberta para citar. Com a fonte: campo opcional de calibre/material por corda e a tensão em cada linha da tabela.
- **Android (TWA ou app nativo)** e ficha da Play Store, como nos outros apps.
- **Bot** (Telegram ou outro) que responda cifra + afinação com o diagrama.
- **Compartilhar por link em notação neutra:** `?c=` leva o texto como foi digitado; um link criado com a notação alemã (`Hm7`) é
  lido de outro jeito por quem usa letras internacionais. Gravar a cifra canônica na URL.
- **Do modelo de conforto:** cruzamento de dedos e geometria 2D da mão, distância entre cordas, limite de intervalos graves
  (terças embaixo soam emboladas), seletor de técnica (dedilhado × batida), tamanho da mão configurável.
- **Busca completa com muitas cordas simples:** de 7 cordas simples em diante parte das cifras para no orçamento de 400 mil nós
  (a tela avisa). Uma poda melhor tiraria o aviso.
- **Outras ideias não feitas:** progressões e campo harmônico, agrupar o banco por música ou repertório, folha para impressão com
  vários diagramas, IndexedDB, edição manual de uma digitação (arrastar dedos), afinador por microfone, canhoto por instrumento.
- **Página por idioma gerada no build** (como a home): hoje o HTML sai em português e o app troca o idioma ao abrir; buscadores
  veem o título e a descrição só em português.
- **Política de privacidade em página própria:** o texto está em Sobre e Configurações (o app não coleta nada).
