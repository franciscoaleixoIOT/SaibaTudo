---
title: SaibaTudo Reforma Tributária — explicação por IA
emoji: 🧾
colorFrom: blue
colorTo: green
sdk: gradio
sdk_version: 5.49.1
app_file: app.py
pinned: false
license: apache-2.0
short_description: Explicador do SaibaTudo Reforma Tributária (Qwen3-4B + LoRA)
---

# Space do explicador do SaibaTudo Reforma Tributária

Gera a explicação em linguagem natural que o app pede ("Explicar com IA"), com o **Qwen3-4B-Instruct-2507** (Apache 2.0, © Alibaba Cloud)
e o adaptador LoRA privado do explicador (`reforma-4b-v1`), fundido na carga. Chamado só pelo servidor do projeto
(`apps/reforma-tributaria/api/ask.js`), que recusa pedidos de fraude fiscal e consultas de código antes de qualquer modelo, resolve os
trechos oficiais no pacote assinado e **verifica a resposta** (`api/_lib/fidelidade.js`: percentual, ano, artigo e citação só das fontes
enviadas; idioma pedido). O Space é **privado**: a Vercel chama com `HF_TOKEN` (leitura).

As mensagens do modelo são montadas pelo bloco `prompt-producao` de `app.py`, idêntico byte a byte ao do serviço no Modal
(`backend/modal/ask_reforma_app.py`) e ao do treino (`backend/retrain/prompt_producao.py`).

Variáveis do Space: `ASK_MODEL_ID` (base; padrão `Qwen/Qwen3-4B-Instruct-2507`), `LORA_MODEL_ID` (repositório privado do adaptador),
`LORA_MODEL_REVISION` (commit do adaptador; vazio = o mais recente), `ASK_MODEL_LABEL` (o `model` devolvido). Segredo: `HF_TOKEN` (leitura).

Publicar (só com o gate aprovado): `python -I backend/hf_space_reforma/publicar.py --adapter-dir ai_model/output/reforma-4b-v1/final
--gate-relatorio <relatório do gate> --versao reforma-4b-v1 --teste`. Conferir sem enviar nada: `--plano`.
