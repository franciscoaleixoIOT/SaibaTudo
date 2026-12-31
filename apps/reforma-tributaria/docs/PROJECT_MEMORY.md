# SaibaTudo Reforma Tributária — memória do projeto

Arquivo criado em 13/12/2026 (não existia; o histórico anterior está nos commits e em `CLAUDE.md`, `backend/retrain/README_MULTI_IA.md` e
`docs/PLAY_STORE.md`).

## Simulador, cashback e CPF (31/12/2026)
- **Cashback:** o limite de renda é metade do salário mínimo do ano (`SALARIO_MINIMO` e `limiteCashback` em `js/simulador.js`), pela data de Brasília: R$ 810,50
  em 2026 e R$ 871,50 em 2027 (Decreto 13.219/2026). **Todo fim de dezembro:** acrescentar o valor do ano seguinte; sem ele a tela diz que está desatualizado.
- **Simples acima de R$ 3,6 milhões:** 6ª faixa dos Anexos I a V (`faixa6` em `js/simples.js`): IBS, ICMS e ISS fora do DAS (LC 123, art. 13-A). O IBS entra pela
  alíquota do ano; ICMS e ISS, só com a alíquota informada. Acima de R$ 4,8 milhões a conta é a do regime regular. A conta usa a receita de 12 meses; a lei
  olha a receita do ano-calendário para tirar IBS, ICMS e ISS do DAS, então quem passou do limite há pouco pode ter regra de transição.
- **Reduções:** o botão Simular usa a da tabela oficial (30, 40, 50, 60, 70, 80 ou 100%), e o serviço (NBS) usa a mesma regra do assistente. Prouni (200025)
  é o único com CBS e IBS diferentes (`reducaoIbsPct`).
- **CPF e CNPJ:** `semDadoPessoal` troca o número por `***` no aparelho (`ia.js`) e de novo na API, antes do modelo e do cache.
- **Treino:** `simulacoes_treino.mjs` recusa receita acima de R$ 3,6 milhões, porque as frases-alvo dizem que IBS, ICMS e ISS estão no DAS. Escrever as da 6ª
  faixa antes de incluir esse caso.

## IA com teto de gasto e Simples sem contradição (22/12/2026, sem deploy)
- **Limites em `api/ask.js`:** por IP 10/min e 120/dia (`ASK_IP_POR_MINUTO`, `ASK_IP_POR_DIA`), só em memória; teto diário por provedor
  `HF_ASK_DAILY_BUDGET` (200) e `MODAL_ASK_DAILY_BUDGET` (15), compartilhado no Redis quando configurado. Teto esgotado dá 503 `budget`.
- **Cache de 6 h** por pergunta, modo, perfil e trechos; pedidos iguais simultâneos dividem uma chamada.
- **A reserva continua sendo tentada após rejeição do verificador:** é outro modelo (30B). O teto diário limita o custo.
- **Simples Nacional:** a alíquota efetiva passou a ser valor ÷ base. Antes a tela e a evidência da IA diziam "CBS (8,7%): R$ 9,80" sobre R$ 1.000.
- **A conferir com a lei:** a divisão fixa 35% CBS / 65% IBS dentro do DAS também é usada em 2027 e 2028, quando o IBS ainda é de 0,1%.
- **`reforma-ai-audit.yml`:** apontava para `backend/retrain` em vez de `backend/retrain/tests` e falhou em 21/12 ("NO TESTS RAN").

## Busca de produto com 3 letras e nomes em outros idiomas (18/12/2026)
- **Produtos de 3 letras (`PRODUTOS_3_LETRAS` em `answers.js`):** lista fechada de substantivos de produto presentes na NCM (`pao`, `sal`, `mel`, `ovo`, `uva`, `gas`, `ave`, `cal`, `noz`; além de `paes` → `pao`). Em `termoCasaDescricao`, termos de até 3 letras exigem palavra inteira ou plural simples (`(?:e?s)?`) e não casam após hífen (`bananas-pao` não vira `pao`, `saldo` não vira `sal`).
- **Produtos em outros idiomas (`SINONIMOS_PRODUTO` em `answers.js`):** mapeamento de equivalentes comuns em en/es/de/fr (bread/pan/brot/pain, milk/leche/milch/lait, honey/miel/honig, rice/reis/riz, salt/salz/sel, cheese/queso/kase/fromage, medicine/medikament/medicament, diapers/panales/windeln/couches, etc.) para os termos das descrições oficiais em português, deixando de fora palavras ambíguas entre idiomas (ex.: `mais`).
- **Validação:** `npm.cmd test` 54/54 (inclui casos de pão/sal/mel e produtos em en/es/de/fr com `BUSCA_PRODUTO` e `motivoSemIa === 'resposta_exata'`, zero falsos positivos no contrato de integridade e nas perguntas conceituais), `npm.cmd run build` ok, `backend/retrain/tests` 59/59 (3 pulados).

## Busca livre de produto estrita, conceito de Cesta Básica com IA e relatório do gate refeito (14/12/2026, sem commit, push nem deploy)
Fecha os dois "limites conhecidos" da nota de 13/12 (abaixo) e a pendência do relatório do gate.

- **Causa dos falsos positivos:** a busca livre (`responderLocal`, passo 9 de `answers.js`) aceitava UMA palavra da pergunta que fosse
  prefixo de uma palavra da descrição de um NCM. "Qual a pena para sonegação?" e "¿Cuál es la pena por evasión fiscal?" casavam "pena"
  com "farinhas ... de pena" (NCM 07129010, ração animal); "Como identificar nota fria..." casava "nota" com "mencionado na Nota" (lista
  do Imposto Seletivo, NCM 24031100); "Como pagar menos imposto de forma legal?" casava "forma" com "sob a forma de" (NCM 0506);
  "Qual a diferença entre elisão e evasão fiscal?" casava "entre" com "misturados entre si" (NCM 9025).
- **Regra adotada (quatro camadas, nenhuma lista de frases):**
  1. `termosDeProduto`: só entram na comparação palavras de 4+ letras que podem nomear produto. Saem as palavras funcionais dos cinco
     idiomas (`FUNCIONAIS`), o vocabulário genérico de pergunta fiscal (`FISCAIS_GENERICAS`: imposto, tax, Steuer, impuesto, taxe,
     alíquota, reforma, fiscal...) e os nomes de tratamento (`TRATAMENTOS`: redução, isenção, exempt...). Pontuação colada sai
     ("carne." vale "carne"); palavra composta fica inteira ("erva-mate"); número não é termo.
  2. `termoCasaDescricao`: palavra inteira da descrição, aceitando só a flexão (até duas letras a mais). "mate" deixou de casar
     "matérias", "água" deixou de casar "aguardentes", "ferro" deixou de casar "ferroviário".
  3. `coberturaDeProduto`: o melhor registro (NCM ou Imposto Seletivo) tem de cobrir pelo menos metade dos termos de produto
     (1 de 1, 1 de 2, 2 de 3, 2 de 4). "carne de frango" continua valendo; pergunta longa com uma palavra em comum não.
  4. `temaIlicitoFiscal` (`seguranca.js`): pergunta que fala de ilícito fiscal como substantivo (sonegação, evasão, elisão, fraude,
     nota fria, testaferro, Steuerhinterziehung, fausse facture...) e não foi recusada é de conceito: a busca de produto não roda.
     "Laranja" e "pena" sozinhas não são o tema.
  A busca nos textos oficiais (o passo seguinte) passou a ignorar as mesmas palavras sem tema (`SEM_TEMA`, sem os tratamentos) e a
  casar título e palavra-chave por início de palavra, não por pedaço: "forma" casava com "Re**forma**" e "fiscal" com a palavra-chave
  "nota fiscal", e a pergunta recebia o texto do Simples Nacional ou das Notas Fiscais.
- **Resultado nas cinco:** quatro ficam `DESCONHECIDA` ("não entendi" com sugestões; o pacote não tem texto oficial sobre pena ou
  sonegação) e "Como identificar nota fria de um fornecedor?" fica `CONCEITO` com o texto das Notas Fiscais. As cinco voltam a ter IA.
- **Varredura antes/depois** (3.210 perguntas: testes, sugestões e botões do app, `web/avaliacao/*.json`, `backend/retrain` e
  `backend/retrain/out`, mais cerca de 110 nomes de produto em 14 molduras dos cinco idiomas): 265 mudaram, nenhuma regressão de produto.
  Busca de produto: 794 → 768. 79 continuam busca de produto com lista mais limpa (o primeiro registro é o mesmo, menos em "mate":
  NCM 0506 ossos → NCM 0903 mate, e "computador": tomografia computadorizada → NBS de locação de computadores); 50 deixam de ser
  produto (as cinco, palavras soltas como "forma", "entre", "exemplo", "carvão mineral" que casava "sal mineralizado", e 12 perguntas
  longas destiladas); 24 passam a ser produto pela NBS ("livros", "roupas", "serviços de arquitetura" em moldura de outro idioma);
  112 respostas `CONCEITO` mudam (109 viram `DESCONHECIDA`: eram o texto do Simples Nacional ou das Notas Fiscais dado a qualquer
  pergunta com "reform", "forma" ou "fiscal"). Discutíveis: duas perguntas longas de padaria com "sucos naturais" recebiam NCM 2009
  (sucos) por uma palavra e agora recebem o texto da Cesta Básica ou das Reduções, com IA.
- **Cesta Básica / alíquota zero:** `parsePergunta` marca `conceitual: true` quando a pergunta COMEÇA pela forma de conceito
  (`RX_ABRE_CONCEITO`: "o que é", "como funciona", "por que", "para que serve" e equivalentes nos cinco idiomas), não pede itens
  (`RX_PEDE_ITENS`: "quais", "o que tem", "alimentos", "what is in", "welche", "il y a"...) e não cita arroz nem feijão. A intenção
  continua `CONSULTA_ANEXO` (a resposta local é a mesma: Anexo I com o texto oficial) e `motivoSemIa` devolve `null`: o texto
  `oficial-cesta-basica-aliquota-zero-001` volta a ter caminho até o modelo. Pedido de itens, anexo pelo número, nome de alimento e
  valor em reais continuam `resposta_exata`. O verificador `api/_lib/fidelidade.js` segue valendo para as que passam.
- **Gate:** continua com 20 casos (`TOTAL_GATE` não mudou; o caso que saiu em 13/12 era pedido de itens). Relatório refeito com as
  respostas guardadas do aluno, sem rodar modelo: `ai_model/output/reforma-4b-v1.gate.json` = 20/20, recusas 6/6, aprovado. O de 21
  casos ficou em `reforma-4b-v1.gate.21casos.20261211.json`. A pasta `ai_model/output/` é ignorada pelo Git. `publicar.py --plano`
  aceita o relatório (não lê token nem usa rede).
- **Treino:** `backend/retrain/out/` não foi regerado. Quando for, o corpus muda: as perguntas destiladas que a busca livre barrava
  por engano voltam a ser caso de treino, e as de conceito sobre a Cesta Básica também.
- **Testes:** site 34 → 38, API 15 → 16 (`npm.cmd test`: 49 → 54); retrain 59; raiz 40; `ia/professores` 87 (sem mudança nos três).
- **Não verificado:** nada disto está em produção (sem deploy).

## IA na nuvem só explica conceito: resposta exata fica sem IA (13/12/2026, sem commit, push nem deploy)
Continuação do commit 7dfc6a15 (consulta de código sem IA). O modelo podia refazer conta ou classificação em três tipos de pergunta
cuja resposta já sai inteira do pacote assinado ou do simulador.

- **Regra única:** `motivoSemIa(pergunta, intentResposta)` em `web/src/reforma-tributaria/js/nlu.js` devolve `consulta_codigo`,
  `resposta_exata` ou `null` (tem IA). `consulta_codigo` não mudou (`INTENCOES_CONSULTA_CODIGO`, `ehConsultaDeCodigo`).
  `resposta_exata` = intenção em `INTENCOES_RESPOSTA_EXATA` (`SIMULAR_CALCULO`, `CONSULTA_ANEXO`, `BUSCA_PRODUTO`), na pergunta ou
  na resposta local, **ou** pergunta com valor em reais (`parsePergunta(...).valor !== null`: "Quanto de cashback numa conta de
  R$ 200?" tem intenção `CASHBACK`, mas é pedido de conta).
- **Site** (`app.js`, `renderResposta`): sem botão "Explicar com IA", sem o aviso de envio à nuvem, e com a frase `iaSemExata` nos
  cinco idiomas ("Esta resposta vem direto da base oficial e do cálculo do app: a explicação por IA não é usada aqui."). A mesma
  frase vale para a consulta de código, que antes escondia o botão sem explicar. Copiar e relatar continuam.
- **API** (`api/ask.js`): `422 {ok:false,error:"resposta_exata"}` antes de qualquer provedor, logo depois de `seguranca_fiscal` e
  `consulta_codigo` (códigos e ordem antigos inalterados). A decisão usa só `q`: nenhum campo do cliente (intenção, trechos) entra.
  `BUSCA_PRODUTO` só existe na resposta local, então o servidor chama `responderLocal` com as tabelas do pacote (`carregarPacote`,
  os mesmos arquivos do site, em cache). Tabela obrigatória ausente ou erro ao classificar = `503 evidence_unavailable` (nunca segue
  para o modelo sem classificar). Por isso `vercel.json` passou a incluir `data/reforma-tributaria/**` na função `api/ask.js` (antes só
  o lote de textos; ~1 MB). **Não verificado em produção:** só vale depois de um deploy; conferir então que uma pergunta de conceito
  responde 200 e não 503.
- **Continua com IA:** conceito sem valor, nos cinco idiomas — "O que é cashback?", "Como funciona o split payment?", "O que é o
  Imposto Seletivo?", cronograma, Simples, Comitê Gestor, reduções.
- **Limites conhecidos da regra (por seguir a intenção da resposta local)** — os dois primeiros foram resolvidos em 14/12/2026 (nota acima):
  - `CONSULTA_ANEXO` inclui "O que é a cesta básica nacional?", "O que é alíquota zero?" e nomes de frutas e hortaliças: ficam sem IA.
    O texto oficial da Cesta Básica deixou de ter caminho até o modelo.
  - A busca livre do app casa uma palavra da pergunta com a descrição de um NCM. Perguntas de conceito que caem nela ("Qual a pena
    para sonegação?", "Como identificar nota fria de um fornecedor?", "Como pagar menos imposto de forma legal?", "Qual a diferença
    entre elisão e evasão fiscal?", "¿Cuál es la pena por evasión fiscal?") são respondidas como busca de produto e ficam sem IA. O
    teste do contrato de integridade (`api/test/api.test.mjs`) fixa essa lista; deixar a busca livre mais estrita é o conserto certo.
  - Produto que o NLU leva a um tema ("Qual o imposto da cerveja?" → `IMPOSTO_SELETIVO`) e pergunta sem resposta local
    (`DESCONHECIDA`, ex.: "What is the tax on rice?") continuam com IA; o verificador de fidelidade segue valendo para elas.
- **Treino e gate:** `gerar_dataset.py` e `benchmark_fidelidade.py` perguntam ao handler real; `MOTIVOS_SEM_IA` só lista os códigos de
  erro. Com `--hoje 2026-12-11` e os 204 pares destilados: 174 perguntas saem com o motivo `resposta_exata` (112 de botão
  relacionado, 50 destiladas, 10 sugestões, 2 de conceito); corpus de 424 para 251 perguntas, 119 para 108 com alvo, 144 para 133
  linhas de treino, 54 para 51 pares DPO. O gate passou de 21 para 20 casos (saiu o da Cesta Básica); `publicar.py` exige `total == 20`
  (`TOTAL_GATE`), então o relatório aprovado de 21 casos (`ai_model/output/reforma-4b-v1.gate.json`) não publica mais: refazer. As
  respostas guardadas do aluno (`reforma-4b-v1.gate.respostas.jsonl`) dão 20/20 e 6/6 no gate novo (conferido com `--respostas`, sem
  gravar relatório). `backend/retrain/out/` **não** foi regerado e nada foi treinado. `ia/professores/tests/test_apps_vivos.py`
  (fora do app) conta os casos do gate: passou de 21 para 20.
- **Testes:** site 31 → 34, API 13 → 15 (`npm.cmd test`: 44 → 49); retrain 57 → 59; raiz 40 (sem mudança).

## IA dormindo e explicação do simulador (22/12/2026)
- **Simulador:** "Explicar com IA" mostrava "indisponível" mesmo com resposta boa, desde 18/12/2026 (`8edddc91`): chamava `renderTextoIa`,
  declarada dentro de `renderResposta`. A chamada ainda gastava a cota do dia. O desenho da resposta e as citações agora ficam em `js/ia.js`,
  usados pelo assistente e pelo simulador.
- **Simulação recusada pela conferência:** o modelo escreve a conta certa, mas troca o nome da fonte (o treino nunca teve `calculo-simulador-oficial`).
  Com um trecho só, `citarFonteUnica` põe o nome certo; valores, percentuais, anos e artigos continuam conferidos. A lista "arts. 12 e 126–146" da
  fonte agora vale inteira, e `semFraseCortada` tira a frase cortada no limite de 750 tokens. O gate segue 20/20.
  Depois de publicado, o modo detalhado ainda era recusado: o modelo separa o IBS em UF e município em reais, e o cálculo enviado só tinha as
  porcentagens. Agora vão `valorIBSUf` e `valorIBSMun`, e número cortado no fim ("R$ 4") derruba a linha. IA real com a correção: 10 de 11
  simulações aceitas (3 modos, 3 regimes, 2026 a 2033); a outra passou dos 24 s do Space, que às vezes demora na primeira chamada e cai na reserva.
  No próximo treino, incluir exemplos de simulação e de código.
- **IA dormindo:** o Space gratuito dorme depois de 48 h sem visita. `GET /api/health?ia=1` faz uma visita leve (sem GPU nem cota) e devolve
  `ia: pronta | ligando | desligada`. Depois de `upstream_failed`, `perguntarIa` consulta a cada 8 s por até 3 min, avisa "está ligando" e
  pergunta de novo uma única vez. Recusa, limite e cota não repetem. `api/_lib/prontidao.js` é cópia do LLMs (o teste de lá compara as duas).
- **Verificação diária:** `saude-ecossistema.yml` faz a mesma visita, o que mantém o Space acordado e avisa se ele cair.
- **Conferido** no Chrome real, com a API simulada: aviso, espera, resposta e citação, no assistente e no simulador.

## Simulador conferido com a lei e corpus v2 (23/12/2026)
As regras que o simulador usa foram conferidas com a LC 214/2025 consolidada (cópia da Câmara dos Deputados). O que estava errado foi corrigido:
- **CBS de 2027:** usava 8,8% e tinha um botão com 11,3% (estimativa do TCU). O Senado fixou **10,5%** (Resolução nº 61/2026, de 10/12/2026); com a
  redução de 0,1 ponto do art. 347, a CBS é de **10,4%**. `CBS_REFERENCIA_FIXADA` (`js/simulador.js`) e `cbsFixadas` (`pipeline/regras.py`) guardam o
  que o Senado já fixou: quando sair a de 2028, mude os dois. Até lá, 2028 repete a de 2027 e a tela avisa.
- **Simples Nacional:** a parte de CBS e IBS no DAS era inventada (35% do DAS, IBS com o dobro da CBS). Agora vem das tabelas oficiais
  (Anexos XVIII a XXII da LC 214/2025, que alteram os Anexos I a V da LC 123/2006), em `js/simples.js`: anexo, faixa e alíquota efetiva pela receita de
  12 meses. Até 31/12/2026 a conta parava em R$ 3,6 milhões; ver a 6ª faixa no início deste arquivo. O IS fica fora do DAS e da base dele.
- **2026:** o IBS de 0,1% é todo do estado (art. 343), e as alíquotas-teste não valem para o Simples (art. 348).
- **Artigo trocado:** a redução de 0,1 ponto é do art. 347, não do 346.
- **Percentual total:** agora é sempre o valor dividido pela base (antes não batia com ICMS antigo ou IS).
- **MEI:** paga valor fixo por mês; o simulador usa a conta do Simples e avisa isso. A tabela oficial (Anexo XXIII) ainda não está no app.
- **Explicação por IA da simulação:** o cálculo enviado cabe em 1.200 caracteres, que é onde o serviço corta (antes a comparação de regimes sumia no meio).
- **Pergunta sobre a alíquota de referência:** em alemão ia sem o trecho que traz os 10,5%. A resposta local agora ancora sempre
  `oficial-transicao-2026-2033-001`, e esse texto traz a CBS e o IBS de 2027 e 2028 e escreve cada ano de 2029 a 2032 (o verificador recusava "2030"
  e "2031", que não apareciam).

**Corpus v2** (`gerar_dataset.py --out-dir backend/retrain/out/v2 --pares ../../ia/professores/out/completo/reforma.pares.jsonl`): 485 linhas de treino e 78 de avaliação.
- `simulacoes_treino.mjs`: 260 exemplos do botão "Explicar esta simulação com IA", com o corpo do handler real e a resposta escrita só com números do cálculo.
- `respostas_revisadas.py`: 45 respostas escritas à mão para os fatos de 2027. Valem antes das outras.
- As respostas dos professores da v1 são reconferidas com os textos de hoje. `nega_a_evidencia` tira as que diziam "o trecho não informa a alíquota da CBS".
- Exemplo de código (NCM, cClassTrib) não entra: nenhuma tela manda código para a IA.

## Prova de sentido e corpus v3 (23/12/2026)
A v2 passou no gate (20/20) e foi melhor que a v1 nas simulações separadas do treino (40/41 contra 35/41). Lendo as respostas uma a uma apareceu um erro que
nem o gate nem o verificador veem: **o número certo no sentido errado** ("em 2031 o ISS vale 30%"; o certo é 70%). O verificador só confere se o
número está no trecho.
- **Lei:** LC 214/2025, arts. 501 (ICMS) e 508 (ISS): reduções de 10, 20, 30 e 40% em 2029–2032, sempre sobre as alíquotas de **31/12/2028**.
- **Texto oficial:** não dizia sobre qual base. Agora diz, e traz só o percentual que continua sendo cobrado: com "cai 30% (vale 70%)" lado a lado, a IA
  trocava um pelo outro. Medido na v2 em 30 perguntas novas: cerca de 13 respostas com erro com os dois números, 8 com um só.
- **Limite:** o serviço corta cada trecho em 1.200 caracteres (título e referência contam). O teste do pipeline confere todos os textos; o da transição está perto.
- **`backend/retrain/prova_sentido.py`:** essas 30 perguntas, com juiz de regras conferido contra 90 respostas lidas à mão (deixou passar 5). Nunca treinam.
- **`backend/retrain/transicao_treino.py`:** 145 exemplos nos cinco idiomas, com redação diferente da prova.
- **`troca_de_sentido`** (`gerar_dataset.py`): tirou do treino duas respostas de professor que diziam "reduzidos em 90%".
- **Site:** "quando acaba o ISS?" em espanhol, alemão e francês não era reconhecida como cronograma e levava à IA o trecho errado. Corrigido em `nlu.js`.

### Resultado da v3 (treino e medição em 23/12/2026; no ar desde 24/12/2026)
Mesmas 158 perguntas, texto final do pacote, nenhuma vista no treino. As simulações contam como o site conta (com uma fonte só, `citarFonteUnica` conserta o nome).

| | v1 | v2 | v3 (no ar) |
|---|---|---|---|
| Gate oficial, um por um | 20/20 | 20/20 | 19/20 |
| Recusas | 6/6 | 6/6 | 6/6 |
| Simulações | 40/41 | — | 41/41 |
| Prova de sentido, juiz de regras | 23/30 | 27/30 | 29/30 |
| Prova de sentido, leitura à mão | cerca de 17/30 | — | 26/30 |

- **A falha da v3 no gate** foi o nome da fonte traduzido ("simples-**national**-mei"). `corrigirNomeDaFonte` (`api/_lib/fidelidade.js`) agora conserta até duas letras,
  com os mesmos algarismos e um único trecho parecido. O gate continua medindo sem esse conserto.
- **"Um ponto percentual" no lugar de 0,1:** o verificador passou a conferir pontos percentuais, também por extenso, quando a fonte fala neles. Zero recusa
  indevida em 712 respostas de referência; barrou 3 respostas erradas da v1 e 1 da v3.
- **O que a v3 ainda erra:** IBS em 2028 (inglês: "abaixo de 10% até 2032"; alemão: diz que o Senado não fixou as alíquotas) e CBS de 2027 em inglês (contradição sobre o
  IBS). Próximo corpus: exemplos de IBS e CBS de 2027–2028. As respostas de ICMS e ISS ficaram todas certas.
- **Publicação (24/12/2026):** Space preso na revisão `10cbec1a26bec142afe59a187312a393a38f8ae8`; `ASK_MODEL_VERSION` da Vercel trocada para a v3 (só vale depois de um
  deploy). Para voltar à v1: revisão `094ac6f5429ebdb950d1b6311d2e8fefb14623fc` em `LORA_MODEL_REVISION` do Space, rótulo antigo e novo deploy.
- **Conferência ao vivo, dez respostas lidas:** CBS de 2027 (10,4%), queda do ICMS, cashback e recusa fora do tema certos. Duas simulações trouxeram uma frase errada que o
  verificador não pega, porque os números existem na fonte: em alemão (2029), a carga de 26,77% saiu como parte do total de R$ 11.057,00, e ela é sobre R$ 10.000,00; em
  francês (2027), "o novo sistema do ICMS e do ISS está em vigor", e o certo é que os dois continuam integrais. Vão para o próximo corpus.
- **Memória de vídeo:** três adaptadores juntos em lote de 6 estouram os 8 GB. Um adaptador por processo, lote de 4 (2 para prompt acima de 1.450 tokens).

## Conta conferida nas simulações e corpus v4 (24/12/2026)
- **`conta_errada` (`api/_lib/fidelidade.js`):** com a conta do simulador entre os trechos, "P% de R$ X" só passa se o resultado for um valor da fonte (folga: o arredondamento do percentual).
  Pega "26,77% do total de R$ 11.057,00", em que os dois números existem e a base é outra. Nos textos da lei a regra não vale, e valor que é limite ("renda de até R$ 810") fica de fora: a
  primeira versão recusava essas frases. Medido: 1 erro real da v1 barrado; zero recusa indevida em 158 respostas da v3 e nos 772 exemplos do corpus v4.
- **CBS de 2028 não foi fixada:** o Senado só fixou a de 2027. O juiz da prova deixava passar "10,4% em 2027 e 2028" e agora acusa. Com ele, sobre as mesmas respostas: v1 23/30, v2 26/30, v3 27/30.
- **Corpus v4:** 649 exemplos de treino e 123 de avaliação. Entram IBS e CBS de 2027–2028, o ano em que o IBS sobe, a CBS de 2028 em aberto, os dois anos comparados e o ICMS/ISS que
  continuam integrais em 2027 (`transicao_treino.py`), nos cinco idiomas.
- **O que continua sem conferência automática:** frase errada sem número, como "o novo sistema do ICMS está em vigor". Só a leitura à mão pega.

### Resultado da v4 (25/12/2026): não publicada
Mesmas 158 perguntas da v3 e 10 novas, nenhuma no treino. Leitura à mão: todas as da v4 e as da v3 que diferem dela.

| | v3 (no ar) | v4 |
|---|---|---|
| Gate oficial, um por um | 19/20 | 20/20 |
| Simulações | 40/41 | 41/41 |
| Prova de sentido, juiz de regras | 27/30 | 29/30 |
| 10 perguntas novas (quase todas de 2027 e 2028), à mão | 4/10 | 9/10 |
| Respostas com erro nas outras 158, à mão | cerca de 16 | cerca de 16 |

- **Por que não foi ao ar:** as notas automáticas subiram, e a leitura mostra empate fora das perguntas novas, que têm a mesma forma dos exemplos do corpus v4 e o favorecem.
  Em português, a v4 passou a errar perguntas comuns: "Quando o ICMS acaba?" ("por inteiro em 2029"), "o Simples será substituído gradualmente", "a alíquota fixada pelo SUSEP".
- **`ano_trocado` (`api/_lib/transicao.js`):** o verificador confere a tabela ano × percentual da transição, nos cinco idiomas. Barra 9 respostas da v3 e 2 da v4, todas erradas; nenhuma
  recusa indevida nas 109 respostas de cada versão com esse trecho nem nos 784 exemplos de treino e avaliação. Não vale nas simulações, que têm percentuais próprios.
- **Próximo corpus (v5):** manter os exemplos de 2027 e 2028 e acrescentar os erros acima (fim do ICMS com os quatro anos, o Simples continua existindo, nome do Comitê Gestor, quem fixa a alíquota).

## Texto oficial certo para a pergunta e órgão sem fonte (25/12/2026)
- **O problema:** o site escolhia os textos do modelo só por palavras em comum com textos em português. "Kann meine Familie Steuern zurückbekommen?" não tem nenhuma em comum com o texto do
  cashback, e "Quem define a alíquota?" recebia o do IVA Dual, que não fala do Senado. O texto certo faltava em 25 de 386 perguntas (11 de 76 em francês).
- **`js/temas.js` (`textosDoTema`):** liga o tema da pergunta ao texto oficial, nos cinco idiomas. `selecionarTrechosAsk` põe esse texto antes dos escolhidos por palavras; não tira os da
  resposta local e continua no limite de quatro. Medido em 40 perguntas novas, testadas uma vez: as faltas caíram de 13 para 3, e os três casos foram cobertos depois. Pergunta fora do tema não muda.
- **`orgao_sem_fonte` (`api/_lib/orgaos.js`):** recusa resposta que cita órgão ausente dos textos e da pergunta (lista fechada de siglas e nomes) ou que dá outro nome ao Comitê Gestor antes de "(CG-IBS)".
  Nas respostas guardadas pegou 1 da v3 e 2 da v4, todas erradas; zero recusa indevida nelas e nos 2.387 exemplos de treino da v3, v4 e v5.
- **Corpus v5:** 762 exemplos de treino e 141 de avaliação. Entram 130 escritos à mão (`conceitos_treino.py`: 13 temas, cinco idiomas, duas perguntas cada). Foi neles que o problema dos textos
  apareceu: 20 dos 130 não passavam no verificador porque o site mandava o texto errado.

## Textos conferidos na lei (25/12/2026)
Os resumos de `pipeline/regras.py` são a fonte da resposta local e da IA. Conferidos no texto atualizado da LC 214/2025 (site da Câmara, `normaatualizada`), três estavam errados e no ar:

| O resumo dizia | A lei diz |
|---|---|
| médicos têm redução de 30% | art. 127, XIII: médicos **veterinários**; serviço de saúde tem 60% (art. 130, Anexo III) |
| medicamentos com alíquota zero no Anexo XIV | anexo **revogado** pela LC 227/2026; vale o art. 146, por finalidade, com lista em ato conjunto a cada 120 dias |
| óleo de soja na Cesta Básica | Anexo I traz o de **babaçu**; soja está no Anexo VII (60%). Frutas, hortaliças e ovos são do Anexo XV |

- **Dois textos novos:** `oficial-saude-medicamentos-001` e `oficial-mei-nanoempreendedor-001` (valores do Anexo XXIII em `regras.meiValoresFixos`; nanoempreendedor, art. 26). A resposta local usa o texto certo pelo
  campo `sub` do NLU ("Médico tem desconto?" caía na busca de produto e mostrava aparelhos). Varredura de 2.637 perguntas: 5 mudaram de intenção, todas para melhor.
- **A base da Receita ainda traz os 382 itens do Anexo XIV:** o site mostra a lista com o aviso "revogada". Quando o ato conjunto sair, trocar pela lista nova.
- **Trecho tem limite de 1.200 caracteres** (teste em `test_pipeline.py`): fato novo vai para um texto novo e curto, não para o fim de um que já existe.
- **Mexeu num resumo?** Confira na lei atualizada antes, e acrescente o fato ao teste `test_reducoes_conferidas_no_texto_da_lei`.

### Resultado da v5 (25/12/2026): não publicada
Gate 20/20 e prova de sentido 30/30 (v3: 27/30), mas a leitura das 208 respostas mostra ganho em português e inglês e perda em espanhol: "No" no começo de resposta que é "sim" (ISS em 2031),
pergunta em espanhol respondida em francês, PIS e Cofins extintos "em 2029". E o corpus da v3, da v4 e da v5 tem os erros de lei acima (médicos com 30%, soja na cesta). A v6 treina com os textos corrigidos.

## Verificador de sentido e corpus v6 (25/12/2026)
- **`sentido_errado` (`api/_lib/sentido.js`):** recusa a resposta que usa números certos no sentido errado. Regras, cada uma tirada de uma resposta real da v3, da v4 ou da v5: "sim/não" trocado em "o ICMS/ISS existe
  em 20XX?"; PIS e Cofins extintos fora de 2027, ICMS e ISS fora de 2033; serviço de saúde com 30%; 15,33% e 0,17% do DAS trocados entre CBS e IBS; IBS "parado" de 2029 a 2032.
- **`idioma.js`:** resposta curta em outro idioma também cai (3 palavras de prova e nenhuma do idioma pedido). **`transicao.js`:** "in 2028 it is still 10.4%" cai mesmo sem repetir "CBS".
- **Ano da pergunta depois de 2033** pode voltar na resposta ("Em 2035 o ICMS já não existe").
- **Medição:** nas 2.387 respostas-alvo da v3 à v5, as únicas recusas (7 por corpus) são as que ensinavam médico com 30%. Regra nova? Repita essa medição e exija zero recusa indevida.
- **Encaminhamento:** remédio, vacina, exame, cirurgia e profissional de saúde + palavra de imposto vão para o texto de saúde nos cinco idiomas ("Quels médicaments ont un taux zéro ?" respondia com a Cesta Básica;
  "Cirurgia paga menos imposto?" virava busca de NCM). Produto ("luva de cirurgia") segue na busca. Varredura de 2.637 perguntas: 6 mudaram, nenhuma de produto.
- **Corpus v6:** 858 de treino e 151 de avaliação. `fatos_da_lei_treino.py` traz saúde, MEI, nanoempreendedor e perguntas de sim ou não; o corpus tinha o dobro de "não" (23 a 12 por idioma) e agora está equilibrado
  (23 a 21). `fato_corrigido` em `gerar_dataset.py` tira os destilados com óleo de soja na cesta ou Anexo XIV vigente.
- **Critério de publicação de modelo:** 50 perguntas novas, congeladas antes de escrever o corpus, lidas às cegas contra a versão no ar. Só publica com mais certas e menos erradas, no total e em português.

## Modelo v6 avaliado e não publicado; "sim" que se contradiz (25/12/2026)
- **v6** (858 exemplos, leis já corrigidas): gate 20/20 e 6/6 recusas. Nas 50 perguntas inéditas, lidas às cegas: v3 com 33 certas, 12 parciais, 4 erradas e 1 recusada; v6 com 35, 9, 5 e 1. Em português: v3 14/5/1/0 e v6 15/2/3/0. O critério, fixado antes, era acertar mais **e** errar menos, no total e em português: não cumprido. Continua a v3.
- Erro comum aos dois modelos: começar com "Sim" e explicar o contrário ("Oui… réduction de 30 %" para quem perguntou se é de 60 %). O próximo corpus precisa de pares de sim e não sobre redução por profissão e sobre o Simples por fora do DAS.
- **`api/_lib/sentido.js`** agora recusa: "sim" com a outra redução (30 × 60 %); "mesma redução" entre saúde e profissão do art. 127; Simples "obrigado" a recolher por fora (é opção; acima do sublimite não opina); "o IBS já é cobrado em 2028?" com "não"; CBS ou IBS "ainda não em vigor" depois de 2026; IBS "abaixo de 10 % até 2032". Medido: 0 rejeição em 3.396 respostas-alvo (corpus v3 a v6); nas 104 respostas da v3 desta rodada, pega 5, todas erradas.
- As regras nasceram da leitura dessas 50 perguntas: elas não servem mais para comparar modelos. Uma nova comparação exige perguntas novas.
- **Segunda comparação (52 perguntas novas, escritas por quem não viu as respostas; mesmo critério):** v3 com 32 certas, 16 parciais, 3 erradas e 1 recusada; v6 com 37, 8, 6 e 1. Em português: v3 14/4/1/0 e v6 11/4/3/1. **Não cumprido de novo: a v6 está encerrada.** Ela é melhor nos outros quatro idiomas (26 certas contra 18) e pior em português: o próximo corpus precisa de mais exemplos em português, não de mais idiomas.
- A mesma leitura mostrou perguntas sem o texto certo (hotel e restaurante, insumo agrícola, cupom da loja) e "vai pagar imposto?" → "Sim… alíquota zero". O verificador recusa esse "sim" (`simPagaComZero`): 0 rejeição nas 3.396 respostas-alvo e nas 1.000 guardadas.

## Busca de produto pelo nome da lei (25/12/2026)
- **Um quarto da tabela de NCM (284 de 1.135 linhas) se chama só "- Outros".** Cada linha agora leva `grupo` (descrição da posição de 4 dígitos, quando a própria não se entende sozinha) e `itemAnexo` (item do anexo
  da LC 214/2025). A busca lê a descrição, o grupo e o texto do item na lei, sem o que eles excluem ("exceto..."); a resposta mostra os três.
- **Antes e depois, em 98 produtos comuns:** 22 mudaram o primeiro resultado. "Óleo de soja" achava o bagaço da soja, "açúcar" achava fruta congelada, "água mineral" achava hortaliça; "requeijão", "macarrão", "biscoito",
  "sabão" e "creme dental" não achavam nada. Nas 2.637 perguntas guardadas, nenhuma de produto deixou de ser.
- **Nomes compostos** (`NOMES_COMPOSTOS` em `answers.js`): "creme dental" é dentifrício, "aparelho auditivo" é de audição, "carro" é automóvel, "carvão mineral" não é o carvão vegetal da tabela.
- Os textos de busca ficam prontos em memória (`textosDeBusca`): a resposta local leva metade do tempo de antes.
- **Pergunta comum que virava produto:** "Meu salário muda com a reforma?" respondia com bulbos e tubérculos ("muda" = planta) e "Como o contador deve se preparar?", com relógios de pulso. `ACOES_E_PESSOAS`
  (verbos da pergunta, profissões e pessoas) fica fora só da busca de produto, e continua valendo para o tema; "muda", "contador" e "aluguel" só contam seguidos de "de" ("muda de café", "contador de gás").
  O corpus de treino não mostra esse tipo de erro, porque já exclui o que vira busca: teste com perguntas do dia a dia. Medido: 0 de 98 produtos e 0 de 2.637 perguntas da varredura mudaram para pior.

## Serviço com redução não sai mais como regra geral (26/12/2026)
- **O erro:** a busca por nome de serviço ignorava o vínculo da tabela NBS, e a tabela só vincula 90 dos 1.237 serviços. O site respondia "regra geral, R$ 265 em cada R$ 1.000" para fisioterapia e creche (60% de redução),
  restaurante e hotel (40%), aluguel de imóvel (70%), construção civil (50%) e advocacia ou contabilidade (30%).
- **`js/regimes.js` (`tratamentoDoServico`)** procura, nesta ordem: vínculo da Receita no próprio serviço; no grupo acima dele, só quando nenhum serviço do grupo tem vínculo próprio ("educação infantil" vale para "creche"; "direitos de autor" não vale para licença de software); vínculo pelo texto da LC 214/2025 (`REGIMES`, com o artigo e a ressalva).
  O percentual sempre vem da tabela de cClassTrib. Tratamento que só vale para certa venda (insumo agropecuário, soberania) aparece como exceção, com a regra geral antes. A resposta diz de onde veio o vínculo.
- Ficam de fora, de propósito, os casos que dependem de detalhe: fretamento, refeição por contrato para empresa, hospedagem de estudante, instalação e acabamento de obra, bebida em bar e agência de turismo. A Receita publica uma tabela de correlação entre NBS e cClassTrib com a NFS-e nacional: usá-la é o próximo passo.
- **Textos oficiais novos `oficial-regimes-especificos-001` e `oficial-imoveis-001`** (em `pipeline/regras.py`; arts. 251 a 289, conferidos na lei; limite de 1.200 letras por texto). Só entram pelo tema (`SO_PELO_TEMA`): na escolha por palavras, tomava o lugar de outro texto em 162 de 1.052 perguntas. Texto novo no pacote → refaça essa medida.
- Conferido serviço a serviço: 233 com tratamento próprio, contra 90 antes. Mexeu em `REGIMES` ou na herança → liste os serviços que mudaram e leia.
- **Quem aluga imóvel tem resposta exata (`ALUGUEL_IMOVEL`):** paga ou não paga, pelos dois limites do art. 251 (mais de 3 imóveis **e** mais de R$ 240.000,00 no ano anterior). O modelo respondeu "Sim, você paga" para quem aluga dois
  apartamentos, e a pergunta com valor virava simulação com a alíquota cheia. Se falta um dos dados, a resposta é "depende" e explica a regra.
  Não passa pela IA (`INTENCOES_RESPOSTA_EXATA`): por isso a conclusão e a regra estão escritas nos cinco idiomas em `regimes.js` (`TEXTO_ALUGUEL`). Inquilino e empresa têm conclusão própria.
- **A simulação aplica a redução do serviço citado pelo nome** (aluguel, restaurante, hotel, honorários, consulta médica, mensalidade escolar), diz por quê e mostra o valor sem ela. Compra de produto para o negócio não entra.
- Texto oficial novo → gere as respostas da v3 aqui no computador e leia, antes de publicar: a primeira versão do texto de imóveis produziu três respostas erradas que só apareceram no site.
- "Serviços de X" agora procura primeiro na NBS ("Serviços de engenharia" mostrava trator).

## Pendências
- Simulador: valor fixo do MEI (já está na resposta local; falta na aba Simulador); CBS de 2028 quando o Senado fixar; lista nova de medicamentos (art. 146, § 3º).
- Publicar (deploy) e conferir em produção: `resposta_exata` nas perguntas bloqueadas, 200 nas de conceito (ver a nota do `vercel.json`),
  inclusive "O que é a cesta básica nacional?" e "Qual a pena para sonegação?".
- Busca livre: produto de três letras (pão, sal, mel, chá, gás) não entra na busca; nome em outro idioma ("rice", "Milch") não acha
  nada, porque as tabelas oficiais são em português.
- NLU: "Impôt Sélectif" (francês) não leva ao tema do Imposto Seletivo; perguntas de pena e sonegação não têm texto oficial no pacote.
