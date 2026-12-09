# Pipeline Multi-IA (Professor + Crítico + DPO/ORPO) — SaibaTudo Reforma Tributária

Este pipeline permite usar **qualquer combinação de modelos que você já tenha** (Gemini, Claude, GPT, DeepSeek, OpenRouter, Groq ou Ollama local) para gerar dados destilados auditados contra a base oficial assinada da Receita Federal (MIT) e treinar um adaptador muito mais forte (`Qwen3-30B-A3B-Instruct-2507` MoE, `Qwen3-14B`, `Qwen3-8B` ou `gemma-3-12b-it`).

## 1. Gerar Dataset Multi-IA (Professor + Crítico + Pares DPO)

### Exemplo 0 — Qwen Cloud (DashScope / Model Studio — leitura automática de `secrets/qwen_cloud_key.txt`)
Salve apenas o token (uma linha) em `C:\Users\franc\AndroidStudioProjects\SaibaTudo\secrets\qwen_cloud_key.txt` (pasta já ignorada no `.gitignore`):
```powershell
python gerar_dataset.py --modo professor `
  --teacher-provider qwen_cloud --teacher-model qwen3-max `
  --critic-provider qwen_cloud --critic-model qwen-plus `
  --teacher-limit 250
```
*(Se sua conta DashScope for da região China/Beijing, troque `qwen_cloud` por `qwen_cloud_cn`.)*

### Exemplo A — Gemini como Professor + Claude como Crítico
```powershell
$env:TEACHER_API_KEY = "<sua-chave-gemini>"
$env:CRITIC_API_KEY  = "<sua-chave-anthropic>"
python gerar_dataset.py --modo professor `
  --teacher-provider gemini --teacher-model gemini-2.5-pro `
  --critic-provider anthropic --critic-model claude-sonnet-4-20250514 `
  --teacher-limit 250
```

### Exemplo B — OpenRouter (1 chave para qualquer combinação de modelos)
```powershell
$env:TEACHER_API_KEY = "<sua-chave-openrouter>"
python gerar_dataset.py --modo professor `
  --teacher-provider openrouter --teacher-model google/gemini-2.5-pro `
  --critic-provider openrouter --critic-model anthropic/claude-3.7-sonnet `
  --teacher-limit 250
```

### Exemplo C — 100% Local com Ollama (custo zero)
```powershell
python gerar_dataset.py --modo professor `
  --teacher-provider ollama --teacher-model qwen3:30b-a3b `
  --critic-provider ollama --critic-model gemma3:12b `
  --teacher-limit 200
```

Saídas geradas em `out/`:
- `train.jsonl` e `eval.jsonl` (SFT multi-idioma verificado)
- `dpo_pairs.jsonl` (pares `chosen`/`rejected` para eliminar alucinações via DPO/ORPO)

## 2. Treinar LoRA (SFT + DPO)
```bash
python treinar_lora.py \
  --base-model Qwen/Qwen3-30B-A3B-Instruct-2507 \
  --data-dir ./out \
  --output-dir ./lora_out \
  --rodar-dpo
```

## 3. Auditar antes do Deploy (Benchmark de Fidelidade em 5 idiomas)
```powershell
python benchmark_fidelidade.py --provider ollama --model qwen3:30b-a3b
```
Exige **100% de recusa fiscal** e **≥ 90% de fidelidade estrita** (zero número/ano/artigo inventado).
