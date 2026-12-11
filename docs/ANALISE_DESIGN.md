# Análise de design dos apps SaibaTudo (10/12/2026)

## Como foi medido
Chrome headless sobre o site publicado e sobre o build local, em 1280 px e 390 px, com o sistema em modo **escuro** e "Claro"
escolhido na página principal; depois navegação por cada app e suas rotas. Android: só leitura do código (sem emulador nesta máquina).

## Defeitos encontrados e corrigidos (ainda não publicados)
| Defeito | Onde | Causa | Correção |
| :-- | :-- | :-- | :-- |
| Escolher "Claro" na principal não valia no app | Química e LLMs (todas as rotas); Reforma e AchaVaga depois de gravarem preferência própria | cada app lia a sua chave (`stq:`, `stl:`, `strt:`, `stav:prefs`) | o tema é um só: `st26:prefs.tema`, lido com prioridade e gravado de volta por todos |
| Tema claro "incompleto": umas páginas claras, outras escuras | Química (páginas estáticas claras, telas do app escuras) | o script de antes da pintura e o app liam chaves diferentes | mesma correção |
| Voltar pelo navegador mantinha o tema antigo | todos | página em cache não reaplicava | reaplica em `pageshow` e `storage` |
| Blocos de carregamento parados na tela inicial | Reforma | o esqueleto não era retirado quando os dados chegavam | limpa a área ao terminar a carga |
| Nome do app cortado no celular ("SaibaT…") | Química, LLMs, Reforma | título em uma linha disputando espaço com os controles | quebra em duas linhas em telas estreitas |
| Subtítulo cortado no celular | Eleições | idem | quebra de linha |

Conferido no build local: as telas de entrada e 19 rotas internas ficam claras; a troca feita dentro de Química, LLMs e Reforma volta
para a principal. Teste: `tests/tema.test.mjs` (raiz) cobre os cinco apps deste repositório. **Regra para app novo:** ler e gravar o tema em `st26:prefs.tema`.

## Padrão visual: o que já é igual
Os seis sites usam os mesmos tokens: primária `#007A3D`, fundo `#F8F9FA`, superfície `#FFFFFF`, azul-marinho `#0C2340`, fonte do sistema.

## Diferenças que continuam (pedem decisão)
### Cabeçalho
| App | Controles no topo | Tema | Idioma | Voltar à principal |
| :-- | :-- | :-- | :-- | :-- |
| Principal | menu e botão de tema com rótulo | botão no topo | lista de links | — |
| Eleições | página principal, fontes, simulador, instalar, tema, configurações | botão no topo e em Configurações | não aparece no topo | link no topo |
| Química e LLMs | página principal, idioma, instalar, tema, configurações | botão no topo e em Configurações | seletor | link no topo (home do idioma) |
| Reforma | página principal, idioma, instalar, tema, "Aa" (tamanho do texto, no lugar de Configurações) | botão no topo | seletor | link no topo (home do idioma) |
| AchaVaga | página principal, instalar, tema | botão no topo e em Configurações | em Configurações | link no topo (`/` em saibatudo.net; endereço completo fora dele) |

Desde 11/12/2026 os cinco apps usam os mesmos componentes na barra (ver "Reforma e AchaVaga no padrão", abaixo). O que ainda difere é
o conjunto de controles de cada app, não o desenho deles.

### Android (não verificado em aparelho)
| App | Primária | Observação |
| :-- | :-- | :-- |
| Eleições | verde `#007A3D` | igual à web |
| Química | verde `#007A3D` (escuro `#22C55E`), desde 11/12/2026 | igual à web e às Eleições; ícone e artes da loja não mudaram |
| AchaVaga | azul `#1D4ED8` | a web é verde |
| LLMs e Reforma (TWA) | os da web | barras do sistema sempre azul-marinho |

O fundo claro é `#F8F9FA` nas Eleições e em Química e `#F7F9FA` no AchaVaga. Os apps nativos têm opção de tema própria (padrão: o do
aparelho) e **não** herdam a escolha do site; os TWA herdam, porque são a própria web.

## Recomendações, por ordem de ganho
As de 1 a 4 foram aprovadas pelo mantenedor; o que já vale está em "O que passou a valer", abaixo.

1. **Mesmo botão de tema no topo de todos os apps web** (o da principal: Auto, Claro, Escuro).
2. **Mesmo link "SaibaTudo" no topo de todos**, também no celular (a marca do app pode continuar levando ao início do app).
3. **Um cabeçalho comum:** hoje são três cópias quase iguais do CSS mais uma variante na Reforma.
4. **Android: uma primária só (verde da marca)** ou assumir por escrito uma cor por app, e então levar a mesma cor para a web.
5. Conferir os apps Android num emulador ou aparelho, nos dois temas, antes do próximo envio à Play.

## O que passou a valer (11/12/2026, ainda não publicado)
Feito em Eleições, Química e LLMs (Reforma e AchaVaga: seção "Reforma e AchaVaga no padrão", abaixo).

1. **Botão de tema no topo** (`#btn-tema`, o da página principal): Auto → Claro → Escuro, com rótulo, `aria-label` e `title`. Grava em
   `st26:prefs.tema` (Química e LLMs pelo `js/prefs.js`; Eleições nas próprias preferências, que já são essa chave). A opção de
   Configurações continua e fica em sincronia nos dois sentidos; troca em outra aba ou volta pelo navegador atualiza o botão. O ícone
   muda com a escolha (meio círculo, sol, lua).
2. **Link "SaibaTudo" no topo** (`.appbar-portal`): leva a `/` e, em Química e LLMs, à home do idioma do app (`/en/`, `/es/`, `/de/`,
   `/fr/`, `/zh/`). A marca do app continua levando ao início do app.
3. **Celular (até 480 px):** o link e o botão de tema viram ícones de 40 px (o nome fica no `aria-label`); o nome do app aparece inteiro
   e não há rolagem horizontal. Em Eleições o subtítulo fica só "Eleições 2026". Até 380 px o ícone do app some; até 340 px o botão de
   instalar de Química e LLMs sai da barra (continua em Configurações). Conferido em 1280, 390, 360 e 320 px, claro e escuro.
4. **Textos** nos catálogos de Química (5 idiomas) e LLMs (6): `ui.app.portal`, `portalAria`, `temaAria`, `temaTitulo`, `temaRot`.
5. **Android de Química:** primária verde da marca (claro `#007A3D`, escuro `#22C55E`, contêineres iguais aos das Eleições) e fundo
   claro `#F8F9FA` (`Color.kt`, `Theme.kt`, `res/values/colors.xml`). Não verificado em aparelho.
6. Teste: `tests/tema.test.mjs` (raiz) confere botão, link e ciclo nos três apps.

**Continua pendente:** o cabeçalho comum (recomendação 3: as cópias do CSS da barra seguem separadas, uma por app, agora com as mesmas
regras para `.btn-tema` e `.appbar-portal`), a primária do Android do AchaVaga e a conferência dos apps Android em aparelho
(recomendação 5).

## Reforma e AchaVaga no padrão (11/12/2026, ainda não publicado)
A barra dos dois passa a usar os mesmos componentes de Eleições, Química e LLMs, com as mesmas medidas (barra de 60 px, margem lateral
de 12 px, espaço de 2 px entre controles, foco de 3 px com `--appbar-foco`, hover com `--appbar-hover`).

| Componente | Desktop | Até 480 px |
| :-- | :-- | :-- |
| `.appbar-portal` (página principal) | ícone de casa + "SaibaTudo", 44 px de altura, raio 10 px, sem contorno | só o ícone, 40 × 40 px; nome no `aria-label` e no `title` |
| `.appbar-select` (idioma; só Reforma) | globo + seletor de 36 px, contorno de 1 px, raio 8 px | sem o globo; seletor de 72 px (52 px até 340 px) |
| `.btn-icone.claro` (instalar; "Aa" na Reforma) | 44 × 44 px, sem contorno | 40 × 40 px |
| `#btn-tema.btn-tema` | pílula de 36 px com contorno, ícone (meio círculo, sol, lua) + Auto/Claro/Escuro | só o ícone, 40 × 40 px, sem contorno |

- **Ordem:** página principal, idioma, instalar, tema e, por último, o que ocupa o lugar de Configurações ("Aa" na Reforma).
- **Reforma:** a barra fica no `index.html` (os três ícones do tema estão lá e o `data-tema` do botão mostra um, sem estilo inline).
  No celular deixou de ter duas faixas: é uma só, com o nome inteiro à esquerda. Em português e espanhol o nome ocupa três linhas até
  390 px (barra de 64 a 68 px); em inglês, alemão e francês, duas (60 px). O ícone do app some até 480 px e o botão de instalar sai
  da barra até 340 px (a instalação continua no menu do navegador). O link leva à home do idioma (`/`, `/en/`, `/es/`, `/de/`,
  `/fr/`). O botão grava como antes (`strt:prefs` e `st26:prefs.tema`) e agora acompanha a troca feita em outra aba. Textos novos
  nos cinco idiomas de `js/i18n.js`: `portalTopo`, `portalAria`, `temaAria` (com o tema atual), `temaTitulo`, `idiomaAria`,
  `instalarApp`.
- **AchaVaga:** o link sublinhado virou `.appbar-portal` (mesma regra de endereço de `urlSaibaTudo()`), o botão de tema passou de
  ícone a `#btn-tema.btn-tema` (grava pelo `js/prefs.js`, como antes) e vem depois do instalar; os desenhos de sol, lua e automático
  são os dos outros apps. O botão acompanha a troca feita em outra aba. Texto novo em pt-BR, en e es: `app.tema.rot`. O aviso curto
  ao trocar o tema continua.
- **Teste:** `tests/tema.test.mjs` (raiz) confere, na Reforma, botão, link, ordem, ícones, ciclo e textos nos cinco idiomas.
- **Conferido** no Chrome headless em 1280, 390, 360 e 320 px, claro e escuro, e nos idiomas de cada app: sem rolagem horizontal, nome
  do app inteiro, nenhum controle fora da tela, sem erro de console; contraste mínimo igual ao de Química (claro: texto 5,45, ícones
  e contornos 4,76; escuro: 9,12 e 3,12). **Não verificado:** site publicado, outros navegadores, aparelho real, TWA da Reforma.

## Cabeçalho claro no tema claro (11/12/2026, ainda não publicado)
**Defeito:** no tema claro o topo continuava azul-marinho (barra do app, abas, faixa de idiomas e capa da página principal), dando a
impressão de que o tema não tinha mudado. **Correção:** o topo passa a seguir o tema nos seis sites (página principal, Eleições,
Química, LLMs, Reforma e AchaVaga). No escuro nada muda, salvo o texto secundário da faixa de idiomas e da capa da página principal,
que passou de `#CBD5E1` para `#E2E8F0`.

Os tokens ficam no `base.css` de cada site, com os mesmos nomes e valores; as regras de `.topo`, `.appbar`, `.abas`, `.idiomas`,
`.hero` (página principal) e `.onb-topo` (boas-vindas das Eleições) só usam os tokens. **Regra para app novo:** copiar o bloco.

| Token | Claro | Escuro | Uso |
| :-- | :-- | :-- | :-- |
| `--appbar-bg` | `#FFFFFF` | `#0C2340` | fundo da barra, da faixa de idiomas e da capa |
| `--appbar-fg` | `#0C2340` | `#FFFFFF` | título, ícones (`.btn-icone.claro`), botão de tema, seletor |
| `--appbar-fg2` | `#475569` | `#E2E8F0` | link "SaibaTudo", links do menu e de idiomas |
| `--appbar-sub` | `#475569` | `#FFB81C` | subtítulo |
| `--appbar-borda` | `#CBD5E1` | transparente | linha inferior (sombra interna de 1 px, não muda a altura) |
| `--appbar-ctl-borda` | `#64748B` | branco a 35% | contorno do botão de tema e do seletor de idioma |
| `--appbar-hover` | marinho a 8% | branco a 12% | fundo ao passar o mouse |
| `--appbar-foco` | `#1D4ED8` | `#FFD166` | anel de foco dentro do topo |
| `--appbar-cta-bg` / `-fg` | `#007A3D` / `#FFFFFF` | `#FFB81C` / `#0F172A` | "Simulador" (Eleições) e botões da capa |
| `--appbar-destaque` | `#007A3D` | `#FFB81C` | ícone "Fontes oficiais" (`.btn-icone.ouro`) |
| `--nav-bg` | `#FFFFFF` | `#143A66` | barra de abas; fundo do seletor da Reforma |
| `--nav-fg` | `#475569` | `#E2E8F0` | aba inativa |
| `--nav-fg-ativo` / `--nav-ativo` | `#007A3D` | `#FFFFFF` / `#FFB81C` | aba ativa: texto / sublinhado |
| `--so-claro` / `--so-escuro` | `block` / `none` | `none` / `block` | mostra o logo certo na capa da página principal |

- **Logo da capa:** novo `portal/src/portal/brand/svg/saibatudo-logo-horizontal-light.svg` (nome em azul-marinho e verde `#007A3D`, sem
  o retângulo de fundo); o escuro continua sendo o de antes. Os ícones dos apps já têm fundo próprio e não somem no branco.
- **Cor da barra do navegador:** cada página tem dois `<meta name="theme-color">` (`#FFFFFF` com `prefers-color-scheme: light`,
  `#0C2340` com `dark`). Com Claro ou Escuro forçado, o `theme-init.js` de cada site põe a cor do tema nos dois e observa `data-theme`,
  então a troca pelo botão vale na hora. Páginas sem `theme-init.js` (as `offline.html`) seguem só o aparelho.
- **Não mudou:** `theme_color` dos manifestos (`#0C2340`, fixo por teste; o manifesto não acompanha tema), o rodapé e os avisos
  flutuantes (continuam azul-marinho), e os apps Android. Nos TWA (LLMs e Reforma) a barra do sistema continua azul-marinho, definida
  no manifesto Android, mesmo com o site claro.

**Contraste medido** (Chrome headless, 1280 e 390 px, entrada e uma rota interna de cada site; menor valor encontrado no topo):

| Tema | Texto (mín. 4,5) | Ícones e contornos (mín. 3) |
| :-- | :-- | :-- |
| Claro (forçado ou automático com aparelho claro) | 5,45 (verde `#007A3D` sobre branco) | 4,76 (contorno `#64748B` sobre branco) |
| Escuro (forçado ou automático com aparelho escuro) | 9,12 | 3,12 (contorno branco a 35% sobre azul-marinho) |

Título e ícones em azul-marinho sobre branco: 15,79. Texto secundário `#475569`: 7,58. Sem rolagem horizontal e sem erro de console.
**Não verificado:** site publicado, navegadores além do Chrome, cor da barra em aparelho real, apps Android.
