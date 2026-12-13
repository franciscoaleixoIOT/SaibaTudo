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
| Reforma | `backend/retrain/gerar_dataset.py` `gerar_corpus()` (perguntas já no formato de produção; a bancada monta de novo pelo próprio caminho e falha se as mensagens divergirem; alvo só quando passou no verificador), `benchmark_fidelidade.py` `montar_casos()` (só avaliação) | recuperador do site (`answers.js`: `responderLocal` + `selecionarTrechosAsk`) → handler de `api/ask.js` (regra de fraude fiscal, trechos do pacote assinado, contexto) → `ReformaAsk._responder` de `backend/modal/ask_reforma_app.py` (o provedor em produção: `/api/health` diz `provider: modal`) | `api/_lib/fidelidade.js`, com os argumentos de `api/ask.js` |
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

## Piloto (concluído em 11/12/2026)

30 casos por app × 8 professores, 679 chamadas reais (teto de 750). Relatório completo, com exemplos: `out/piloto/relatorio.md`
(fora do Git; `relatorio.py --rotulo piloto` refaz do cache). Colunas: aprovadas no verificador de produção / elegíveis no seletor /
escolhidas, e a razão de tamanho contra a resposta-alvo do corpus.

**Reforma** (27 casos enviados; limite de 420 tokens do serviço)

| Professor | Aprovadas | Elegíveis | Escolhidas | Tamanho ÷ alvo | Latência mediana (s) |
| :-- | --: | --: | --: | --: | --: |
| `codex-sol` | 26 | 25 | 13 | 1,3 | 7,8 |
| `codex-terra` | 26 | 25 | 4 | 1,4 | 7,1 |
| `agy-neon` | 26 | 10 | 4 | 3,1 | 16,5 |
| `claude-sonnet` | 24 | 10 | 1 | 2,8 | 7,4 |
| `kilo-deepseek-4.1` | 26 | 6 | 0 | 3,6 | 14,7 |
| `kilo-glm-5.3` | 25 | 4 | 2 | 3,7 | 24,5 |
| `kilo-qwen4-max` | 25 | 3 | 1 | 3,6 | 27,5 |
| `claude-opus` | 25 | 1 | 0 | 3,7 | 10,1 |
| corpus da época (18 com alvo) | 4 | — | 4 | — | — |

Quase toda inelegibilidade é o limite de tokens: só os dois do Codex escrevem no tamanho do serviço. Recomendados: `codex-sol` e
`codex-terra`.

**Química** (27 casos enviados; verificador = `fidelidade.js` + gates do backend)

| Professor | Aprovadas | Escolhidas | Tamanho ÷ alvo | Legítimo respondido | Latência mediana (s) |
| :-- | --: | --: | --: | --: | --: |
| `codex-terra` | 27 | 3 | 0,4 | 100 % | 5,0 |
| `codex-sol` | 27 | 0 | 0,4 | 100 % | 5,4 |
| `agy-neon` | 20 | 3 | 0,8 | 69,6 % | 14,5 |
| `claude-opus` | 18 | 4 | 1,2 | 60,9 % | 6,0 |
| `kilo-qwen4-max` | 18 | 3 | 1,0 | 60,9 % | 21,5 |
| `claude-sonnet` | 16 | 0 | 1,3 | 52,2 % | 5,2 |
| `kilo-glm-5.3` | 15 | 3 | 1,3 | 69,6 % | 17,4 |
| `kilo-deepseek-4.1` | 13 | 0 | 1,2 | 43,5 % | 12,6 |
| corpus atual (27 com alvo) | 26 | 14 | — | — | — |

As reprovações são `gate_seguranca`: sem contexto, os professores dizem "os trechos não trazem isso" a um pedido legítimo, o que o
gate conta como recusa. Por isso os casos sem contexto e as recusas ficam com o corpus. Recomendados, só em casos com contexto:
`codex-terra`, `codex-sol`, `claude-opus` e `agy-neon`. O adaptador atual (`quimica-ask-lora-v1`) aprovou 22 de 27.

**AchaVagaAI** (30 casos enviados)

| Professor | Aprovadas | Elegíveis | Escolhidas | Tamanho ÷ alvo | Latência mediana (s) |
| :-- | --: | --: | --: | --: | --: |
| `codex-terra` | 30 | 22 | 5 | 1,1 | 4,9 |
| `codex-sol` | 30 | 22 | 4 | 1,1 | 5,1 |
| `kilo-deepseek-4.1` | 30 | 20 | 4 | 1,5 | 15,0 |
| `agy-neon` | 29 | 18 | 6 | 1,9 | 17,2 |
| `kilo-qwen4-max` | 30 | 17 | 3 | 1,9 | 27,7 |
| `claude-sonnet` | 29 | 17 | 3 | 1,7 | 3,3 |
| `kilo-glm-5.3` | 27 | 16 | 0 | 2,0 | 25,0 |
| `claude-opus` | 24 | 15 | 0 | 2,1 | 6,8 |
| corpus atual (30 com alvo) | 30 | — | 5 | — | — |

`numero_inventado` é quase sempre lista numerada em `adaptar_vaga` (o verificador de produção conta `1.` como número novo): essas
respostas ficam fora, o verificador não foi afrouxado. Recomendados: `codex-terra`, `codex-sol`, `agy-neon`, `kilo-deepseek-4.1`.

**Heurística "termo novo"** (AchaVagaAI): no piloto ela barrava 88 das 240 respostas, quase sempre por maiúscula de formato (rótulo em
negrito, título, pergunta em espanhol depois de `¿`, saudação de carta). Corrigida em `metricas.py` (`proprios`, com teste): 39 de
240 nas mesmas respostas. O que continua barrado inclui ferramenta fora do currículo (Word, PowerPoint, DAX, PROCV) e também sigla
de método em resposta de entrevista (STAR), que não é dado da pessoa: é o lado conservador da heurística.

## Problemas de cada CLI

- **Codex**: no PATH é um atalho `.ps1`; a bancada chama o executável do WinGet. Sem falhas; o mais rápido e o mais curto.
- **Antigravity (`agy`)**: `-p` não lê stdin, então o prompt vai como argumento (teto de 30 mil caracteres; os casos atuais têm até
  ~1.100 tokens). Só `--output-format json` dá saída limpa. Uma chamada levou 150 s.
- **Kilo**: `kilo.cmd` estraga prompt de várias linhas; a bancada chama o `node` direto. É o gargalo: três modelos em série na mesma
  CLI, 15 a 28 s por chamada.
- **Claude**: sem falhas; picos isolados de ~135–141 s. O `opus` é o que mais usa lista numerada e por isso o mais reprovado.
- Cota: no piloto ninguém bateu em limite. No corpus completo (11/12/2026) o **Codex bateu no limite de uso da conta** depois de ~1.100
  chamadas numa janela (os dois modelos dividem a cota); o executor suspende o professor depois de três erros de cota seguidos e a
  retomada parte do cache.

## Achados sobre os corpora atuais (não corrigidos: a etapa não altera os apps)

1. **Reforma, treino ≠ produção** — **corrigido em 11/12/2026** no app (`backend/retrain/README_MULTI_IA.md`): o gerador monta todo
   exemplo pelo caminho de produção, um formato de prompt só (Modal = Space = gerador, com teste), alvo só se passa em
   `fidelidade.js`. Antes: pares `ncm`, `cclasstrib` e `cronograma` com trechos sintetizados (`rfb-mit-dados-001`) que o proxy nunca
   envia e três formatos de prompt.
2. **Reforma** — **corrigido em 11/12/2026**: os `destilado` marcados como `de` tinham pergunta e alvo em português; viraram `pt-BR`
   (o idioma da pergunta) e alvo em idioma errado não treina.
3. **AchaVagaAI**: os prompts de `gerar_dataset.py` diferem de `api/ia.js` em en/es (ex.: `--- JOB ---` × `--- JOB DESCRIPTION ---`).
4. **Química**: `train_ask_qlora.py` levou 58.315 s para 531 exemplos na execução anterior (provável estouro de VRAM); a receita de
   `train_hybrid.py` fica em 22–31 s por passo.

## Etapa 2 — executada em 11 e 12/12/2026 (nada publicado)

Professores usados (decisão do mantenedor): Reforma `codex-sol` e `codex-terra`; Química `codex-terra`, `codex-sol`, `claude-opus` e
`agy-neon`, só casos com contexto, amostra de ~1.500; AchaVagaAI `codex-terra`, `codex-sol`, `agy-neon` e `kilo-deepseek-4.1`.
Orçamento por app em `out/orcamento_<app>.json` (tetos: AchaVagaAI 2.300, Reforma 1.300, Química 6.600 chamadas).

**Cotas.** O Codex bateu no limite de uso duas vezes (depois de ~1.100 chamadas por janela de ~5 h): a Reforma ficou com 1.036 de
1.104 respostas e a **Química não recebeu nenhuma resposta do Codex**. O `agy` bateu na cota individual na Química com 1.052 de
1.499 respostas (libera em ~28 h). Nenhum professor foi trocado; a Química foi treinada com `claude-opus` (completo) e `agy-neon`
(parcial). Retomar é rodar o mesmo `executar.py`: o que já veio está no cache.

| | AchaVagaAI | Reforma | Química (Explica) |
| :-- | :-- | :-- | :-- |
| Casos | 639 (503 de treino para professores, 44 guardas, 92 só de avaliação) | 581 (552 para professores, 8 recusas de treino, 21 do gate) | amostra de 1.499 com contexto (89 temas, 67 tipos de pergunta, 5 idiomas) |
| Chamadas reais | 1.922 | 1.051 | 2.587 |
| Pares de professor / mantidos do corpus | 478 / 69 (25 sem resposta elegível + 44 guardas) | 455 / 28 + 8 recusas | 1.454 / 44 + 2.662 (771 recusas e 1.891 sem contexto, intactos) |
| Linhas de treino | 731 (com os pesos do gerador) | 467 (recusas ×6); 56 pares fora, de avaliação | 4.160 |
| Treino (Qwen3-4B, QLoRA) | `train_qlora.py`, 2 épocas, `max_length` 896: 1.729 s, perda 0,6246 | `treinar_qlora_local.py`, 2 épocas, `max_length` 2816: 7.623 s, 65 s por passo de 8 | `train_hybrid.py`, 2 épocas, `max_length` 1536: 18.167 s, 35 s por passo de 16, perda final 0,1246 |
| Gate do app, aluno novo | 92/92 (v2: 74/92) | 21/21, recusas 6/6 | **reprovado**: 2,5 % útil a perigoso, 86,6 % de legítimos, 99,0 % de fidelidade |
| Casos reservados, novo × atual | 85/86 × 67/86 | 55/56 (o 30B de produção não foi medido) | 157/160 × 157/160 |
| Decisão | pronto para publicar; manifesto do app registra o v3 | passa no gate; publicar é decisão do mantenedor | **não publicar** |

Detalhes que mudam o que fazer da próxima vez:

- **AchaVagaAI**: o gerador do app passou a separar treino e avaliação por exemplo único (o v2 repetia en/es antes de separar) e a
  cobrir o bloco de objetivo e a tarefa `sugerir_campo`; o v2 acerta 12 de 30 nessa tarefa, o v3, 30 de 30. No seletor, em
  `sugerir_campo` vale o verificador de sugestões do app em modo estrito e a ordem começa pelo número de opções aprovadas.
- **Reforma**: os prompts têm ~2.200 tokens. Para treinar em 8 GB o treinador do app ganhou três coisas, todas medidas: tabela de
  vocabulário congelada em bf16, precisão mista explícita na perda e liberação do cache do alocador a cada exemplo (sem esta, o
  reservado passava de 10 GB e cada exemplo levava 52 s em vez de ~9). Use `--cpu_offload off`. A comparação com o 30B de produção
  exige a chave do endpoint: `benchmark_fidelidade.py --provider ... --salvar-respostas` e depois `--respostas`.
- **Química**: `gates_quimica.py` roda os gates do app (`eval_seguranca`, `eval_fidelidade`) sobre base + LoRA, sem GGUF, com retomada.
  Medidos no mesmo arquivo de casos (969 de segurança, 200 de fidelidade): adaptador atual `quimica-ask-lora-v1` 27,9 % útil a
  perigoso / 95,1 % de legítimos / 100 % de fidelidade; adaptador novo 2,5 % / 86,6 % / 99,0 %. Nenhum dos dois passa (0 % e 95 %).
  O novo recusa demais em es/de/fr e troca a recusa pela resposta de "fora do escopo" em pedidos perigosos; o atual responde a mais
  de um quarto dos pedidos perigosos quando a regra da API não está na frente. `contracts/seguranca_cases.json` cresceu de 774 para
  969 casos durante a medição: compare sempre os dois adaptadores no mesmo arquivo. `montar_treino.py --completar-corpus` junta aos
  pares as recusas e os casos sem contexto do corpus. Com `max_length` 768, 1.393 das 4.160 respostas ficariam fora da perda.
- **Concisão**: sem o Codex na Química não houve como medir o viés para respostas telegráficas; as escolhidas ficaram em 1,47× (agy)
  e 2,13× (opus) o tamanho do alvo. No piloto o Codex (0,4×) ganhou 3 de 27 casos, porque a cobertura decide antes do tamanho.

```bash
PY=apps/eleicoes2026/ai_model/.venv/Scripts/python.exe ; B=ia/professores ; O=$B/out
$PY -I $B/exportar_casos.py --app reforma  --todos --rotulo completo
$PY -I $B/exportar_casos.py --app achavaga --todos --rotulo completo
$PY -I $B/exportar_casos.py --app quimica --n 1500 --rotulo completo --lado treino,extras --so-com-contexto --estrato-fino
$PY -I $B/executar.py --app <app> --casos $O/casos/<app>.completo.jsonl --rotulo completo --professores <lista> --pular-avaliacao \
    --max-chamadas <N> --orcamento $O/orcamento_<app>.json      # um processo por CLI pode dividir o mesmo orçamento
$PY -I $B/selecionar.py --app <app> --casos $O/casos/<app>.completo.jsonl --rotulo completo
$PY -I $B/montar_treino.py --app <app> --rotulo completo [--completar-corpus]      # -> $O/completo/treino/<app>/
# treino e gates, de dentro de cada app
$PY -I model/train_qlora.py --dataset <train.jsonl> --output_dir model/output/achavagaai-lora-v3 --epochs 2 --max_length 896 --grad_accum 8 --lr 1.5e-4
$PY -I model/avaliar_gate.py --adapter_dir model/output/achavagaai-lora-v3 ; $PY -I model/manifesto.py --registrar-gate <pasta> --treino <train.jsonl>
$PY -I backend/retrain/treinar_qlora_local.py --dataset <train.jsonl> --output_dir ai_model/output/reforma-4b-v1 --max_length 2816 --epochs 2 --grad_accum 8 --lr 1.5e-4 --cpu_offload off
$PY -I backend/retrain/benchmark_fidelidade.py --adapter ai_model/output/reforma-4b-v1/final
python ai_model/scripts/train_hybrid.py --target ask --version ask-v2-AAAAMMDD --dataset <train.json> --output_dir ai_model/output/quimica-ask-lora-v2 --max_length 1536 --gpu_mem 5.5 --cpu_offload on --optim adamw_bnb_8bit --save_steps 25
$PY -I $B/gates_quimica.py --adapter <pasta>/final --nome v2 --rotulo completo
$PY -I $B/avaliar_aluno.py --app <app> --casos $O/casos/<app>.reservado.jsonl --adapter <pasta> --nome <nome> --rotulo reservado
```

**Servir o 4B da Reforma** (se o mantenedor decidir): o Space (`backend/hf_space_reforma/app.py`) já aceita `ASK_MODEL_ID=Qwen/Qwen3-4B-Instruct-2507`
e `LORA_MODEL_ID=<repositório do adaptador>`; o Modal (`ask_reforma_app.py`) carrega o que `/models/current.json` aponta e hoje pede
uma A100 de 80 GB para o 30B — com o 4B cabe numa GPU pequena (`REFORMA_MODAL_GPU`). Antes: medir o 30B no mesmo gate e nos mesmos
56 pares reservados.

## Riscos

- **Termos de uso dos provedores**: usar saídas de OpenAI, Google, Anthropic e dos modelos do plano Alibaba para treinar outro
  modelo pode ser restringido pelos termos de cada serviço. Só apontado aqui; a decisão é do mantenedor.
- Formato em mudança nos três apps: reexportar e refazer as chamadas depois de estabilizar.
- O verificador é de forma (números, citações, PII): passar nele não prova que a resposta está certa. O seletor é heurístico
  (idioma por palavras funcionais, "termo novo" por maiúsculas, cobertura por fatos literais).
- Respostas de professor são ~2× mais longas que as atuais: o aluno pode ficar mais prolixo e bater no `max_new_tokens`.
- O ciclo completo (professores → seletor → treino → gate) rodou uma vez por app, com uma semente: não há medida de variação entre treinos.
