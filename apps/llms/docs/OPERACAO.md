# Operação — SaibaTudo LLMs

## Atualização de 22/12/2026: v2 e v3 treinadas, v3 escolhida

**No ar desde 22/12/2026:** `llms-lora-v3-20261222`, adaptador na revisão `7c7771f45bbc11670e02a8c8d9ca5199829f7921`. Conferida no Space real com 9 perguntas
da prova: 9 aprovadas, 6 idênticas às da prova local.

| | perguntas de prova (152) aprovadas no verificador | respostas com todos os números e eixos esperados (72 que pedem dado) | informais (24), aprovadas no verificador | informais que responderam certo (leitura) |
|---|---|---|---|---|
| modelo base | 142 (93,4%) | 45 (63%) | 23 | não lido |
| v1 (no ar até 22/12) | 151 (99,3%) | 15 (21%) | 23 | 8 |
| **v2** | **152 (100%)** | **72 (100%)** | 22 | 17 |
| **v3** (escolhida) | ver abaixo | ver abaixo | 24 (23 com a regra de nomes) | 20 |

**v2 × v3 na prova nova** (272 perguntas: as 152 antigas e 120 informais; respostas em `output/gate/`):

| | aprovadas no verificador | trazem o número principal (120 do gráfico) | armadilhas de nome, data e preço (29) |
|---|---|---|---|
| v2 | 270 | 97 | 29 |
| **v3** | **271** | **120** | **29** |

A v3 erra em três pontos conhecidos: inventou autores numa das 24 informais ("quem criou o glove e em que universidade?", agora barrada), leu ao
contrário uma pergunta de direção, e em 9 das 29 armadilhas manda procurar no app uma informação que não está lá (a v2, em nenhuma). Os três ficam para o próximo corpus.

O verificador só diz que a resposta não inventa número; a v1 passa nele recitando a seção em vez de responder. Por isso a coluna do meio e a
leitura contam mais. A última coluna é leitura de uma pessoa ou agente só, sobre 24 perguntas: serve para achar defeito, não como medida fina.
Falhas da v2 nas informais: recusou como "fora de assunto" uma pergunta sobre contar letras, inventou um cosseno que o app não enviou (barrado),
explicou softmax errado (barrado), não respondeu "quanto se perde nesse desenho" e respondeu "oi" falando do gráfico vazio.

- **v2:** 1 400 exemplos × 3 épocas, 15 775 s na RTX 4060, perda 0,0767. `output/llms-lora-v2`.
- **v3:** continua da v2 (`--adapter_inicial`) com `data/continuacao.jsonl`: os exemplos informais de `corpus_informal.py` nos seis idiomas e um
  quarto dos antigos, para não esquecer. Sai em `output/llms-lora-v3`. As 24 perguntas informais (`data/livre.jsonl`) ficam fora do corpus de propósito.
- **Corpus:** 2 842 exemplos, 100% aprovados. A divisão dos 1 732 antigos não mudou, então o holdout antigo segue comparável entre versões.
- **Treino mais rápido:** `train_qlora.py` calcula a saída só onde há resposta (`logits_to_keep`). Medido nos mesmos exemplos: perda idêntica até a
  quinta casa, 3,0 s em vez de 4,0 s por exemplo e 5,9 GB reservados em vez de 8,1 GB (o jeito antigo passava da memória da placa).
- **Gate:** `python backend/treino/avaliar_gate.py --com_base --adapter_dir <v1> --adapter_dir <v2> --eval_file <arquivo>` compara vários modelos numa
  carga só, grava as respostas em `output/gate/` e exige 95% do último. **Ler as respostas** continua obrigatório: a taxa sozinha não separou v1 de v2.
- **Verificador, nomes:** pessoa ou empresa que não está na pergunta, no contexto nem nos trechos é reprovada (motivo `nome`): duas palavras seguidas com
  maiúscula, ou uma de `NOMES_CITADOS`. 0 reprovação nas 2 842 respostas do corpus. Nome escrito em chinês não é visto.
- **Verificador:** decimal com o sinal trocado ("−0.37" quando o contexto diz 0.37) agora é reprovado. A v1 errou assim numa das 24 informais.
- **Site:** `nuvem.js` escolhe a seção também por pistas do dia a dia ("inventa", "letras", "consertar"). Nas 156 perguntas informais de conceito, a
  seção certa ia em 83; agora vai em todas. As pistas foram escritas olhando essas perguntas: o acerto com perguntas reais será menor.
- **Para publicar uma versão:** `backend/hf_space_llms/publicar.py --adapter-dir <pasta> --teste` (repositório privado do Hugging Face). O Space fica preso no
  SHA enviado. **Voltar para a v1:** `publicar.py --adapter-revision e379e30421c73e311f38b8108f2c8820e032f6a4 --teste`. Nos dois casos, trocar também
  `ASK_MODEL_VERSION` na Vercel e republicar o site: ela é o nome no `/api/health` e entra na chave do cache.

## Atualização de 10/12/2026

- O pipeline QLoRA do S4 entrou em `ad4e1f94`. O `backend/treino/output/llms-lora-v1/train_meta.json` local, com data de modificação de 04/12/2026, registra 161 exemplos, loss de treino 0,4045 e uma NVIDIA GeForce RTX 4060 Laptop GPU.
- O health público de 10/12/2026 ficou **não verificado**. A publicação da LoRA v1 no Space `franciscoaleixo/saibatudo-llms` e os valores informados (`model=llms-lora-v1-20261205`, `ask=on`, `shared=on`) aguardam confirmação pelo endpoint.
- `backend/treino/avaliar_gate.py` existe. Resultado **não verificado** e sem registro localizado. **Pendência:** registrar o resultado do gate da LoRA v1.
- O código do bot Telegram `@SaibaTudoLLMNetBot` entrou em `4267d8d7`, com ajustes de apresentação e botões em `98734131`.

## 1. Publicar o site
1. Pacote de dados versionado em `data/llms/` (gerado localmente: `python pipeline/gerar_pacote.py --saida data/llms --fonte gensim --limite 100000
   --chave secrets/data_signing_key.pem`; `--fonte hf` ou `--fonte pipeline/.cache/zenodo/glove.6B.50d.zip` se o GitHub estiver fora). Commit de dados
   separado do de código.
2. `gh workflow run llms-data-refresh.yml` (sob demanda; verifica a assinatura, roda os testes de integridade, builda e faz `vercel deploy --prod`
   no projeto `saibatudo-llms` com `VERCEL_TOKEN_TIME`). Push na `main` não publica.
3. Conferir: `curl https://saibatudo-llms.vercel.app/llms/api/health` → `"ok":true`, `"data":{…,"palavras":100000}`, `"ask":"on"|"off"`.
4. Pelo domínio (rota no `vercel.json` de eleições, no ar desde 26/10/2026): `https://saibatudo.net/llms/` e `.../llms/api/health`.

## 2. Variáveis e segredos
| Onde | Nome | Quem grava | Para quê |
| :-- | :-- | :-- | :-- |
| GitHub (secrets) | `VERCEL_PROJECT_ID_LLMS` | mantenedor | id do projeto `saibatudo-llms` |
| GitHub (secrets) | `DATA_SIGNING_KEY_LLMS` | mantenedor | reserva da chave privada do pacote (o workflow não assina; só verifica) |
| GitHub (vars) | `LLMS_ASK_ENABLED` | mantenedor | informativo no log do deploy |
| Vercel (produção) | `HF_TOKEN` | **mantenedor** (segredo) | token de leitura do HF para chamar o Space privado |
| Vercel | `ASK_ENABLED`, `HF_ASK_SPACE_URL`, `ASK_MODEL_VERSION`, `HF_ASK_DAILY_BUDGET`, `ALLOWED_ORIGINS` | agente (API REST do time) ou mantenedor | nuvem; `ASK_ENABLED` vazio = kill switch |
| Vercel (produção) | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | mantenedor ou agente autorizado (variável sensível) | contadores compartilhados de limite (mesmo banco Redis de eleições e química, ver abaixo) |
| Local | `secrets/data_signing_key.pem` | gerado por `sign.py gen` | assina o pacote |

## 3. Space do explicador
- Publicar/atualizar: `python backend/hf_space_llms/publicar.py --space franciscoaleixo/saibatudo-llms --teste` (token de escrita em
  `secrets/hf_token_write.txt` da raiz; `--teste` espera RUNNING e faz uma chamada em pt e zh — gasta ZeroGPU).
- Trocar o modelo (S4): variáveis `ASK_MODEL_ID`, `ASK_MODEL_REVISION`, `ASK_MODEL_LABEL` no Space; sem mexer no código. O rótulo que o app
  mostra vem do `model` da resposta.
- Space em RUNTIME_ERROR: ver logs em `https://huggingface.co/spaces/franciscoaleixo/saibatudo-llms`; `transformers>=5.17,<6` é obrigatório.
- Cota ZeroGPU: compartilhada com os Spaces da química e de eleições; `HF_ASK_DAILY_BUDGET` limita as chamadas por dia (**50** desde 04/11/2026).
  Quando a cota diária da conta acaba, o Space responde `event: error / data: null` e a API devolve 502 `upstream`; é só esperar a janela de 24 h
  (aconteceu em 04/11/2026, na primeira chamada depois de ligar o `HF_TOKEN`).
- **Contador global (04/11/2026):** com `UPSTASH_REDIS_REST_*` o orçamento diário usa a chave `st:orcamento:ask-hf:<dia>`, a MESMA dos três apps
  quando apontam para o mesmo banco. Cada app compara a soma do dia com o seu próprio limite (LLMs 50, eleições 400): o LLMs só responde enquanto
  a soma for menor que 50, ou seja, é o primeiro a ser cortado e protege eleições e química. Decisão do mantenedor em 04/11/2026. Se quiser
  contagem própria do LLMs, troque o nome `'ask-hf'` em `api/_lib/ask-handler.js` por `'ask-hf-llms'` (e republique).
  A política de privacidade 1.1 (seis idiomas) descreve o Upstash e a retenção (IP ~1 min, resumo do código até 1 dia, contador sem identificação até 2 dias).

## 4. Kill switch e falhas
- **IA dormindo (22/12/2026):** o Space gratuito dorme depois de 48 h sem visita e levou uns 2 minutos para voltar; a primeira
  pergunta dava 504. Agora `GET /llms/api/health?ia=1` faz uma visita leve ao Space (`/config`, sem GPU nem cota, resultado guardado por 1 min)
  e devolve `ia: pronta | ligando | desligada`. Depois de uma falha por tempo ou rede, o app consulta isso a cada 8 s por até 3 min, avisa
  "está ligando" e refaz a pergunta uma única vez. `saude-ecossistema.yml` faz a mesma visita todo dia, o que evita o sono e avisa se o Space cair.
- Desligar a nuvem: esvaziar `ASK_ENABLED` na Vercel (vale na próxima requisição). O app mostra "IA na nuvem desligada nesta versão".
- Resposta rejeitada pelo verificador: o app mostra o aviso e mantém a resposta local; o log tem só `rejected_<motivo>`.
- Pacote inválido no ar: o app avisa e desliga o explorador; republicar com o pacote correto.

### Limites aceitos do verificador (revisto em 10/12/2026)
O verificador (`api/_lib/fidelidade.js`) desconta só a frase do rodapé e confere TODO o resto (antes e depois): números fora do enviado, escrita,
idioma do corpo e dado pessoal. As lacunas do S1 foram fechadas em 10/12/2026 (código local, ainda não publicado), com estes critérios:
- **Número por extenso** (pt-BR, en, es, de, fr e chinês): decimal ("zero vírgula oito sete"), fração, percentual, inteiro a partir de 13
  (`LIMITE_PROSA = 12`) e rótulo ("dimensão sete") precisam estar nas fontes. Cardinais de 0 a 12 ("duas palavras", "três eixos") e
  quantificadores vagos ("milhões de", "hundreds") passam: são prosa.
- **Dígito único**: só conta em rótulo de dimensão (`d7`, "dimensão 7", `第7维`) e em percentual ("7%"); o valor precisa aparecer isolado nas
  fontes. "3 eixos", "3D", "T = 1" e "cosseno 1" não são conferidos.
- **Idioma do corpo**: reprova (`idioma`; `escrita` para zh) quando outro idioma latino tem 5 ou mais palavras funcionais exclusivas
  (`MIN_FUNCIONAIS`) e pelo menos 3 vezes o idioma esperado (`FATOR_IDIOMA`). Palavras que estão no CONTEXTO não contam (quem explora "the, of,
  and" recebe uma resposta cheia delas). Cinco letras ou mais de cirílico, árabe, hebraico, devanágari, tailandês, kana ou hangul → `escrita`.
- Medição (10/12/2026, verificador novo × o do HEAD, sobre textos legítimos): corpus antigo 187/187, corpus novo 1 732/1 732, seções do app como
  resposta nos seis idiomas 468/468, as mesmas com trecho de outra seção 384/468 antes e depois (número fora das fontes, já reprovava): **0
  reprovação nova**. Corpo em outro idioma com o rodapé certo: 260 de 780 reprovados antes, 768 depois.
Decimal com o sinal trocado ("-0.5" por "0.5") passou a ser reprovado em 22/12/2026 (`sinalTrocado`). Continuam de fora, por decisão: cardinal pequeno errado ("três palavras" quando são
quatro), parágrafo curto em outro idioma (menos de 5 palavras funcionais: 12 dos 780 da medição) e tradução entre idiomas não latinos além do
chinês. O cliente mostra o texto sempre rotulado com o modelo, abaixo da resposta local, que permanece.

## 5. Domínio e home (no ar em 26/10/2026)
Merge 1bf75fa2 da branch `llms-dominio` (com `[congelamento-ok]`: eleições encerradas em 25/10, mantenedor autorizou descongelar): três rewrites `/llms*` e três `/zh*` em `apps/eleicoes2026/vercel.json`, exclusão `/llms/` em `portal/src/sw.js`, cartão fixo
do app em `portal/src/index.html` + catálogos (6, com `zh.js`), `IDIOMAS` do portal com `zh`, `tests/rotas.test.mjs`. Depois do merge:
`gh workflow run eleicoes-data-refresh.yml` (as regras de proxy só valem após o deploy de eleições) e `portal-ci.yml` publica a home.

## 6. Checagens antes de dizer "pronto"
`cd web && npm test` · `E2E=1 npm test` (Chrome) · `cd api && npm test` · Python (pipeline, tools, backend) · `gh run list --limit 6` depois do push ·
teste ao vivo com Playwright em pt, en e zh (explorador, Aprenda, nuvem).

## 7. Reserva no Modal, corpus e ciclo de publicação (10/12/2026: código local, NADA publicado)

### Reserva do explicador no Modal
`api/_lib/ask-handler.js` (`chamarAsk`) tenta o Space e, se ele falhar (5xx, erro no SSE, tempo esgotado, autenticação) ou se o orçamento do dia
do Space acabar, chama a reserva (`chamarModalAsk`). A resposta da reserva passa pelo MESMO `fidelidade.js`; resposta do Space reprovada pelo
verificador NÃO vai à reserva (mesmo modelo, mesmo risco). O bot do Telegram usa o mesmo caminho. O health ganhou `reserve: on|off`.

| Variável (Vercel) | Para quê | Padrão |
|---|---|---|
| `MODAL_ASK_ENDPOINT` | URL https do endpoint do Modal; vazio = reserva desligada | vazio |
| `MODAL_KEY` + `MODAL_SECRET` | Proxy Auth Token do Modal (cabeçalhos `Modal-Key`/`Modal-Secret`) | vazio |
| `MODAL_ASK_BEARER` | alternativa: `Authorization: Bearer` (endpoint próprio com token) | vazio |
| `MODAL_ASK_DAILY_BUDGET` | chamadas por dia à reserva (cada tentativa conta); `0` desliga | 15 |
| `MODAL_ASK_TIMEOUT_MS` | tempo por tentativa na reserva (máx. 45 000) | 30 000 |
| `ASK_TOTAL_TIMEOUT_MS` | prazo total de uma pergunta, Space + reserva (5 000 a 48 000) | 45 000 |

- Kill switch: `ASK_ENABLED` vazio desliga tudo; `MODAL_ASK_DAILY_BUDGET=0` (ou `MODAL_ASK_ENDPOINT` vazio) desliga só a reserva.
- O orçamento da reserva tem chave própria (`ask-modal-llms`) e não entra na cota compartilhada do ZeroGPU (`ask-hf`).
- Limites conhecidos: o site aborta a pergunta em 30 s (`TIMEOUT_NUVEM_MS`) e a função da Vercel em 50 s; se o Space gastar o tempo dele antes
  de falhar, a reserva pode responder depois de o site ter desistido. Partida a frio do Modal não foi medida.
- Backend: `backend/modal/ask_app.py` (Qwen3-4B + adaptador pelas mesmas variáveis do Space, L4, `requires_proxy_auth`, `max_containers=1`,
  teto diário próprio `ASK_MODAL_DAILY_CAP`, padrão 40, num `modal.Dict`). **Nunca foi implantado nem executado**: o pacote `modal` não está
  instalado aqui; só a parte pura (`reserva_core.py`) e a estrutura do arquivo têm teste. Passos do deploy no cabeçalho do arquivo.
- Seleção por tipo de pergunta (conceito → modelo pequeno; gráfico → 4B): **não implementada**. Não existe hoje um provedor de modelo pequeno
  nem gate para ele; o critério seria o contexto (`grafico: vazio` = conceito), mas sem um segundo modelo seria código morto.

### Space: adaptador por revisão
`backend/hf_space_llms/carga.py` resolve o que carregar: `ASK_ADAPTER_ID` + `ASK_ADAPTER_REVISION` (novo, revisão fixa) ou `LORA_MODEL_ID`
(legado de 05/12, sem revisão; `publicar.py` a apaga na primeira troca). No ar desde 22/12/2026.
O ciclo unificado (`ia/treino/publicar_explica.py`, etiqueta `vX.Y-AAAAMMDD` + model card Apache 2.0) **não foi estendido ao LLMs**: pendente.

### Corpus do explicador (v2)
`python backend/treino/gerar_dataset.py` (precisa do Node) grava `backend/treino/data/{train,eval,holdout}.jsonl` e `resumo.json` (pasta
ignorada pelo Git). Contexto e trechos são os que o site envia (`backend/treino/contextos_reais.mjs` roda `contextoDoEstado` e `trechosPara`
com o pacote GloVe assinado); textos em `backend/treino/corpus_textos.py`. Gerado em 10/12/2026 com o pacote `20261026T025754Z-2fe6548eff37`:

| arquivo | exemplos | grupos | SHA-256 (início) |
|---|---|---|---|
| train.jsonl | 1 400 | 85 | `2fa93645abc22c3d` |
| eval.jsonl | 180 | 12 | `07ab70554a9a8e68` |
| holdout.jsonl | 152 | 12 | `7edd54bf6d4e500e` |

1 732 exemplos (289 por idioma; 287 em francês, cuja seção de embeddings perde o último parágrafo no corte de 2 000 caracteres), 100% aprovados
em `fidelidade.js`. A divisão é por grupo (tema, conjunto de palavras, analogia, direção, pedido fora de escopo), sem vazamento entre arquivos.
- Treinado em 22/12/2026 (v2, abaixo). A LoRA v1 local continua em `output/llms-lora-v1`. Todos os exemplos couberam no `--max_length 2048` usado no treino.
- O formato do bot (contexto = resposta por regras; trecho = resumo + primeiro parágrafo) só está coberto em parte (`licao_curta`).
