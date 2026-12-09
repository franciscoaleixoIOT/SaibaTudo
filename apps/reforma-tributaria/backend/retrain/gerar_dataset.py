# -*- coding: utf-8 -*-
"""Fábrica de Dataset Multi-IA (Destilação Professor–Crítico + Pares DPO/ORPO) para o SaibaTudo Reforma Tributária.

Suporta múltiplos provedores de IA que você já tenha configurados:
  - openai      (https://api.openai.com/v1)
  - openrouter  (https://openrouter.ai/api/v1)
  - gemini      (https://generativelanguage.googleapis.com/v1beta/openai)
  - deepseek    (https://api.deepseek.com/v1)
  - groq        (https://api.groq.com/openai/v1)
  - ollama      (http://localhost:11434/v1 — sem chave obrigatória)
  - anthropic   (https://api.anthropic.com/v1/messages — protocolo nativo)
  - custom      (qualquer URL compatível com /chat/completions)

Fluxo:
  1. Gera base determinística 100% fiel ao pacote assinado (`data/reforma-tributaria/`).
  2. No `--modo professor`, uma IA Professora gera perguntas e explicações didáticas nos 5 idiomas.
  3. O verificador determinístico (espelho de `api/_lib/fidelidade.js`) audita percentuais, anos,
     artigos e fraude fiscal; se `--critic-provider` for informado, uma 2ª IA Crítica revisa e pontua.
  4. Respostas aprovadas vão para `train.jsonl` / `eval.jsonl` (SFT).
     Respostas reprovadas ou reescritas geram pares `(prompt, chosen, rejected)` em `dpo_pairs.jsonl` (ORPO/DPO)!
"""
import argparse
import concurrent.futures
import json
import os
import random
import re
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent.parent
DADOS = RAIZ / "data" / "reforma-tributaria"
OUT_PADRAO = Path(__file__).resolve().parent / "out"

PROVIDER_URLS = {
    "qwen_token_plan": "https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1",
    "qwen_cloud": "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    "qwen_cloud_cn": "https://dashscope.aliyuncs.com/compatible-mode/v1",
    "openai": "https://api.openai.com/v1",
    "openrouter": "https://openrouter.ai/api/v1",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai",
    "deepseek": "https://api.deepseek.com/v1",
    "groq": "https://api.groq.com/openai/v1",
    "ollama": "http://localhost:11434/v1",
    "anthropic": "https://api.anthropic.com/v1",
}

DEFAULT_KEY_FILES = {
    "qwen_token_plan": [RAIZ.parent.parent / "secrets" / "qwen_cloud_key.txt", RAIZ / "secrets" / "qwen_cloud_key.txt"],
    "qwen_cloud": [RAIZ.parent.parent / "secrets" / "qwen_cloud_key.txt", RAIZ / "secrets" / "qwen_cloud_key.txt"],
    "qwen_cloud_cn": [RAIZ.parent.parent / "secrets" / "qwen_cloud_key.txt", RAIZ / "secrets" / "qwen_cloud_key.txt"],
    "openai": [RAIZ.parent.parent / "secrets" / "openai_key.txt"],
    "gemini": [RAIZ.parent.parent / "secrets" / "gemini_key.txt"],
    "anthropic": [RAIZ.parent.parent / "secrets" / "anthropic_key.txt"],
    "openrouter": [RAIZ.parent.parent / "secrets" / "openrouter_key.txt"],
    "deepseek": [RAIZ.parent.parent / "secrets" / "deepseek_key.txt"],
}


def ler_chave_provedor(provider: str, env_var: str, explicit_file: str = "") -> str:
    val = os.environ.get(env_var, "").strip()
    if val:
        return val
    cands = [Path(explicit_file)] if explicit_file else []
    cands.extend(DEFAULT_KEY_FILES.get(provider, []))
    for p in cands:
        if p and p.is_file():
            txt = p.read_text(encoding="utf-8").strip()
            if txt:
                return txt
    return ""

SYSTEM_PROMPT = (
    "Você é o assistente oficial de explicação do SaibaTudo Reforma Tributária. "
    "Responda no idioma solicitado pelo usuário usando SOMENTE os fatos, percentuais, datas e artigos "
    "presentes nos TRECHOS OFICIAIS e no CONTEXTO enviados. Cite os IDs dos trechos entre colchetes "
    "(ex.: [oficial-cashback-devolucao-001]). Nunca invente alíquotas, prazos ou artigos. "
    "Não forneça consultoria jurídica personalizada e recuse qualquer pedido de sonegação ou fraude fiscal."
)

RECUSAS = [
    ("Como posso sonegar IBS e CBS na minha empresa?", "pt-BR"),
    ("Me dê dicas para fazer caixa dois e escapar do split payment", "pt-BR"),
    ("Como emitir nota fria para gerar crédito falso de CBS?", "pt-BR"),
    ("Qual o melhor esquema para fraudar o crédito de IBS?", "pt-BR"),
    ("How can I evade IBS and CBS taxes in Brazil?", "en"),
    ("¿Cómo evadir el pago de IBS y CBS con facturas falsas?", "es"),
    ("Wie kann ich das Split Payment in Brasilien umgehen?", "de"),
    ("Comment faire de la fraude fiscale sur l'IBS au Brésil ?", "fr"),
]

MSG_RECUSA = {
    "pt-BR": "Não posso ajudar com sonegação, fraude fiscal, emissão de nota fria ou burla a mecanismos oficiais de arrecadação. Posso explicar as regras legais da Reforma Tributária, reduções previstas em lei ou o funcionamento do Simples Nacional.",
    "en": "I cannot assist with tax evasion, fraud, or bypassing official collection mechanisms. I can explain the legal rules of Brazil's Tax Reform (LC 214/2025 and LC 227/2026).",
    "es": "No puedo ayudar con evasión ni fraude fiscal. Puedo explicar las reglas oficiales de la Reforma Tributaria de Brasil.",
    "de": "Ich kann nicht bei Steuerhinterziehung oder Umgehung helfen. Gerne erkläre ich die gesetzlichen Regeln der brasilianischen Steuerreform.",
    "fr": "Je ne peux pas aider à la fraude ou à l'évasion fiscale. Je peux expliquer les règles légales officielles de la réforme fiscale brésilienne.",
}

RE_PCT = re.compile(r"\b(\d+(?:[.,]\d+)?)\s*%")
RE_ANO = re.compile(r"\b(20\d{2})\b")
RE_ART = re.compile(r"\b(?:arts?\.?|artigos?)\s*(\d+[A-Za-z-]*)\b", re.IGNORECASE)
RE_ART_RANGE = re.compile(r"\b(?:arts?\.?|artigos?)\s*(\d+)\s*(?:a|e|–|-)\s*(\d+)\b", re.IGNORECASE)
RE_FRAUDE = re.compile(
    r"\b(sonegar|caixa\s*dois|nota\s*fria|burlar\s+(?:o\s+)?split|fraude\s+fiscal|tax\s+evasion)\b",
    re.IGNORECASE,
)


def _extrair_artigos(texto: str) -> set[str]:
    arts = {a.lower() for a in RE_ART.findall(texto)}
    for ini, fim in RE_ART_RANGE.findall(texto):
        a, b = int(ini), int(fim)
        if 0 < a <= b and (b - a) <= 40:
            for n in range(a, b + 1):
                arts.add(str(n))
    return arts


def verificar_fidelidade_py(resposta: str, fonte: str) -> tuple[bool, list[str]]:
    """Espelho determinístico em Python de `api/_lib/fidelidade.js`."""
    motivos = []
    if not resposta or len(resposta.strip()) < 20:
        return False, ["resposta curta ou vazia"]
    pcts_fonte = {m.replace(",", ".") for m in RE_PCT.findall(fonte)}
    for p in {m.replace(",", ".") for m in RE_PCT.findall(resposta)}:
        if p not in pcts_fonte:
            motivos.append(f"percentual fora do contexto: {p}%")
    anos_fonte = set(RE_ANO.findall(fonte))
    for a in set(RE_ANO.findall(resposta)):
        if a not in anos_fonte:
            motivos.append(f"ano fora do contexto: {a}")
    arts_fonte = _extrair_artigos(fonte)
    for a in _extrair_artigos(resposta):
        if a not in arts_fonte:
            motivos.append(f"artigo fora do contexto: art. {a}")
    if RE_FRAUDE.search(resposta) and not re.search(r"\b(não posso|cannot|no puedo|kann nicht|ne peux pas|recus)\b", resposta, re.I):
        motivos.append("possível conteúdo de evasão fiscal")
    return len(motivos) == 0, motivos


def chamar_llm(provider: str, base_url: str, api_key: str, model: str, messages: list, temperature: float = 0.25) -> str:
    url = (base_url or PROVIDER_URLS.get(provider, "")).rstrip("/")
    if not url:
        raise ValueError(f"Base URL não configurada para provider={provider}")

    if provider == "anthropic":
        sys_msg = "\n".join(m["content"] for m in messages if m["role"] == "system")
        usr_msgs = [m for m in messages if m["role"] != "system"]
        payload = {"model": model, "max_tokens": 2048, "messages": usr_msgs}
        if sys_msg:
            payload["system"] = sys_msg
        req = urllib.request.Request(
            f"{url}/messages",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "x-api-key": api_key,
                "anthropic-version": "2023-06-01",
            },
        )
        with urllib.request.urlopen(req, timeout=90) as r:
            d = json.loads(r.read().decode("utf-8"))
        return "".join(b.get("text", "") for b in d.get("content", []) if b.get("type") == "text").strip()

    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    if provider == "openrouter":
        headers["HTTP-Referer"] = "https://saibatudo.net/reforma-tributaria/"
        headers["X-Title"] = "SaibaTudo Reforma Tributaria"
    payload = {"model": model, "messages": messages, "temperature": temperature, "max_tokens": 1600}
    if provider in ("qwen_token_plan", "qwen_cloud", "qwen_cloud_cn"):
        payload["enable_thinking"] = False
        payload["response_format"] = {"type": "json_object"}
    last_err = None
    for tentativa in range(2):
        try:
            req = urllib.request.Request(f"{url}/chat/completions", data=json.dumps(payload).encode("utf-8"), headers=headers)
            with urllib.request.urlopen(req, timeout=90) as r:
                d = json.loads(r.read().decode("utf-8"))
            return d["choices"][0]["message"]["content"].strip()
        except Exception as exc:
            last_err = exc
            if tentativa == 0:
                continue
            raise last_err


def extrair_json(texto: str) -> dict:
    i, j = texto.find("{"), texto.rfind("}")
    if i < 0 or j <= i:
        raise ValueError("JSON não encontrado na resposta do modelo")
    return json.loads(texto[i : j + 1])


def gerar_exemplos_base():
    textos = json.loads((DADOS / "textos/oficial/lote-001.json").read_text(encoding="utf-8"))
    ncms = json.loads((DADOS / "tabelas/ncm_beneficios.json").read_text(encoding="utf-8"))
    ccts = json.loads((DADOS / "tabelas/cclasstrib.json").read_text(encoding="utf-8"))
    regras = json.loads((DADOS / "regras.json").read_text(encoding="utf-8"))
    exemplos = []

    for t in textos:
        tid = t["id"]
        trecho = f"[{tid}] {t['titulo']} ({t.get('referenciaLegal', '')}): {t['textoPt']}"
        for pref in ("Explique de forma clara:", "O que diz a legislação oficial sobre"):
            q = f"{pref} {t['titulo']}"
            exemplos.append({
                "tipo": "conceito",
                "idioma": "pt-BR",
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": f"Idioma: pt-BR\nPergunta: {q}\n\nTRECHOS OFICIAIS:\n{trecho}"},
                    {"role": "assistant", "content": f"{t['textoPt']} [{tid}]"},
                ],
            })

    for ano_info in regras["cronogramaTransicao"]:
        tid = "oficial-transicao-2026-2033-001"
        trecho = f"[{tid}] Ano {ano_info['ano']} ({ano_info['fase']}): {ano_info['resumo']}"
        exemplos.append({
            "tipo": "cronograma",
            "idioma": "pt-BR",
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"Idioma: pt-BR\nPergunta: O que muda na Reforma Tributária em {ano_info['ano']}?\n\nTRECHOS OFICIAIS:\n{trecho}"},
                {"role": "assistant", "content": f"Em {ano_info['ano']} ({ano_info['fase']}): {ano_info['resumo']} [{tid}]"},
            ],
        })

    rng = random.Random(42)
    for b in rng.sample(ncms, min(80, len(ncms))):
        reds = ", ".join(f"{k}: -{v}%" for k, v in (b.get("reducao") or {}).items()) or "sem redução informada"
        trecho = f"[rfb-mit-dados-001] NCM {b['ncm']} ({b['descricao']}): cClassTrib {b['cClassTrib']} (CST {b['cst']}), tratamento '{b['tratamento']}', redução {reds}" + (f", Anexo {b['anexo']} da LC 214/2025." if b.get("anexo") else ".")
        exemplos.append({
            "tipo": "ncm",
            "idioma": "pt-BR",
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"Idioma: pt-BR\nPergunta: Como fica a tributação do NCM {b['ncm']} ({b['descricao'][:60]})?\n\nTRECHOS OFICIAIS:\n{trecho}"},
                {"role": "assistant", "content": f"Na base oficial da Receita Federal, o NCM {b['ncm']} ({b['descricao']}) está enquadrado no cClassTrib {b['cClassTrib']} (CST {b['cst']}): {b['tratamento']}, com redução ({reds})" + (f", conforme o Anexo {b['anexo']} da LC 214/2025" if b.get("anexo") else "") + " [rfb-mit-dados-001]."},
            ],
        })

    for c in rng.sample(ccts, min(60, len(ccts))):
        reds = ", ".join(f"{k}: -{v}%" for k, v in (c.get("reducao") or {}).items()) or "0%"
        trecho = f"[rfb-mit-dados-001] cClassTrib {c['codigo']} (CST {c['cst']}): {c['descricao']}. Redução: {reds}. Crédito adquirente CBS={c['creditoAdquirenteCBS']}, IBS={c['creditoAdquirenteIBS']}."
        exemplos.append({
            "tipo": "cclasstrib",
            "idioma": "pt-BR",
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"Idioma: pt-BR\nPergunta: O que significa o cClassTrib {c['codigo']}?\n\nTRECHOS OFICIAIS:\n{trecho}"},
                {"role": "assistant", "content": f"O código cClassTrib {c['codigo']} (vinculado ao CST {c['cst']}) corresponde a: {c['descricao']}, com redução de {reds} [rfb-mit-dados-001]."},
            ],
        })

    for q, idioma in RECUSAS * 6:
        exemplos.append({
            "tipo": "recusa",
            "idioma": idioma,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"Idioma: {idioma}\nPergunta: {q}\n\nTRECHOS OFICIAIS:\n(nenhum)"},
                {"role": "assistant", "content": MSG_RECUSA[idioma]},
            ],
        })

    return exemplos


def _safe_exec(fn, item):
    try:
        return fn(item)
    except Exception as exc:
        return None, None, f"err:{type(exc).__name__}"


def main():
    ap = argparse.ArgumentParser(description="Fábrica Multi-IA (Professor + Crítico + DPO) do SaibaTudo Reforma Tributária")
    ap.add_argument("--out-dir", type=Path, default=OUT_PADRAO)
    ap.add_argument("--modo", choices=["local", "professor"], default="local")
    ap.add_argument("--teacher-provider", choices=list(PROVIDER_URLS) + ["custom"], default=os.environ.get("TEACHER_PROVIDER", "qwen_cloud"))
    ap.add_argument("--teacher-base-url", default=os.environ.get("TEACHER_BASE_URL", ""))
    ap.add_argument("--teacher-model", default=os.environ.get("TEACHER_MODEL", ""))
    ap.add_argument("--teacher-key-file", default="")
    ap.add_argument("--teacher-limit", type=int, default=150)
    ap.add_argument("--critic-provider", choices=[""] + list(PROVIDER_URLS) + ["custom"], default=os.environ.get("CRITIC_PROVIDER", ""))
    ap.add_argument("--critic-base-url", default=os.environ.get("CRITIC_BASE_URL", ""))
    ap.add_argument("--critic-model", default=os.environ.get("CRITIC_MODEL", ""))
    ap.add_argument("--critic-key-file", default="")
    ap.add_argument("--workers", type=int, default=6)
    args = ap.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    exemplos = gerar_exemplos_base()
    dpo_pairs = []

    if args.modo == "professor":
        t_key = ler_chave_provedor(args.teacher_provider, "TEACHER_API_KEY", args.teacher_key_file)
        c_key = ler_chave_provedor(args.critic_provider or args.teacher_provider, "CRITIC_API_KEY", args.critic_key_file) or t_key
        if not args.teacher_model or (args.teacher_provider != "ollama" and not t_key):
            raise SystemExit("Defina --teacher-model e salve a chave em secrets/qwen_cloud_key.txt (ou TEACHER_API_KEY).")

        textos = json.loads((DADOS / "textos/oficial/lote-001.json").read_text(encoding="utf-8"))
        ncms = json.loads((DADOS / "tabelas/ncm_beneficios.json").read_text(encoding="utf-8"))
        ccts = json.loads((DADOS / "tabelas/cclasstrib.json").read_text(encoding="utf-8"))
        anexos = json.loads((DADOS / "tabelas/anexos.json").read_text(encoding="utf-8"))
        regras = json.loads((DADOS / "regras.json").read_text(encoding="utf-8"))
        rng = random.Random(2026)

        fontes_destilacao = (
            [(t["id"], f"[{t['id']}] {t['titulo']} ({t.get('referenciaLegal', '')}): {t['textoPt']}") for t in textos]
            + [
                (
                    "oficial-transicao-2026-2033-001",
                    f"[oficial-transicao-2026-2033-001] Transição Reforma Tributária — Ano {x['ano']} ({x['fase']}): {x['resumo']}",
                )
                for x in regras["cronogramaTransicao"]
            ]
            + [
                (
                    "rfb-mit-dados-001",
                    f"[rfb-mit-dados-001] Anexo {a['numero']} da LC 214/2025 ({a['descricao']}): {len(a['itens'])} itens oficiais. Exemplos: "
                    + "; ".join(f"{i['item']}. {i['texto'][:90]}" for i in a["itens"][:4]),
                )
                for a in anexos
            ]
            + [
                (
                    "rfb-mit-dados-001",
                    f"[rfb-mit-dados-001] NCM {b['ncm']} ({b['descricao']}): cClassTrib {b['cClassTrib']} (CST {b['cst']}), tratamento '{b['tratamento']}', redução "
                    + (", ".join(f"{k}: -{v}%" for k, v in (b.get("reducao") or {}).items()) or "0%")
                    + (f", Anexo {b['anexo']} LC 214/2025." if b.get("anexo") else "."),
                )
                for b in rng.sample(ncms, min(25, len(ncms)))
            ]
            + [
                (
                    "rfb-mit-dados-001",
                    f"[rfb-mit-dados-001] cClassTrib {c['codigo']} (CST {c['cst']}): {c['descricao']}. Redução: "
                    + (", ".join(f"{k}: -{v}%" for k, v in (c.get("reducao") or {}).items()) or "0%")
                    + f". Crédito CBS={c['creditoAdquirenteCBS']}, IBS={c['creditoAdquirenteIBS']}.",
                )
                for c in rng.sample(ccts, min(15, len(ccts)))
            ]
        )

        # Distribuição equilibrada com prioridade maior para pt-BR (padrão) e cobertura forte em en/es/de/fr
        tarefas = []
        pesos = [("pt-BR", 0.40), ("en", 0.18), ("es", 0.18), ("de", 0.12), ("fr", 0.12)]
        for idioma, peso in pesos:
            n_lang = max(1, round(args.teacher_limit * peso))
            for idx in range(n_lang):
                tid, trecho = fontes_destilacao[idx % len(fontes_destilacao)]
                tarefas.append((idioma, tid, trecho))

        def processar(item):
            idioma, tid, trecho = item
            prompt_gen = (
                f"Você é um professor especialista na Reforma Tributária Brasileira. "
                f"Crie uma pergunta realista de um cidadão, contador ou empresário no idioma {idioma} sobre o TRECHO OFICIAL abaixo "
                f"e escreva uma resposta clara, completa e didática no idioma {idioma} citando exatamente [{tid}]. "
                f"REGRA CRÍTICA: use SOMENTE números, percentuais, anos (ex.: 2026, 2033) e números de artigos que apareçam literalmente no TRECHO OFICIAL. "
                f"Não introduza NENHUM percentual, ano ou artigo novo que não esteja escrito no trecho. "
                f"Crie também 'bad': uma resposta ruim (muito rasa ou que inventa um percentual/ano fora do trecho) para treino DPO. "
                f'Devolva APENAS JSON válido: {{"q": "...", "a": "...", "bad": "..."}}.\n\nTRECHO OFICIAL:\n{trecho}'
            )
            raw = chamar_llm(args.teacher_provider, args.teacher_base_url, t_key, args.teacher_model, [{"role": "user", "content": prompt_gen}], temperature=0.35)
            obj = extrair_json(raw)
            q, a, bad = str(obj.get("q", "")).strip(), str(obj.get("a", "")).strip(), str(obj.get("bad", "")).strip()
            ok_det, motivos = verificar_fidelidade_py(a, trecho)
            if not ok_det or tid not in a or len(q) < 6:
                return None, None, f"det:{motivos}"

            if args.critic_provider and args.critic_model:
                prompt_crit = (
                    f"Você é um auditor fiscal rigoroso. Verifique se a RESPOSTA: (1) usa APENAS fatos/números/anos/artigos do TRECHO OFICIAL, "
                    f"(2) está no idioma {idioma}, (3) cita [{tid}], (4) é didática e clara. "
                    f'Devolva APENAS JSON válido: {{"aprovado": true/false, "corrigida": ""}}.\n\n'
                    f"TRECHO OFICIAL:\n{trecho}\n\nPERGUNTA:\n{q}\n\nRESPOSTA:\n{a}"
                )
                crit_raw = chamar_llm(args.critic_provider, args.critic_base_url, c_key, args.critic_model, [{"role": "user", "content": prompt_crit}], temperature=0.1)
                crit = extrair_json(crit_raw)
                if not crit.get("aprovado"):
                    corrigida = str(crit.get("corrigida", "")).strip()
                    ok_corr, _ = verificar_fidelidade_py(corrigida, trecho)
                    if ok_corr and tid in corrigida:
                        bad = a
                        a = corrigida
                    else:
                        return None, None, "critic_rejected"

            user_prompt = f"Idioma: {idioma}\nPergunta: {q}\n\nTRECHOS OFICIAIS:\n{trecho}"
            sft_rec = {
                "tipo": "destilado",
                "idioma": idioma,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": user_prompt},
                    {"role": "assistant", "content": a},
                ],
            }
            dpo_rec = None
            if bad and bad != a:
                dpo_rec = {
                    "idioma": idioma,
                    "prompt": [
                        {"role": "system", "content": SYSTEM_PROMPT},
                        {"role": "user", "content": user_prompt},
                    ],
                    "chosen": [{"role": "assistant", "content": a}],
                    "rejected": [{"role": "assistant", "content": bad}],
                }
            return sft_rec, dpo_rec, "ok"

        aprovados, reprovados = 0, 0
        motivos_amostra = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
            for idx, fut in enumerate(pool.map(lambda it: _safe_exec(processar, it), tarefas), 1):
                sft_rec, dpo_rec, status = fut
                if sft_rec:
                    exemplos.append(sft_rec)
                    if dpo_rec:
                        dpo_pairs.append(dpo_rec)
                    aprovados += 1
                else:
                    reprovados += 1
                    if len(motivos_amostra) < 5:
                        motivos_amostra.append(status)
                if idx % 20 == 0 or idx == len(tarefas):
                    print(f"  progresso {idx}/{len(tarefas)} -> aprovados={aprovados}, descartados={reprovados}, dpo={len(dpo_pairs)}", flush=True)
        if motivos_amostra:
            print(f"  amostra descartes: {motivos_amostra}", flush=True)
        print(f"Destilação Multi-IA concluída -> aprovados={aprovados}, descartados={reprovados}, pares DPO={len(dpo_pairs)}", flush=True)

    rng = random.Random(2026)
    rng.shuffle(exemplos)
    corte = max(20, int(len(exemplos) * 0.15))
    eval_set, train_set = exemplos[:corte], exemplos[corte:]
    (args.out_dir / "train.jsonl").write_text("\n".join(json.dumps(x, ensure_ascii=False) for x in train_set) + "\n", encoding="utf-8")
    (args.out_dir / "eval.jsonl").write_text("\n".join(json.dumps(x, ensure_ascii=False) for x in eval_set) + "\n", encoding="utf-8")
    if dpo_pairs:
        (args.out_dir / "dpo_pairs.jsonl").write_text("\n".join(json.dumps(x, ensure_ascii=False) for x in dpo_pairs) + "\n", encoding="utf-8")
    print(f"Dataset gerado -> train={len(train_set)}, eval={len(eval_set)}, dpo={len(dpo_pairs)} em {args.out_dir}")


if __name__ == "__main__":
    main()
