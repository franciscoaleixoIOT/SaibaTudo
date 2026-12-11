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
| Reforma | link ao portal, idioma, "Aa", instalar, tema | botão no topo | seletor | link (some abaixo de 560 px) |
| AchaVaga | instalar | em Configurações | não aparece no topo | link só no rodapé |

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
Feito em Eleições, Química e LLMs (Reforma e AchaVaga são tratados à parte).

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

**Continua pendente:** o cabeçalho comum (recomendação 3: as três cópias do CSS da barra seguem separadas, agora com as mesmas regras
para `.btn-tema` e `.appbar-portal`), a primária do Android do AchaVaga e a conferência dos apps Android em aparelho (recomendação 5).
