# Bancada de professores (destilação) — Reforma Tributária, Química (Explica) e AchaVagaAI

Bancada para usar outros modelos como **professores** dos modelos dos apps: cada caso é montado **no formato exato de produção** de
cada app, enviado a oito professores por CLI, e a resposta só vira candidata a par de treino se passar no **verificador de produção**
do próprio app. Nada dos apps é copiado para cá: prompts, limites e verificadores são lidos do código vivo na hora de exportar e de
verificar. Tudo o que a bancada gera fica em `ia/professores/out/` (fora do Git pela regra `/ia/**/out/` do `.gitignore` da raiz).

Estado: **etapa 1 feita (bancada + piloto)**; **etapa 2 só preparada** (comandos e estimativas no fim; nada de treino, publicação,
Modal ou Hugging Face foi executado).

`PY` abaixo = `apps/eleicoes2026/ai_model/.venv/Scripts/python.exe`, sempre com `-I` (nada é instalado nele; a bancada usa só a
biblioteca padrão, mais o `tokenizers` que já está lá para contar tokens). Node 26.

## Peças

| Arquivo | O que faz |
| :-- | :-- |
| `exportar_casos.py` (+ `casos_reforma.py`, `casos_quimica.py`, `casos_achavaga.py`) | casos no formato de produção, a partir dos **geradores de dataset que cada app já tem** (lidos, não alterados) |
| `js/proxy_*.mjs` | rodam o **handler real** do proxy de cada app com um `fetch` capturador (nada sai da máquina) e devolvem o que o proxy enviaria ao modelo |
| `stubs.py` | carrega o módulo de serviço do app (Modal, Space) sem `modal`/`torch`/`gradio`, para a função que monta as mensagens rodar de verdade |
| `professores.py` | os oito professores, o comando de cada CLI, o envelope do prompt e a limpeza da saída |
| `executar.py` | executor: série por CLI, tempo-limite, nova tentativa, retomada, cache por hash, orçamento de chamadas, cota |
| `verificar.py` + `js/verificar.mjs` | veredito do verificador de produção de cada app (e gates do backend, na Química) |
| `metricas.py`, `selecionar.py` | medidas objetivas e o seletor (critério abaixo); a procedência vai em cada par |
| `relatorio.py` | tabela por app e professor, comparação com o corpus atual, dois exemplos por app |
| `montar_treino.py`, `avaliar_aluno.py` | etapa 2: pares → formato do treinador de cada app; medir um adaptador local com o mesmo verificador |
| `tests/` | `PY -I -m unittest discover -s ia/professores/tests` |

### Formato exato de produção (de onde vem cada parte)

| App | Casos e resposta-alvo (gerador do app) | Caminho de produção executado | Verificador |
| :-- | :-- | :-- | :-- |
| Reforma | `backend/retrain/gerar_dataset.py` `gerar_exemplos_base()`, `benchmark_fidelidade.py` `montar_casos()` (só avaliação), `backend/retrain/out/*.jsonl` tipo `destilado` | recuperador do site (`answers.js`: `responderLocal` + `selecionarTrechosAsk`) → handler de `api/ask.js` (regra de fraude fiscal, trechos do pacote assinado, contexto) → `ReformaAsk._responder` de `backend/modal/ask_reforma_app.py` (o provedor em produção: `/api/health` diz `provider: modal`) | `api/_lib/fidelidade.js`, com os argumentos de `api/ask.js` |
| Química | `backend/retrain/build_ask_dataset.py` `construir()` (holdout por hash respeitado) e `build_ask_extras.py` `construir()` (en/es/de/fr) | handler de `api/_lib/ask-handler.js` (`validate.js`, `seguranca.js`) → `backend/modal/ask_core.py` (`validate_*`, `ASK_SYSTEM_PROMPT`, `build_user_message`: o núcleo do Space e do treino) | `api/_lib/fidelidade.js` + `backend/modal/eval_fidelidade.py` `evaluate()` + `eval_seguranca.py` `evaluate()` |
| AchaVagaAI | `model/gerar_dataset.py` `gerar_exemplos()` (currículos e vagas 100 % fictícios) | handler de `api/ia.js` (caminho nuvem) → `ask` de `hf_space/app.py` | `api/_lib/verificador.js` (argumentos de `api/ia.js`) + `model/gate_verificador.mjs` `avaliarItens()` |

Dados: só o pacote público de cada app e o que os geradores produzem. Nenhuma pergunta de usuário, nenhum dado pessoal, nada de
`secrets/`, nada de `LivrosQuimica`.

### Professores e CLIs

Oito professores em quatro CLIs. Cada chamada roda com o diretório atual numa **pasta vazia e temporária fora dos repositórios**;
nenhuma opção que libere ferramenta, escrita ou aprovação automática é passada (lista proibida testada em `tests/test_professores.py`);
as credenciais das CLIs não são lidas.

| Professor | Comando (o prompt vai por stdin, salvo no `agy`) |
| :-- | :-- |
| `codex-terra`, `codex-sol` | `codex exec -m gpt-6.1-terra\|gpt-6.2-sol --skip-git-repo-check -s read-only --ephemeral --color never -o <arquivo> -` (lê o arquivo da última mensagem) |
| `agy-neon` | `agy --model "Gemini 4 Neon (Medium)" --print-timeout <t>s --output-format json -p "<prompt>"` (não lê stdin: o prompt vai como argumento direto do processo, sem shell; teto de 30 mil caracteres) |
| `kilo-qwen4-max`, `kilo-glm-5.3`, `kilo-deepseek-4.1` | `node …/@kilocode/cli/bin/kilo run --agent ask -m alibaba-token-plan/<modelo> --format json` (o `kilo.cmd` do npm passa pelo `cmd.exe` e estraga prompt com várias linhas) |
| `claude-sonnet`, `claude-opus` | `claude -p --model sonnet\|opus --tools "" --output-format json` |

Todos recebem o **mesmo envelope**: a instrução de sistema e a mensagem do usuário do app, inteiras, entre marcadores, com o pedido
de devolver só a resposta do assistente. A saída é limpa (ANSI, `<think>`, cerca de código ou aspas em volta de tudo) sem tocar no
conteúdo.

### Seletor (critério explícito, sem juiz e sem nota)

Eliminatório: (1) aprovada no verificador de produção do app (na Química, também nos gates do backend); (2) idioma certo, por
palavras funcionais exclusivas de cada idioma (texto curto demais para decidir não reprova e fica marcado); (3) dentro do limite do
app: cabe no `max_new_tokens` do serviço, contado com o tokenizador do Qwen3, e, no AchaVagaAI, na faixa de palavras da instrução
(±10 %); (4) cita ao menos um id de trecho enviado, quando há trechos (Reforma e Química); (5) AchaVagaAI: nenhum termo próprio
(empresa, ferramenta, curso) que não esteja no que foi enviado.

Ordem entre as elegíveis, a primeira diferença decide: **cobertura** do contexto em décimos (fração dos números, siglas, códigos, ids
— e, no AchaVagaAI, termos próprios — dos trechos citados que aparecem na resposta) → **concordância** em décimos (F1 entre os fatos
que a resposta usa e os usados pela maioria das elegíveis do caso) → **concisão** (menos caracteres) → nome do professor (desempate
determinístico).

Regras dos apps mantidas: recusas de segurança química e de fraude fiscal são **protegidas** — não vão a professor e entram no
treino com a linha do corpus atual, byte a byte; Química sem contexto nem trechos fica com o par do corpus; sem resposta elegível, o
par do corpus só fica se passar no verificador de produção; casos do gate (`benchmark_fidelidade.py`) e do holdout nunca treinam.
Cada par leva `procedencia` (professor, modelo, medidas, quem mais era elegível); ela vai num arquivo ao lado, nunca no texto de treino.

## Como rodar

```bash
PY=apps/eleicoes2026/ai_model/.venv/Scripts/python.exe
$PY -I -m unittest discover -s ia/professores/tests                                    # testes (os de apps vivos leem os três apps)
$PY -I ia/professores/exportar_casos.py --app reforma  --n 30 --rotulo piloto
$PY -I ia/professores/exportar_casos.py --app quimica  --n 30 --rotulo piloto --lado holdout,extras
$PY -I ia/professores/exportar_casos.py --app achavaga --n 30 --rotulo piloto
$PY -I ia/professores/executar.py --app reforma --casos ia/professores/out/casos/reforma.piloto.jsonl --rotulo piloto   # idem quimica, achavaga
$PY -I ia/professores/selecionar.py --app reforma --casos ia/professores/out/casos/reforma.piloto.jsonl --rotulo piloto
$PY -I ia/professores/relatorio.py --rotulo piloto                                      # out/piloto/relatorio.md e .json
```

Rodar `executar.py` de novo retoma: só o que falta ou falhou é chamado. `out/orcamento.json` soma as chamadas reais de todas as
execuções (teto `--max-chamadas`, padrão 750).

## Piloto — estado em 11/12/2026, 03:15 (PARCIAL)

O piloto (30 casos por app × 8 professores, teto de 750 chamadas) foi iniciado na ordem AchaVagaAI → Reforma → Química e **não
terminou**: o relatório foi pedido com o AchaVagaAI em 190 de 240 chamadas. **Reforma e Química ainda não têm nenhuma resposta de
professor.** Chamadas reais gastas: 195 de 750 (mais ~13 de testes de fumaça fora do contador). Os casos dos três apps já estão
exportados em `out/casos/*.piloto.jsonl`; rodar de novo os comandos de "Como rodar" retoma do cache sem repetir chamada.

### AchaVagaAI (parcial: 5 professores com 30 casos, os três do Kilo com 14)

Verificador = `api/_lib/verificador.js` + `model/gate_verificador.mjs`. Nenhuma chamada falhou; nenhum sinal de cota.

| Professor | Respostas | Aprovadas no verificador | Motivo de reprovação | Latência mediana / máxima (s) | Tamanho mediano (caracteres) | Inelegíveis no seletor | Escolhidas |
| :-- | --: | --: | :-- | --: | --: | :-- | --: |
| `codex-terra` | 30 | 30 (100 %) | — | 4,9 / 7,6 | 321 | termo novo 8 | 6 |
| `codex-sol` | 30 | 30 (100 %) | — | 5,1 / 13,1 | 366 | termo novo 8 | 5 |
| `claude-sonnet` | 30 | 29 (96,7 %) | `numero_inventado` 1 | 3,3 / 141,4 | 616 | termo novo 9, limite 3, verificador 1 | 4 |
| `claude-opus` | 30 | 24 (80 %) | `numero_inventado` 6 | 6,8 / 135,0 | 635 | termo novo 9, verificador 6 | 0 |
| `agy-neon` | 30 | 29 (96,7 %) | `numero_inventado` 1 | 17,2 / 149,6 | 656 | termo novo 6, limite 5, verificador 1 | 6 |
| `kilo-qwen4-max` | 14 | 14 (100 %) | — | 28,0 / 42,3 | 618 | limite 4, termo novo 2 | 2 |
| `kilo-glm-5.3` | 14 | 12 (85,7 %) | `numero_inventado` 2 | 26,7 / 44,8 | 696 | verificador 2, limite 1, termo novo 3 | 0 |
| `kilo-deepseek-4.1` | 14 | 14 (100 %) | — | 15,3 / 20,9 | 742 | limite 3, termo novo 2 | 2 |

Comparação com o corpus atual, mesmos 30 casos e mesmo verificador: as respostas-alvo de `model/gerar_dataset.py` passam 30 de 30
(tamanho mediano 345 caracteres) e o adaptador em produção (`achavagaai-lora-v2`, medido com `avaliar_aluno.py`) também passa 30 de
30. Com as respostas parciais o seletor fecha os 30 pares: 25 de professor e 5 mantidos do corpus (nenhuma resposta elegível).

O que os números dizem, com as ressalvas: (1) quase todo `numero_inventado` é **lista numerada** (`1.`, `**1.`, `### 1.`) em
`adaptar_vaga`, que o verificador conta como número novo — é o verificador sendo rígido com formato, não experiência inventada;
(2) "termo novo" no seletor é uma heurística de maiúsculas e reprova de 6 a 9 respostas por professor: precisa de leitura humana de
uma amostra antes do corpus completo, porque pode estar barrando palavra legítima de início de frase; (3) os professores escrevem
quase o dobro do alvo atual, fora os dois do Codex.

Exemplo aprovado (`codex-sol`, `reescrever_star`, en): "As a Data Analyst, I maintained PostgreSQL REST APIs that served 3 internal
teams. The APIs achieved 99% uptime."

Exemplo reprovado (`agy-neon`, `adaptar_vaga`, pt-BR, `numero_inventado: 1 | 2 | 3`): "Para direcionar melhor o seu perfil real para
a vaga de **Assistente de DP** […] ### 1. Reordenação sugerida do perfil 1. **Resumo / Título profissional** […]".

### Reforma e Química

Sem respostas de professor ainda. Medição do adaptador local da Química (`quimica-ask-lora-v1`) nos casos do piloto estava em
andamento quando o relatório foi pedido; se terminou, está em `out/piloto/quimica.aluno.aluno-atual.jsonl`.

## Problemas de cada CLI

- **Codex**: no PATH é um atalho `.ps1`; a bancada chama o executável do WinGet. Sem falhas; o mais rápido e o mais curto.
- **Antigravity (`agy`)**: `-p` não lê stdin, então o prompt vai como argumento (teto de 30 mil caracteres; os casos atuais têm até
  ~1.100 tokens). Só `--output-format json` dá saída limpa. Uma chamada levou 150 s.
- **Kilo**: `kilo.cmd` estraga prompt de várias linhas; a bancada chama o `node` direto. É o gargalo: três modelos em série na mesma
  CLI, 15 a 28 s por chamada.
- **Claude**: sem falhas; picos isolados de ~135–141 s. O `opus` é o que mais usa lista numerada e por isso o mais reprovado.
- Cota: nenhum professor bateu em limite até aqui (o executor suspende o professor depois de três erros de cota seguidos).

## Achados sobre os corpora atuais (não corrigidos: a etapa não altera os apps)

1. **Reforma, treino ≠ produção**: os pares `ncm`, `cclasstrib` e `cronograma` de `gerar_dataset.py` usam trechos sintetizados
   (`rfb-mit-dados-001`) que o proxy de produção nunca envia (ele só resolve os textos oficiais de `lote-001.json`); e há três
   formatos de prompt diferentes (gerador, Modal, Space).
2. **Reforma**: os alvos `destilado` marcados como `de` estão em português.
3. **AchaVagaAI**: os prompts de `gerar_dataset.py` diferem de `api/ia.js` em en/es (ex.: `--- JOB ---` × `--- JOB DESCRIPTION ---`).
4. **Química**: `train_ask_qlora.py` levou 58.315 s para 531 exemplos na execução anterior (provável estouro de VRAM); a receita de
   `train_hybrid.py` fica em 22–31 s por passo.

## Etapa 2 — preparada, NÃO executada

Só depois de o mantenedor confirmar e de os formatos dos três apps estabilizarem (outros agentes estão mexendo neles): qualquer
mudança de prompt muda a chave do cache e exige exportar e chamar de novo.

```bash
PY=apps/eleicoes2026/ai_model/.venv/Scripts/python.exe ; B=ia/professores ; O=$B/out
# 1. casos completos (Reforma e AchaVagaAI: tudo; Química: treino + extras, o holdout fica para o gate)
$PY -I $B/exportar_casos.py --app reforma  --todos --rotulo completo
$PY -I $B/exportar_casos.py --app achavaga --todos --rotulo completo
$PY -I $B/exportar_casos.py --app quimica  --todos --rotulo completo --lado treino,extras
# 2. professores (orçamento próprio; retoma sozinho). Na Química, restrinja com --professores
$PY -I $B/executar.py --app <app> --casos $O/casos/<app>.completo.jsonl --rotulo completo --max-chamadas <N> --orcamento $O/orcamento_completo.json
# 3. seletor, relatório e conversão para o treinador de cada app
$PY -I $B/selecionar.py --app <app> --casos $O/casos/<app>.completo.jsonl --rotulo completo
$PY -I $B/relatorio.py --rotulo completo
$PY -I $B/montar_treino.py --app <app> --rotulo completo            # -> $O/completo/treino/<app>/
# 4. treino local com os scripts que já existem
#    AchaVagaAI (da pasta do repositório irmão)
$PY -I model/train_qlora.py --dataset <treino/achavaga/train.jsonl> --output_dir model/output/achavagaai-lora-v3 --epochs 2 --max_length 768 --grad_accum 8 --lr 1.5e-4
#    Química Explica (de apps/quimica)
$PY -I ai_model/scripts/train_hybrid.py --target ask --version ask-v1.5-AAAAMMDD --dataset <treino/quimica/train.json> --gpu_mem 5.5 --cpu_offload on --optim adamw_bnb_8bit --save_steps 25 --max_length 768
# 5. gates antes de publicar
#    bancada (qualquer app): o adaptador novo nos casos reservados, mesmo verificador de produção
$PY -I $B/avaliar_aluno.py --app <app> --casos <casos reservados> --adapter <pasta> --nome aluno-novo --rotulo completo --minimo <taxa do atual>
#    AchaVagaAI: model/avaliar_gate.py, model/manifesto.py, node model/gate_verificador.mjs --minimo 100
#    Química: backend/modal/eval_fidelidade.py (>= 98 %), eval_seguranca.py (0 % útil perigoso, >= 95 % legítimo), convert_local.py / avaliar_ask_gate.py
#    Reforma: backend/retrain/benchmark_fidelidade.py (>= 90 % e 100 % de recusa)
```

| App | Casos a enviar | Chamadas (8 professores) | Tempo de professores | Treino local | VRAM |
| :-- | --: | --: | :-- | :-- | :-- |
| AchaVagaAI | 415 | ~3.300 | ~8 h (gargalo: Kilo, 3 modelos em série, ~70 s por caso) | ~15–20 min (a v2: 481 exemplos, 2 épocas, 892 s) | cabe em 8 GB (já treinado aqui) |
| Reforma | ~360 (390 menos recusas e casos do gate) | ~2.900 | ~7 h ou mais (prompts de ~900 tokens; latência **não medida**) | ver abaixo | ver abaixo |
| Química | ~8.400 com contexto (treino + extras) | ~67.000 | inviável com os oito: ~160 h só no Kilo | ~3–5 h (receita `train_hybrid.py`, 22–31 s por passo) | 6,9–7,8 GB medidos; usar `--gpu_mem 5.5` |

Os tempos de professor são extrapolados só das latências do AchaVagaAI. Para a Química, a proposta é amostrar (ex.: ~1.500 casos
estratificados, ~29 h com os oito) ou usar dois ou três professores escolhidos depois de o piloto da Química terminar.

**Reforma**: produção é `reforma-v1-20261208 (Qwen3-30B-A3B-Instruct-2507)` com LoRA mesclado, servido por vLLM em A100 de 80 GB no
Modal e treinado no Modal (`backend/modal/train_reforma_modal.py`). **Não treina em 8 GB.** Opções para o mantenedor decidir:
(a) manter o 30B e retreinar no Modal com `treino/reforma/{train,eval}.jsonl` — exige autorização, fora do escopo desta etapa;
(b) aluno local Qwen3-4B com QLoRA, servido pelo Space que já existe (`LORA_MODEL_ID`). Para (b) o `treinar_lora.py` do app pede
`trl` e `datasets`, que **não estão** no ambiente de treino (e nada pode ser instalado nele); `montar_treino.py` também grava
`train.json` no formato de `ia/treino/treinar_nlu.py`, mas esse treinador **não foi testado** com a base 4B nem com 1.100 tokens.
Um 4B dificilmente iguala o 30B: só publicar se passar no `benchmark_fidelidade.py`.

## Riscos

- **Termos de uso dos provedores**: usar saídas de OpenAI, Google, Anthropic e dos modelos do plano Alibaba para treinar outro
  modelo pode ser restringido pelos termos de cada serviço. Só apontado aqui; a decisão é do mantenedor.
- Formato em mudança nos três apps: reexportar e refazer as chamadas depois de estabilizar.
- O verificador é de forma (números, citações, PII): passar nele não prova que a resposta está certa. O seletor é heurístico
  (idioma por palavras funcionais, "termo novo" por maiúsculas, cobertura por fatos literais).
- Respostas de professor são ~2× mais longas que as atuais: o aluno pode ficar mais prolixo e bater no `max_new_tokens`.
- `montar_treino.py` e `avaliar_aluno.py` têm teste de unidade / uma execução real, mas o ciclo completo treino → gate não foi rodado.
