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
| Eleições | fontes, simulador, instalar, configurações | só em Configurações | não aparece no topo | não há |
| Química e LLMs | idioma, instalar, configurações | só em Configurações | seletor | não há |
| Reforma | link ao portal, idioma, "Aa", instalar, tema | botão no topo | seletor | link (some abaixo de 560 px) |
| AchaVaga | instalar | em Configurações | não aparece no topo | link só no rodapé |

### Android (não verificado em aparelho)
| App | Primária | Observação |
| :-- | :-- | :-- |
| Eleições | verde `#007A3D` | igual à web |
| Química | verde-azulado `#0F766E` | a web é verde |
| AchaVaga | azul `#1D4ED8` | a web é verde |
| LLMs e Reforma (TWA) | os da web | barras do sistema sempre azul-marinho |

O fundo claro é `#F8F9FA` nas Eleições e `#F7F9FA` em Química e AchaVaga. Os apps nativos têm opção de tema própria (padrão: o do
aparelho) e **não** herdam a escolha do site; os TWA herdam, porque são a própria web.

## Recomendações, por ordem de ganho
1. **Mesmo botão de tema no topo de todos os apps web** (o da principal: Auto, Claro, Escuro).
2. **Mesmo link "SaibaTudo" no topo de todos**, também no celular (a marca do app pode continuar levando ao início do app).
3. **Um cabeçalho comum:** hoje são três cópias quase iguais do CSS mais uma variante na Reforma.
4. **Android: uma primária só (verde da marca)** ou assumir por escrito uma cor por app, e então levar a mesma cor para a web.
5. Conferir os apps Android num emulador ou aparelho, nos dois temas, antes do próximo envio à Play.
