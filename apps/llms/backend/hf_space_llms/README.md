---
title: SaibaTudo LLMs — explicação por IA
emoji: 🧭
colorFrom: blue
colorTo: indigo
sdk: gradio
sdk_version: 5.49.1
app_file: app.py
pinned: false
license: apache-2.0
short_description: Explicador do SaibaTudo LLMs (Qwen3-4B + LoRA)
---

# Space do explicador do SaibaTudo LLMs

Gera a explicação em linguagem natural que o app pede (opt-in), com o **Qwen3-4B-Instruct-2507** (Apache 2.0) e, quando configurado, o adaptador
LoRA do explicador treinado (base Qwen3, © Alibaba Cloud, Apache 2.0). Chamado só pelo
servidor do projeto (`apps/llms/api/ask.js`), que valida a entrada, aplica limites e **verifica a resposta** (números só do contexto e dos trechos,
rodapé do idioma, escrita, dado pessoal). O Space é **privado**: a Vercel chama com `HF_TOKEN` (leitura).

Variáveis do Space (lidas por `carga.py`): `ASK_MODEL_ID` (padrão `Qwen/Qwen3-4B-Instruct-2507`), `ASK_MODEL_REVISION` (opcional),
`ASK_ADAPTER_ID` + `ASK_ADAPTER_REVISION` (adaptador LoRA privado na revisão fixa; precisa do segredo `HF_TOKEN`), `LORA_MODEL_ID` (nome legado do
adaptador, sem revisão) e `ASK_MODEL_LABEL` (o rótulo que o app mostra: "Texto gerado por IA (…)").

Publicar só o código: `python backend/hf_space_llms/publicar.py --space franciscoaleixo/saibatudo-llms --teste` (token de escrita em
`secrets/hf_token_write.txt` da raiz do repositório ou `hf auth login`). Publicar um adaptador: `--adapter-dir <pasta>` (grava `LORA_MODEL_ID`,
sem revisão fixa). O ciclo unificado (`ia/treino/publicar_explica.py`, revisão imutável + model card) ainda NÃO atende este app: pendente.
Testes locais: `python -m unittest discover -s backend/hf_space_llms -p "test_*.py"`.
