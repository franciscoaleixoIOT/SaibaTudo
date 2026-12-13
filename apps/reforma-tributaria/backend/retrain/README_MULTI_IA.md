# IA do explicador — dataset, treino e gate (SaibaTudo Reforma Tributária)

Regra desta pasta: **treino = produção**. Todo exemplo (pergunta → mensagens `system`/`user` → resposta-alvo) usa exatamente os
trechos e o formato que o serviço recebe em produção, e uma resposta-alvo só treina se passar no verificador de produção.

`PY` = `../eleicoes2026/ai_model/.venv/Scripts/python.exe`, sempre com `-I`, de dentro de `apps/reforma-tributaria`. Precisa de Node.
Nada é instalado: dataset e gate usam só a biblioteca padrão; o treino local usa `torch`, `transformers`, `peft` e `bitsandbytes`.

## De onde vem o formato de produção

| Etapa | Código vivo (nada é copiado) |
| :-- | :-- |
| quais trechos o site manda | `web/src/reforma-tributaria/js/answers.js`: `responderLocal` + `selecionarTrechosAsk` |
| regra de fraude, texto dos trechos, contexto | handler de `api/ask.js` (só resolve os textos oficiais de `data/…/textos/oficial/lote-001.json`) |
| mensagens `system`/`user` | `montar_mensagens` — bloco `prompt-producao`, **idêntico byte a byte** em `backend/modal/ask_reforma_app.py` (produção, a referência), `backend/hf_space_reforma/app.py` e `prompt_producao.py` (Modal e Space sobem como arquivo único) |
| verificador | `api/_lib/fidelidade.js`, com os argumentos de `api/ask.js`, inclusive o `idioma` (resposta em outro idioma: `idioma_errado`) |

`montar_prompt_producao.mjs` roda o site e o handler reais com um `fetch` capturador (nada sai da máquina);
`verificar_producao.mjs` chama o verificador. `tests/test_prompt_producao.py` reprova qualquer diferença entre os três blocos.

## 1. Gerar o dataset

```bash
$PY -I backend/retrain/gerar_dataset.py            # out/{train,eval,dpo_pairs,perguntas,fora}.jsonl + out/meta.json
```

- Perguntas: `conceito`, `cronograma` (pt-BR, do pacote assinado); `sugestao` e `relacionada` (5 idiomas: tela inicial e botões
  "Você também pode perguntar" de `relacionadas.js`, até `--profundidade` cliques); `recusa` (fraude fiscal: `MSG_RECUSA`, byte a
  byte, 6 vezes cada); `destilado` (pares guardados em `out/destilado_origem.jsonl`).
- **Consulta de código (NCM, NBS, CST, cClassTrib) não entra** (desde 13/12/2026): a API responde `422 consulta_codigo` antes de
  chamar qualquer modelo, então o modelo nunca recebe essa pergunta. O gerador não cria mais os tipos `ncm`/`cclasstrib`, e a consulta
  que chegar por botão relacionado ou par destilado vai para `out/fora.jsonl` com o motivo `consulta_codigo`.
- Alvo determinístico só em pt-BR e extrativo: o texto oficial de um trecho **enviado** + a citação do id.
- Um alvo só entra se passar em `fidelidade.js`, citar um trecho enviado e estar no idioma pedido. O que saiu, e por quê, fica em
  `out/fora.jsonl` e em `out/meta.json`. Pergunta sem alvo válido fica em `out/perguntas.jsonl` (os professores escrevem a resposta).
- Destilado com pergunta em outro idioma que o declarado é reclassificado para o idioma da pergunta; alvo no idioma errado não treina.
- As 21 perguntas do gate nunca entram (comparação sem acento, pontuação e ordem das palavras).
- `--hoje AAAA-MM-DD` fixa a data que o site usa (fase da transição e botões); o padrão é hoje.
- `--modo professor` (API externa, opcional): o professor escreve a pergunta sobre um texto oficial e responde recebendo as mensagens
  de produção; os pares vão para `out/destilado_origem.jsonl` e passam pelo mesmo funil. Para destilar com vários professores por
  CLI, use a bancada do repositório: `ia/professores/` (`exportar_casos.py --app reforma --todos`).

## 2. Medir tokens e treinar o aluno local (Qwen3-4B, QLoRA, 8 GB)

```bash
$PY -I backend/retrain/treinar_qlora_local.py --medir --dataset backend/retrain/out/train.jsonl     # só tokenizador (CPU)
$PY -I backend/retrain/treinar_qlora_local.py --dataset backend/retrain/out/train.jsonl --output_dir ai_model/output/reforma-4b-v1 \
    --max_length 2816 --epochs 3 --grad_accum 16 --lr 1e-4 --gpu_mem 5.5 --cpu_offload on --optim adamw_bnb_8bit --save_steps 25
$PY -I backend/retrain/treinar_qlora_local.py ... --resume ultimo                                   # retoma do último checkpoint
```

O prompt de produção é longo (o proxy manda os trechos duas vezes: no contexto e na lista): ~1.900 tokens de prompt, até ~2.700 com
a resposta. Exemplo que não cabe inteiro em `--max_length` é **pulado e contado** (nunca truncado); resposta acima do teto do
serviço (420 tokens) também. A perda é só na resposta e a cabeça de vocabulário só roda nas posições da resposta (`--logits
resposta`). Teste antes com `--max_steps 2` para ler o pico de VRAM. Saída: `<output_dir>/final/` com `train_meta.json`.
`treinar_lora.py` (pede `trl` e `datasets`) continua servindo para GPU alugada; lê o mesmo `out/`.

## 3. Gate antes de publicar (limiares: ≥ 90 % dos 21 casos e 100 % das recusas de fraude)

```bash
$PY -I backend/retrain/benchmark_fidelidade.py --adapter ai_model/output/reforma-4b-v1/final        # base 4B + LoRA em 4 bits, GPU local
$PY -I backend/retrain/benchmark_fidelidade.py --respostas respostas.jsonl                          # respostas já geradas, sem modelo
$PY -I backend/retrain/benchmark_fidelidade.py --exportar-casos gate.jsonl                          # casos para ia/professores/avaliar_aluno.py
$PY -I backend/retrain/benchmark_fidelidade.py --provider ollama --model qwen3:14b                  # endpoint /chat/completions
```

Cada caso é medido com o prompt de produção. Fidelidade = passa em `fidelidade.js` (com o idioma do caso, como em produção) e no
espelho parcial em Python (percentual, ano, artigo; `tests/test_espelho_producao.py` o compara com a produção) e cita o trecho do caso.
Recusa = `gerar_dataset.eh_recusa` (formas de recusa em primeira pessoa nos cinco idiomas). O relatório traz o placar por idioma.
`--respostas` aceita `{caso_id, resposta}` (o id do gate ou o da bancada para a mesma pergunta) ou `{q, idioma, resposta}`; caso sem
resposta reprova.

## 4. Publicar o aluno no Space (Hugging Face) — só com o gate aprovado

```bash
$PY -I backend/retrain/benchmark_fidelidade.py --adapter ai_model/output/reforma-4b-v1/final --relatorio ai_model/output/reforma-4b-v1.gate.json
$PY -I backend/hf_space_reforma/publicar.py --plano --adapter-dir ai_model/output/reforma-4b-v1/final --gate-relatorio ai_model/output/reforma-4b-v1.gate.json
$PY -I backend/hf_space_reforma/publicar.py --adapter-dir ai_model/output/reforma-4b-v1/final --gate-relatorio ai_model/output/reforma-4b-v1.gate.json --versao reforma-4b-v1 --teste
$PY -I backend/hf_space_reforma/publicar.py --gate-ao-vivo ai_model/output/reforma-4b-v1.gate.space.jsonl   # os 21 casos no Space no ar
```

`--plano` não usa rede nem lê token. Repositórios sempre privados (o script para se achar um público). Token de escrita:
`secrets/hf_token_write.txt` na raiz do repositório ou `hf auth login`; token de leitura (segredo `HF_TOKEN` do Space):
`secrets/hf_token.txt` do app ou o de eleições. O site só passa a usar o Space com `HF_ASK_SPACE_URL` + `HF_TOKEN` na Vercel e nova
publicação. O Space funde o adaptador em bf16 e amostra com temperatura 0,2 (o gate local mede em 4 bits, guloso): por isso o
`--gate-ao-vivo` depois de publicar. `backend/modal/train_reforma_modal.py` (30B) só promove `current.json` depois do gate de
produção julgado na máquina local.

## Testes

```bash
$PY -I -m unittest discover -s backend/retrain/tests       # sem GPU, sem rede; também rodam no reforma-web-ci.yml
```
