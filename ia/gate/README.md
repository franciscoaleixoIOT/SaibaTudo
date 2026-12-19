# Gates de Qualidade e Registro de Modelos (`ia/gate`)

Este diretório centraliza o registro auditável (`ledger.json`) de todos os modelos, adaptadores LoRA, Spaces ZeroGPU e reservas Modal publicados nos aplicativos ativos do ecossistema **SaibaTudo**.

## Regra de promoção

Nenhum adaptador ou modelo fundido vai para produção (HF Space ou Modal) sem:

1. **Verificador de produção** executado sobre o conjunto de avaliação (`eval.jsonl` / `holdout`):
   - **Química:** `fidelidade.js` + `seguranca.js` (0 falsos negativos críticos, ≥ 95% de aprovação).
   - **Reforma Tributária:** `fidelidade.js` (percentuais, anos, artigos, valores `R$` e citações `[id]`) + integridade fiscal (≥ 95%).
   - **LLMs:** `fidelidade.js` nos 6 idiomas (`pt-BR`, `en`, `es`, `de`, `fr`, `zh`, ≥ 95%).
   - **Acordes:** whitelist estrita em `explicar-handler.js` (zero letra/áudio trafegado).
2. **Revisão imutável** gravada em `ledger.json` (SHA do commit no Hugging Face ou tag de deploy no Modal).
3. **Fallback + kill switch** testados (`ASK_ENABLED` / `ACORDES_IA_ENABLED`).

## Como atualizar

Após aprovar um novo treino no gate local (`avaliar_gate.py` / `eval_ask_reforma.py` / `avaliar_gguf.py`), adicione uma entrada em [`ledger.json`](./ledger.json) com data ISO, `app`, `base_model`, `adapter_or_model`, `revision`, `metrics` e `status` (`active` | `candidate` | `archived`).
