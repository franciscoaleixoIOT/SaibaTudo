# Operação — SaibaTudo LLMs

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
Continuam de fora, por decisão: sinal trocado ("-0.5" por "0.5": o sinal é descartado), cardinal pequeno errado ("três palavras" quando são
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
(o que `publicar.py --adapter-dir` grava hoje, sem revisão). `app.py` passou a usá-lo; **precisa republicar o Space para valer** (não feito).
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
- **Não treinado.** O corpus antigo (161 de treino + 26 de eval, o da LoRA v1) foi substituído em `data/`; a LoRA v1 local continua em `output/`.
- **Gate não rodado** sobre o corpus novo (`avaliar_gate.py --eval_file backend/treino/data/holdout.jsonl`): pendente, assim como o registro do
  gate da LoRA v1.
- **Antes de treinar:** os prompts agora têm o tamanho real de produção (um trecho de até 2 000 caracteres em todo exemplo, até três em
  alguns) e o `train_qlora.py` corta em `--max_length 896` sem avisar. O tamanho em tokens do corpus novo **não foi medido**; medir e ajustar
  `--max_length` (ou fazer o script recusar exemplo cortado) antes do treino, senão a resposta e o rodapé podem ficar fora da perda.
- O formato do bot (contexto = resposta por regras; trecho = resumo + primeiro parágrafo) só está coberto em parte (`licao_curta`).
