# -*- coding: utf-8 -*-
"""Família CÁLCULOS Q2: cinética (meia-vida de ordem 1, Arrhenius por dois pontos), eletroquímica (eletrólise/Faraday,
potencial-padrão de célula) e propriedades coligativas (ΔTb, ΔTf, pressão osmótica). Todo número é produzido por código
(Decimal) ou lido do pacote assinado (R, F, Kb/Kf da água, E° da série de reatividade); as respostas mostram as etapas com
os intermediários usados como exibidos e o final com 4 algarismos significativos. Usa SubCtx (semente própria) para não
consumir o rng das famílias antigas. Espelho das fórmulas: web/src/quimica/js/calc/{cinetica,eletroquimica,coligativas}.js
e app/.../domain/calc/{Cinetica,Eletroquimica,Coligativas}.kt (paridade em contracts/calc_golden_cases.json).
"""
from decimal import Decimal

from comum import Resp, dec, fmt_pacote, fmt_sig, inter, renderizar
from pacote import const_id, fontes_do_registro
from qa_base import FONTE_DEFINICOES, Ctx, SubCtx

FAM = "calculos_q2"
QUATRO = "quatro algarismos significativos"
LN2 = Decimal("0.6931471805599453")


def D(s):
    return Decimal(str(s).replace(",", "."))


def _const(ctx, *palavras):
    c = ctx.pac.const(*palavras)
    if not c:
        return None
    v = c.get("valor", c.get("value"))
    return (c, dec(v)) if v is not None else None


def _final(r, x, tipo):
    return r.calc(x, tipo, 4)


def _dados_linha(pares):
    return "Dados: " + "; ".join(f"{k} = {v}" for k, v in pares) + "."


# ---------------------------------------------------------------------------------------------------------
# Cinética: meia-vida de ordem 1 (t½ = ln2/k)
# ---------------------------------------------------------------------------------------------------------
def _gerar_meia_vida(ctx, n_total=70):
    rng = ctx.rng
    feitos = tent = 0
    while feitos < n_total and tent < n_total * 8:
        tent += 1
        k = rng.choice(["0,050", "0,10", "0,020", "0,25", "0,010", "0,50", "0,0050"])
        r = Resp()
        r.ent(k)
        ln2q, ln2s = inter(LN2, 4)
        r.calc(ln2q, "ln2", texto=ln2s)
        t12 = ln2q / D(k)
        sq = _final(r, t12, "meia_vida_ordem1")
        pergunta = renderizar(rng.choice([
            "Qual a meia-vida de uma reação de primeira ordem com k = {k} s⁻¹?",
            "Uma reação de primeira ordem tem k = {k} s⁻¹. Calcule a meia-vida.",
            "Determine o tempo de meia-vida de uma reação de primeira ordem com k = {k} s⁻¹.",
        ]), {"k": k}, rng)
        resposta = "\n".join([
            "Na primeira ordem a meia-vida não depende da concentração inicial: t½ = ln2/k.",
            f"t½ = {ln2s} ÷ {k} = {sq} s.",
            f"Resposta: t½ ≈ {sq} s ({QUATRO}).",
        ])
        if ctx.add(f"q2-mv-{feitos}", pergunta, resposta, r, "calculo", "superior", {}, [FONTE_DEFINICOES], "calculo:cinetica_meia_vida", FAM,
                   {"calculo": {"tipo": "cinetica_meia_vida", "entrada": {"ordem": 1, "k": k}, "resultado": sq}}):
            feitos += 1


# ---------------------------------------------------------------------------------------------------------
# Cinética: Arrhenius por dois pontos (Ea = R·ln(k2/k1)·T1·T2/(T2−T1))
# ---------------------------------------------------------------------------------------------------------
def _gerar_arrhenius(ctx, n_total=70):
    rng = ctx.rng
    R = _const(ctx, "R")
    if not R:
        ctx.stats["q2_sem_R"] = 1
        return
    ce, vR = R
    fontes = fontes_do_registro(ce, 1) + [FONTE_DEFINICOES]
    feitos = tent = 0
    while feitos < n_total and tent < n_total * 8:
        tent += 1
        T1 = rng.choice([290, 300, 310, 320, 350])
        T2 = T1 + rng.choice([10, 15, 20, 25, 30])
        k1 = rng.choice(["0,0010", "0,0020", "0,0050", "0,010", "0,020"])
        fator = rng.choice(["2", "3", "4", "5", "10"])
        k2 = fmt_sig(D(k1) * D(fator), 3)
        r = Resp()
        for v in (k1, k2, str(T1), str(T2)):
            r.ent(v)
        r.defin("1", "inverso_T")
        Rq, _ = inter(vR, 6)
        Rs = r.pkg_sig(vR, f"constantes#{const_id(ce)}.valor", 6)
        lnratio = (D(k2) / D(k1)).ln()
        lnq, lns = inter(lnratio, 5)
        r.calc(lnq, "ln_k2_k1", texto=lns)
        difT = D(str(T2)) - D(str(T1))
        difq, difs = inter(difT, 5)
        r.calc(difq, "dif_T", texto=difs)
        prodT = D(str(T1)) * D(str(T2))
        prodq, prods = inter(prodT, 6)
        r.calc(prodq, "prod_T", texto=prods)
        Ea = Rq * lnq * prodq / difq
        Eaq, Eas = inter(Ea, 6)
        r.calc(Eaq, "Ea_J", texto=Eas)
        EakJ = Eaq / Decimal(1000)
        sq = _final(r, EakJ, "Ea_kJ")
        pergunta = renderizar(rng.choice([
            "A constante de velocidade passa de k1 = {k1} s⁻¹ a {T1} K para k2 = {k2} s⁻¹ a {T2} K. Calcule a energia de ativação.",
            "Dados k1 = {k1} s⁻¹ ({T1} K) e k2 = {k2} s⁻¹ ({T2} K), determine Ea pela equação de Arrhenius.",
        ]), {"k1": k1, "k2": k2, "T1": str(T1), "T2": str(T2)}, rng)
        resposta = "\n".join([
            _dados_linha([("k1", f"{k1} s⁻¹"), ("T1", f"{T1} K"), ("k2", f"{k2} s⁻¹"), ("T2", f"{T2} K")]),
            "Arrhenius por dois pontos: ln(k2/k1) = −Ea/R·(1/T2 − 1/T1), logo Ea = R·ln(k2/k1)·T1·T2/(T2 − T1).",
            f"ln(k2/k1) = ln({k2}/{k1}) = {lns}; T2 − T1 = {difs} K; T1·T2 = {prods} K².",
            f"Ea = {Rs} × {lns} × {prods} ÷ {difs} = {Eas} J/mol = {sq} kJ/mol.",
            f"Resposta: Ea ≈ {sq} kJ/mol ({QUATRO}).",
        ])
        if ctx.add(f"q2-arr-{feitos}", pergunta, resposta, r, "calculo", "superior", {}, fontes, "calculo:cinetica_arrhenius", FAM,
                   {"calculo": {"tipo": "cinetica_arrhenius", "entrada": {"k1": k1, "T1": T1, "k2": k2, "T2": T2}, "resultado": sq}}):
            feitos += 1


# ---------------------------------------------------------------------------------------------------------
# Eletroquímica: eletrólise / Faraday (m = M·I·t/(n·F))
# ---------------------------------------------------------------------------------------------------------
DEPOSITOS = [
    ("Cu", "63,546", 2, "cobre"), ("Ag", "107,8682", 1, "prata"), ("Zn", "65,38", 2, "zinco"),
    ("Ni", "58,6934", 2, "níquel"), ("Al", "26,9815385", 3, "alumínio"),
]


def _gerar_faraday(ctx, n_total=70):
    rng = ctx.rng
    F = _const(ctx, "F")
    if not F:
        ctx.stats["q2_sem_F"] = 1
        return
    cf, vF = F
    fontes = fontes_do_registro(cf, 1) + [FONTE_DEFINICOES]
    feitos = tent = 0
    while feitos < n_total and tent < n_total * 8:
        tent += 1
        simb, M, n, nome = rng.choice(DEPOSITOS)
        I = rng.choice(["0,50", "1,0", "2,0", "3,0", "5,0"])
        t = rng.choice(["600", "1800", "3600", "7200", "900"])
        r = Resp()
        for v in (M, I, t, str(n)):
            r.ent(v)
        Fq, _ = inter(vF, 6)
        Fs = r.pkg_sig(vF, f"constantes#{const_id(cf)}.valor", 6)
        Q = D(I) * D(t)
        Qq, Qs = inter(Q, 6)
        r.calc(Qq, "carga_Q", texto=Qs)
        m = D(M) * Qq / (D(str(n)) * Fq)
        sq = _final(r, m, "massa_depositada")
        pergunta = renderizar(rng.choice([
            "Na eletrólise de um sal de {nome}, que massa de {nome} se deposita com corrente de {I} A durante {t} s (n = {n}, M = {M} g/mol)?",
            "Calcule a massa de {nome} depositada por {I} A em {t} s, sabendo M = {M} g/mol e n = {n}.",
        ]), {"nome": nome, "I": I, "t": t, "n": str(n), "M": M}, rng)
        resposta = "\n".join([
            _dados_linha([("M", f"{M} g/mol"), ("I", f"{I} A"), ("t", f"{t} s"), ("n", str(n))]),
            "Lei de Faraday: Q = I·t e m = M·I·t/(n·F).",
            f"Q = {I} × {t} = {Qs} C.",
            f"m = {M} × {Qs} ÷ ({n} × {Fs}) = {sq} g.",
            f"Resposta: m ≈ {sq} g ({QUATRO}).",
        ])
        if ctx.add(f"q2-far-{feitos}", pergunta, resposta, r, "calculo", "superior", {}, fontes, "calculo:eletroquimica_faraday", FAM,
                   {"calculo": {"tipo": "eletroquimica_faraday", "entrada": {"M": M, "I": I, "t": t, "n": n}, "resultado": sq}}):
            feitos += 1


# ---------------------------------------------------------------------------------------------------------
# Eletroquímica: potencial-padrão de célula (E°cel = E°cátodo − E°ânodo), E° da série do pacote
# ---------------------------------------------------------------------------------------------------------
def _gerar_celula(ctx, n_total=50):
    rng = ctx.rng
    serie_reg = ctx.pac.regras.get("serieReatividadeMetais") or {}
    serie = serie_reg.get("potenciais") or []
    fonte_serie = serie_reg.get("fonte")
    pares = [(a, b) for a in serie for b in serie if a.get("simbolo") != b.get("simbolo")
             and a.get("E0V") is not None and b.get("E0V") is not None]
    if not pares:
        ctx.stats["q2_sem_serie"] = 1
        return
    fontes = ([{"nome": fonte_serie.get("nome"), "licenca": fonte_serie.get("licenca")}] if fonte_serie else []) + [FONTE_DEFINICOES]
    feitos = tent = 0
    while feitos < n_total and tent < n_total * 8:
        tent += 1
        cat, an = rng.choice(pares)
        Ecat, Ean = dec(cat["E0V"]), dec(an["E0V"])
        if Ecat <= Ean:
            continue
        r = Resp()
        icat, ian = serie.index(cat), serie.index(an)
        # o tokenizador nunca captura o sinal: registra-se a magnitude do E° (pacote) e exibe-se com o sinal
        r.pkg(abs(Ecat), f"regras#serieReatividadeMetais.potenciais.{icat}.E0V")
        r.pkg(abs(Ean), f"regras#serieReatividadeMetais.potenciais.{ian}.E0V")
        sc, sa = fmt_pacote(Ecat), fmt_pacote(Ean)
        Ecel = Ecat - Ean
        sq = _final(r, Ecel, "E0_celula")
        pergunta = renderizar(rng.choice([
            "Qual o potencial-padrão da célula formada por {cat} (cátodo) e {an} (ânodo)?",
            "Calcule E° da pilha em que {cat} é o cátodo e {an} é o ânodo.",
        ]), {"cat": cat["simbolo"], "an": an["simbolo"]}, rng)
        resposta = "\n".join([
            f"E°(cátodo, {cat['par']}) = {sc} V; E°(ânodo, {an['par']}) = {sa} V (série de reatividade do pacote).",
            "E°cel = E°(cátodo) − E°(ânodo).",
            f"E°cel = {sc} − ({sa}) = {sq} V.",
            f"Resposta: E°cel ≈ {sq} V ({QUATRO}); E° positivo, reação espontânea (pilha).",
        ])
        if ctx.add(f"q2-cel-{feitos}", pergunta, resposta, r, "calculo", "superior", {}, fontes, "calculo:eletroquimica_celula", FAM,
                   {"calculo": {"tipo": "eletroquimica_celula", "entrada": {"catodo": cat["simbolo"], "anodo": an["simbolo"]}, "resultado": sq}}):
            feitos += 1


# ---------------------------------------------------------------------------------------------------------
# Coligativas: ΔTb = Kb·m·i, ΔTf = Kf·m·i, π = M·R·T·i (Kb/Kf da água e R do pacote)
# ---------------------------------------------------------------------------------------------------------
def _gerar_coligativas(ctx, n_total=90):
    rng = ctx.rng
    agua = (ctx.pac.regras.get("coligativas") or {}).get("agua") or {}
    kb, kf = agua.get("kbKkgMol"), agua.get("kfKkgMol")
    fontes_agua = agua.get("fontes") or []
    R = _const(ctx, "R")
    if kb is None or kf is None or not R:
        ctx.stats["q2_sem_coligativas"] = 1
        return
    ce, vR = R
    fontes = [{"nome": f.get("nome"), "licenca": f.get("licenca")} for f in fontes_agua[:2]] + fontes_do_registro(ce, 1) + [FONTE_DEFINICOES]
    kb, kf = dec(kb), dec(kf)
    feitos = tent = 0
    while feitos < n_total and tent < n_total * 10:
        tent += 1
        tipo = rng.choice(["tb", "tf", "pi"])
        i = rng.choice([1, 2, 3])
        r = Resp()
        if tipo in ("tb", "tf"):
            m = rng.choice(["0,10", "0,20", "0,50", "1,0", "0,25", "2,0"])
            r.ent(m)
            r.ent(str(i))
            K = kb if tipo == "tb" else kf
            Ks = r.pkg_sig(K, f"regras#coligativas.agua.{'kbKkgMol' if tipo == 'tb' else 'kfKkgMol'}", 3)
            delta = K * D(m) * D(str(i))
            sq = _final(r, delta, f"delta_{tipo}")
            nome = "ebulioscopia (ΔTb)" if tipo == "tb" else "crioscopia (ΔTf)"
            formula = "ΔTb = Kb·m·i" if tipo == "tb" else "ΔTf = Kf·m·i"
            simbolo = "ΔTb" if tipo == "tb" else "ΔTf"
            pergunta = renderizar(rng.choice([
                "Qual a {nome} de uma solução aquosa de molalidade {m} mol/kg com fator de van't Hoff i = {i}?",
                "Calcule {nome} para uma solução de molalidade {m} mol/kg e i = {i}.",
            ]), {"nome": nome, "m": m, "i": str(i)}, rng)
            resposta = "\n".join([
                _dados_linha([("m", f"{m} mol/kg"), ("i", str(i)), ("Kb" if tipo == "tb" else "Kf", f"{Ks} K·kg/mol (água)")]),
                f"{formula}, com Kb/Kf da água do pacote.",
                f"{simbolo} = {Ks} × {m} × {i} = {sq} K.",
                f"Resposta: {simbolo} ≈ {sq} K ({QUATRO}).",
            ])
            extra = {"calculo": {"tipo": f"coligativas_{tipo}", "entrada": {"m": m, "i": i}, "resultado": sq}}
        else:
            M = rng.choice(["0,10", "0,20", "0,50", "1,0", "0,050"])
            T = rng.choice(["273,15", "298,15", "310,15", "373,15"])
            r.ent(M)
            r.ent(str(i))
            r.ent(T)
            mil = r.defin("1000", "L_por_m3")
            Rq, _ = inter(vR, 6)
            Rs = r.pkg_sig(vR, f"constantes#{const_id(ce)}.valor", 6)
            Mmol = D(M) * Decimal(1000)
            Mq, Ms = inter(Mmol, 5)
            r.calc(Mq, "M_mol_m3", texto=Ms)
            pi = Mq * Rq * D(T) * D(str(i))
            sq = _final(r, pi, "pressao_osmotica")
            pergunta = renderizar(rng.choice([
                "Qual a pressão osmótica de uma solução {M} mol/L a {T} K com fator de van't Hoff i = {i}?",
                "Calcule a pressão osmótica (π) de uma solução de molaridade {M} mol/L a {T} K, i = {i}.",
            ]), {"M": M, "T": T, "i": str(i)}, rng)
            resposta = "\n".join([
                _dados_linha([("M", f"{M} mol/L"), ("T", f"{T} K"), ("i", str(i))]),
                "π = M·R·T·i, com M em mol/m³ (mol/L × 1000) e R do pacote.",
                f"M = {M} mol/L × {mil} = {Ms} mol/m³.",
                f"π = {Ms} × {Rs} × {T} × {i} = {sq} Pa.",
                f"Resposta: π ≈ {sq} Pa ({QUATRO}).",
            ])
            extra = {"calculo": {"tipo": "coligativas_pi", "entrada": {"M": M, "T": T, "i": i}, "resultado": sq}}
        if ctx.add(f"q2-col-{feitos}", pergunta, resposta, r, "calculo", "superior", {}, fontes, f"calculo:coligativas_{tipo}", FAM, extra):
            feitos += 1


def gerar(ctx: Ctx):
    sub = SubCtx(ctx, FAM)
    _gerar_meia_vida(sub)
    _gerar_arrhenius(sub)
    _gerar_faraday(sub)
    _gerar_celula(sub)
    _gerar_coligativas(sub)
