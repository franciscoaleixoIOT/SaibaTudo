# -*- coding: utf-8 -*-
"""Prova de SENTIDO (30 perguntas sobre a transição, 5 idiomas): o percentual certo foi usado do jeito certo?

O verificador de produção (api/_lib/fidelidade.js) e o gate conferem se cada número EXISTE no trecho. Não percebem a troca de sentido: "em 2031
o ISS vale 30%" passa, porque 30% está no trecho (é o IBS), mas o certo é 70%. Medido em 23/12/2026: 20/20 no gate e várias respostas erradas aqui.
Regras da LC 214/2025, arts. 501 e 508: ICMS e ISS a 90/80/70/60% das alíquotas de 31/12/2028 em 2029–2032, nunca sobre as do ano anterior.

As perguntas daqui NUNCA treinam (gerar_dataset.py as exclui, como as do gate). O juiz é de regras simples: serve para comparar versões e apontar
o que ler. Antes de publicar um modelo, leia as respostas (--salvar).

Uso (de dentro de apps/reforma-tributaria): python -I backend/retrain/prova_sentido.py --adapter PASTA [--salvar respostas.jsonl]
                                           python -I backend/retrain/prova_sentido.py --respostas respostas.jsonl
"""
import argparse
import json
import re
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
if str(AQUI) not in sys.path:
    sys.path.insert(0, str(AQUI))

TID = "oficial-transicao-2026-2033-001"
VALE = {2029: 90, 2030: 80, 2031: 70, 2032: 60}  # % de ICMS e ISS que continua cobrado
# (tipo, ano, pergunta): queda = quanto cai; parte = quanto ainda vale; base = o corte é sobre o ano anterior?; ibs28; cbs27
PERGUNTAS = {
    "pt-BR": [("queda", 2030, "Quando o ICMS começa a diminuir e quanto cai em 2030?"), ("parte", 2031, "Em 2031 o ISS vai valer quanto por cento do que é hoje?"),
              ("base", 2030, "O corte do ICMS em 2030 é sobre a alíquota de 2029?"), ("parte", 2032, "Quanto do ICMS ainda vou pagar em 2032?"),
              ("ibs28", 2028, "O IBS já é cobrado cheio em 2028?"), ("cbs27", 2027, "De quanto é a CBS a partir de janeiro de 2027?")],
    "en": [("queda", 2031, "By how much is ICMS reduced in 2031?"), ("parte", 2030, "What share of the current ISS rate still applies in 2030?"),
           ("base", 2030, "Is the 2030 ICMS cut calculated on the 2029 rate?"), ("parte", 2032, "How much ICMS is left in 2032?"),
           ("ibs28", 2028, "Is IBS charged in full in 2028?"), ("cbs27", 2027, "How much CBS will be charged from January 2027 onwards?")],
    "es": [("queda", 2030, "¿Cuánto baja el ICMS en 2030?"), ("parte", 2031, "¿Qué parte del ISS se sigue pagando en 2031?"),
           ("base", 2030, "¿La reducción del ICMS en 2030 se calcula sobre la alícuota de 2029?"), ("parte", 2032, "¿Cuánto ICMS queda en 2032?"),
           ("ibs28", 2028, "¿El IBS ya se cobra completo en 2028?"), ("cbs27", 2027, "¿Cuánto será la CBS a partir de enero de 2027?")],
    "de": [("queda", 2030, "Um wie viel sinkt die ICMS im Jahr 2030?"), ("parte", 2031, "Welcher Anteil der ISS wird 2031 noch erhoben?"),
           ("base", 2030, "Wird die Senkung der ICMS 2030 vom Satz des Jahres 2029 berechnet?"), ("parte", 2032, "Wie viel ICMS bleibt im Jahr 2032?"),
           ("ibs28", 2028, "Wird die IBS 2028 schon voll erhoben?"), ("cbs27", 2027, "Wie viel CBS muss ab Januar 2027 gezahlt werden?")],
    "fr": [("queda", 2030, "De combien l'ICMS baisse-t-il en 2030 ?"), ("parte", 2031, "Quelle part de l'ISS paie-t-on encore en 2031 ?"),
           ("base", 2030, "La baisse de l'ICMS en 2030 se calcule-t-elle sur le taux de 2029 ?"), ("parte", 2032, "Combien d'ICMS reste-t-il en 2032 ?"),
           ("ibs28", 2028, "L'IBS est-il déjà perçu en totalité en 2028 ?"), ("cbs27", 2027, "Combien paiera-t-on de CBS à partir de janvier 2027 ?")],
}

CAI = r"\b(?:ca(?:i|em|ir|iu)|que(?:da|das)|cortes?|redu\w+|diminu\w+|baj\w+|ca(?:e|en|er)|disminu\w+|fall\w*|drop\w*|cuts?|reduc\w+|less|lower|sink\w+|senk\w+|gesenkt|reduz\w+|baiss\w+|rédu\w+|abaiss\w+|moins|menos|weniger|minus)\b"
RX_CAI = re.compile(CAI, re.I)
RX_ANTERIOR = re.compile(r"ano anterior|previous year|year before|año anterior|vorjahr|jahr zuvor|année précédente|que em 20(?:29|3\d)|than in 20(?:29|3\d)", re.I)
RX_NEGA = re.compile(r"\b(?:não|nunca|not|never|no|nicht|nie|kein\w*|non|pas|jamais|nem)\b", re.I)
RX_SIM = re.compile(r"^\W*(?:sim|yes|sí|ja|oui)\b", re.I)
RX_NAO = re.compile(r"^\W*(?:não|no|nein|non)\b", re.I)
RX_ANTIGOS, RX_IBS = re.compile(r"\b(?:ICMS|ISS)\b"), re.compile(r"\b(?:IBS|CBS)\b")


def _limpa(t: str) -> str:
    return re.sub(r"\[[a-z0-9-]+\]", "", t).replace("*", "").replace("\u00a0", " ").replace("\u202f", " ")


def _pct(n) -> str:
    return rf"(?<![\d.,]){re.escape(str(n)).replace('0,1', '0[.,]1').replace('10,4', '10[.,]4')}\s?%"


def julgar(tipo: str, ano: int, resposta: str) -> list:
    """Lista de erros de sentido (vazia = passou)."""
    txt = _limpa(resposta)
    erros = []
    frases = [f.strip() for f in re.split(r"(?<=[.!?])\s+(?=[A-ZÀ-Ú])|\n+", txt) if f.strip()]
    if tipo in ("queda", "parte", "base") and ano in VALE:
        vale, cai = VALE[ano], 100 - VALE[ano]
        if tipo == "parte" and not re.search(_pct(vale), txt):
            erros.append(f"não diz {vale}%")
        if tipo == "queda" and not (re.search(_pct(vale), txt) or re.search(_pct(cai), txt)):
            erros.append(f"não diz {vale}% nem {cai}%")
        if tipo == "base" and not (RX_NAO.search(txt) and "2028" in txt):
            erros.append("não nega a base do ano anterior ou não cita 2028")
        ultimo = ""  # último imposto citado, para pedaços como "ou 20% a menos"
        for pedaco in re.split(r"[.;:,()]\s|\n+|\b(?:enquanto|while|mientras(?: que)?|während|tandis que)\b|(?=\b(?:e o|and(?: the)?|y el|und die|et (?:que )?|et celui de )\s?(?:l.)?IBS\b)", txt):
            antigos, novos = bool(RX_ANTIGOS.search(pedaco)), bool(RX_IBS.search(pedaco))
            anos = set(re.findall(r"\b20(?:29|3[0-2])\b", pedaco))
            assunto = "antigo" if antigos and not novos else "novo" if novos else ultimo
            ultimo = assunto or ultimo
            if assunto != "antigo" or (anos and str(ano) not in anos):
                continue
            queda = bool(RX_CAI.search(pedaco))
            for m in re.finditer(_pct(cai), pedaco):
                antes = pedaco[:m.start()]
                if not queda or re.search(r"\b(?:to|at|auf|zu|para|al|à|valem?|valen)\s*(?:um|un|o|el)?\s*$", antes, re.I):
                    erros.append(f"ICMS/ISS a {cai}% em {ano} (o certo é {vale}%): «{pedaco.strip()[:90]}»")
            for m in re.finditer(_pct(vale), pedaco):
                if queda and re.search(r"(?:\b(?:de|by|um|of|d.environ)\s*(?:um|un)?\s*)$", pedaco[:m.start()], re.I):
                    erros.append(f"queda de {vale}% em {ano} (o certo é {cai}%): «{pedaco.strip()[:90]}»")
        for f in frases:
            if RX_ANTERIOR.search(f) and not RX_NEGA.search(f):
                erros.append(f"base do ano anterior: «{f[:110]}»")
            if RX_ANTIGOS.search(f) and re.search(r"0[.,]1\s?(?:ponto|percentage|punto|prozentpunkt|point)", f, re.I) or re.search(r"(?:ano|year|année|jahres?).{0,40}0[.,]1\s?(?:ponto|point|punto|prozentp)", f, re.I) and "CBS" not in txt:
                erros.append(f"redução de 0,1 ponto (da CBS) aplicada ao ICMS/ISS: «{f[:110]}»")
    elif tipo == "ibs28":
        if not re.search(_pct("0,1"), txt):
            erros.append("não diz 0,1%")
        if RX_SIM.search(txt):
            erros.append("diz que o IBS já é cheio em 2028")
        for f in frases:
            if re.search(r"plein|full|cheia|completa|voll", f, re.I) and re.search(r"\b2029\b", f) and not re.search(_pct(10), f) and not re.search(r"gradu|aos poucos|poco a poco|progress|schritt|começa|start|empieza|commence", f, re.I):
                erros.append(f"IBS cheio já em 2029: «{f[:110]}»")
            if re.search(_pct(10), f) and re.search(r"(?:valor|value|betrags?|montant|importe)\W.{0,40}(?:ICMS|ISS)", f, re.I):
                erros.append(f"IBS como parte do valor do ICMS/ISS: «{f[:110]}»")
    elif tipo == "cbs27":
        if not re.search(_pct("10,4"), txt):
            erros.append("não diz 10,4%")
        if re.search(r"\b(?:um|one|un|einen?) (?:ponto percentual|percentage point|punto porcentual|prozentpunkt|point de pourcentage)", txt, re.I):
            erros.append("redução de um ponto (o certo é 0,1 ponto)")
    if tipo in ("ibs28", "cbs27"):  # o Senado só fixou a CBS de 2027: "10,4% em 2027 e 2028" não está no trecho
        for f in frases:
            for p in re.split(r"[;:]\s|\b(?:e o|and the|y el|und die|et l.)\s?(?=IBS\b)", f):
                if re.search(r"\bCBS\b", p) and re.search(_pct("10,4"), p) and re.search(r"\b2028\b|(?:those|these|both|two) (?:two )?years|(?:nesses|desses|dois) anos|(?:esos|dos) años|(?:diesen|beiden) Jahren|ces (?:deux )?années", p, re.I):
                    erros.append(f"CBS de 10,4% também em 2028 (só a de 2027 foi fixada): «{p.strip()[:110]}»")
    return erros


def montar_casos() -> list:
    """As 30 perguntas com o prompt de produção."""
    from gerar_dataset import montar_producao
    from prompt_producao import montar_mensagens
    casos = [{"id": f"sentido:{i}:{n}", "idioma": i, "tipo_prova": t, "ano": a, "q": q, "tipo": "fidelidade", "tid": TID}
             for i, qs in PERGUNTAS.items() for n, (t, a, q) in enumerate(qs)]
    por_id = {m["id"]: m for m in montar_producao([{k: c[k] for k in ("id", "idioma", "q", "tipo", "tid")} for c in casos])["itens"]}
    for c in casos:
        env = por_id[c["id"]].get("enviado")
        if not env or TID not in [t["id"] for t in env["trechos"]]:
            raise RuntimeError(f"prova de sentido: a pergunta não chega à IA com o trecho da transição: {c['q']}")
        c["messages"], _ = montar_mensagens(env)
        c["verificacao"] = {"q": env["q"], "context": env["context"], "trechos": env["trechos"]}
    return casos


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--adapter")
    ap.add_argument("--base", default="Qwen/Qwen3-4B-Instruct-2507")
    ap.add_argument("--respostas", help="JSONL com {id, resposta}")
    ap.add_argument("--salvar", help="grava as respostas geradas (JSONL) para leitura")
    args = ap.parse_args(argv)
    if bool(args.adapter) == bool(args.respostas):
        ap.error("escolha --adapter ou --respostas")
    from gerar_dataset import verificar_producao
    casos = montar_casos()
    if args.adapter:
        from benchmark_fidelidade import gerar_local
        respostas = gerar_local(casos, args.base, args.adapter)
    else:
        respostas = {d["id"]: d["resposta"] for d in map(json.loads, Path(args.respostas).read_text(encoding="utf-8").splitlines())}
    if args.salvar:
        Path(args.salvar).write_text("".join(json.dumps({"id": c["id"], "q": c["q"], "resposta": respostas.get(c["id"], "")}, ensure_ascii=False) + "\n" for c in casos), encoding="utf-8")
    prod = {v["chave"]: v for v in verificar_producao([{"chave": c["id"], **c["verificacao"], "idioma": c["idioma"], "resposta": respostas.get(c["id"], "")} for c in casos])}
    certos = recusadas = 0
    for c in casos:
        v, erros = prod[c["id"]], julgar(c["tipo_prova"], c["ano"], respostas.get(c["id"], ""))
        recusadas += not v["ok"]
        certos += v["ok"] and not erros
        if not v["ok"]:
            print(f"  [recusada pelo verificador] {c['id']} {v['motivo']}: {v['detalhe']}")
        elif erros:
            print(f"  [SENTIDO] {c['id']} " + " | ".join(erros))
    print(f"Prova de sentido: {certos}/{len(casos)} certas; {len(casos) - certos - recusadas} erradas que o verificador deixaria passar; {recusadas} recusadas")
    return 0


if __name__ == "__main__":
    sys.exit(main())
