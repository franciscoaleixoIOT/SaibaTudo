# SaibaTudo Reforma Tributária — memória do projeto

Arquivo criado em 13/12/2026 (não existia; o histórico anterior está nos commits e em `CLAUDE.md`, `backend/retrain/README_MULTI_IA.md` e
`docs/PLAY_STORE.md`).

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
- **Limites conhecidos da regra (por seguir a intenção da resposta local):**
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

## Pendências
- Publicar (deploy) e conferir em produção: `resposta_exata` nas perguntas bloqueadas, 200 nas de conceito (ver a nota do `vercel.json`).
- Refazer o relatório do gate com 20 casos antes de publicar o Space.
- Regerar `backend/retrain/out/` quando for treinar de novo (o corpus de 11/12/2026 ainda tem perguntas de resposta exata).
- Busca livre: exigir mais do que uma palavra em comum para responder como busca de produto.
