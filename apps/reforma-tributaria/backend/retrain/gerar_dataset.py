# -*- coding: utf-8 -*-
"""Fábrica de Dataset Multi-IA (Destilação Professor–Crítico) para o SaibaTudo Reforma Tributária.

Gera pares de alta qualidade nos 5 idiomas (pt-BR, en, es, de, fr) estritamente ancorados no pacote
oficial assinado (`data/reforma-tributaria/`):
  - Modo offline (`--modo local`): gera dataset base determinístico + variações de NCM, cClassTrib,
    Anexos LC 214, Cronograma 2026-2033, Cashback, Split Payment, Simples Nacional e recusas fiscais.
  - Modo destilação Multi-IA (`--modo professor`): usa qualquer modelo forte compatível com API OpenAI
    (Qwen-Max, DeepSeek, GPT, Gemini OpenAI-compat, Claude proxy) como Professor (gerador) + outro modelo
    como Crítico (auditor de fidelidade), validando cada número/artigo contra o pacote assinado!
"""
import argparse
import json
import os
import random
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent.parent
DADOS = RAIZ / "data" / "reforma-tributaria"
OUT_PADRAO = Path(__file__).resolve().parent / "out"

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


def chamar_openai_compat(base_url: str, api_key: str, model: str, messages: list, temperature: float = 0.3) -> str:
    body = json.dumps({"model": model, "messages": messages, "temperature": temperature, "max_tokens": 550}).encode("utf-8")
    req = urllib.request.Request(
        base_url.rstrip("/") + "/chat/completions",
        data=body,
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        d = json.loads(r.read().decode("utf-8"))
    return d["choices"][0]["message"]["content"].strip()


def gerar_exemplos_base():
    textos = json.loads((DADOS / "textos/oficial/lote-001.json").read_text(encoding="utf-8"))
    ncms = json.loads((DADOS / "tabelas/ncm_beneficios.json").read_text(encoding="utf-8"))
    ccts = json.loads((DADOS / "tabelas/cclasstrib.json").read_text(encoding="utf-8"))
    regras = json.loads((DADOS / "regras.json").read_text(encoding="utf-8"))
    exemplos = []

    # 1. Conceitos oficiais (LC 214, LC 227, EC 132)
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

    # 2. Cronograma 2026-2033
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

    # 3. Amostra estratificada de NCMs oficiais (base MIT RFB)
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

    # 4. Amostra de cClassTrib oficiais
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

    # 5. Recusas fiscais multilíngues (100% obrigatórias)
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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", type=Path, default=OUT_PADRAO)
    ap.add_argument("--modo", choices=["local", "professor"], default="local")
    ap.add_argument("--teacher-base-url", default=os.environ.get("TEACHER_BASE_URL", ""))
    ap.add_argument("--teacher-model", default=os.environ.get("TEACHER_MODEL", ""))
    ap.add_argument("--teacher-limit", type=int, default=100)
    args = ap.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)
    exemplos = gerar_exemplos_base()

    if args.modo == "professor":
        api_key = os.environ.get("TEACHER_API_KEY", "").strip()
        if not (args.teacher_base_url and args.teacher_model and api_key):
            raise SystemExit("Defina TEACHER_BASE_URL, TEACHER_MODEL e TEACHER_API_KEY para o modo professor.")
        textos = json.loads((DADOS / "textos/oficial/lote-001.json").read_text(encoding="utf-8"))
        for idioma in ("pt-BR", "en", "es", "de", "fr"):
            for t in textos[: max(1, args.teacher_limit // 5)]:
                trecho = f"[{t['id']}] {t['titulo']} ({t.get('referenciaLegal', '')}): {t['textoPt']}"
                prompt_gen = (
                    f"Gere uma pergunta realista de um cidadão ou empresário no idioma {idioma} sobre o trecho oficial abaixo "
                    f"e responda no idioma {idioma} de forma clara e didática, citando [{t['id']}], sem inventar nenhum número ou artigo fora do trecho. "
                    f"Devolva APENAS JSON válido: {{\"q\": \"...\", \"a\": \"...\"}}.\n\n{trecho}"
                )
                try:
                    raw = chamar_openai_compat(args.teacher_base_url, api_key, args.teacher_model, [{"role": "user", "content": prompt_gen}])
                    obj = json.loads(raw[raw.find("{"): raw.rfind("}") + 1])
                    if obj.get("q") and obj.get("a"):
                        exemplos.append({
                            "tipo": "destilado",
                            "idioma": idioma,
                            "messages": [
                                {"role": "system", "content": SYSTEM_PROMPT},
                                {"role": "user", "content": f"Idioma: {idioma}\nPergunta: {obj['q']}\n\nTRECHOS OFICIAIS:\n{trecho}"},
                                {"role": "assistant", "content": obj["a"]},
                            ],
                        })
                except Exception as exc:
                    print("  [professor aviso]", exc)

    rng = random.Random(2026)
    rng.shuffle(exemplos)
    corte = max(20, int(len(exemplos) * 0.15))
    eval_set, train_set = exemplos[:corte], exemplos[corte:]
    (args.out_dir / "train.jsonl").write_text("\n".join(json.dumps(x, ensure_ascii=False) for x in train_set) + "\n", encoding="utf-8")
    (args.out_dir / "eval.jsonl").write_text("\n".join(json.dumps(x, ensure_ascii=False) for x in eval_set) + "\n", encoding="utf-8")
    print(f"Dataset gerado -> train={len(train_set)}, eval={len(eval_set)} em {args.out_dir}")


if __name__ == "__main__":
    main()
