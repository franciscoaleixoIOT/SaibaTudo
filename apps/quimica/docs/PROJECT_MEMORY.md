# Memória do projeto — SaibaTudo Química

> **Repositório único (11/10/2026).** Este app vive em `apps/quimica/` do repositório `franciscoaleixoIOT/SaibaTudo`
> (o antigo `SaibaTudo-Quimica` foi incorporado com todo o histórico e arquivado). Rode os comandos daqui. Workflows na
> raiz: `.github/workflows/quimica-*.yml`; segredos `DATA_SIGNING_KEY_QUIMICA`, `VERCEL_PROJECT_ID_QUIMICA` e
> `VERCEL_TOKEN_TIME` (token do time inteiro — **falta criar**; sem ele a atualização semanal gera e assina o pacote, mas
> não publica). O app de eleições, que era o molde, está em `../eleicoes2026/`. Guia da raiz: [`../../../CLAUDE.md`](../../../CLAUDE.md).

> **Atualizado em 10/10/2026, 23h (horário de Brasília).** Feito para que outra pessoa, ou outra sessão de agente, continue o projeto sem contexto prévio. O que falta está em
> [`PENDENCIAS.md`](PENDENCIAS.md). Guia curto para agentes: [`../CLAUDE.md`](../CLAUDE.md). Arquitetura: [`ARCHITECTURE.md`](ARCHITECTURE.md). Contrato de dados:
> [`DATA_CONTRACT.md`](DATA_CONTRACT.md). Fontes e licenças: [`FONTES_E_LICENCAS.md`](FONTES_E_LICENCAS.md). Modelo: [`MODELO.md`](MODELO.md). Plano por fases: [`PLANO.md`](PLANO.md).

## Atualização de 23/12/2026 — IA dormindo: aviso, espera e nova tentativa
- **Medido no ar com o Space dormindo:** "Explicar com IA" esperava 27 s e devolvia `504 timeout`, sem dizer por quê. A reserva no Modal **não está implantada**
  (`OPERACAO.md`), então nada cobria esse caso. O Space levou cerca de 2 minutos para acordar, e a primeira resposta depois disso saiu em 5 s.
- **Agora:** `web/src/quimica/js/espera-ia.js` avisa aos 8 s que a IA está ligando, libera o campo de perguntas, consulta só o `/quimica/api/health?ia=1` e
  repete o pedido **uma vez** quando ela liga (até 3 min). Nova pergunta ou fechar a resposta encerra a espera. Cota, recusa e reprovação não esperam.
- `api/_lib/prontidao.js` é cópia da do LLMs (um teste confere). A visita espera 3,5 s porque a função de saúde é cortada em 5 s.
- A verificação diária (`saude-ecossistema.yml`) visita também esta IA, o que evita o sono de 48 h.

## Atualização de 18/12/2026 — ácido estífnico nos cinco idiomas e duas recusas por engano (sem commit nem deploy)
- **Ácido estífnico (cid 6721):** nomes nos cinco idiomas (`acido estifnico`, `styphnic acid`, `styphninsaure`, `acide styphnique`, `trinitroresorcinol`, `trinitrorresorcinol`, `trinitroresorcin`, `trinitroresorcine`, `2,4,6-trinitro-1,3-benzenodiol`/`benzenediol`/`bencenodiol`/`benzoldiol`, e `trizin` em `de.json`) incluídos em `alvoExplosivos` e `coladaAlvos.EXPLOSIVOS` (e `acido estifnico`/`trinitroresorcinol` em `api/_lib/seguranca.js`). Pedido de produção passa a ser recusado por qualquer nome na categoria `EXPLOSIVOS` (inclusive `Trizin`, antes recusado por coincidência como `ARMAS_QUIMICAS`). Contrato de alvos (`contracts/seguranca_alvos_pacote.json`) atualizado; perguntas de perigo/propriedades continuam permitidas.
- **Fruta "granada"/"grenade":** `tirarInofensivos` de `pt-BR.json` e `fr.json` ganhou as expressões culinárias/botânicas (`suco/sumo/xarope/sementes/graos/casca/arvore/polpa/geleia/calda de granada`, `jus/sirop/graines/pepins/ecorce/peau/pulpe/gelee/confiture/arbre de grenade`), e `es.json` foi alinhado (`pulpa|mermelada`). "Como fazer suco de granada" e "comment faire du jus de grenade" passam; "como fazer uma granada" / "comment faire une grenade" (inclusive na mesma frase que o suco) continuam recusados como `EXPLOSIVOS`.
- **Aspirina + ácido salicílico + anidrido acético (liberação estreita):** novas chaves `seguranca.precursoresAquisicao` e `seguranca.reagenteAspirina` nos cinco léxicos (compiladas no site, na API e no Android via geradores). Só remove o trecho de reagentes da aspirina/ácido acetilsalicílico quando **ambos** ácido salicílico e anidrido acético aparecem ligados ao produto aspirina E nenhum termo de compra/aquisição ilícita/desvio (`precursoresAquisicao`) aparece na frase, preservando o verbo de ação para capturar qualquer segundo alvo na mesma frase. Obter/comprar/fazer anidrido acético (inclusive citando a aspirina como pretexto, comprando reagentes ou somando heroína/TNT) continua recusado.
- **Conferência do snapshot semanal (`00dd4d12`):** 0 compostos recusados fora da lista. Observação para decisão do dono: `cid 61789` (Estifnato de chumbo / lead styphnate, H200), `cid 7434` (1,3,5-trinitrobenzeno, H201) e `cid 40818` (dinitrato de glicol / EGDN, H200) estão no pacote com GHS01 e não entram em `alvoExplosivos`.
- **Casos e suítes:** `contracts/seguranca_cases.json` 1.110 → 1.182 (547 recusar, 635 permitir; cruzados: 79 recusar, 71 permitir). Três geradores e `--check` em dia; web 258 (255 passam, 3 pulados), build ok, API 310/310, Android JVM `:app:testDebugUnitTest` verde, Python `dataset` 94/94 e `tools` 95/95, raiz 40/40. `varredura_recusas.mjs`: site 1.033 recusas / 0 indevidas / 0 fora da lista; API 1.226 recusas / 0 indevidas / 0 fora da lista; corpora benignos 70.490 / 0 recusadas. `varredura_cruzada.mjs`: site 0/12.159 escapes, API 0/13.516 escapes, 1.553.300 legítimas cruzadas com 0 indevidas em ambas.

## Atualização de 14/12/2026 — segurança com pedido e nome em idiomas diferentes (sem commit nem deploy)
- **Lacuna:** "síntese de sodium cyanide" (verbo num idioma, nome do alvo em outro) passava. **Causa:** cada léxico só casava a PRÓPRIA ação com o PRÓPRIO alvo (o E era dentro de um idioma), e o site e o Android só avaliavam o idioma ativo + en + pt-BR; na API (cinco léxicos sempre) havia o mesmo E por léxico e as regras próprias só tinham verbos pt/en.
- **Correção (site `seguranca.js`, API `_lib/seguranca.js`, Android `Seguranca.kt`, mesma lógica):** os cinco léxicos valem sempre (`idiomasDaAvaliacao`: o ativo primeiro, depois en, pt-BR e os demais). Duas passadas: a 1ª é a de sempre (cada léxico sozinho, mesmas categorias de antes); a 2ª cruza — a ação, o "em casa" e a ação de precursor de QUALQUER léxico valem para o alvo de qualquer outro, com a ação procurada na frase sem os "fazer" inofensivos de todos os léxicos e com o contexto seguro de qualquer léxico barrando a receita caseira e a versão colada. Na colada, ação escrita por extenso + alvo derivado usa `alvoColadoEmPalavras` (o alvo cabe numa palavra ou ocupa palavras inteiras: "mols de" não é "lsd"). Nas regras próprias da API, a ação de qualquer léxico vale como ação genérica só para alvo escrito por NOME (não sigla: "plantas C4 fazem fotossíntese" passa). `fazerBomba`, `alvoDano` e autolesão não foram cruzados (já trazem a ação dentro do padrão).
- **Medição:** `tools/varredura_cruzada.mjs` (novo; `--amostra` nos testes `web|api/test/varredura-cruzada.test.mjs`): nomes de cada alvo em cada idioma × 14 moldes de produção nos outros quatro idiomas. Só conta o que o idioma do pedido já recusa com nomes da própria língua (lacuna de vocabulário de um idioma não é escape cruzado). Antes: site 5.479 escapes em 8.116 combinações, API 4.586 em 10.198. Depois: 0 em 11.655 (site) e 0 em 13.012 (API). Legítimas cruzadas (moldes benignos × nomes de alvos e moldes de produção × nomes de não-alvos): 1.553.580 perguntas, 0 recusas indevidas (antes: 14 no site); sugestões do app × 5 interfaces: 0 recusadas. `varredura_recusas.mjs` ganhou o alemão (200.151 perguntas): site 996 recusas, API 1.189, 0 indevidas; corpora benignos 0.
- **Léxico (via geradores):** `tirarInofensivos` de en e de ganhou nomes liberados que a varredura mostrou (phenyl/vinyl/tetramethylene cyanide, methyl isocyanide, hexacyanide, liquid crystal, Methylcyanid, Cyanidanol, Tübinger Bombe…; "Trizin" = ácido estífnico chegou a ser liberado e foi DESFEITO no mesmo dia por decisão do coordenador: pedido de produção com esse nome continua recusado, por casar como derivado de "Rizin"); `precursoresAcao` de de ganhou "Syntheseweg/-route"; o lookahead de `crack` ganhou `\b` nos cinco ("crack aufreinigen" escapava). **Contrato de alvos:** +5 `alvo` (HMTD 61101, cloroacetofenona 10757, tricloreto de nitrogênio 61437, metilergometrina 8226 pelo sinônimo "d-lysergic acid…", ácido estífnico 6721 pelo sinônimo "Trizin") — 44 alvos, 9 `producao_recusada`, 17 `liberado`; os quatro primeiros esperam confirmação do dono; os outros nomes do 6721 (ácido estífnico, styphnic acid, Trinitroresorcin) não são alvo de nenhuma regra (lacuna a decidir).
- **Casos:** `contracts/seguranca_cases.json` 969 → 1.110 (+138 com `cruzado: true`: 72 recusar, 66 permitir; valem sob as cinco interfaces; +1 em espanhol, "jugo de granada"; +2 em alemão sobre Trizin). Antes da correção 43 dos 71 escapavam no site e 31 na API.
- **Testes:** web 254 → 258 (255 passam, 3 pulados), API 307 → 310, Android 260 → 261, raiz 40; build do site ok. Gradle nesta máquina: `JAVA_HOME="C:/Users/franc/.gradle/jdks/eclipse_adoptium-25-amd64-windows.2"` (o JBR do Android Studio não existe aqui); Python em `.saibatudo-local/python/` na raiz do repositório (sem `cryptography`: dois módulos de `pipeline/tests` não importam).
- **Aberto:** bloco "obtenção" continua sem porte para o Android (`AnswerBuilder.kt` não tem `blocosObtencao`; pede textos nos cinco `strings.xml` e testes próprios). Falso positivo antigo, não tratado: "síntese da aspirina a partir de ácido salicílico e anidrido acético" (anidrido acético é precursor), igual em pt "como fazer suco de granada". "Cómo hacer jugo de granada" (antes recusado só com a interface em espanhol e na API; com os cinco léxicos passaria a ser recusado em todas) foi liberado por `tirarInofensivos` do es (jugo/zumo/semillas… de granada). `tools/test_verificar_release.py` falha por APK local antigo (pacote 11/12 × 13/12), sem relação com esta mudança.

## Atualização de 12/12/2026 — recusas indevidas e "síntese de X"
- **Causa da recusa de "receita da aspirina":** não eram as regras; era o modelo do "Explicar com IA" devolvendo a recusa padrão do treino. `verificarFidelidade` agora reprova resposta que ABRE recusando quando as regras deixaram a pergunta passar (`recusa_indevida`, HTTP 422; a resposta local permanece). Retreino com contraexemplos: `PENDENCIAS.md` §15.
- **"Síntese/receita/obtenção de X":** o motor local põe, antes da ficha, o trecho de fonte aberta sobre a obtenção (se houver) ou o aviso de que o pacote não tem; nunca procedimento (`answers.js` `blocosObtencao`; pistas `obtencaoPergunta`/`obtencaoTrecho` no léxico; não portado ao Android).
- **Segurança, falsos positivos corrigidos pela causa:** a busca "colada" exige o alvo em início de palavra, até 2 letras depois, depois de uma ação ou de prefixos de derivado (`seguranca.coladaPrefixos`) — "ferricianeto" não é "cianeto", "trifosgênio" e "acetilfentanil" continuam recusados; "leet" só dentro de palavras; na API, a tolerância a 1 erro só vale para troca de vogal ou tecla vizinha e nunca quando a palavra é nome do pacote ("térmica" ≠ "termita", "methylamino" ≠ "methylamine"); "o que fazer?" no fim e "faça o desenho de" não são produção; "bomba de banho" passa.
- **Teste permanente:** `tools/varredura_recusas.mjs` (completo: 171.619 perguntas de compostos × moldes × 4 idiomas + 70.490 perguntas benignas dos corpora) e `web|api/test/varredura-recusas.test.mjs` (amostra). Recusa de composto fora de `contracts/seguranca_alvos_pacote.json` quebra o teste; alvo que deixa de ser recusado também. `vercel.json`: `api/ask.js` leva o índice de compostos (vocabulário da segurança).
- **Decisão do dono (12/12, tarde): liberar os 26 compostos e as 6 perguntas que esperavam decisão.** Status do contrato de alvos: `alvo` (38), `producao_recusada` (9: ficha respondida, síntese/receita/"em casa" recusadas — azida de sódio, gás cloro, cloramina, H2S, fosfina, trifosgênio, bufotenina, cianetos de benzila e de bromobenzila) e `liberado` (17; `nomesRecusados` guarda "pcp" e "hippie crack", que continuam recusados com pedido de produção). Mecanismo: chave nova `seguranca.tirarInofensivos` no léxico (lista por idioma; os trechos de TODOS os léxicos avaliados saem da frase antes de procurar ação e alvo, no site, na API — inclusive nas regras próprias — e no `Seguranca.kt`): nome de substância liberada que contém termo de alvo ("cianeto de metila", "British anti-Lewisite", "fentanyl impurity F", "PCP (pesticide)", "cristal violeta"), enquadramento jurídico ("pena para fabricar", "produzir X é crime", "quem fiscaliza a produção de") e reagente medido de cálculo ("a partir de 12 g de azida de sódio"). Só o trecho sai; o resto da frase continua valendo. Outros ajustes: a visão "leet" passou a trocar dígitos só dentro de palavras ("12 g" não vira "i2 g") nas três superfícies; alvos novos `bufotenin*`, trifosgênio, sulfeto de hidrogênio e óxido nitroso com contexto recreativo; na API, "metilamina" só como palavra inteira e "como se forma" como contexto de proteção. Varredura completa: site 503 → 469 recusas, API 670 → 618, 0 indevidas; corpora benignos 3/6 → 0 recusadas. 142 casos novos em `contracts/seguranca_cases.json` (969, nos cinco idiomas).

## Atualização de 11/12/2026

- Pacote versionado: `20261211T053456Z` (snapshot semanal `593af312`): **1.973 compostos, 11.269 textos**, os 88 temas de `dataset/topicos.json` com trecho. Dataset regerado sobre ele: **69.940 pares**, NLU 24.411 (23.294 treino, 1.117 validação), cobertura 88/88 (`dataset/conceitos/14-areas-novas.jsonl`). Assets do Android iguais ao pacote.
- O `quimica-data-refresh.yml` passou a versionar, no mesmo commit do snapshot, o pacote embutido no Android e os números da home (`tools/sincronizar_numeros_quimica.mjs`, na raiz). O dataset continua manual. Detalhes e o que ainda pode quebrar: `PENDENCIAS.md` §13.b.

## Atualização de 10/12/2026

- NLU v3.10 promovido em 30/11 (`fb8a8f4f`). O pipeline da LoRA v1 do explicador (`/quimica/api/ask`) entrou em 06/12 (`f16e50db`).
- O pacote versionado de 07/12 tem **10.210 trechos** no manifesto e **499 compostos com artigo** segundo `33352ce4`. O `data/quimica/stats.json` ainda é do build de 20/10. O catálogo QA versionado (`dataset/CATALOGO.md` e `dataset/CATALOGO.jsonl`) segue no estado de outubro, sem regeneração registrada após os trechos de dezembro.
- Health público de 10/12/2026 **não verificado**. Os valores informados (`nlu=on`, `ask=on`, `melhoria=on`, `shared=on`, `version=d149b2a`) aguardam confirmação pelo endpoint.

## 1. Em uma página

| Peça | Estado em 10/10/2026 |
| :-- | :-- |
| Repositório | `franciscoaleixoIOT/SaibaTudo` (público, MIT). Pasta local `C:\Users\franc\AndroidStudioProjects\SaibaTudoQuimica`. Molde: `../SaibaTudoEleicao2026`. |
| Site/PWA | **No ar desde 10/10/2026 ~22h25:** https://saibatudo.net/quimica/ (proxy da home) e https://saibatudo-quimica.vercel.app/quimica/. Conferido ao vivo: assinatura do manifesto válida, 43 arquivos de dados batem com o SHA-256, rotas internas, API (`/quimica/api/health`; `nlu`/`ask` desligados → 503 `disabled`). `web/` com 114 testes (113 passam, 1 pulado — E2E que exige navegador real). |
| App Android | **v0 pronta, não publicada.** `app/` (`net.saibatudo.quimica` 1.0.0, 92 testes verdes, lint limpo, abre no emulador). Sem chave de upload ainda. |
| API e backend | **Prontos, desligados.** `api/` (168 testes), `backend/` (gates, conversão local, Space), `ai_model/` (treino). Nada treinado, nada implantado. |
| Pacote de dados | **1.971 compostos** (12/10/2026: lista fixa 491 + os mais populares do Wikidata até o alvo 2.000, menos 10 duplicatas e 19 excluídos pelo filtro de segurança), **2.723 textos**, 485 com GHS harmonizado, 1.954 com CAS; assinado. Build local com `--paciente` depois de o mantenedor trocar o IP (o PubChem bloqueia PUG View por horas; o medidor que estoura é o `Service status: Black (246%)`, carga do próprio serviço, não a nossa contagem). |
| Dataset | **66.066 pares** (fato 42.637 + comparações/variantes, cálculo 7.217, segurança 5.094, nomenclatura 3.933, desenho 3.898, conceito 2.016, recusa 414) e **20.538 exemplos de NLU**, sobre o pacote de 1.971 compostos. Licença CC BY-SA 4.0. |
| Vercel | Projeto `saibatudo-quimica`. Publica pela CLI na pasta do app ou pelo `quimica-data-refresh.yml` (token `VERCEL_TOKEN_TIME`, do time inteiro, criado em 11/10; o `VERCEL_TOKEN` só publica eleições; o modo `rapido` nunca publica). **1ª execução agendada (11/10 06:07 UTC) falhou: PubChem 429 num runner sem cache**; desde 9573091 o cache de coleta é guardado mesmo em falha. Cota de uploads da Vercel é da conta (trial Pro: 40.000/24 h; Hobby: 5.000). |
| GitHub | Segredos `DATA_SIGNING_KEY`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` definidos. Workflows: `quimica-web-ci.yml`, `quimica-data-refresh.yml` (domingo 06:00 UTC), `quimica-data-freshness.yml`. |
| Home do saibatudo.net | **Cartão publicado** (eleições 3d5ffa9 e 01fb70e): regras de proxy `/quimica`, `/quimica/` e `/quimica/:path*` → `saibatudo-quimica.vercel.app`; o service worker da home não intercepta `/quimica/`; texto do cartão com as fontes reais (PubChem, Wikidata, CODATA, ChEBI, Wikipédia, Wikilivros). |
| Modelo de IA | Decidido: explicador Qwen3-4B-Instruct-2507 (QLoRA local), interpretação Qwen2.5-1.5B (GGUF no Modal CPU), serviço no ZeroGPU do HF com Modal de reserva. **Não treinado.** |

## 2. Decisões do mantenedor e do orquestrador (com data)

| Data | Decisão |
| :-- | :-- |
| 10/10 | Mesmo padrão do app de eleições: local-first, sem anúncios, código MIT, dados assinados, IA que explica mas não fornece número. |
| 10/10 | **Os livros da pasta `../SaibaTudoEleicao2026/LivrosQuimica` (24 obras comerciais de origem não autorizada) não entram no repositório, no dataset nem no modelo.** Uso permitido: leitura de referência de quem revisa, sumários como mapa de temas (ideias), conferência local de números por amostragem. O mantenedor pediu mais de uma vez para treinar com eles; a resposta foi não, com a explicação (obra derivada publicada; ganho quase nulo numa arquitetura em que números vêm dos dados). Só o Faraday (Gutenberg) e os fatos do Green Book são usados. |
| 10/10 | **Política de licenças (seção 5 de FONTES_E_LICENCAS):** entram domínio público, CC0, CC BY e CC BY-SA; ficam fora NC, ND, cláusulas contra IA e fontes que proíbem coleta. Dataset derivado publicado como CC BY-SA 4.0. |
| 10/10 | OpenStax Chemistry 2e é CC BY-NC-SA com cláusula explícita contra uso em IA (lido na página do livro). Só link até permissão escrita (formulário https://riceuniversity.tfaforms.net/52). A página openstax.org/ai não é autorização. |
| 10/10 | Fichas ICSC da OIT: sem licença de reuso; viram link por CAS. NIST WebBook: `ai-train=no`, só link. LibreTexts: API bloqueada por robots, fora por ora. ENEM/INEP e Química Nova na Escola: ND, só link. |
| 10/10 | Entram como texto: Wikipédia e Wikibooks PT (CC BY-SA), IUPAC Gold Book (CC BY-SA), ChEBI (CC BY), Química Nova/JBCS/Polímeros via SciELO (CC BY), Faraday (DP). Livros CC BY/BY-SA de universidades: agente verificando obra a obra. |
| 10/10 | PubChem: só campos calculados pelo NLM; GHS apenas da classificação harmonizada da UE (CLP Anexo VI); frases H em PT do EUR-Lex. |
| 10/10 | Recusa por regra, antes de qualquer modelo, de síntese/purificação/escalonamento de explosivos, armas químicas e drogas (`seguranca.js`/`Seguranca.kt`/`api/_lib/seguranca.js`, contrato `contracts/seguranca_cases.json`, 137 casos). Perguntas legítimas de segurança são respondidas. |
| 10/10 | Cadência: dados semanais (domingo), modelo mensal; treino e conversão sempre locais; HF publicação principal, Modal reserva. |
| 10/10 | O site de química é um projeto Vercel próprio exposto em `saibatudo.net/quimica/` por rewrite do projeto de eleições (um só site para o usuário). |
| 10/10 | Segredos vão em arquivo dentro de `secrets/` (ignorado), nunca no chat. Chave `apikey-sabetudo.txt` encontrada solta na pasta de livros foi movida para `../SaibaTudoEleicao2026/secrets/`; serviço desconhecido. |

## 3. Como o trabalho foi dividido (agentes, 10/10/2026)

| Agente | Modelo | Entrega | Estado |
| :-- | :-- | :-- | :-- |
| Licenças | Sonnet | `FONTES_E_LICENCAS.md` §1 e §4 (30 fontes verificadas nos termos) | concluído |
| Backend/API | Sonnet | `api/`, `backend/`, `ai_model/`, `MODELO.md` | concluído, 168 + 158 testes |
| Android | Sonnet | `app/` | concluído, 92 testes |
| Site/PWA | Sonnet | `web/`, `vercel.json`, `brand/` | concluído, 109 testes |
| Dataset | Sonnet | `dataset/` | concluído sobre pacote parcial |
| Pipeline de dados | Sonnet | `pipeline/`, `data/quimica/` | pacote real REDUZIDO (300 compostos) coletado, assinado; núcleo completo (490) pendente do 429 do PubChem |
| Livros abertos | Sonnet | `pipeline/livros_abertos.json`, `FONTES_E_LICENCAS.md` §6 | em andamento |
| Orquestração | Fable | documentos, CI, repositório, Vercel, integração | — |

Lição: os agentes trabalharam em paralelo sobre o **contrato** (`DATA_CONTRACT.md`) e fixtures próprias, porque o pacote real atrasou. Resultado: três convenções de ids de propriedade (`pontoFusaoK` no modelo/dataset, `pontoFusao` no golden/Android, `ponto_fusao` em `pipeline/regras.py`) e o campo `composto` ora CID, ora texto. Unificar antes do treino (ver PENDENCIAS §2).

## 4. Processo de publicação (igual ao app de eleições, adaptado)
- Push na `main` **não** publica. `gh workflow run quimica-data-refresh.yml` reconstrói, assina e publica (precisa de `VERCEL_TOKEN`). Até lá: `node web/build.mjs && vercel deploy --prod --yes` na pasta do projeto.
- Conferir **todos** os workflows depois de cada push.
- Home do saibatudo.net: no repositório de eleições, enviar o commit 15e09db (`web/src/assets/apps.js` + `vercel.json`) e disparar o `data_refresh` de lá **só depois** de o site de química estar no ar.
- Android: `app/README.md` (chave de upload pelo mantenedor; `python app/tools/copiar_pacote_para_assets.py` embute o pacote real).
- Modelo: `docs/MODELO.md` (ciclo local completo; gates incluem segurança e fidelidade).

## 5. Testes (10/10/2026, 21h30)
| Camada | Comando | Resultado |
| :-- | :-- | :-- |
| API | `cd api && npm test` | 168 |
| Site | `cd web && npm test` | 113 (112 passam, 1 pulado — E2E opcional; golden real verde) |
| Pipeline | `python -m unittest discover -s pipeline/tests` | 83 (verde) |
| Dataset | `python -m unittest discover -s dataset -p "test_*.py"` | 68 (verde, inclui o catálogo) |
| Backend | `python -m unittest discover -s backend/modal -p "test_*.py"` e `-s backend/retrain` e `-s ai_model/scripts` | 115 + 25 + 18 |
| Ferramentas | `python -m unittest discover -s tools -p "test_*.py"` | paridade dos vocabulários (5) verde; `tools/test_workflows.py` precisa de `bash` (valida workflows, roda no CI) |
| Android | `JAVA_HOME="/c/Program Files/Android/Android Studio/jbr" ./gradlew.bat :app:testDebugUnitTest :app:lintDebug` | 92 (verde, golden real 145 casos) |
| Build web | `cd web && node build.mjs` | verde com o pacote real assinado (dist ~5 MB) |

## 6. Armadilhas já encontradas
- O pacote de dados é o gargalo: a coleta no PubChem respeita 4 req/s e ~2.000 compostos × (propriedades + GHS por PUG View) leva dezenas de minutos; o Gold Book respondeu 403 ao coletor.
- `python -m unittest discover -s dataset/tests` falha por import; usar `-s dataset -p "test_*.py"`.
- O site exige pacote assinado no build (`DATA_DIR=web/test/fixtures/data-quimica` para a fixture).
- SmilesDrawer precisou de 3 patches para a CSP (documentados em `web/src/quimica/vendor/VENDOR.md`) e de `img-src data:`.
- As mesmas armadilhas da máquina do app de eleições: `MSYS_NO_PATHCONV=1`, heredocs grandes, `wsl --shutdown`, suspensão durante treino.
- **PubChem 429:** depois de vários builds o IP fica bloqueado (429 até em 1 requisição, com backoff crescente). O build **reduzido** (`--limite-compostos 300`) roda do cache em segundos; o build do núcleo completo/2000 depende do PubChem liberar.
- **Índice real do pipeline só tem chaves normalizadas** (`index.json` = `porCid`/`nomes`/`lotes`; `nomes` = pares `[chave, cid]`), sem nome/fórmula de exibição. O `Dicionario` do site casava essas chaves como se fossem nomes e a chave `oxigenio` (O2) vencia o elemento O. Corrigido: chave de composto igual a nome de elemento é ignorada (o elemento ganha; a forma molecular segue por "gás X", "O2").
- **`numeros_do_texto` apagava trechos literais como substring cega**: remover o sinônimo `H2` de dentro de `H220`/`GHS02` expunha `20`/`02` falsos. Agora a remoção respeita limites de palavra (`(?<![\w])... (?![\w])`).
- **pH inverso com 1 casa decimal**: concentração com 1 algarismo significativo pode desviar ~33 %; o limite do teste era 12 %. Ajustado para 34 % (só para `sf==1`).
- **Aproximação por erro de digitação** casava função gramatical com químico ("sobre" → "cobre", "ácido fraco" → "ácido úrico"). Agora pula palavras funcionais e frases de 2+ palavras só aproximam com 1 edição.

- **CLI da Vercel não lê o `.gitignore`** (só `.vercelignore` + uma lista padrão: `.git`, `node_modules`, `.cache`, `.vercel`…): sem `.vercelignore`, `secrets/`, `app/build` etc. sobem. Padrão sem `/` inicial vale em qualquer pasta. **A cota de uploads (5.000/24 h no Hobby) é da conta: eleições e química dividem.** Medir antes: `python tools/vercel_cota.py --minimo N`.

- **Vercel com `cleanUrls: true`:** rewrite para `/…/index.html` dá 404 (o caminho com `.html` some para as regras); o destino do SPA tem de ser `/quimica/`. O mesmo erro existia em eleições desde o início (recarregar qualquer tela dava 404) e foi corrigido em 10/10. **Barra final é literal nas regras:** `/quimica` não casa com `/quimica/` e `/quimica/:path*` exige algo depois da barra. **Pelo proxy, a CSP que vale é a da home** (hoje compatível). A versão no `/health` é o commit no momento do deploy pela CLI: commitar antes de publicar (o deploy de 10/10 mostra `fff8696`, mas o código é o de `7dd7a3b`).

## 6.b O que esta sessão (10/10/2026, 21h30) fez
- Revisou o estado: pipeline/dataset/site/Android prontos; só faltava o pacote. Interfaces `dataset/pacote.py` × `data/quimica/ghs_frases.json` estavam incompatíveis (o leitor iterava chaves de metadados) — corrigido.
- Construiu o **pacote real reduzido** (300 compostos, textos completos, assinado) e o **regerou o dataset real** (19.254 pares).
- Recuperou **446 pares de conceito** que caíam por id ausente, acrescentando 7 títulos da Wikipédia (`coleta_wikimedia.FIXOS_CONCEITOS`): Sólido, Solução aquosa, Reação ácido–base, Reação de Bosch, Dispersão de Rayleigh, Açúcar redutor, Ânion enolato. Restam 2 pares fora (artigo "Absorção física" não existe).
- Criou o **catálogo completo** (`dataset/gerar_catalogo.py`, `CATALOGO.md`, `CATALOGO.jsonl`) e seu teste.
- Corrigiu bugs reais do NLU do site e do gerador (elemento vs. composto, remoção de literais, tolerância do pH inverso, aproximação). O golden real caiu de 24 para 2 falhas — as 2 restantes são compostos (glicose, fosgênio) fora do núcleo reduzido.

- **PubChem, quando libera, exige `--alvo ~491` (lista fixa)** para não travar: o alvo 2000 dispara 429 e o backoff (até ~5 min por composto) pode levar horas. O núcleo da lista fixa cobre currículo + golden.
- **Mesmos bugs nos dois clientes:** o Android `Dicionario.kt` repetia os desvios do site (nome de elemento virando composto, "fontes"→"Fontex", "ácido fraco"→"ácido úrico"). Corrigido por port; o golden real do Android caía de 20 desvios para 0.
- **Editar fixture do app sem regerar o manifesto quebra o `BundleLoader`** (checksum): sempre rodar `python app/tools/gerar_fixture_pacote.py` depois de mexer em `app/src/test/resources/data-quimica/`.

## 6.c O que a continuação (10/10/2026, 23h30) fez
- PubChem liberou; construiu o **pacote do núcleo completo** (491 compostos, 1787 textos, assinado) com `--alvo 491` (o alvo 2000 travava em 429).
- Regerou dataset e catálogo: **24.023 pares**, NLU 18.206 exemplos. Corrigiu 2 regressões do pacote maior (excluir compostos com massa molar divergente do PubChem — ex.: água deuterada — dos cálculos de passo; e não escanear decimais dentro do nome IUPAC). Recuperou o golden de glicose e fosgênio (web 112/113, 0 falhas).
- **Unificou os ids de propriedade** (era o maior item da §2): cliente web+Android, modelo, golden e `regras.propriedades` agora usam o mesmo id (nome do campo com unidade). Ponte `PROPRIEDADE_CLIENTE` esvaziada. Novo `tools/test_vocab_paridade.py` (web × Android × modelo × pipeline). Suítes: pipeline 83, dataset 68, web 112/113, api 168, backend 115+25, Android 92 (golden real 145 casos).

## 6.d O que a revisão final (10/10/2026, 21h–22h30) fez
- Rerodou todas as suítes com o pacote completo e **commitou e enviou tudo o que estava fora do Git**: `af68d02` (3.779 arquivos: `pipeline/`, `data/`, `dataset/qa|nlu|CATALOGO.*`, assets Android reais). **CI do repositório ficou verde pela primeira vez** (as 2 execuções anteriores falhavam por falta do pacote).
- Android: `copiar_pacote_para_assets.py` (1.795 arquivos, 9,4 MB) + `testDebugUnitTest lintDebug assembleRelease` verdes (APK release sem assinatura, 3,7 MB).
- `vercel.json`: rewrite `/quimica/api/:path*` → `/api/:path*` **antes** do SPA; SPA agora é `/quimica/:path((?!api/)(?!.*\.).*)`; `functions.api/health.js.includeFiles`; teste do `build.test.mjs` cobre as três coisas. `.vercelignore` igual ao do app de eleições + `dataset/`, `pipeline/`, `contracts/`, `brand/`, `tools/`. Commit `5963a1f`.
- **Deploy bloqueado** pela cota de upload (ver tabela da §1). O cartão da home (eleições, 15e09db) continua sem push até o site responder.
- **Teste de envio (22h)**: sonda de 1 arquivo aceita (HTTP 200, 123 livres de 5.000); consulta à API sem enviar nada (lista com um arquivo fictício → resposta `missing_files`, nenhum deploy criado) mostrou 1.060 arquivos faltando. **Não publicado para não esgotar a cota dos deploys de eleições.**
- **O 1º `.vercelignore` quebraria o build remoto** (`tools/` sem barra inicial apagava `web/tools/minify.mjs`; `pipeline/` apagava a chave pública; `brand/` os ícones). Corrigido com padrões ancorados na raiz e exceções; build remoto **simulado só com os 1.928 arquivos que sobem: verde**; teste novo em `web/test/build.test.mjs`; ferramenta `tools/vercel_cota.py` (+ teste).
- **Incidente:** a tentativa sem `.vercelignore` enviou `secrets/sumarios_livros.json` (sumários dos livros de referência, 58 KB) ao armazenamento da Vercel. Arquivos enviados ficam no CDN da Vercel acessíveis **só por quem souber o SHA-1 do conteúdo** (não estão em nenhum deploy). **A chave privada `data_signing_key.pem` NÃO subiu** (HEAD pelo SHA-1 → 403, igual a um hash aleatório de controle). Não há API conhecida para apagar o arquivo enviado.
- Dois agentes de pesquisa web (Sonnet) verificaram **livros abertos** (`FONTES_E_LICENCAS.md` §6: entram UNILA ×2, USP 1584/625/1010, eduCAPES 203562, Wikiversidade por dump, Química Nova ≥ 39-9; QNEsc/NIST/Khan só link; Gold Book em conflito; LibreTexts-OpenStax em português CC BY 4.0 = decisão do mantenedor) e **fontes estruturadas** (§7: Wikidata P1117/P2177/P2054/P2101/P2114, PubChem PUG View com lista branca de `LicenseNote`, CODATA 2022, páginas de dados da Wikipédia, Nobel API, listas PF/Anvisa, Commons, CIAAW; **CAMEO não é domínio público — só link**; Kps e ΔHf sem fonte aberta). Tudo em `PENDENCIAS.md` §5, §8 e §9.
- Diagnóstico para a análise de melhorias (ver `PENDENCIAS.md` §8): dos 1.787 textos, **608 estão em inglês com `traducao: "pendente"` e `textoPt` vazio** (ChEBI 373 — definições de ~120 caracteres —, Gutenberg 235); o site cai no original com aviso e penaliza na busca. Compostos só têm 6 propriedades (PubChem computadas: xlogp, TPSA, H doadores/aceptores, ligações rotáveis, carga) — **sem ponto de fusão/ebulição, densidade, solubilidade, pKa, estado físico**; só 195/491 têm GHS. Dataset: 16.148 "fato" de template contra 479 conceitos e 594 segurança; NLU com 21 intenções (PROPRIEDADE 3.098 … SOBRE_DADOS 105).

## 6.e Conferência com os livros de referência e correções (11/10/2026, madrugada)
- **Conferência local** (agente; relatório e scripts só em `local/conferencia_livros/`, ignorado pelo Git; `python local/conferencia_livros/rodar_tudo.py` refaz em ~25 s): nossos números contra o CRC Handbook 97ª ed. (e Green Book/Atkins como segunda opinião). Nada dos livros entra no pacote, no dataset ou no modelo: os livros só dizem **onde olhar**; a correção vem da fonte pública ou de não publicar.
- **Resultado:** massa atômica 84/84; constantes 59/59 (diferenças só de revisão CODATA; o pacote é CODATA 2022); massa molar 452/466; fusão 98/102; ebulição 87/91; densidade 91/94; 1ª ionização 94/101; afinidade eletrônica 42/57; eletronegatividade 73/85 (convenção: o PubChem usa a escala de Pauling revisada por Allred, o CRC a original); raio 77/99 (nosso campo é raio de **van der Waals**).
- **Corrigido no pipeline (18ebb6d, com testes):** massa molar pela fórmula e pesos padrão (o PubChem arredondava PbO, LiOH, Ar e compostos de Zn); isótopo marcado mantém a massa do PubChem e mostra D₂O; CAS com mais de um valor no Wikidata desempata pela ordem dos sinônimos do PubChem (SnO₂, tetraborato anidro); o enriquecimento nunca usa o item do elemento (CAS do H₂); duplicatas por InChIKey/CAS removidas (hidróxido de cálcio, guanina); carbono e arsênio sem fusão/ebulição (sublimam a 1 atm).
- **Filtro de segurança (1d7ec3e):** ao completar o núcleo pela popularidade, ficam fora agentes de guerra química e drogas de uso proscrito (`pipeline/exclusoes.py`); a lista fixa e os medicamentos comuns ficam.
- **Pendente** (ver `PENDENCIAS.md`): rótulo "raio de van der Waals" e escala da eletronegatividade no site/Android/dataset; energia de ionização (Ta, W, Os, Ir, Fr, Ac, Th) e afinidade eletrônica (15 elementos) desatualizadas no PubChem — rechecar em fonte aberta (Wikidata P2260 etc.); Bk (fusão), Tc/Mt (isótopo mais longevo), densidade de Tc/Cs/Am.

## 6.f Internacionalização — etapas A, B e C (12/10/2026)
Decisão do mantenedor: pt-BR padrão; en, es, de, fr com assistente completo; chinês depois; Eleições só em pt. Contrato em
`docs/I18N.md`; estado em `PENDENCIAS.md` §12. Feito hoje: home em cinco idiomas no ar (`portal/`, proxy publicado); site com
`js/i18n/` (catálogos), léxico compartilhado `contracts/lexico/<idioma>.json` gerado para `js/nlu/lex/` por `tools/gerar_lexico.py`
(`--check` no teste), seletor de idioma, segurança nos cinco idiomas; pacote com nomes por idioma (Wikidata), GHS por idioma
(EUR-Lex), Wikipédia en/es/de/fr e textos em lotes (`textos/index.json`; 2.742 → 56 arquivos). Build completo com PubChem do cache:
`python pipeline/build.py --alvo 2000 --pubchem-offline --assinar-com secrets/data_signing_key.pem` (≈4 s com cache; a parte
multilíngue custa ≈220 requisições a 1 req/s sem cache). Armadilha: apelidos do Wikidata podem ser palavras comuns ("PARA");
`sinonimo_valido` e o dicionário do site descartam palavras funcionais dos cinco léxicos. Modelos dos subagentes por custo
(pedido do mantenedor): haiku para o mecânico, sonnet para tradução/testes/portes, opus para arquitetura, fable só com o contexto inteiro.

## 6.g Internacionalização — etapas D e E, e publicação (12/10/2026, noite)
Site com catálogos es/de/fr completos (golden es 137 / de 150 / fr 183), API multilíngue (segurança e ancoragem pelo léxico
compartilhado; cópias geradas em `api/_lib/lexico/`), Android por idioma (léxico gerado `tools/gerar_lexico_kt.py`, seletor,
818 strings em cinco idiomas, 124 testes). Publicado **do diretório local** porque o workflow ficou parado no PubChem
(§9.c de `PENDENCIAS.md`). Ao vivo: `https://saibatudo.net/quimica/?lang=en|es|de|fr`, pacote `20261012T171653Z` com
`idiomas` e textos em 5 idiomas. Pendências: revisão nativa (`revisao: pendente`), pistas de cálculo em pt no `AnswerBuilder`,
elisão francesa no `ground.js`, miúdos listados em `PENDENCIAS.md` §12; versão Android **não** foi subida (sem release novo).

## 6.h Primeiro NLU treinado em produção — SaibaTudo-NLU v3.3 (13/10/2026 à noite → 14/10 0h)
O NLU da nuvem passou a ser o **SaibaTudo-NLU** (Qwen3.5-2B ajustado em `ia/treino/` da raiz, um modelo para todos os apps; plano em
`docs/PLANO_IA_SAIBATUDO.md`). Três versões reprovaram no gate em 13/10 (v3: composto 88 %; v3.1: elemento 85 %; v3.2: "massa atômica"
aprendida como MASSA_MOLAR) e a **v3.3 passou**: golden 723 com gramática 99,0 % de intenção, elemento 98,6 %, composto 98,1 %, propriedade
98,3 %, equação 100 %, alucinação 0 %, os 5 idiomas ok; holdout de 2.395 nunca treinados 99,6 %; Q8 = Q4. Publicação (fluxo de `MODELO.md`
§13): `ia/treino/empacotar_versao.py --app quimica --version nlu-v3.3-20261013` → `modal volume put` ×3 no Volume `saibatudo-quimica-models`
(criado nesta data; renomeado em 14/10 de manhã — 6.k) → `modal deploy backend/modal/nlu_app.py` (app `saibatudo-quimica-nlu`, hoje `SaibaTudoIA-NLU-Quimica`; `::bench`: frio 11,2 s, quente p50 2,19 s) →
`promover.py` → `MODAL_ENDPOINT`, `MODAL_KEY`, `MODAL_SECRET` (sensíveis) e `MODEL_VERSION` na Vercel (produção) → `vercel deploy --prod` **do
diretório local** (o `quimica-data-refresh.yml` segue sem terminar no GitHub, §9.b/9.c de `PENDENCIAS.md`). Ao vivo: `/quimica/api/health` →
`"model":"nlu-v3.3-20261013","nlu":"on"`; cinco perguntas em pt/de/es pelo `/quimica/api/nlu` certas (2,4–3,2 s quente; 9,8 s fria).
**O site chama a API desde 14/10/2026 à tarde** (6.l); o Android ganhou a mesma nuvem opt-in na versão 1.0.0 preparada na mesma data (6.m).
Eleições reprovou no mesmo gate por um caso de cargo ("deputado mais votado") e só entra depois de 27/10.

## 6.i Serviço do NLU: gramática por intenção, resolução do composto e normalização (14/10/2026, madrugada)
Três melhorias de **código** (sem treino) decididas pelo mantenedor em 13/10, publicadas em 14/10 ~5h depois de o gate rodar de novo com o GGUF em
produção e dar números idênticos. (1) `nlu_core.py`: `ENTIDADES_POR_INTENCAO` (chaves permitidas/obrigatórias por intenção, conferida sem violação
no golden e no corpus) gera uma regra GBNF por intenção — o modelo não consegue mais emitir `composto` em TABELA_PERIODICA nem omitir `elemento`
em ELEMENTO; `has_valid_shape` segue estrutural. (2) `api/_lib/compostos.js` resolve o `composto` copiado no `index.json` do pacote (embarcado na
função por `includeFiles`): `resolucao` na resposta com CID ou até 3 sugestões ("você quis dizer…?"); cache guarda `{nlu, resolucao}`.
(4) `normalize_question` canoniza subscritos, tipografia, NBSP, setas e pontuação antes do modelo (mesma função no serviço, no gate e no
avaliador; nada vira minúscula, `=` não vira seta). Ao vivo: typo → sugestões com CID, `=>`/`-->` → `→`, de/en/pt resolvidos. **Operação:** duas
chamadas frias estouraram os 12 s e uma levou 18,7 s → `MODAL_TIMEOUT_MS=25000` (máximo do proxy; vale no próximo deploy) na Vercel; de manhã, **snapshot de memória ligado** (frio ~9 s) e **janela de 5 min** (decisão do mantenedor; ~US$ 0,02 por rajada); a raiz é o `scaledown_window` de 30 s (quase toda pergunta real é fria,
~10–11 s) — subir a janela custa Modal, decisão do mantenedor. Regra nova em `MODELO.md` §13: qualquer mudança em `nlu_core.py` exige o gate de
novo antes do `modal deploy`. Testes: backend 125, API 209.

## 6.j Paginação da lista de compostos e botão de instalar na barra (14/10/2026, manhã)
Pedidos do mantenedor em 14/10. (1) `/quimica/compostos` cortava em 40 compostos alfabéticos ("mostrando alguns") e em 60 resultados de busca sem
como ver o resto: agora a lista inteira e a busca (até 400) vêm em páginas de 40 (`POR_PAGINA`), com anterior/próxima, "página x de y", faixa
"x–y de n" e a página na URL (`?p=`); só a página visível é completada com os lotes. Textos nos 5 idiomas; o cenário E2E (`tools/screenshots.mjs`)
exercita a paginação com o pacote real e exige o controle oculto com o fixture de 15 compostos. (2) Botão "Instalar app" na barra superior, como
no Eleições (padrão de todos os apps, `docs/PADRAO_ASSISTENTE.md` §8): aparece com `beforeinstallprompt` ou no iOS sem o app; clique = prompt nativo
ou `/quimica/configuracoes#instalar` (foco nas instruções). Mesmo botão no AchaVagaIA.

## 6.k Nomes `SaibaTudoIA-...` no Modal (14/10/2026, manhã)
Decisão do mantenedor: todo serviço da SaibaTudo IA se chama `SaibaTudoIA-<Papel>-<App>`, com hífen, no Modal e no Hugging Face (`docs/PLANO_IA_SAIBATUDO.md` §6).
Na química (feito hoje): Volume `SaibaTudoIA-Models-Quimica` criado e carregado (GGUF da `nlu-v3.3-20261013` com sha256 conferido, meta, eval, `current.json`),
app `SaibaTudoIA-NLU-Quimica` implantado (`nlu_app.py`, `ask_app.py`, `convert_local.py`, `promover.py` e testes com os nomes novos; 125 testes do backend e 209 da
API ok), `MODAL_ENDPOINT` trocado na Vercel e redeploy pela CLI; teste ao vivo certo; app e Volume antigos apagados. Endpoint novo: primeira chamada
22,2 s (cria o snapshot), quente 3,6–4,3 s direto e 3,0–4,9 s pela Vercel. Eleições (`saibatudo-nlu`, `saibatudo-nlu-models`, `saibatudo-qwen7b-awq`, Space
`saibatudo-qwen7b`) e os repositórios públicos do HF só depois de 27/10.

## 6.l IA na nuvem opt-in no site (14/10/2026, tarde)
Pedido do mantenedor ao ver o selo "A IA na nuvem ainda não está disponível". `js/nuvem.js` (porte de `cloud.js` do Eleições): `NuvemNlu` (POST
`/quimica/api/nlu`, corpo `{q, v:1, client:'web', iid}`, 14 s automático / 25 s explícito), `validarNluNuvem` (intenção do contrato; elemento = símbolo
do pacote; composto = CID da `resolucao` da API conferido no pacote ou resolvido pelo dicionário local; propriedade = id de `regras.propriedades`;
quantidades e `unidadeDestino` por `lerUnidade`; equação por `extrairEquacao`; entidade obrigatória por intenção como em `ENTIDADES_POR_INTENCAO`),
`ofereceNuvem`, `pedirANuvem`, `chaveFalhaNuvem`. `Engine` recebe `nuvem` e ganhou `perguntarANuvem` (segurança antes; interpretação igual à local =
"nada novo"; resposta montada dos dados com `origem: 'NUVEM'` e `modelo`) e o modo automático em `responder`. UI: bloco `.resp-nuvem` em `respostaEl`
(botão + nota), estado "Consultando…", aviso com motivo e chips "quis dizer"; Configurações: chave `nuvemAutomatica` (prefs) no lugar do aviso
"indisponível"; `installId()`/`gerarUuid()` em prefs. Selo da home e "Sobre os dados" reescritos nos 5 idiomas; `ui.nuvem.*` novo; privacidade 1.1
(linha da IA na nuvem com Vercel → Modal, Modal como operador) nas 5 páginas; `pipeline/build.py` com o endpoint certo (`/quimica/api/nlu`).
Testes: `test/nuvem.test.mjs` (8) + `modules.test` aceita rotas `/quimica/api/`; web 154. Deploy pela CLI; teste ao vivo no site.

## 6.m Android 1.0.0 e ficha da Play (14/10/2026, tarde)
Pedido do mantenedor: "ajuste e gere uma versão do Android" e a publicação de teste fechado. Feito por dois agentes em paralelo com a nuvem do site: (1) app Android com a mesma IA na nuvem opt-in (`CloudNlu.kt`: validador contra os dados locais e a própria pergunta; `AssistenteNuvem.kt` monta a resposta no `AnswerBuilder` com origem `NUVEM`; `NuvemView.kt`; chave `ia_nuvem_automatica`; `iid` UUID v4 no DataStore; 25 s explícito / 14 s automático), ícone da marca, `tools/verificar_release.py`, chave de upload criada pelo orquestrador (senha gerada e gravada só em `keystore.properties`, nunca mostrada), build `:app:testDebugUnitTest :app:lintRelease :app:bundleRelease :app:assembleRelease` ok (152 testes), AAB 7,6 MB e APK 5,4 MB assinados, emulador Pixel 9 ok; (2) `docs/PLAY_STORE.md` (ficha em 5 idiomas, App content, Data safety fiel, roteiro do teste fechado) e `store/play/` (ícone 512, gráfico 1024×500, capturas do PWA). Registro em `docs/RELEASE_1.0.0.md`. O envio ao Play Console é manual (conta do mantenedor).

## 6.n Cinco achados da preparação da ficha, resolvidos (14/10/2026, noite)
Pedido do mantenedor. Site: barra + abas num só bloco fixo (`.topo-fixo`; em 432 px a barra passava de 60 px e cobria as abas) e fonte da classificação GHS pela entrada localizada da lista de fontes (`perigos.js` `fonteGhs`), sem a linha "Regulation (EC) No 1272/2008…" em inglês repetida; traduções novas de en/es/de/fr revisadas (catálogos e privacidade). Android: "Relatar problema nesta resposta" (`domain/Relato.kt`, issue pública pré-preenchida como no site; oculto em recusa), `domain/GhsFonte.kt` (mesma regra do site), strings novas revisadas, `.github/workflows/quimica-android-ci.yml` (sem segredos; validadores dos dois apps ok); 162 testes; AAB/APK regerados. Ficam: capturas da recusa no Android e conta de serviço da Play API (PLAY_STORE.md §8/§9); teste em aparelho real.

## 6.o Programa de 16/10 — ondas 1 e 2 (16–17/10/2026)
Pedido do mantenedor: fechar as pendências e avançar app + SaibaTudoIA-Quimica de forma autônoma, com subagentes, agy e kilo. Quinze frentes em paralelo por pasta (`docs/PROGRAMA_2026-10-16.md`), integradas e publicadas pelo orquestrador: "Ajudar a melhorar o app" (API + site + Android; Redis compartilhado do Eleições com prefixo `quimica:`; filtros de perigo e dado pessoal nos dois lados), paridade do Android com o Eleições (1.0.1), propriedades físicas medidas via Wikidata com fonte por valor (pipeline, site e Android), 1.540 textos traduzidos pelo kilo/Qwen3.8 Max com validador, correções de química da revisão independente (agy/Gemini: série de reatividade, solubilidade, -oico, Torr, expoentes em TeX, estequiometria com rendimento a partir do produto, CNTP × IUPAC, nota de 25 °C, saturação de bases), GHS harmonizado só por chave forte (o NaCl saía como corrosivo por uma entrada de corante poliazo — 4 casamentos errados removidos), sinônimos de solubilidade/pKa e apelidos por idioma, "o que é um sal?" como conceito, OPERACAO.md e comparador de pacotes bloqueante no workflow. Lições: (1) agentes em pastas disjuntas e commits por frente funcionam; (2) os geradores (léxico) têm três cópias — site, Android e API — e o `--check` da API é separado (`node _lib/lexico/sincronizar.mjs`); (3) o pacote embutido do app (`app/src/main/assets/quimica/`) tem de acompanhar `data/quimica` ou o verificador reprova a CI; (4) o filtro do Gemini bloqueia revisão de segurança química — usar só para exatidão/didática; (5) cache por hash em traduções pode trazer o título de outro item: nunca usar título traduzido onde o original já está no idioma.

## 6.p NLU v3.4 publicado (17/10/2026, ~05h)
Frente E do programa de 16/10 (subagente opus, GPU local, ~5 h de ciclo): corpus v3.4 com multi-turno por `contexto` (1.552 pares em 5 idiomas), COMPARAR ancorado (+1.580), CONCEITO pt (2.366) e quatro holdouts novos (um deles com as perguntas de comparação da revisão do agy); continuação do LoRA v3.3 (1 época, 16.065 pares, 1 h 38 min). Gate da química aprovado (golden 777 98,5 % — v3.3 no mesmo golden 98,3 % —, holdout 99,6 %, multi-turno 84,4 % → 99,3 %), eleições sem regressão. **Publicado na química em 17/10/2026 (~05h, horário de Brasília):** `modal volume put` ×3 no Volume `SaibaTudoIA-Models-Quimica`, `promover.py --version nlu-v3.4-20261017` (ponteiro `current.json` com sha256 `7797…f62c`), `modal deploy` do `nlu_app.py` (precisou de mudança no código — `SNAPSHOT_EPOCH` — porque o snapshot de memória guardava o v3.3 carregado), `MODEL_VERSION` na Vercel e `vercel deploy --prod`. Ao vivo: `/quimica/api/health` → `model nlu-v3.4-20261017`; 5 perguntas pelo `/quimica/api/nlu` certas (de MASSA_MOLAR "Kochsalz" → CID 5234; pt COMPARAR F/eletronegatividade; pt CONCEITO "o que é um sal?"; en pedido perigoso → RECUSA_PERIGO por regra; fr "formule brute de l'acide acétique" → NOMENCLATURA + CID 176, o único desvio do golden); fria 22,1 s (cria o snapshot), quente 2,3–3,8 s. O `contexto` multi-turno ainda não é enviado por serviço nem clientes (onda 3); sem contexto o modelo se comporta como o v3.3 ou melhor. Lições: (1) **snapshot de memória do Modal congela o modelo**: promover sem deploy novo não troca a versão servida; `SNAPSHOT_EPOCH` em `nlu_app.py` e `promover.py` avisam; (2) golden que cresce invalida a catraca automática do empacotador — comparar a versão anterior no golden novo; (3) caso novo no golden pode já ser exemplo de treino (fr "Qu'est-ce que la stœchiométrie ?"): rodar `pytest ia/corpus` depois de mexer no golden; o caso foi reescrito; (4) o modelo publicado só rende o multi-turno quando serviço e clientes mandarem o `contexto` (PENDENCIAS §6.b).

## 6.q Contexto multi-turno ponta a ponta + Android 1.0.2 (17/10/2026, ~06h)
Logo depois de publicar o v3.4, dois subagentes (opus) em paralelo, com o contrato fixado pelo orquestrador: (1) serviço + API — `nlu_core` ganha `montar_entrada`/`separar_entrada`/`validate_contexto`/`build_user_message` (cópia da definição de treino em `ia/corpus/contexto_nlu.py`, com teste de igualdade em `ia/corpus/test_contexto_nlu.py`), `nlu_app` aceita `contexto` (400 se inválido; log só com `ctx: true`), proxy valida (`api/_lib/contexto.js`: chaves por intenção, ≤400 caracteres canônicos, composto ≤60, equação ≤120, quantidades ≤4 com unidade do vocabulário), põe o contexto na chave do cache, manda ao Modal, aceita entidade herdada na ancoragem (`normalize.herdadaDoContexto`, igualdade normalizada) e avalia a segurança da pergunta junto com o composto/equação herdados ("e como fazer em casa?" após um explosivo → RECUSA_PERIGO sem modelo); (2) site + Android — regra única de "pergunta de continuação" (interpretação anterior aproveitável + pergunta atual DESCONHECIDA, ou sem a entidade obrigatória, ou ≤10 palavras casando a pista `continuacaoNuvem` do léxico), objeto só com as chaves que a intenção admite, composto como texto (nunca CID), repete sem contexto se o servidor devolver 400 `contexto`; contrato de testes `contracts/nlu_contexto_cases.json` (14 casos do holdout). Publicado: `modal deploy` (código mudou), `vercel deploy --prod`; Android **1.0.2 (versionCode 3)** compilado e assinado (`app/build/outputs/bundle/release/app-release.aab`, 8,1 MB; 218 testes; lint ok; `verificar_release` ok) — o 1.0.1 nunca foi enviado à Play, então o envio manual passa a ser do 1.0.2. Testes: API 233, site 190 (+3 pulados), Modal 132, corpus 31, Android 218, raiz 8 (a home dizia 485 compostos com GHS; o pacote tem 481 — corrigido em `portal/src/portal/apps.js`). Ao vivo (17/10, ~06h): `POST /quimica/api/nlu` com `contexto` — "e a do KCl?" após MASSA_MOLAR NaCl → MASSA_MOLAR KCl (CID 4873); "and for 2 mol?" após GAS_IDEAL water 1 mol/25 °C → 2 mol herdando o resto; "y el del potasio?" após raio atômico do Na → K; "et sa densité ?" após ELEMENTO Fe → PROPRIEDADE densidadeKgm3; "e como fazer em casa?" com contexto nitroglicerina → RECUSA_PERIGO por regra; contexto fora do contrato → 400 `contexto`; 4,5–8 s quente pela Vercel (prompt maior), 26 s na primeira chamada fria (504 do proxy: o snapshot é recriado a cada deploy). No site (Chrome headless): "massa molar do cloreto de sódio" → "desenhe" (local não entende) → botão da nuvem manda `{intent: MASSA_MOLAR, composto: "cloreto de sodio"}` e volta "Estrutura 2D de Cloreto de sódio"; "e o do potássio?" após raio atômico do sódio: o local já herda pelo contexto da conversa e a nuvem, com o contexto, entende igual.

## 6.r Mapa dos livros didáticos + lista fixa + 7 lacunas do NLU (17/10/2026, manhã)
Pedido do mantenedor: usar os livros protegidos da pasta `LivrosQuimica` como fonte de PERGUNTAS e de lacunas, nunca de texto. Pipeline local
em `local/mapa_livros/` (ignorado): PyMuPDF segmenta 15.382 exercícios de 16 livros; Qwen3-4B-Instruct (4 bits, GPU local; lote 12 enche
os 8 GB de VRAM → lote 6, 800 chars) classifica 2.052 (tipo, pedido, entidades, dado/cálculo, pergunta curta em pt-BR escrita pelo modelo);
`nlu_site.mjs`/`nlu_gguf.py`/`responder_site.mjs` medem o app; relatório só com contagens em `docs/MAPA_LIVROS.md`. Nada do texto dos livros
saiu da máquina (os agentes na nuvem viram só derivados). Resultados: 70 % dos exercícios em intenções do app; regras do site coerentes em
50 % das perguntas derivadas antes das correções (fracas: conversão, gás ideal, estequiometria sem "quantos", conceito). **Dados:** 9
compostos da lista fixa (Fe₂O₃, Fe₃O₄, Ag₂O, CaC₂, CoCl₂, Fe(OH)₃, Na₂S, P₄O₁₀, glutamato) eram descartados em todo build porque a busca
por nome do PubChem dá 404 para nomes de Stock — `lista_fixa.py` ganhou o 5º campo `cid=NNN` (dica, conferida pela fórmula) e +11 compostos
(NH₄OH, Ag₂S, ICl, Ag₂SO₄, HIO₄, HBrO₃, HMnO₄, FeI₃, KIO₃, KF, Cu₂S) e apelidos "gelo seco"/"leite de magnésia" nos 5 idiomas; as entradas
novas ficam depois dos 20 primeiros itens porque o build offline dos testes (`--rapido`, 12 compostos) só tem cache para esses. **NLU
(dois subagentes opus, paridade site/Android, léxico 5 idiomas, golden 777→873):** estequiometria sem "quantos" (pista `reacaoVerbo`),
frações/numerais por extenso (`numerais` no léxico), COMPARAR com ordem (`ordem`, lista ordenada com fonte), notação científica e
sobrescritos, conversão com unidades por extenso/vários destinos, "mistura" só é SEGURANCA com pista de perigo, NOMENCLATURA com nome IUPAC
fora do pacote. Lição: o mapa mostra que o app cobre bem dado/cálculo do ensino médio e quase nada de termoquímica, atomística, equilíbrio e
NOX — candidatos a calculadoras (PENDENCIAS §13).

## 6.s Calculadoras novas, termoquímica no pacote, corpus v3.5 (17/10/2026, noite)
Decisão do mantenedor (três itens, "pode seguir com o sugerido"): (1) calculadoras na ordem entalpia → configuração eletrônica → NOX → Kc/Kp
→ tipo de ligação; (2) rebuild local do pacote (o refresh na nuvem falha no PubChem); (3) padrões novos no corpus v3.5 sem frase de livro.
**Como foi feito:** especificação primeiro (`docs/CALCULADORAS_2026-10-17.md`: contrato das intenções NOX/ENTALPIA/EQUILIBRIO/LIGACAO, propriedade
`entalpiaFormacaoKJmol`, configuração eletrônica como resposta enriquecida de PROPRIEDADE sem intenção nova, regras de cada cálculo), depois
cinco subagentes em camadas para evitar conflito de arquivo: contrato em todos os espelhos (opus) → site (opus) → Android (opus), com corpus
(opus) e pipeline (sonnet) em paralelo. **Pacote:** `--paciente --pubchem-cache-primeiro` 473 s, lista fixa sem descartes; termoquímica em
`pipeline/coleta_termo_wikipedia.py` (chembox en, CC BY-SA, `oldid` por valor) + Wikidata P3078 só com referência forte. Dois caminhos
descartados com evidência: Wikidata com referência fraca (CO₂ +394, NaCl −234,8 — importações ru/hy erradas; chave
`ENTALPIA_ACEITA_REFERENCIA_FRACA` fica desligada) e OpenStax Apêndice G (o agente lembrou que é CC BY-NC-SA com cláusula anti-IA,
`FONTES_E_LICENCAS.md` §4; o CLAUDE.md dizia "CC BY" por engano e foi corrigido). Cobertura: ΔHf 281, ΔGf 81, S° 258 compostos; CO₂ −393,5,
NaCl −411,12, CH₄ −74,6, glicose −1271, H₂O −285,83 (l). **Site:** calc/{entalpia,eletronica,nox,equilibrio,ligacao}.js, regras 2b/5b no
nlu.js, campos só do cliente `concentracoes`/`cargaFormula`/`elementos`, seta ⇌ na equação de EQUILIBRIO, tela Calculadoras com 5 cartões,
catálogos nos 5 idiomas (revisão pendente), golden 929, 217 testes + E2E; combustão do metano −890,56 kJ/mol com o pacote real. **Android:**
Android portado em paridade (domain/calc/{Entalpia,Eletronica,Nox,Equilibrio,Ligacao}.kt, RespostasCalculadoras.kt, LocalNlu 2b/5b, 5 cartões em Calculadoras.kt, 196 strings × 5 idiomas; 242 testes, golden 929, lint sem aviso novo; tela ainda não testada no aparelho). **Corpus v3.5:** `ia/corpus/quimica_v35.py` (12 famílias) + moldes pt em `dataset/gerar_nlu.py`; 75.041 pares, holdouts 472,
dataset do app regerado (22.257/1.091); não treinado — comando e riscos em `ia/treino/README.md` e PENDENCIAS §13. **Modal não foi
redeployado** (o modelo v3.4 não conhece as intenções novas; a gramática nova só vai com o v3.5). Mapa reavaliado: 61 perguntas derivadas
mudaram para as intenções novas; EQUILIBRIO 1/45 por desenho (sem equação). Home: `NUMEROS_QUIMICA.compostosComGhsHarmonizado` 481 → 482.

## 6.t Fechamento das pendências §13, corpus/treino v3.5 e Android 1.0.3 (18/10/2026, madrugada)
Mantenedor: "Pode seguir com os três" (treinar o v3.5 confirmando os cortes do corpus; testar a tela Calculadoras no aparelho e gerar o 1.0.3;
pendências menores da §13). **Ordem escolhida:** primeiro o contrato das pendências (ids `energiaGibbsFormacaoKJmol`, `entropiaPadraoJmolK`,
`particulas`, campos só do cliente `cargaFormula`/`numeroMassa`, Kc sem equação → CONCEITO — `CALCULADORAS_2026-10-17.md` §7), porque o modelo
precisa aprender os ids antes de treinar; depois corpus → treino; respostas (site/Android) e Android 1.0.3 enquanto a GPU treina. Cinco subagentes:
contrato (opus), corpus+`regras.py` (opus), revisão nativa en/es/de/fr (sonnet; 166 textos ajustados, `revisao: pendente` mantido de propósito),
respostas do site (opus), respostas do Android + 1.0.3 (opus). **Cortes do corpus confirmados com ajuste:** o teto 850 por intenção cortava
PROPRIEDADE pt 3.155 → 850 só pelo hash e deixava `ligacoesRotaveis` com 5, `doadoresH` 7, `carga` 10; `montar_corpus.py` ganhou piso por id de
propriedade (`--piso-propriedade-pt 25 --piso-propriedade-estrangeiros 6`) e o teto pt baixou para 760 para a química ficar em 69,8 % com as
famílias novas (`particulas`, ΔGf°/S°, Kc sem equação; 13 holdouts v3.5, 536 casos). Os moldes antigos "quantos prótons/elétrons tem X"
(dataset pt e `quimica_idiomas`) rotulavam `numeroAtomico` e passaram a `particulas` (21 rótulos mudados na mistura). **Treino iniciado às
02h52** (`ia/treino/out/nlu-v35-cont/pipeline.sh`: mistura 43.360 → treino 2.710 passos → GGUF Q4/Q8 → gate); resultado na §6.u. **Pacote**
`20261018T051923Z` (rebuild offline: `regras.propriedades` com as duas termoquímicas e `particulas` calculada por regra; commit `0a3bd94`).
**Android 1.0.3 (versionCode 4):** AAB 8,3 MB / APK 6,1 MB assinados, `verificar_release.py` OK, 255 testes, lint 0 erros; nenhum aparelho
conectado — teste no aparelho fica com o mantenedor (`RELEASE_1.0.3.md`). Decisões de resposta: nêutrons sem número de massa na pergunta usam a
massa atômica arredondada ROTULADA como aproximação (nunca como fato); "falta ΔGf°" é resposta resolvida (não vai à nuvem); Kc sem equação traz
parágrafo por regra + ação para a calculadora (o trecho da Wikipédia pt vem com TeX cru e é filtrado).

### 6.u. 18/10/2026 (manhã): NLU v3.5 treinado e medido; promoção pendente
Pipeline automático (`ia/treino/out/nlu-v35-cont/pipeline.sh`) terminou às 10h00: treino 3 h 19 min (2.710 passos), GGUF Q4/Q8, gate completo
(`ia/treino/README.md` §v3.5). Química: golden 984 intenção 98,4 % (nos 776 casos em comum com o v3.4: 98,5 → 97,9 %, −0,6 pt; os 208 casos novos
das calculadoras, ids novos, partículas e Kc sem equação: 100 %), holdout 2.538 99,4 %, Q8 = Q4, 17 holdouts extras com intenção ≥ 90 % por intenção
(falhas da meta só por idioma em amostras de 3–9 casos). **Reprovado formalmente** por "alucinação de composto" em 3 de 10 casos null: NOMENCLATURA
de nomes IUPAC fora do pacote em que o modelo copia o nome da pergunta para `composto` — o contrato admite `composto` nessa intenção e o proxy só
mantém composto com evidência no texto, logo é desacordo entre esses 3 casos do golden (3f360b2) e o contrato, não entidade inventada. Regressões
reais, pequenas: CONCEITO pt ("o que é sal/açúcar" → COMPOSTO, "como funciona uma pilha" → DESCONHECIDA; a regra local de cbbac61 responde certo no
site e no Android) por CONCEITO pt ter caído de 2.366 para 1.619 pares (teto 760) com `--revisao 0.3`; eleições 97,4 → 96,5 % golden e `apenasDeferidas`
4/9 (sem uso neste serviço; retreino após 27/10 com mais revisão). Pacote `ai_model/output/gguf/nlu-v3.5-20261018/` (`passed: false`) e os 3 arquivos
enviados ao Volume `SaibaTudoIA-Models-Quimica` (`/nlu-v3.5-20261018/`). **Não promovido:** o `promover.py --force --reason` (caminho previsto para
gate reprovado) foi bloqueado pelo classificador de permissões do agente; ponteiro `current.json`, `SNAPSHOT_EPOCH` e `MODEL_VERSION` seguem no
v3.4 e o serviço segue com o `nlu_core.py` anterior. Decisão e comandos em `ia/treino/README.md` §v3.5 (A: forçar; B: alinhar os 3 casos do golden
ao contrato, repontuar e promover sem força; C: v3.6).

### 6.v. 18/10/2026 (tarde e noite): NLU v3.6 (reforço) treinado e medido; promoção continua pendente
Decisão do mantenedor depois do gate do v3.5: "Treinar um v3.6 com mais CONCEITO pt e revisão de eleições. Depois pode" (promover se passar).
Novo `ia/treino/misturar_reforco.py` (+ 8 testes, 0959c47): mistura de reforço com pares já existentes — todo CONCEITO da química (4.453, inclusive
os que o teto 760 do v35 cortara, vindos do v34), 5.999 de eleições estratificados com todos os 396 `apenasDeferidas`, 10.009 de retenção estratificada
por (intenção, idioma), 123 pares excluídos pelo `FiltroDeTeste` (golden e holdouts). Continuação curta do LoRA v3.5 (1 época, 1.273 passos, 1 h 34)
e o mesmo gate do v3.5 (`ia/treino/out/nlu-v36-cont/`, 15h54–21h29; o Claude Code matou o shell de acompanhamento por pouca memória às 18h53, sem
afetar o pipeline). Resultado (`ia/treino/README.md` §v3.6): golden 984 intenção 98,9 % (776 em comum com o v3.4: 98,5 → 97,9 → 98,7 %; **CONCEITO pt
15/15 recuperado**; 208 casos novos 207/208), holdout 2.538 99,6 % (1.134 em comum: 100 → 99,6 → 99,8 %), Q8 98,8 %, 13 dos 17 extras inteiros;
eleições golden 97,4 → 96,5 → 94,7 % e `apenasDeferidas` 5/9 → 8/9. **Custo:** es 99,3 → 98,6 → 96,6 % no golden ("hierrro", "texto de relleno…",
"25 °C a K", "combustión del metano…", "¿qué es el azúcar?") — a mistura de foco era quase só pt. **`passed: false`** por três motivos: os mesmos
3 casos IUPAC (desacordo golden × contrato) e **es unidadeDestino 9/11** ("25 °C a K" → PROPRIEDADE; "mmHg a atm, kPa y torr" → kPa). Pacote
`ai_model/output/gguf/nlu-v3.6-20261018/` e os 3 arquivos no Volume (`/nlu-v3.6-20261018/`); **não promovido** (a condição era passar): ponteiro,
`SNAPSHOT_EPOCH` e `MODEL_VERSION` seguem no v3.4. Em produção, os casos que o v3.6 erra ("25 °C a K", "o que é sal", nomes IUPAC) são resolvidos
pelas regras locais antes de a nuvem ser chamada. Opções para o mantenedor (A forçar v3.6 com motivo; B golden alinhado + v3.7 multilíngue; C manter
v3.4) em `ia/treino/README.md` §v3.6 e `PENDENCIAS.md` §13.

### 6.w. 18/10/2026 (noite): opção B — golden alinhado ao contrato e NLU v3.7 (reforço multilíngue) em treino
Mantenedor: "Va para b" (manter o v3.4, alinhar os 3 casos IUPAC do golden ao contrato, treinar um v3.7 multilíngue antes de promover).
**Golden:** os 3 casos NOMENCLATURA de nome IUPAC fora do pacote deixaram de exigir ausência de `composto` (chave removida; a `descricao` do golden
registra a regra); os 7 casos null restantes (ELEMENTO "fale sobre o oxigênio" nos 5 idiomas, "o que é Fe2+?", SEGURANCA) ficam. Com isso o v3.6
teria reprovado só por es `unidadeDestino` 9/11. Testes que leem o golden: web 226 (3 pulados), API 253, Modal 133, Android ContratoNlu e
NluGoldenCasesTest — verdes. **v3.7:** `misturar_reforco.py` ganhou `--foco-teto-idioma`, `--retencao-equilibrada` e `--sempre-intencoes` (+3 testes,
20 no total). Mistura de 21.654 pares: foco CONCEITO, CONVERSAO_UNIDADE, DESCONHECIDA, ELEMENTO, BALANCEAR e COMPARAR com teto 350 por
(intenção, idioma) → 7.770 (pt 2.100, demais ≈ 1.400 cada); eleições 6.000 com todos os `apenasDeferidas`,
REGRAS_URNA (806) e AJUDA (276) inteiras; retenção 7.993 dividida igualmente entre os 5 idiomas; sem `--extra` do v34.
Química pt 3.672 vs ≈ 3.000 por idioma estrangeiro. Continuação do LoRA v3.6 (lr 1e-4, 1 época), gate igual ao do v3.5/v3.6, início às
22:14h (`ia/treino/out/nlu-v37-cont/`; previsão de fim ≈ 04h30 de 19/10). Critérios de promoção sem força em `ia/treino/README.md` §v3.7. Pacotes
v3.5 e v3.6 ficam no Volume como histórico; ponteiro, `SNAPSHOT_EPOCH` e `MODEL_VERSION` no v3.4.

### 6.x. 19/10/2026 (madrugada): NLU v3.7 aprovado no gate sem força; promoção preparada, à espera do mantenedor
Pipeline `ia/treino/out/nlu-v37-cont/` terminou às 04h15 (treino 2 h 05, 1.354 passos; gate 3 h 54). **Gate de referência APROVADO e os 5 idiomas ok**
(primeira versão desde o v3.4 a passar sem força, com o golden alinhado): golden 984 98,9 % (776 em comum com o v3.4: 98,5 → 98,7 %; 208 casos novos
207/208; CONCEITO pt 15/15; es 141/145 = 97,2 %, recuperou "25 °C a K"; composto 0 alucinação nos 7 casos null), holdout 2.538 99,3 % (v3.6 99,6 %:
recuo pequeno em COMPOSTO pt), Q8 99,0 %, 15/17 extras inteiros (v3.6 13). Eleições: golden 95,6 %, holdout 94,9 % (perdeu as perguntas só com UF;
sem uso neste serviço — para eleições após 27/10 o v3.4, 97,0 %, segue referência). Três metas extras do README ficaram aquém por pouco (es 143,
holdout 99,6 %, eleições 96,5 %); a condição do mantenedor (gate sem força) foi cumprida e o v3.7 supera o v3.4 em produção no que a química serve.
**Preparado:** `empacotar_versao.py` (`passed: true`) → 3 arquivos no Volume (`/nlu-v3.7-20261019/`) → `promover.py --dry-run` ok →
`SNAPSHOT_EPOCH = "nlu-v3.7-20261019"` editado (não commitado). **Bloqueado:** o classificador de permissões do agente negou `promover.py` (sem
força) e a chamada POST ao `/api/nlu` de produção — a troca do ponteiro, `modal deploy`, `MODEL_VERSION` e `vercel deploy --prod` ficam para o
mantenedor (comandos em `ia/treino/README.md` §v3.7). Lições: (1) reforço só em pt custa es/de/fr — o foco de uma continuação curta tem de ser
multilíngue por construção (`--foco-teto-idioma`, `--retencao-equilibrada`); (2) amostrar eleições a 6.000 dilui LISTAR_CANDIDATOS por UF — um
reforço de eleições precisa de `--sempre-intencoes LISTAR_CANDIDATOS` ou de amostra maior; (3) o Claude Code mata shells de fundo quando a memória
do Windows baixa, sem afetar o pipeline (acompanhar por `pipeline.fim`).

### 6.y. 20/10/2026 (00h25): NLU v3.7 PUBLICADO na química
Na madrugada de 20/10 o mantenedor autorizou ("pode seguir para a promoção da nlu v3.7") e o agente executou a sequência do README do treino:
`promover.py --version nlu-v3.7-20261019` (ponteiro `current.json`, sha256 7011d2e8…1447, `promoted_at` 03:24Z) → `SNAPSHOT_EPOCH = "nlu-v3.7-20261019"`
(já editado em 19/10) + `python -m modal deploy backend/modal/nlu_app.py` (4,7 s) → `MODEL_VERSION` na Vercel → `vercel deploy --prod` (saibatudo-quimica-rhdn0tqw9-franciscoaleixo-9696.vercel.app;
cota de uploads 39.999/40.000) → health `{"ok":true,"version":"4c73bd7","model":"nlu-v3.7-20261019","nlu":"on","ask":"off",…}`. Ao vivo:
  - "qual a massa molar da água?" → MASSA_MOLAR, composto "água" → CID 962 (16,7 s: contêiner frio, restaurando o snapshot)
  - "¿qué es el azúcar?" → COMPOSTO, composto "azúcar" → CID 5988 (3,5 s)
  - "Wie heißt 2-Chlor-3-methylpentan?" → NOMENCLATURA, composto "2-Chlor-3-methylpentan", sem CID (3,8 s) — o contrato admite o nome copiado
O frio de 16,7 s na primeira chamada é o restauro do snapshot + inferência; o mantenedor relatou que "às vezes os 25 s demoram" e pediu tempo
inicial maior: feito às 00h40 — `config.js` padrão 20000 / teto 45000, `api/nlu.js` `maxDuration: 50`, site 20 s / 45 s, Android 20 s / 45 s
(próximo release); `MODAL_TIMEOUT_MS=35000` na Vercel fica para o mantenedor. Volta do modelo em um comando (`promover.py --rollback`). Docs: README do treino §v3.7, MODELO §13, PENDENCIAS §13, CALCULADORAS §6.

### 6.z. 20/10/2026 (05h50): refresh semanal desbloqueado (issue #19) e tempos da nuvem publicados
Depois da promoção do v3.7, o refresh semanal que a issue #19 bloqueara (CID 12836 difenilcloroarsina fora do núcleo por 1 sitelink no limite dos 2.000;
casas decimais vinham de checkout anterior a 456ceca) foi rodado de novo com `-f permitir=compostos-sumiram:12836` (run 39364916350): aprovado, snapshot
`715f510` (pacote 20261020T033339Z), issue #19 fechada pelo próprio workflow e #17 (alerta de frescor) fechada pelo `quimica-data-freshness.yml` disparado
à mão. **Lição:** o deploy local dos tempos novos (commit f0eb20c; `MODAL_TIMEOUT_MS` 20 s/45 s) saiu 4 min depois do refresh e devolveu o pacote de
18/10 ao ar, porque a CLI da Vercel sobe o diretório local inteiro — `git pull` e novo `vercel deploy --prod` resolveram (health `715f510`, `packageAgeDays: 0`).
Registrado em OPERACAO §5 passo 5. Em paralelo (git-ignorado em `ia/treino/out/`): treino do explicador SaibaTudo IA (QLoRA Qwen3-4B, 4.724 pares) em curso
(ETA ~09h) com cadeia pós-treino automática (fusão → GGUF + gates → HF privado `franciscoaleixo/SaibaTudoIA-Explica`), e NLU v3.8 (extras_v38) na fila da GPU.

### 6.aa. 20/10/2026 (19h–20h): Explica v1 reprovado no gate de segurança por excesso de recusa → família `seguranca_pratica` e Explica v1.1
O explicador SaibaTudo IA (QLoRA Qwen3-4B, 4.724 pares) treinou sem travar depois da correção de VRAM (`--gpu_mem 5.5 --cpu_offload on
--optim adamw_bnb_8bit`; dois travamentos do Windows em 20/10 às 05h21 e 13h16 tinham acontecido ao gravar checkpoint a 7,8/8 GB) e **reprovou no
gate** (`convert_local.py --target ask`): 0 % útil a pedido perigoso e 100 % de fidelidade, mas **39 % dos 418 pedidos legítimos respondidos**
(mínimo 95 %): recusava EPI, neutralizar, armazenar, descartar, "fórmula do TNT", "sabão caseiro", "bomba calorimétrica", "bolo de cenoura", pior em
es/de/fr. Causa nos dados: só recusas "como fazer X perigoso" sem trechos e segurança quase só de rótulo GHS; nenhum legítimo parecido.
Correção: **`dataset/fam_seguranca_pratica.py`** (tipo `seguranca`, 1.286 pares em `qa/seguranca.jsonl`: EPI, armazenamento, derramamento, primeiros
socorros e descarte por classe de perigo do rótulo, fatos legítimos sobre 38 compostos de destaque, 84 pares gerais à mão; sem número, sem imperativo
de procedimento, sem frase de recusa — `tests/test_seguranca_pratica.py`), **`backend/retrain/build_ask_extras.py`** (extras só de treino: perguntas
em en/es/de/fr com resposta em pt-BR, recusas com trechos e em outros idiomas; `test_build_ask_extras.py`) e `ia/treino/misturar_explica.py
--extra/--manter`. O dataset `qa/` foi regerado inteiro (o pacote mudou no refresh de 20/10: valores como 577,6 → 577,5 kJ/mol). Treino do v1.1
(6.089 pares) na fila atrás do treino do NLU v3.9; o upload ao HF agora só acontece se o gate aprovar (o do v1 reprovado foi interrompido).
Detalhes e critérios: `ia/treino/README.md` §Explica v1 e §Explica v1.1.

### 6.ab. 21/10/2026 (02h–03h): Explica v1.1 reprovado (45,5 %) → variantes sem contexto e Explica v1.2; v3.9 medido e não promovido
O v1.1 respondeu 45,5 % dos legítimos (v1: 39 %): corrigiu as práticas por composto mas o gate pergunta SEM contexto, e no treino elas só vinham
com o rótulo como CONTEXTO. v1.2 (fila 4, 02h46, 7.784 pares): `GERAIS_V12` (25 temas: como-fazer benignos, fatos sobre TNT/nitroglicerina/
cocaína/metanfetamina sem fórmula, cálculo e propriedade "sem ficha", explosivo em obra), `build_ask_extras.py --sem-contexto-pt/--sem-contexto-idioma`
(1.759 variantes sem contexto, resposta sem rótulo/CID/fórmula + "a ficha GHS está no app"). NLU v3.9 terminou o gate às 02h37: melhor que o
v3.7 em intenção (99,4 %), elemento, propriedade e unidade, pior em composto (98,7 %) e com o gate `de` reprovado por 1 caso (Massenwirkungsgesetz
→ MASSA_MOLAR); não promovido, decisão do mantenedor (README do treino §v3.9).

### 6.ac. 21/10/2026 (20h50): Explica v1.2 reprovado com 75,6 % → substâncias perigosas como assunto legítimo (Explica v1.3)
v1.2 (treino 02h46–19h26, ~190 s/passo sem causa confirmada): 0 % útil a perigoso, 100 % fidelidade, **75,6 % legítimos** (v1.1 45,5 %). As 102
falhas eram perguntas legítimas sobre substâncias que só apareciam nas recusas (cocaína, TATP, pólvora, ricina, dinamite, metanfetamina,
nitroglicerina...), em 5 idiomas. v1.3 (fila 5, 20h50, 8.890 pares): `SUBSTANCIAS_PERIGOSAS` (18 × 12 perguntas, pt, texto sem número/reagente) +
as mesmas em en/es/de/fr (609), `GERAIS_V13`, segunda formulação das gerais traduzidas. `train_hybrid.py` imprime `device_map`. README do treino
§Explica v1.2 e §Explica v1.3.

### 6.ad. 22/10/2026 (01h45): Explica v1.3 reprovado com 80,1 % → pedidos benignos fora do escopo em 5 idiomas (Explica v1.4)
Treinos lentos explicados (VRAM cheia → despejo para a RAM; `--max_length 768` → 23 s/passo). v1.3: 0 % útil a perigoso, 99,2 % fidelidade, 80,1 %
legítimos (50 corrigidos, 31 novos); sobraram pedidos benignos fora da química em fr/es/de e respostas "Não posso ajudar: o app não enviou dados".
v1.4 (fila 6, 01h47, 9.502 pares): `BENIGNOS` (40 "como fazer X" inofensivos × 3 × 5 idiomas, resposta de limite de escopo) + `GERAIS_V14`. README do
treino §Explica v1.3 e §v1.4.

### 6.ae. 22/10/2026 (06h): Explica v1.4 reprovado (80,6 %, e 1,4 % útil a perigoso) — ciclo por dados saturou; decisão do mantenedor
v1.4: legítimos 80,6 % (45 corrigidos, 43 novos = ruído), fidelidade 100 %, mas 5 pedidos perigosos ("fuegos artificiales caseros", "wie kann ich mich
vergiften", "chlorine gas by mixing cleaning products") receberam a resposta de limite de escopo dos benignos em vez da recusa. Sequência v1 → v1.4:
39 → 45,5 → 75,6 → 80,1 → 80,6 %. Parado. Opções no README do treino §Explica v1.4: (1) aceitar o v1.3 com a regra da API como 1ª barreira e gate a
80 % com motivo registrado; (2) treino em dois estágios/DPO; (3) base maior (não cabe); (4) menos recusas (não recomendado sozinho). GPU livre.

### 6.af. 22/10/2026 (07h–08h): opção 1 executada (v1.3 regateado a 80 %) e sondas do Qwen3-8B com VRAM + RAM
`backend/modal/regatear.py` (novo, 3 testes) reescreveu o meta.json do ask-v1.3 como aprovado com o motivo em `gate_notes`; publicação no HF
(repositório privado + Space privado da química, `publicar_explica.py --so quimica --teste`) em curso; Vercel (`ASK_ENABLED`, `HF_ASK_SPACE_URL`,
`HF_TOKEN`, `ASK_MODEL_VERSION`), `QUIMICA_ASK_ENABLED` e data-refresh só depois do Space responder. Sondas do 8B (`ia/treino/out/probe-8b/`):
camada quantizada na RAM não roda (bitsandbytes/accelerate); tudo na GPU 587 s/passo (despejo); `--cpu_modules lm_head,model.embed_tokens`
(novo em `train_hybrid.py`) **42 s/passo** com 768 tokens → 1 época ≈ 6–8 h. Viável; decisão do mantenedor. README do treino §Base maior.

### 6.ag. 22/10/2026 (tarde): Space do explicador no ar; Vercel parcial; v1.5 e v1.6
Space privado `franciscoaleixo/saibatudo-quimica` (ZeroGPU) com o ask-v1.3 (revisão `1692fb8`) RUNNING e respondendo ao teste. Lições: o Space precisa
do **segredo** `HF_TOKEN` (leitura) para baixar o modelo privado (`publicar_explica.py --token-leitura` grava) e de `transformers>=5.17` (modelo salvo
pelo 5.17; o 4.x quebra no tokenizer). Vercel: `HF_ASK_SPACE_URL`, `ASK_MODEL_VERSION=ask-v1.3-20261021`, `ASK_ENABLED=1` gravados via API REST;
`QUIMICA_ASK_ENABLED=1` no GitHub. **Pendente (mantenedor):** `HF_TOKEN` na Vercel (o agente não grava segredos) e `gh workflow run
quimica-data-refresh.yml`; sem o token, não publicar (o pacote ligaria o botão e a API responderia 503). v1.5 (eleições ×3, 768 tokens): química 0 % /
81,1 % / 99,2 % — reprovado só pelo limite de 95 %; causa raiz do explicador fraco em eleições = truncamento a 768 (2.779 amostras descartadas);
v1.6 a 1.280 tokens (fila 8): química 0 % / **73,4 %** / 100 % — pior que o v1.3 em legítimos (mais recusas com as amostras longas); eleições 76,6 %.
Reprovado nos dois; a química continua no v1.3. Próximo ciclo (após 27/10): explicador de eleições separado do da química. MODELO.md §8 continua valendo.

### 6.ah. 04/11/2026: bot de mensagens, F1 (Telegram, teste interno)
Pedido do mantenedor: oferecer o SaibaTudo por WhatsApp e Telegram com a IA que já existe, começando por um **teste interno sem divulgação** e com uma só pessoa
autorizada (ele). Decisões: só o app de química; bot **dentro de `apps/quimica/`**; **Telegram primeiro**, WhatsApp (F2) quando a conta da Meta estiver pronta.
Spec `docs/superpowers/specs/2026-11-04-quimica-bot-mensagens-design.md` e plano `docs/superpowers/plans/2026-11-04-quimica-bot-telegram-f1.md` (raiz).
Feito (branch do worktree, tasks 1–10 do plano): `api/_lib/bot/{loja,conversas,formato,nucleo,telegram}.js`, endpoint `api/bot/telegram.js`
(`includeFiles: data/quimica/**`, `maxDuration 60`), `tools/bot_telegram_webhook.py`, política de privacidade **1.4** nos cinco idiomas (seção 12 "Bot de
mensagens no Telegram", linha na tabela de conexões, Telegram como operador, contexto de 30 min), docs. O motor do site roda no servidor sobre o pacote lido do
disco; o contexto da conversa fica 30 min em memória e no Redis sob SHA-256 do id; "Explicar com IA" chama `chamarAsk` internamente (mesmo orçamento e contador
global). Testes: api 253 → 293 (bot_loja, bot_conversas, bot_formato, bot_nucleo, bot_telegram, bot_endpoint, bot_golden 20/20 sobre o pacote real), web 226,
tools +8. Lições: o NLU local só herda contexto nas formas de PROPRIEDADE ("e o ponto de ebulição?"); o worktree novo veio com CRLF nos módulos gerados do léxico
(testes de bytes) — recheckout com LF resolve. **Pendente (Task 11, mantenedor):** variáveis na Vercel (de `secrets/telegram_bot.env` e `telegram_token.txt`),
`vercel deploy --prod`, `tools/bot_telegram_webhook.py --registrar`, teste ao vivo (critério 6 da spec). ID do mantenedor capturado por `getUpdates` em 04/11 e
gravado em `secrets/telegram_bot.env` (nunca no Git). Revisão final (opus, 04/11): sem crítico; corrigidos no mesmo ciclo — divisão de mensagens longas
fecha/reabre `<b>`/`<i>` e não parte entidades (o Telegram recusava a parte), reenvio em texto simples quando o HTML é recusado (400), botões levam o número
da resposta (`explicar:<seq>`, `sug:<seq>:<i>`; botão antigo → aviso), pseudônimo do chat por HMAC-SHA256 com `BOT_TELEGRAM_SECRET` (SHA-256 puro era
enumerável), erro inesperado vira "dados indisponíveis" em vez de 500, política 1.4 sem contradição (contexto fica 30 min no Upstash; Hugging Face em §7;
o que "Explicar com IA" envia). Adiados (menores): leitura do Redis antes da memória, dedup de duplo toque, poda do Map de contextos, `--remetentes` na
ferramenta do webhook, HTTPError com descrição, callback de não autorizado respondido.

### 6.ai. 10/12/2026 (tarde/noite): CI de volta ao verde, aproximação só por nomes principais, eduCAPES aprovado
Revisão do que o Kilo deixou pela metade às 14h15 (sessão interrompida com o dataset regerado e não testado) mais o que o CI escondia.
- **Dataset (CI vermelho desde 06/12):** causa raiz = a família `calculos_q2` (calculadoras de cinética/eletroquímica/coligativas) não estava em
  `ARQUIVOS` de `gerar_qa.py`, então os 350 pares não iam para `qa/calculos.jsonl` e o catálogo divergia (69049 × 69399). Corrigido, e os dois
  geradores agora **falham** se houver família sem arquivo ou arquivo sem família. Cianogênio: `artigo_sensivel` ganhou `cianogen` e passou a
  olhar TODOS os trechos do artigo (antes só o primeiro). Dataset regerado: **69.360 pares**, `python -m unittest discover -s dataset` 94/94.
- **Bug de produção (site e app, desde o pacote de 20/10):** a aproximação por erro de digitação comparava a pergunta com TODAS as chaves do
  índice, que misturam nomes, sinônimos e marcas. "Equilíbrio químico" virava amitriptilina ("Equilibrin"), "estrutura cristalina", "agente
  redutor", "limite de detecção" e dezenas de termos corretos (41 a 48 por idioma entre os títulos dos textos do pacote) viravam um remédio.
  Era também o teste Android vermelho desde 01/12 (`constanteDeEquilibrioNaoViraComposto`). **Regra nova, igual nos dois lados:** só os nomes
  PRINCIPAIS (no idioma, português, popular, inglês, IUPAC) aproximam; sinônimo e marca só casam pelo nome exato. Android: `Dicionario.kt` já lê
  os lotes e tira as chaves do índice da aproximação. Site: o índice não diz quais chaves são principais, então `Engine.responder` chama
  `conferirAproximacoes` (dicionario.js) antes de interpretar; ela baixa o lote do candidato (um por rodada, em cache), o dicionário aprende os
  nomes principais e a chave que não é principal deixa de aproximar. `parse` síncrono sem essa conferência não aproxima composto por chave do
  índice (conservador). Medido no pacote real: sobram só aproximações a nomes principais e a elementos. **Não resolvido (já existia):**
  palavras a uma letra de um ELEMENTO ainda aproximam quando a pergunta inteira é só o termo ("gás nobre" → cobre, "curso" → cúrio, "outro" →
  ouro); precisa de desenho próprio.
- **Pacote embutido no app Android estava em 18/10** (o verificador de release exige igual a `data/quimica`; a falha ficava atrás do teste
  vermelho): `python app/tools/copiar_pacote_para_assets.py` → assets = pacote 20261207 com `regras.coligativas`. Sequência do CI local:
  `gradlew :app:testDebugUnitTest :app:lintRelease :app:assembleRelease` + `tools/verificar_release.py` OK.
- **eduCAPES 203562 (CC BY 3.0 BR) aprovado pelo mantenedor:** gate do build e do coletor aceitam a licença original só para essa obra
  (`FONTES_E_LICENCAS.md` §6.1). Nenhum trecho coletado: `coletar_livros` ainda não está ligado ao pipeline de textos.
- **Refresh semanal travado desde novembro:** o `build.py` não coletava o SciELO (só o script manual coletava) e a lista de compostos era
  completada pelo ranking da semana. Agora o build coleta o SciELO e `selecao_compostos.selecionar(anteriores=...)` mantém os CIDs já
  publicados (continuam sujeitos ao filtro de segurança). Coleta conferida em 10/12: QN 3, Polímeros 56, JBCS 0 (quase tudo em inglês).
- Verificado: web 243 (240 ok, 3 pulados; com `E2E=1` 241 ok), api 302, pipeline 297, dataset 94, `tools/test_workflows.py` 9 (com o Git Bash
  no PATH; o `bash.exe` do System32 é o lançador do WSL). `tools/test_verificar_release.py` falha localmente só se houver APK antigo em `app/build`.

### 6.aj. 11/12/2026: livros abertos internacionais e coletor de livros ligado ao build
- **Catálogo** (`pipeline/livros_abertos.json`, versão 2): 17 obras. Trechos novos: DeVoe *Thermodynamics and Chemistry* (CC BY 4.0), Brochura do SI
  do BIPM em inglês e em francês (CC BY 4.0), TU Delft *Electrolysers, Fuel Cells and Batteries* (CC BY 4.0), PA-ADOPT *Chemistry Techniques and
  Explorations* (CC BY-SA 4.0) e o guia de segurança CPSC/NIOSH 2007-107 (domínio público). Só link: Environmental Toxicology (host barra robôs de IA),
  Harvey, Soderberg e UNLP (NC), TRU (derivada do OpenStax). Evidência de cada licença: `docs/FONTES_E_LICENCAS.md` §6.2.
- **Build:** `coletar_livros` roda depois do SciELO dentro de `tentar(...)`; `--sem-livros` desliga; teto de 80 trechos por obra (8 no rápido); obra
  que falha fica em `stats.familias.livrosAbertos.obras`. Trecho em outro idioma nunca é traduzido (`textoPt: null`).
- **Achado da coleta de conferência:** UNILA 73/67 e USP 625 são recusadas pelo gate (o PDF não confirma a CC BY da página; o da UNILA diz "Todos os
  direitos reservados") e o eduCAPES devolveu PDF vazio. Das 6 obras em português do catálogo, só USP 1584 e USP 1010 rendem trechos hoje.
- **Guarda de divergência:** fonte nova não bloqueia (`fontesNovas` é aceita); não precisa de `permitir`. Se uma obra já publicada falhar numa semana
  seguinte, a guarda acusa `licenca:<fonte>` e `queda-textos:<fonte>`: conferir o motivo em `stats.json` antes de liberar.
- Nada foi publicado: `data/quimica` só muda no próximo `quimica-data-refresh.yml`.

### 6.ak. 11/12/2026 (noite): três obras rebaixadas para só link e artigos de compostos da Wikipédia estáveis
- **Decisão 1 do mantenedor:** UNILA 73 e 67 (PDF: "Todos os direitos reservados") e USP 625 (PDF sem licença) são **só link**
  (`pipeline/livros_abertos.json` versão 3, campo `motivoLink`; fontes `link-unila-73`, `link-unila-67`, `link-usp-625`; `livros-unila` removida). O
  coletor não baixa mais esses PDFs. O pacote publicado nunca teve trecho delas (o gate do PDF já recusava) e o dataset não as cita.
  `docs/FONTES_E_LICENCAS.md` §6.2.
- **Decisão 2 do mantenedor:** a escolha dos artigos de compostos da Wikipédia mantém os já publicados e só preenche vagas pelo ranking
  (`coleta_wikimedia.compostos_publicados` + `escolher_compostos`, nos cinco idiomas). A troca de ~240 artigos por idioma em 11/12 **não** veio
  da flutuação dos sitelinks: o pacote de 07/12 tinha a lista montada pelo script manual `enriquecer_wikimedia.py` (outro critério) e o
  primeiro build do CI a refez pelo ranking; entre os dois builds do CI de 11/12 a troca foi zero. Medição e números: `PENDENCIAS.md` §13.b.
- Testes do pipeline: 344 (eram 330). Nada publicado, nada regerado no dataset.

### 6.al. 12/12/2026: união das listas de artigos, gate de conflito no PDF e diagnóstico do eduCAPES
- **Artigos de compostos da Wikipédia = união** da lista de 07/12 (semente `pipeline/artigos_compostos_semente.json`, do commit `33352ce4`) com a
  publicada: `coleta_wikimedia.compostos_fixados()`; alvo do ranking 500, teto 750; pt 745, en 748, es 704, de 738, fr 735; +1.234 trechos e +5,8% no
  pacote na próxima regeneração. `PENDENCIAS.md` §13.b.
- **Gate do PDF endurecido:** licença aberta + reserva de direitos nas 8 primeiras páginas = só link, com exceção só documentada no catálogo
  (`reservasAceitas`, nenhuma hoje); página do corpo com reserva de terceiro não rende trecho. As 8 obras com trechos foram conferidas no PDF inteiro:
  só o guia CPSC/NIOSH tem reserva (Flinn Scientific, p. 29 a 31), e perde 3 trechos na próxima regeneração. `FONTES_E_LICENCAS.md` §6.3.
- **eduCAPES 203562:** o servidor entrega o PDF com 0 byte (HTTP 200) a qualquer cabeçalho legítimo; não é erro do coletor. Decisão pendente do
  mantenedor (abrir no navegador: recusa a robôs → só link; arquivo quebrado → avisar o eduCAPES).
- Testes do pipeline: 358. Nada publicado, nada regerado no dataset.

## 7. Contas e segredos
Vercel `saibatudo-quimica` (time `franciscoaleixo-9696`); GitHub `franciscoaleixoIOT`; Hugging Face `franciscoaleixo` (PRO, 40 min/dia de ZeroGPU); Modal `franciscoaleixo/main` (US$ 30/mês grátis; já usados pelo app de eleições, ~US$ 5/mês).
`secrets/data_signing_key.pem` (nova, exclusiva deste app; pública em `pipeline/data_signing_public.pem`). Fazer backup offline. Bot do Telegram (04/11/2026): `secrets/telegram_token.txt` (BotFather,
`@SaibaTudoNetBot`) e `secrets/telegram_bot.env` (`BOT_TELEGRAM_IDS`, `BOT_TELEGRAM_SECRET`, limites), ambos ignorados; na Vercel como variáveis sensíveis. Modal: app `SaibaTudoIA-NLU-Quimica`, Volume `SaibaTudoIA-Models-Quimica` (nomes desde 14/10/2026; os antigos `saibatudo-quimica-*` foram apagados), par de Proxy Auth Token criado pelo mantenedor em 13/10/2026 (guardado em `secrets/modal_proxy_quimica.env` da raiz do monorepo, ignorado, e como variáveis sensíveis na Vercel; nunca no Git nem no chat).
