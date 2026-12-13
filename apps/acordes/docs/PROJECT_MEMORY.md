# SaibaTudo Acordes — memória do projeto

## Estado em 13/12/2026
Primeira versão do site, **funcionando localmente e ainda não publicada**. A ligação ao domínio e à home está pronta no repositório
(seção "Ligação ao domínio e à home"); falta a primeira publicação (`PENDENCIAS.md`). O que existe:

- Núcleo determinístico completo (notas, afinações, cifras, posições por conforto, identificação, afinações abertas com tensão,
  banco de acordes).
- Site/PWA com as telas Acordes, Afinações, Meu banco, Sobre e Configurações, em pt-BR, en, es, de e fr, tema claro e escuro com o
  topo comum do SaibaTudo, offline depois da primeira visita.
- 105 testes em 12 arquivos (`node --test "web/test/*.test.mjs"`), validador de workflows (9 testes), `acordes-ci.yml` (só testes) e
  `acordes-deploy.yml` (publicação manual).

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
12. **Armazenamento:** `sta:prefs` e `sta:banco` (localStorage); tema do site em `st26:prefs`, como nos outros apps.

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
