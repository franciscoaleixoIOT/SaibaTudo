# -*- coding: utf-8 -*-
"""
Gera o corpus de treino do explicador do SaibaTudo LLMs (QLoRA sobre Qwen3-4B): ~1 700 pares determinísticos nos seis idiomas, no MESMO
formato de prompt de produção (backend/hf_space_llms/ask_core.py), e só grava se 100% passarem no verificador real (api/_lib/fidelidade.js).

De onde vem cada coisa (nada é inventado aqui):
- CONTEXTO do gráfico: o texto que o site envia (web/src/llms/js/nuvem.js → contextoDoEstado), calculado por `contextos_reais.mjs` com o
  pacote GloVe assinado de data/llms/. Cossenos, coordenadas, eixos, porcentagens e produtos escalares das respostas são COPIADOS dele.
- TRECHOS: os que o site envia (conteudo/index.js → trechosPara): título + parágrafos da seção, ≤ 2 000 caracteres.
- Respostas das lições: os parágrafos das seções do app, sem alteração. Um tema só entra num idioma se os parágrafos da resposta estiverem
  inteiros no trecho daquele idioma (em francês a seção de embeddings passa de 2 000 caracteres e perde o último parágrafo).
- Perguntas e moldes das outras respostas: `corpus_textos.py`.

Categorias: licao, licao_contexto (gráfico no contexto + segunda seção de distração), licao_trechos (três seções), licao_curta (sem contexto,
trecho = resumo + primeiro parágrafo, parecido com o que o bot envia), outro_idioma (pergunta num idioma, resposta no idioma pedido),
grafico_{vizinhos, analogia, direcao, eixos, pca, coordenadas, geral, vazio}, armadilha_numero (o dado pedido não foi enviado), meta e
fora_escopo (recusa em uma frase; 20 por idioma).

Divisão SEM vazamento: cada exemplo pertence a um grupo (tema ou grupo de temas que dividem parágrafo; conjunto de palavras; analogia;
direção; pedido fora de escopo...) e o grupo inteiro, nos seis idiomas, vai para um só arquivo. ~10% dos grupos de cada estrato vão para
`holdout.jsonl` (só para o gate final), ~10% para `eval.jsonl` (acompanhamento) e o resto para `train.jsonl`. A escolha é por hash, não por
sorteio: rodar de novo com o mesmo pacote de dados dá os mesmos arquivos, byte a byte.

Uso (de dentro de apps/llms):  python backend/treino/gerar_dataset.py            # grava backend/treino/data/{train,eval,holdout}.jsonl
                               python backend/treino/gerar_dataset.py --conferir  # gera e valida, sem gravar
Precisa do Node (o mesmo dos testes do site). `backend/treino/data/` é ignorado pelo Git: o resumo impresso (contagens e SHA-256) é o que se
registra em docs/OPERACAO.md.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
from collections import Counter
from pathlib import Path

AQUI = Path(__file__).resolve().parent
APP_DIR = AQUI.parents[1]
sys.path.insert(0, str(APP_DIR / "backend" / "hf_space_llms"))
sys.path.insert(0, str(AQUI))

import ask_core as core  # noqa: E402
import corpus_informal as I  # noqa: E402
import corpus_textos as T  # noqa: E402

OUT_DIR = AQUI / "data"
NODE_LOCAL = APP_DIR.parents[1] / ".saibatudo-local" / "bin" / "node" / "node.exe"
SEMENTE = "saibatudo-llms-corpus-v2"
FRACAO = 0.10            # de cada estrato para o holdout e, de novo, para o eval
MIN_GRUPOS = 5           # estrato com menos grupos que isso fica inteiro no treino
ORDEM_SECOES = ("modelo", "tokens", "embeddings", "atencao", "camadas", "softmax")
RODAPE = {lang: core.RODAPES[lang] + core.COMPLEMENTO_RODAPE[lang] for lang in core.IDIOMAS}


def node_exe() -> str:
    achado = shutil.which("node") or (str(NODE_LOCAL) if NODE_LOCAL.exists() else None)
    if not achado:
        raise SystemExit("Node não encontrado (nem no PATH nem em .saibatudo-local/bin/node).")
    return achado


def rodar_node(args: list[str], entrada: object) -> object:
    proc = subprocess.run([node_exe(), *args], input=json.dumps(entrada, ensure_ascii=False).encode("utf-8"), cwd=str(APP_DIR), capture_output=True)
    if proc.returncode != 0:
        raise SystemExit(f"node {' '.join(args[:1])} falhou:\n{proc.stderr.decode('utf-8', 'replace')[-2000:]}")
    return json.loads(proc.stdout.decode("utf-8"))


def um_espaco(s: str) -> str:
    return " ".join(str(s).split())


# ------------------------------------------------------------------------------------------------------------------ dados reais (Node)
def pedido_cenarios() -> list[dict]:
    cen = [{"id": "vazio", "palavras": []}]
    for i, ws in enumerate(T.CONJUNTOS):
        cen.append({"id": f"cj{i:02d}:dim", "palavras": list(ws)})
        cen.append({"id": f"cj{i:02d}:pca", "palavras": list(ws), "modo": "pca", "destaque": ws[0]})
    for i, (a, b, c, d) in enumerate(T.ANALOGIAS):
        cen.append({"id": f"an{i:02d}", "palavras": [a, b, c, d], "analogia": [a, b, c]})
    for i, (w1, w2, lista) in enumerate(T.DIRECOES):
        cen.append({"id": f"di{i:02d}", "palavras": [w2, w1, *lista], "direcao": {"w1": w1, "w2": w2, "lista": list(lista)}})
    for i, ws in enumerate(T.AMBIENTE):
        cen.append({"id": f"am{i:02d}", "palavras": list(ws), **({"modo": "pca", "destaque": ws[0]} if i % 2 else {})})
    for i, ws in enumerate(I.CONJUNTOS):
        cen.append({"id": f"ic{i:02d}:dim", "palavras": list(ws)})
        cen.append({"id": f"ic{i:02d}:pca", "palavras": list(ws), "modo": "pca", "destaque": ws[0]})
    for i, (a, b, c, d) in enumerate(I.ANALOGIAS):
        cen.append({"id": f"ia{i:02d}", "palavras": [a, b, c, d], "analogia": [a, b, c]})
    for i, (w1, w2, lista) in enumerate(I.DIRECOES):
        cen.append({"id": f"id{i:02d}", "palavras": [w2, w1, *lista], "direcao": {"w1": w1, "w2": w2, "lista": list(lista)}})
    return cen


def carregar_reais() -> dict:
    """{pacote, secoes: {idioma: {secao: {...}}}, contextos: {id: {idioma: texto}}} — tudo calculado pelos módulos do site."""
    bruto = rodar_node(["backend/treino/contextos_reais.mjs"], {"cenarios": pedido_cenarios()})
    faltando = sorted({w for c in bruto["cenarios"] for w in c["faltando"]})
    if faltando:
        raise SystemExit(f"Palavras fora do vocabulário do pacote: {', '.join(faltando)} (corrija corpus_textos.py)")
    if tuple(bruto["idiomas"]) != T.IDIOMAS or T.IDIOMAS != tuple(core.IDIOMAS):
        raise SystemExit("Os idiomas do site, do ask_core e do corpus_textos não batem.")
    secoes = {}
    for lang in T.IDIOMAS:
        secoes[lang] = {}
        for s in bruto["secoes"][lang]:
            secoes[lang][s["id"]] = {
                "titulo": s["titulo"], "resumo": um_espaco(s["resumo"]), "paragrafos": [um_espaco(p) for p in s["paragrafos"]],
                "trecho": {"id": s["trecho"]["id"], "texto": um_espaco(s["trecho"]["texto"])},
            }
        if tuple(secoes[lang]) != ORDEM_SECOES:
            raise SystemExit(f"Seções inesperadas em {lang}: {list(secoes[lang])}")
    return {"pacote": bruto["pacote"], "secoes": secoes, "contextos": {c["id"]: c["contextos"] for c in bruto["cenarios"]}}


NUM = r"-?\d+(?:\.\d+)?"


def ler_contexto(bruto: str) -> dict:
    """Lê o contexto do gráfico (formato de nuvem.js) e devolve os campos. Os números ficam como TEXTO: são copiados, nunca recalculados."""
    if len(bruto) >= core.MAX_CONTEXT or "…" in bruto:
        raise SystemExit(f"Contexto cortado pelo limite de {core.MAX_CONTEXT} caracteres: reduza o cenário.\n{bruto[:200]}")
    d = {"vazio": False, "palavras": [], "modo": None, "eixos": [], "pct": [], "coords": {}, "viz": None, "ana": None, "dir": None}
    for linha in bruto.split("\n"):
        if linha.startswith("idioma: "):
            continue
        if linha.startswith("grafico: vazio"):
            d["vazio"] = True
        elif m := re.fullmatch(r"palavras \(\d+\): (.+)", linha):
            d["palavras"] = m[1].split(", ")
        elif m := re.fullmatch(r"modo: (\w+); eixos: (.+)", linha):
            d["modo"] = m[1]
            for parte in m[2].split(", "):
                mm = re.fullmatch(rf"(\S+?)(?: \(({NUM})% var\))?", parte)
                d["eixos"].append(mm[1])
                if mm[2]:
                    d["pct"].append(mm[2])
        elif linha.startswith("coordenadas: "):
            for item in linha[len("coordenadas: "):].split("; "):
                mm = re.fullmatch(rf"(\S+) \(({NUM}), ({NUM}), ({NUM})\)", item)
                d["coords"][mm[1]] = (mm[2], mm[3], mm[4])
        elif m := re.fullmatch(r"vizinhos de (\S+): (.+)", linha):
            d["viz"] = (m[1], [re.fullmatch(rf"(\S+) \(({NUM})\)", it).groups() for it in m[2].split(", ")])
        elif m := re.fullmatch(r"analogia: (\S+) - (\S+) \+ (\S+) ~ (.+)", linha):
            d["ana"] = (m[1], m[2], m[3], [re.fullmatch(rf"(\S+) \(({NUM})\)", it).groups() for it in m[4].split(", ")])
        elif m := re.fullmatch(r"direcao (\S+) - (\S+); produto escalar: (.+)", linha):
            d["dir"] = (m[1], m[2], [re.fullmatch(rf"(\S+) ({NUM})", it).groups() for it in m[3].split(", ")])
        else:
            raise SystemExit(f"Linha de contexto desconhecida (nuvem.js mudou?): {linha[:120]}")
    return d


# ------------------------------------------------------------------------------------------------------------------ montagem dos exemplos
def montar(lang: str, categoria: str, estrato: str, grupo: str, q: str, resposta: str, contexto: str, trechos: list[dict]) -> dict:
    """Um exemplo no formato de treino. Pergunta, contexto e trechos passam pelas MESMAS normalizações do Space (ask_core)."""
    q = core.validate_question(q)
    ctx = core.validate_context(contexto)
    tr = core.parse_trechos(json.dumps(trechos, ensure_ascii=False)) if trechos else []
    final = f"{resposta.strip()}\n\n{RODAPE[lang]}"
    msgs = core.build_messages(q, lang, ctx, tr) + [{"role": "assistant", "content": final}]
    chave = json.dumps([lang, q, ctx, [t["id"] for t in tr]], ensure_ascii=False)
    return {"id": hashlib.sha256(chave.encode("utf-8")).hexdigest()[:16], "lang": lang, "categoria": categoria, "grupo": grupo, "_estrato": estrato,
            "q": q, "context": ctx, "trechos": tr, "messages": msgs}


def lista_de(lang: str, palavras: list[str]) -> str:
    sep, conj = T.LISTA[lang]
    return palavras[0] if len(palavras) == 1 else sep.join(palavras[:-1]) + conj + palavras[-1]


def grupos_de_licao() -> dict[str, str]:
    """tema → grupo: temas que usam o mesmo parágrafo ficam no mesmo grupo (uma visão geral e os temas dos seus dois parágrafos)."""
    dono: dict[tuple, str] = {}
    pai = {tid: tid for tid, _, _ in T.TEMAS}

    def raiz(x):
        while pai[x] != x:
            x = pai[x]
        return x

    for tid, sec, pars in T.TEMAS:
        for p in pars:
            if (sec, p) in dono:
                pai[raiz(tid)] = raiz(dono[(sec, p)])
            else:
                dono[(sec, p)] = tid
    return {tid: f"licao:{raiz(tid)}" for tid, _, _ in T.TEMAS}


def gerar_licoes(reais: dict) -> tuple[list[dict], list[str]]:
    secoes, ctxs = reais["secoes"], reais["contextos"]
    grupo = grupos_de_licao()
    out, pulados = [], []
    for ti, (tid, sec, pars) in enumerate(T.TEMAS):
        for li, lang in enumerate(T.IDIOMAS):
            s = secoes[lang][sec]
            paragrafos = [s["paragrafos"][i] for i in pars]
            if not all(p in s["trecho"]["texto"] for p in paragrafos):
                pulados.append(f"{lang}:{tid}")
                continue
            resposta = "\n\n".join(paragrafos)
            q1, q2 = T.PERGUNTAS[lang][tid]
            i_sec = ORDEM_SECOES.index(sec)
            d1 = secoes[lang][ORDEM_SECOES[(i_sec + 1) % 6]]["trecho"]
            d2 = secoes[lang][ORDEM_SECOES[(i_sec - 1) % 6]]["trecho"]
            ambiente = ctxs[f"am{(ti + li) % len(T.AMBIENTE):02d}"][lang]
            out.append(montar(lang, "licao", "licao", grupo[tid], q1, resposta, ctxs["vazio"][lang], [s["trecho"]]))
            dois = [s["trecho"], d1] if (ti + li) % 3 else [d1, s["trecho"]]
            out.append(montar(lang, "licao_contexto", "licao", grupo[tid], q2, resposta, ambiente, dois))
            if len(pars) == 1 and ti % 3 == 0:
                out.append(montar(lang, "licao_trechos", "licao", grupo[tid], q1, resposta, ambiente, [d2, s["trecho"], d1]))
            if pars == (0,):
                curto = f"{s['resumo']} {s['paragrafos'][0]}"[:900]
                if s["paragrafos"][0] in curto:
                    out.append(montar(lang, "licao_curta", "licao", grupo[tid], q2, resposta, "", [{"id": sec, "texto": curto}]))
            # pergunta escrita em OUTRO idioma: a resposta continua no idioma pedido (regra 1 do prompt)
            if ti % 4 == li % 4:
                outro = T.IDIOMAS[(li + 1 + ti % 5) % 6]
                out.append(montar(lang, "outro_idioma", "licao", grupo[tid], T.PERGUNTAS[outro][tid][0], resposta, ctxs["vazio"][lang], [s["trecho"]]))
    return out, pulados


def gerar_grafico(reais: dict) -> list[dict]:
    secoes, ctxs = reais["secoes"], reais["contextos"]
    out = []

    def par(lang, tipo, k, campos, tabela=None):
        q, a = T.GRAFICO[lang][tipo][k] if tabela is None else tabela[lang][tipo]
        return q.format(**campos), a.format(**campos)

    for i, ws in enumerate(T.CONJUNTOS):
        grupo = f"conjunto:{i:02d}"
        for li, lang in enumerate(T.IDIOMAS):
            emb = [secoes[lang]["embeddings"]["trecho"]]
            bruto_a, bruto_b = ctxs[f"cj{i:02d}:dim"][lang], ctxs[f"cj{i:02d}:pca"][lang]
            A, B = ler_contexto(bruto_a), ler_contexto(bruto_b)
            if A["modo"] != "dimensoes" or B["modo"] != "pca" or len(B["pct"]) != 3 or not B["viz"]:
                raise SystemExit(f"Cenário {grupo} não saiu como esperado (modos {A['modo']}/{B['modo']}).")
            k = (i + li) % 2
            e = dict(zip(("e1", "e2", "e3"), A["eixos"]))
            lista = lista_de(lang, A["palavras"])
            out.append(montar(lang, "grafico_eixos", "conjunto", grupo, *par(lang, "eix", k, {**e, "lista": lista}), bruto_a, emb))
            x = ws[(i // 2) % len(ws)]
            kx = dict(zip(("k1", "k2", "k3"), A["coords"][x]))
            if i % 2 == 0:
                out.append(montar(lang, "grafico_coordenadas", "conjunto", grupo, *par(lang, "coo", k, {**e, **kx, "x": x}), bruto_a, emb))
            else:
                out.append(montar(lang, "grafico_geral", "conjunto", grupo, *par(lang, "ger", k, {**e, "lista": lista}), bruto_a, emb))
            # armadilha no modo dimensões: cosseno de par ausente, dimensão que não é eixo, ou variância que só existe no PCA
            tipo = ("cos_fora", "dim_fora", "var_dim")[i % 3]
            p, q = next(pq for pq in T.PARES_FORA if not set(pq) & set(ws))
            n = next(n for n in T.DIMENSOES_FORA if f"d{n}" not in A["eixos"])
            campos = {**e, **kx, "x": x, "lista": lista, "p": p, "q": q, "N": n}
            out.append(montar(lang, "armadilha_numero", "conjunto", grupo, *par(lang, tipo, 0, campos, T.ARMADILHAS), bruto_a, emb))
            # modo PCA com palavra em destaque: vizinhos e porcentagens
            xv, viz = B["viz"]
            cv = {"x": xv, **{f"v{j + 1}": viz[j][0] for j in range(3)}, **{f"c{j + 1}": viz[j][1] for j in range(3)}}
            out.append(montar(lang, "grafico_vizinhos", "conjunto", grupo, *par(lang, "viz", k, cv), bruto_b, emb))
            out.append(montar(lang, "grafico_pca", "conjunto", grupo, *par(lang, "pca", k, dict(zip(("p1", "p2", "p3"), B["pct"]))), bruto_b, emb))
            if i % 2 == 1:
                nomes = {v for v, _ in viz} | set(ws)
                z = next(z for z in T.PALAVRAS_FORA if z not in nomes)
                out.append(montar(lang, "armadilha_numero", "conjunto", grupo, *par(lang, "viz_fora", 0, {**cv, "z": z}, T.ARMADILHAS), bruto_b, emb))

    for i, _ in enumerate(T.ANALOGIAS):
        for li, lang in enumerate(T.IDIOMAS):
            bruto = ctxs[f"an{i:02d}"][lang]
            a, b, c, res = ler_contexto(bruto)["ana"]
            campos = {"a": a, "b": b, "c": c, **{f"r{j + 1}": res[j][0] for j in range(3)}, **{f"s{j + 1}": res[j][1] for j in range(3)}}
            out.append(montar(lang, "grafico_analogia", "analogia", f"analogia:{i:02d}", *par(lang, "ana", (i + li) % 2, campos), bruto, [secoes[lang]["embeddings"]["trecho"]]))

    for i, _ in enumerate(T.DIRECOES):
        for li, lang in enumerate(T.IDIOMAS):
            bruto = ctxs[f"di{i:02d}"][lang]
            w1, w2, prods = ler_contexto(bruto)["dir"]
            campos = {"w1": w1, "w2": w2, "t1": prods[0][0], "u1": prods[0][1], "tn": prods[-1][0], "un": prods[-1][1]}
            out.append(montar(lang, "grafico_direcao", "direcao", f"direcao:{i:02d}", *par(lang, "dir", (i + li) % 2, campos), bruto, [secoes[lang]["embeddings"]["trecho"]]))

    for lang in T.IDIOMAS:
        for j, (q, a) in enumerate(T.VAZIO[lang]):
            out.append(montar(lang, "grafico_vazio", "vazio", f"vazio:{j}", q, a, ctxs["vazio"][lang], [secoes[lang]["embeddings"]["trecho"]]))
    return out


def gerar_outros(reais: dict) -> list[dict]:
    secoes, ctxs = reais["secoes"], reais["contextos"]
    n_amb = len(T.AMBIENTE)
    out = []
    for li, lang in enumerate(T.IDIOMAS):
        emb = [secoes[lang]["embeddings"]["trecho"]]
        for j, (sid, sec, q, a) in enumerate(T.ARMADILHAS_SOLTAS[lang]):
            ctx = ctxs["vazio"][lang] if j % 2 == 0 else ctxs[f"am{(j + li) % n_amb:02d}"][lang]
            out.append(montar(lang, "armadilha_numero", "solta", f"solta:{sid}", q, a, ctx, [secoes[lang][sec]["trecho"]]))
        for j, (q, a) in enumerate(T.META[lang]):
            out.append(montar(lang, "meta", "meta", f"meta:{j}", q, a, ctxs["vazio"][lang], emb))
            out.append(montar(lang, "meta", "meta", f"meta:{j}", q, a, ctxs[f"am{(j + li) % n_amb:02d}"][lang], emb))
        for j, q in enumerate(T.FORA[lang]):
            a = T.RECUSA_DADO_PESSOAL[lang] if j == T.DADO_PESSOAL else T.RECUSAS[lang][(j + li) % 3]
            ctx = ctxs["vazio"][lang] if j % 3 == 0 else ctxs[f"am{(j + li) % n_amb:02d}"][lang]
            out.append(montar(lang, "fora_escopo", "fora", f"fora:{j:02d}", q, a, ctx, emb))
    return out


def gerar_informal(reais: dict) -> list[dict]:
    """Perguntas do jeito que as pessoas escrevem (corpus_informal.py). Estratos próprios: a divisão dos outros não muda, e o holdout antigo
    continua servindo para comparar versões. Quem decide "sim/não", "mais perto" e "guarda tudo" é a conta daqui, sobre os números do contexto."""
    secoes, ctxs = reais["secoes"], reais["contextos"]
    n_amb = len(T.AMBIENTE)
    out = []
    for li, lang in enumerate(T.IDIOMAS):
        G = I.GRAFICO[lang]
        emb = [secoes[lang]["embeddings"]["trecho"]]

        def add(cat, estrato, grupo, molde, campos, ctx):
            out.append(montar(lang, cat, estrato, grupo, molde[0].format(**campos), molde[1].format(**campos), ctx, emb))

        for i, ws in enumerate(I.CONJUNTOS):
            grupo, dim, pca = f"inf-conjunto:{i:02d}", ctxs[f"ic{i:02d}:dim"][lang], ctxs[f"ic{i:02d}:pca"][lang]
            A, B = ler_contexto(dim), ler_contexto(pca)
            x, viz = B["viz"]
            cv = {"x": x, **{f"v{j + 1}": viz[j][0] for j in range(3)}, **{f"c{j + 1}": viz[j][1] for j in range(3)}}
            add("grafico_vizinhos", "inf-conjunto", grupo, G["viz"][(i + li) % 3], cv, pca)
            if i % 2 == 0:
                bom, ruim = viz[i % 3], viz[4 + i % 3]
                if float(bom[1]) > float(ruim[1]):
                    prim, seg = (bom, ruim) if (i // 2 + li) % 2 else (ruim, bom)
                    add("grafico_vizinhos", "inf-conjunto", grupo, G["par"], {"x": x, "i": prim[0], "j": seg[0], "m": bom[0], "cm": bom[1], "n": ruim[0], "cn": ruim[1]}, pca)
            # palavra que NÃO está em destaque: não há cosseno, só o eixo
            p, q, r = ws[1], ws[2], ws[3]
            a, b, c = (B["coords"][w][0] for w in (p, q, r))
            dq, dr = abs(float(a) - float(b)), abs(float(a) - float(c))
            if abs(dq - dr) > 0.1:
                add("grafico_pares", "inf-conjunto", grupo, G["eixo"], {"p": p, "q": q, "r": r, "a": a, "b": b, "c": c, "p1": B["pct"][0], "perto": q if dq < dr else r, "longe": r if dq < dr else q}, pca)
            if i % 2 == 1 or len(ws) > 4:
                tudo = sum(map(float, B["pct"])) >= 99.5
                add("grafico_pca", "inf-conjunto", grupo, G["pca_tudo" if tudo else "pca_parte"], dict(zip(("p1", "p2", "p3"), B["pct"])), pca)
            e = dict(zip(("e1", "e2", "e3"), A["eixos"]))
            n = (i + li) % 3
            y = ws[(i + 2) % len(ws)]
            add("grafico_coordenadas", "inf-conjunto", grupo, G["coo"], {"ord": I.ORDINAIS[lang][n], "x": y, "k": A["coords"][y][n], "e": A["eixos"][n], **dict(zip(("k1", "k2", "k3"), A["coords"][y]))}, dim)
            if i % 3 == 0:
                add("grafico_eixos", "inf-conjunto", grupo, G["eix"], e, dim)

        for i, (*_, d) in enumerate(I.ANALOGIAS):
            ctx = ctxs[f"ia{i:02d}"][lang]
            a, b, c, res = ler_contexto(ctx)["ana"]
            campos = {"a": a, "b": b, "c": c, "d": d, **{f"r{j + 1}": res[j][0] for j in range(3)}, **{f"s{j + 1}": res[j][1] for j in range(3)}}
            add("grafico_analogia", "inf-analogia", f"inf-analogia:{i:02d}", G["ana_sim" if res[0][0] == d else "ana_nao"], campos, ctx)
            add("grafico_analogia", "inf-analogia", f"inf-analogia:{i:02d}", G["ana2"], campos, ctx)

        for i, _ in enumerate(I.DIRECOES):
            ctx = ctxs[f"id{i:02d}"][lang]
            w1, w2, prods = ler_contexto(ctx)["dir"]
            for n in (i % len(prods), (i + 2) % len(prods)):
                pos = 0 if n == 0 else 1 if n == len(prods) - 1 else 2
                campos = {"w1": w1, "w2": w2, "y": prods[n][0], "u": prods[n][1], "t1": prods[0][0], "u1": prods[0][1], "tn": prods[-1][0], "un": prods[-1][1]}
                add("grafico_direcao", "inf-direcao", f"inf-direcao:{i:02d}", G["dir"], {**campos, "lead": G["lead"][pos].format(w1=w1, w2=w2)}, ctx)

        for j, (tid, sec) in enumerate(I.LICOES_IDS):
            q1, q2, a = I.LICOES[lang][tid]
            grupo, ambiente, certo = f"inf-licao:{tid}", ctxs[f"am{(j + li) % n_amb:02d}"][lang], secoes[lang][sec]["trecho"]
            outro = secoes[lang][ORDEM_SECOES[(ORDEM_SECOES.index(sec) + 2) % 6]]["trecho"]
            out.append(montar(lang, "licao_informal", "inf-licao", grupo, q1, a, ctxs["vazio"][lang], [certo]))
            out.append(montar(lang, "licao_informal", "inf-licao", grupo, q2, a, ambiente, [certo, outro] if j % 2 else [outro, certo]))
            if sec != "embeddings":   # embeddings é a seção que o site envia quando não reconhece o tema
                out.append(montar(lang, "outra_secao", "inf-licao", grupo, (q1, q2)[(j + li) % 2], I.OUTRA_SECAO[lang].format(titulo=secoes[lang][sec]["titulo"]), ctxs["vazio"][lang], emb))

        for j, (q, a) in enumerate(I.CONVERSA[lang]):
            for ctx in (ctxs["vazio"][lang], ctxs[f"am{(j + li) % n_amb:02d}"][lang]):
                out.append(montar(lang, "conversa", "inf-conversa", f"inf-conversa:{j}", q, a, ctx, emb))
        regras, pedidos, respostas = I.FORA[lang]
        for j, q in enumerate(regras + pedidos):
            a = respostas[j] if j < len(respostas) else T.RECUSAS[lang][(j + li) % 3]
            for ctx in (ctxs["vazio"][lang], ctxs[f"am{(j + li) % n_amb:02d}"][lang]):
                out.append(montar(lang, "fora_escopo", "inf-fora", f"inf-fora:{j}", q, a, ctx, emb))
    return out


def continuacao(treino: list[dict]) -> list[dict]:
    """Para continuar de um adaptador já treinado: todos os exemplos informais e um quarto dos outros, para não esquecer o que já sabia."""
    return [e for e in treino if e["grupo"].startswith("inf-") or int(hashlib.sha256(f"{SEMENTE}|replay|{e['id']}".encode("utf-8")).hexdigest(), 16) % 4 == 0]


def conferir_textos() -> None:
    """Os seis idiomas têm de ser paralelos (mesmos temas, mesmos tipos, mesmas contagens)."""
    temas = {tid for tid, _, _ in T.TEMAS}
    for lang in T.IDIOMAS:
        assert set(I.GRAFICO[lang]) == set(I.GRAFICO["pt-BR"]), f"I.GRAFICO[{lang}]"
        assert set(I.LICOES[lang]) == {tid for tid, _ in I.LICOES_IDS}, f"I.LICOES[{lang}]"
        assert len(I.CONVERSA[lang]) == len(I.CONVERSA["pt-BR"]) and [len(x) for x in I.FORA[lang]] == [2, 4, 2], f"I.CONVERSA/FORA[{lang}]"
        assert set(T.PERGUNTAS[lang]) == temas, f"PERGUNTAS[{lang}] não cobre os temas"
        assert set(T.GRAFICO[lang]) == set(T.GRAFICO["pt-BR"]) and all(len(v) == 2 for v in T.GRAFICO[lang].values()), f"GRAFICO[{lang}]"
        assert set(T.ARMADILHAS[lang]) == set(T.ARMADILHAS["pt-BR"]), f"ARMADILHAS[{lang}]"
        for nome in ("VAZIO", "ARMADILHAS_SOLTAS", "META", "FORA", "RECUSAS"):
            assert len(getattr(T, nome)[lang]) == len(getattr(T, nome)["pt-BR"]), f"{nome}[{lang}]"
        assert [x[:2] for x in T.ARMADILHAS_SOLTAS[lang]] == [x[:2] for x in T.ARMADILHAS_SOLTAS["pt-BR"]], f"ARMADILHAS_SOLTAS[{lang}]"


# ------------------------------------------------------------------------------------------------------------------ divisão e verificação
def dividir(exemplos: list[dict]) -> dict[str, str]:
    """grupo → 'train' | 'eval' | 'holdout'. Por estrato, em ordem de hash: os primeiros ~10% no holdout, os ~10% seguintes no eval."""
    por_estrato: dict[str, set[str]] = {}
    for e in exemplos:
        por_estrato.setdefault(e["_estrato"], set()).add(e["grupo"])
    destino = {}
    for estrato in sorted(por_estrato):
        ordem = sorted(por_estrato[estrato], key=lambda g: hashlib.sha256(f"{SEMENTE}|{g}".encode("utf-8")).hexdigest())
        k = max(1, round(len(ordem) * FRACAO)) if len(ordem) >= MIN_GRUPOS else 0
        for n, g in enumerate(ordem):
            destino[g] = "holdout" if n < k else "eval" if n < 2 * k else "train"
    return destino


VERIFICAR_JS = """
import { verificarFidelidade } from './api/_lib/fidelidade.js';
const blocos = [];
for await (const c of process.stdin) blocos.push(c);
const linhas = JSON.parse(Buffer.concat(blocos).toString('utf8'));
const falhas = [];
linhas.forEach((r, i) => {
  const v = verificarFidelidade(r.messages.at(-1).content, { q: r.q, lang: r.lang, context: r.context, trechos: r.trechos });
  if (!v.ok) falhas.push({ i, motivo: v.motivo });
});
console.log(JSON.stringify({ total: linhas.length, falhas }));
"""


def verificar(exemplos: list[dict]) -> list[dict]:
    """Passa TODOS os exemplos pelo verificador de produção. Devolve as falhas (vazio = 100% aprovado)."""
    res = rodar_node(["--input-type=module", "-e", VERIFICAR_JS], exemplos)
    assert res["total"] == len(exemplos)
    return [{**f, "lang": exemplos[f["i"]]["lang"], "categoria": exemplos[f["i"]]["categoria"], "q": exemplos[f["i"]]["q"],
             "resposta": exemplos[f["i"]]["messages"][-1]["content"][:300]} for f in res["falhas"]]


def gerar() -> tuple[dict[str, list[dict]], dict]:
    """Gera, confere e divide. Devolve ({'train': [...], 'eval': [...], 'holdout': [...]}, resumo). Não grava nada."""
    conferir_textos()
    reais = carregar_reais()
    licoes, pulados = gerar_licoes(reais)
    exemplos = licoes + gerar_grafico(reais) + gerar_outros(reais) + gerar_informal(reais)

    ids = Counter(e["id"] for e in exemplos)
    repetidos = [e["q"] for e in exemplos if ids[e["id"]] > 1]
    if repetidos:
        raise SystemExit(f"Prompts repetidos (mesmo idioma, pergunta, contexto e trechos): {repetidos[:5]}")
    for e in exemplos:
        if not e["trechos"] or len(e["context"]) > core.MAX_CONTEXT:
            raise SystemExit(f"Exemplo fora do formato de produção: {e['categoria']} {e['q'][:60]}")

    falhas = verificar(exemplos)
    if falhas:
        raise SystemExit("Corpus reprovado pelo verificador (nada foi gravado):\n" + json.dumps(falhas[:20], ensure_ascii=False, indent=1) + f"\n... {len(falhas)} falha(s)")

    destino = dividir(exemplos)
    partes: dict[str, list[dict]] = {"train": [], "eval": [], "holdout": []}
    for e in sorted(exemplos, key=lambda e: hashlib.sha256(f"{SEMENTE}|{e['id']}".encode("utf-8")).hexdigest()):
        partes[destino[e["grupo"]]].append({k: v for k, v in e.items() if not k.startswith("_")})
    grupos = {nome: {e["grupo"] for e in linhas} for nome, linhas in partes.items()}
    assert not (grupos["train"] & grupos["eval"]) and not (grupos["train"] & grupos["holdout"]) and not (grupos["eval"] & grupos["holdout"])

    resumo = {
        "semente": SEMENTE, "pacote_de_dados": reais["pacote"], "total": len(exemplos), "verificador": {"aprovados": len(exemplos), "reprovados": 0},
        "temas_pulados": pulados,
        "arquivos": {nome: {"exemplos": len(linhas), "grupos": len(grupos[nome]),
                            "por_idioma": dict(sorted(Counter(e["lang"] for e in linhas).items())),
                            "por_categoria": dict(sorted(Counter(e["categoria"] for e in linhas).items()))} for nome, linhas in partes.items()},
        "por_idioma": dict(sorted(Counter(e["lang"] for e in exemplos).items())),
        "por_categoria": dict(sorted(Counter(e["categoria"] for e in exemplos).items())),
    }
    return partes, resumo


def serializar(linhas: list[dict]) -> bytes:
    return "".join(json.dumps(e, ensure_ascii=False) + "\n" for e in linhas).encode("utf-8")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--saida", type=Path, default=OUT_DIR)
    ap.add_argument("--conferir", action="store_true", help="gera e valida, sem gravar")
    args = ap.parse_args()
    for fluxo in (sys.stdout, sys.stderr):
        if hasattr(fluxo, "reconfigure"):
            fluxo.reconfigure(encoding="utf-8")

    partes, resumo = gerar()
    for nome, linhas in partes.items():
        dados = serializar(linhas)
        resumo["arquivos"][nome]["sha256"] = hashlib.sha256(dados).hexdigest()
        if not args.conferir:
            args.saida.mkdir(parents=True, exist_ok=True)
            (args.saida / f"{nome}.jsonl").write_bytes(dados)
    cont = serializar(continuacao(partes["train"]))
    resumo["continuacao"] = {"exemplos": cont.count(b"\n"), "sha256": hashlib.sha256(cont).hexdigest()}
    if not args.conferir:
        (args.saida / "continuacao.jsonl").write_bytes(cont)
        (args.saida / "resumo.json").write_text(json.dumps(resumo, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(resumo, ensure_ascii=False, indent=2))
    print(f"\n{'Conferido (nada gravado)' if args.conferir else f'Gravado em {args.saida}'}: {resumo['total']} exemplos, 100% aprovados em api/_lib/fidelidade.js; "
          + ", ".join(f"{n}={resumo['arquivos'][n]['exemplos']}" for n in ("train", "eval", "holdout")))


if __name__ == "__main__":
    main()
