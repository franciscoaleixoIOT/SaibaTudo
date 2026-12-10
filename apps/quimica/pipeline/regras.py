# -*- coding: utf-8 -*-
"""
`regras.json`: prefixos SI, unidades e fatores de conversão, série de reatividade dos metais, regras gerais de solubilidade,
ácidos e bases fortes, nomenclatura básica e a tabela de propriedades suportadas (`propriedades`).

Autoria própria do projeto. Os fatos (definições de unidades e prefixos do SI, fatores exatos) seguem o SI Brochure do BIPM
e o IUPAC Green Book; o texto das regras de ensino é nosso. Nenhum trecho de obra protegida foi copiado.
Fatores: valor da unidade expresso na unidade base da grandeza (base = valor 1).

Valores numéricos de referência (17/10/2026, revisão independente da onda 2): potenciais-padrão de redução (série de reatividade),
solubilidade/Kps das bases pouco solúveis e pKw(T) vêm de páginas da Wikipédia em inglês (CC BY-SA 4.0), citadas com o link
permanente (oldid) da revisão lida; cada página cita a referência primária (CRC Handbook — Vanýsek, "Electrochemical Series";
Bandura & Lvov 2006, J. Phys. Chem. Ref. Data 35, 15; CRC Handbook 70ª ed.). Os números são fatos; nenhum texto foi copiado.
"""
import quimica_util as Q
from common import IDIOMAS

SCHEMA = 1

PREFIXOS_SI = [
    ("quetta", "Q", 30), ("ronna", "R", 27), ("yotta", "Y", 24), ("zetta", "Z", 21), ("exa", "E", 18), ("peta", "P", 15),
    ("tera", "T", 12), ("giga", "G", 9), ("mega", "M", 6), ("quilo", "k", 3), ("hecto", "h", 2), ("deca", "da", 1),
    ("deci", "d", -1), ("centi", "c", -2), ("mili", "m", -3), ("micro", "µ", -6), ("nano", "n", -9), ("pico", "p", -12),
    ("femto", "f", -15), ("atto", "a", -18), ("zepto", "z", -21), ("yocto", "y", -24), ("ronto", "r", -27), ("quecto", "q", -30),
]

UNIDADES = {
    "pressao": {"nome": "Pressão", "base": "Pa", "fatores": {
        "Pa": 1, "hPa": 100, "kPa": 1000, "MPa": 1000000, "bar": 100000, "mbar": 100, "atm": 101325,
        "mmHg": 133.322387415, "Torr": 101325 / 760, "psi": 6894.757293168}},
    "volume": {"nome": "Volume", "base": "m3", "fatores": {
        "m3": 1, "dm3": 0.001, "L": 0.001, "mL": 0.000001, "cm3": 0.000001, "µL": 0.000000001,
        "gal (EUA)": 0.003785411784, "ft3": 0.028316846592}},
    "energia": {"nome": "Energia", "base": "J", "fatores": {
        "J": 1, "kJ": 1000, "MJ": 1000000, "cal": 4.184, "kcal": 4184, "cal (IT)": 4.1868, "eV": 1.602176634e-19,
        "kWh": 3600000, "L·atm": 101.325, "erg": 1e-7}},
    "massa": {"nome": "Massa", "base": "kg", "fatores": {
        "kg": 1, "g": 0.001, "mg": 0.000001, "µg": 1e-9, "ng": 1e-12, "t": 1000, "lb": 0.45359237, "oz": 0.028349523125}},
    "comprimento": {"nome": "Comprimento", "base": "m", "fatores": {
        "m": 1, "km": 1000, "cm": 0.01, "mm": 0.001, "µm": 1e-6, "nm": 1e-9, "pm": 1e-12, "Å": 1e-10,
        "in": 0.0254, "ft": 0.3048, "mi": 1609.344}},
    "tempo": {"nome": "Tempo", "base": "s", "fatores": {"s": 1, "min": 60, "h": 3600, "d": 86400}},
    "quantidade": {"nome": "Quantidade de matéria", "base": "mol", "fatores": {"mol": 1, "mmol": 0.001, "kmol": 1000}},
    # K = a*x + b  (x na unidade dada)
    "temperatura": {"nome": "Temperatura", "base": "K", "afins": {
        "K": {"a": 1, "b": 0}, "°C": {"a": 1, "b": 273.15},
        "°F": {"a": 5 / 9, "b": 459.67 * 5 / 9}, "°R": {"a": 5 / 9, "b": 0}},
        "nota": "K = a·x + b; °F: K = (x + 459,67)·5/9"},
}

# Do mais para o menos reativo. CONVENÇÃO: ordem crescente do potencial-padrão de redução E° (25 °C, 1 mol/L) do par Mⁿ⁺/M
# (termodinâmica em solução aquosa), como na série eletroquímica; por isso o Li (−3,04 V) vem antes do Cs, do Rb e do K, embora
# K, Rb e Cs reajam mais depressa com a água (cinética; o Li tem a maior energia de hidratação). Hg vem antes de Ag
# (Hg₂²⁺/Hg +0,7973 V < Ag⁺/Ag +0,7996 V), como na série clássica "… H, Cu, Hg, Ag, Pt, Au".
# Fonte dos E°: Wikipedia, "Standard electrode potential (data page)", oldid 1377006472 (CC BY-SA 4.0), que cita Vanýsek,
# "Electrochemical Series", CRC Handbook of Chemistry and Physics, 92ª/93ª ed. (2011/2012); Al de Lide (CRC 87ª ed.); Cr, Fe,
# Na, Pb de Atkins (1997); Cu, Hg²⁺, Au de Bard, Parsons & Jordan (1985); Pt²⁺ de Bard & Faulkner (2001).
URL_POTENCIAIS = "https://en.wikipedia.org/w/index.php?title=Standard_electrode_potential_(data_page)&oldid=1377006472"
POTENCIAIS_PADRAO = [  # (símbolo, par, E° em V)
    ("Li", "Li⁺/Li", -3.0401), ("Cs", "Cs⁺/Cs", -3.026), ("Rb", "Rb⁺/Rb", -2.98), ("K", "K⁺/K", -2.931), ("Ba", "Ba²⁺/Ba", -2.912),
    ("Sr", "Sr²⁺/Sr", -2.899), ("Ca", "Ca²⁺/Ca", -2.868), ("Na", "Na⁺/Na", -2.71), ("Mg", "Mg²⁺/Mg", -2.372), ("Al", "Al³⁺/Al", -1.662),
    ("Mn", "Mn²⁺/Mn", -1.185), ("Zn", "Zn²⁺/Zn", -0.7618), ("Cr", "Cr³⁺/Cr", -0.74), ("Fe", "Fe²⁺/Fe", -0.44), ("Cd", "Cd²⁺/Cd", -0.40),
    ("Co", "Co²⁺/Co", -0.28), ("Ni", "Ni²⁺/Ni", -0.257), ("Sn", "Sn²⁺/Sn", -0.13), ("Pb", "Pb²⁺/Pb", -0.126), ("H", "2H⁺/H₂", 0.0),
    ("Cu", "Cu²⁺/Cu", 0.337), ("Hg", "Hg₂²⁺/2Hg", 0.7973), ("Ag", "Ag⁺/Ag", 0.7996), ("Pt", "Pt²⁺/Pt", 1.188), ("Au", "Au³⁺/Au", 1.52),
]
SERIE_REATIVIDADE = [s for s, _, _ in POTENCIAIS_PADRAO]
SERIE_NOTA = ("do mais reativo (cede elétrons com mais facilidade) ao menos reativo; o hidrogênio (H) é a referência. Um metal desloca "
              "o cátion de outro que está depois dele. Ordem pelo potencial-padrão de redução E° (25 °C, solução aquosa 1 mol/L): é uma "
              "ordem termodinâmica, por isso o lítio vem primeiro, embora potássio, rubídio e césio reajam mais depressa com a água.")

SOLUBILIDADE = [
    {"id": "alcalinos-amonio", "regra": "Os sais de metais alcalinos (Li⁺, Na⁺, K⁺, Rb⁺, Cs⁺) e de amônio (NH₄⁺) são solúveis em água.",
     "solubilidade": "soluvel", "ions": ["Li+", "Na+", "K+", "Rb+", "Cs+", "NH4+"], "excecoes": []},
    {"id": "nitratos-acetatos", "regra": "Os nitratos (NO₃⁻), acetatos (CH₃COO⁻), cloratos (ClO₃⁻) e percloratos (ClO₄⁻) são solúveis.",
     "solubilidade": "soluvel", "ions": ["NO3-", "CH3COO-", "ClO3-", "ClO4-"], "excecoes": []},
    {"id": "haletos", "regra": "Cloretos, brometos e iodetos são solúveis, exceto os de Ag⁺, Pb²⁺ e Hg₂²⁺ (insolúveis ou pouco solúveis).",
     "solubilidade": "soluvel", "ions": ["Cl-", "Br-", "I-"], "excecoes": ["Ag+", "Pb2+", "Hg2 2+"],
     "nota": "A regra não vale para os fluoretos (F⁻), que seguem o padrão inverso: AgF é solúvel, enquanto CaF₂, MgF₂, SrF₂, BaF₂ e "
             "PbF₂ são pouco solúveis."},
    {"id": "sulfatos", "regra": "Os sulfatos (SO₄²⁻) são solúveis, exceto os de Ba²⁺, Sr²⁺ e Pb²⁺ (insolúveis); os de Ca²⁺, Ag⁺ e Hg₂²⁺ são pouco solúveis.",
     "solubilidade": "soluvel", "ions": ["SO4 2-"], "excecoes": ["Ba2+", "Sr2+", "Pb2+", "Ca2+", "Ag+", "Hg2 2+"]},
    {"id": "hidroxidos", "regra": "Os hidróxidos (OH⁻) são insolúveis, exceto os de metais alcalinos e de amônio; entre os alcalinoterrosos, "
                                  "Ba(OH)₂ é solúvel, Sr(OH)₂ é moderadamente solúvel e Ca(OH)₂ é pouco solúvel (Mg(OH)₂ é praticamente insolúvel).",
     "solubilidade": "insoluvel", "ions": ["OH-"], "excecoes": ["Li+", "Na+", "K+", "Rb+", "Cs+", "NH4+", "Ca2+", "Sr2+", "Ba2+"]},
    {"id": "carbonatos-fosfatos", "regra": "Carbonatos (CO₃²⁻), fosfatos (PO₄³⁻), sulfitos (SO₃²⁻), cromatos (CrO₄²⁻) e oxalatos (C₂O₄²⁻) são insolúveis, exceto os de metais alcalinos e de amônio.",
     "solubilidade": "insoluvel", "ions": ["CO3 2-", "PO4 3-", "SO3 2-", "CrO4 2-", "C2O4 2-"], "excecoes": ["Li+", "Na+", "K+", "Rb+", "Cs+", "NH4+"]},
    {"id": "sulfetos", "regra": "Os sulfetos (S²⁻) são insolúveis, exceto os de metais alcalinos, alcalinoterrosos e de amônio.",
     "solubilidade": "insoluvel", "ions": ["S2-"], "excecoes": ["Li+", "Na+", "K+", "Rb+", "Cs+", "NH4+", "Ca2+", "Sr2+", "Ba2+"]},
    {"id": "oxidos-metalicos", "regra": "Os óxidos metálicos são em geral insolúveis; os de metais alcalinos e de Ca, Sr e Ba reagem com a água formando hidróxidos.",
     "solubilidade": "insoluvel", "ions": ["O2-"], "excecoes": ["Li+", "Na+", "K+", "Rb+", "Cs+", "Ca2+", "Sr2+", "Ba2+"]},
]
SOLUBILIDADE_NOTA = "Regras gerais de ensino, com exceções; solubilidade real depende de temperatura e concentração. Em caso de dúvida, consulte dados medidos."

ACIDOS_FORTES = [
    {"formula": "HCl", "nome": "Ácido clorídrico"}, {"formula": "HBr", "nome": "Ácido bromídrico"},
    {"formula": "HI", "nome": "Ácido iodídrico"}, {"formula": "HNO3", "nome": "Ácido nítrico"},
    {"formula": "H2SO4", "nome": "Ácido sulfúrico", "nota": "forte na 1ª ionização"},
    {"formula": "HClO4", "nome": "Ácido perclórico"}, {"formula": "HClO3", "nome": "Ácido clórico"},
]
BASES_FORTES = [
    {"formula": "LiOH", "nome": "Hidróxido de lítio"}, {"formula": "NaOH", "nome": "Hidróxido de sódio"},
    {"formula": "KOH", "nome": "Hidróxido de potássio"}, {"formula": "RbOH", "nome": "Hidróxido de rubídio"},
    {"formula": "CsOH", "nome": "Hidróxido de césio"}, {"formula": "Ca(OH)2", "nome": "Hidróxido de cálcio", "nota": "pouco solúvel; dissocia-se totalmente o que dissolve"},
    {"formula": "Sr(OH)2", "nome": "Hidróxido de estrôncio", "nota": "moderadamente solúvel"}, {"formula": "Ba(OH)2", "nome": "Hidróxido de bário"},
]

NOMENCLATURA = {
    "prefixosNumericos": [
        {"n": 1, "prefixo": "mono"}, {"n": 2, "prefixo": "di"}, {"n": 3, "prefixo": "tri"}, {"n": 4, "prefixo": "tetra"},
        {"n": 5, "prefixo": "penta"}, {"n": 6, "prefixo": "hexa"}, {"n": 7, "prefixo": "hepta"}, {"n": 8, "prefixo": "octa"},
        {"n": 9, "prefixo": "nona"}, {"n": 10, "prefixo": "deca"}],
    "sufixosAnions": [
        {"sufixo": "-eto", "uso": "ânions monoatômicos e binários", "exemplos": ["cloreto (Cl⁻)", "sulfeto (S²⁻)", "cianeto (CN⁻)"]},
        {"sufixo": "-ato", "uso": "oxiânions com mais oxigênio", "exemplos": ["sulfato (SO₄²⁻)", "nitrato (NO₃⁻)", "carbonato (CO₃²⁻)"]},
        {"sufixo": "-ito", "uso": "oxiânions com menos oxigênio", "exemplos": ["sulfito (SO₃²⁻)", "nitrito (NO₂⁻)"]},
        {"prefixo": "hipo-", "uso": "ainda menos oxigênio (hipo…ito)", "exemplos": ["hipoclorito (ClO⁻)"]},
        {"prefixo": "per-", "uso": "mais oxigênio (per…ato)", "exemplos": ["perclorato (ClO₄⁻)"]}],
    "acidos": [
        {"sufixo": "-ídrico", "uso": "ácidos binários (sem oxigênio)", "exemplos": ["ácido clorídrico (HCl)", "ácido sulfídrico (H₂S)"]},
        {"sufixo": "-ico", "uso": "oxiácidos cujo ânion termina em -ato", "exemplos": ["ácido sulfúrico (H₂SO₄)", "ácido nítrico (HNO₃)"]},
        {"sufixo": "-oso", "uso": "oxiácidos cujo ânion termina em -ito", "exemplos": ["ácido sulfuroso (H₂SO₃)", "ácido nitroso (HNO₂)"]}],
    "radicaisOrganicos": [
        {"n": 1, "radical": "met"}, {"n": 2, "radical": "et"}, {"n": 3, "radical": "prop"}, {"n": 4, "radical": "but"},
        {"n": 5, "radical": "pent"}, {"n": 6, "radical": "hex"}, {"n": 7, "radical": "hept"}, {"n": 8, "radical": "oct"},
        {"n": 9, "radical": "non"}, {"n": 10, "radical": "dec"}],
    "sufixosOrganicos": [
        {"funcao": "alcano", "sufixo": "-ano"}, {"funcao": "alceno", "sufixo": "-eno"}, {"funcao": "alcino", "sufixo": "-ino"},
        {"funcao": "álcool", "sufixo": "-ol"}, {"funcao": "aldeído", "sufixo": "-al"}, {"funcao": "cetona", "sufixo": "-ona"},
        {"funcao": "ácido carboxílico", "sufixo": "-oico", "nota": "ácido …oico (sem acento desde o Acordo Ortográfico de 1990)"}, {"funcao": "amina", "sufixo": "-amina"},
        {"funcao": "amida", "sufixo": "-amida"}, {"funcao": "éster", "sufixo": "-oato de …ila"}],
    "ions": [
        {"formula": "H⁺", "nome": "hidrogênio (hidron; próton); em água, oxônio H₃O⁺", "carga": 1},
        {"formula": "H₃O⁺", "nome": "oxônio (hidrônio, nome tradicional)", "carga": 1},
        {"formula": "Li⁺", "nome": "lítio", "carga": 1}, {"formula": "Na⁺", "nome": "sódio", "carga": 1},
        {"formula": "K⁺", "nome": "potássio", "carga": 1}, {"formula": "NH₄⁺", "nome": "amônio", "carga": 1},
        {"formula": "Ag⁺", "nome": "prata", "carga": 1}, {"formula": "Mg²⁺", "nome": "magnésio", "carga": 2},
        {"formula": "Ca²⁺", "nome": "cálcio", "carga": 2}, {"formula": "Sr²⁺", "nome": "estrôncio", "carga": 2},
        {"formula": "Ba²⁺", "nome": "bário", "carga": 2}, {"formula": "Zn²⁺", "nome": "zinco", "carga": 2},
        {"formula": "Al³⁺", "nome": "alumínio", "carga": 3}, {"formula": "Fe²⁺", "nome": "ferro(II) (ferroso)", "carga": 2},
        {"formula": "Fe³⁺", "nome": "ferro(III) (férrico)", "carga": 3}, {"formula": "Cu⁺", "nome": "cobre(I) (cuproso)", "carga": 1},
        {"formula": "Cu²⁺", "nome": "cobre(II) (cúprico)", "carga": 2}, {"formula": "Pb²⁺", "nome": "chumbo(II)", "carga": 2},
        {"formula": "Sn²⁺", "nome": "estanho(II) (estanoso)", "carga": 2}, {"formula": "Hg²⁺", "nome": "mercúrio(II)", "carga": 2},
        {"formula": "Hg₂²⁺", "nome": "mercúrio(I) (dímero; mercuroso)", "carga": 2},
        {"formula": "F⁻", "nome": "fluoreto", "carga": -1}, {"formula": "Cl⁻", "nome": "cloreto", "carga": -1},
        {"formula": "Br⁻", "nome": "brometo", "carga": -1}, {"formula": "I⁻", "nome": "iodeto", "carga": -1},
        {"formula": "O²⁻", "nome": "óxido", "carga": -2}, {"formula": "S²⁻", "nome": "sulfeto", "carga": -2},
        {"formula": "OH⁻", "nome": "hidróxido", "carga": -1}, {"formula": "CN⁻", "nome": "cianeto", "carga": -1},
        {"formula": "NO₃⁻", "nome": "nitrato", "carga": -1}, {"formula": "NO₂⁻", "nome": "nitrito", "carga": -1},
        {"formula": "SO₄²⁻", "nome": "sulfato", "carga": -2}, {"formula": "SO₃²⁻", "nome": "sulfito", "carga": -2},
        {"formula": "CO₃²⁻", "nome": "carbonato", "carga": -2}, {"formula": "HCO₃⁻", "nome": "hidrogenocarbonato (bicarbonato)", "carga": -1},
        {"formula": "PO₄³⁻", "nome": "fosfato", "carga": -3}, {"formula": "ClO⁻", "nome": "hipoclorito", "carga": -1},
        {"formula": "ClO₃⁻", "nome": "clorato", "carga": -1}, {"formula": "ClO₄⁻", "nome": "perclorato", "carga": -1},
        {"formula": "CH₃COO⁻", "nome": "acetato", "carga": -1}, {"formula": "MnO₄⁻", "nome": "permanganato", "carga": -1},
        {"formula": "CrO₄²⁻", "nome": "cromato", "carga": -2}, {"formula": "Cr₂O₇²⁻", "nome": "dicromato", "carga": -2}],
}

def _fonte_wp(titulo, oldid, cita):
    return {"nome": f"Wikipedia (en), \"{titulo}\" (revisão {oldid}); cita {cita}",
            "url": f"https://en.wikipedia.org/w/index.php?title={titulo.replace(' ', '_')}&oldid={oldid}", "licenca": "CC BY-SA 4.0"}


# Bases pouco solúveis (aviso de saturação no pH; o site lê em calc/contexto.js). `solubilidadeMolL` = solubilidade medida
# convertida para mol por litro (g/L ÷ massa molar; "por 100 mL de água" ≈ por litro de solução diluída: aproximação de ensino);
# `kps` quando a fonte o dá. O site usa `solubilidadeMolL` quando existe (senão a deriva do Kps).
SOLUBILIDADE_BASES = [
    {"formula": "Ca(OH)2", "kps": 5.02e-6, "solubilidadeMolL": round(1.73 / 74.093, 5), "temperaturaC": 20,
     "solubilidadeGL": 1.73, "kpsTemperaturaC": 25,
     "nota": "1,73 g/L a 20 °C; solubilidade retrógrada (diminui com a temperatura: 0,66 g/L a 100 °C). O Kps (25 °C) subestima a "
             "solubilidade medida (atividade ≠ concentração).",
     "fonte": _fonte_wp("Calcium hydroxide", 1379974348, "CRC Handbook of Chemistry and Physics")},
    {"formula": "Mg(OH)2", "kps": 5.61e-12, "solubilidadeMolL": round(0.0064 / 58.3197, 7), "temperaturaC": 25,
     "solubilidadeGL": 0.0064, "kpsTemperaturaC": 25, "nota": "0,00064 g/100 mL a 25 °C (praticamente insolúvel).",
     "fonte": _fonte_wp("Magnesium hydroxide", 1380140030, "CRC Handbook of Chemistry and Physics")},
    {"formula": "Sr(OH)2", "solubilidadeMolL": round(17.7 / 121.63, 4), "temperaturaC": 40, "solubilidadeGL": 17.7,
     "nota": "1,77 g/100 mL a 40 °C (0,41 g/100 mL a 0 °C; 21,83 g/100 mL a 100 °C); a fonte não traz 25 °C. Como a solubilidade "
             "cresce com a temperatura, acima deste valor a solução também está saturada a 25 °C (o aviso nunca é falso; pode faltar "
             "entre o valor de 25 °C e este).",
     "fonte": _fonte_wp("Solubility table", 1351761616, "Patnaik, Handbook of Inorganic Chemicals (2003)")},
    {"formula": "Ba(OH)2", "solubilidadeMolL": round(46.8 / 153.326, 4), "temperaturaC": 25, "solubilidadeGL": round(46.8 / 153.326 * 171.34, 1),
     "nota": "4,68 g de BaO por 100 mL de água a 25 °C (a fonte expressa em BaO), isto é, ≈ 0,305 mol/L de Ba(OH)₂: solúvel.",
     "fonte": _fonte_wp("Barium hydroxide", 1380015778, "CRC Handbook of Chemistry and Physics")},
]

# Produto iônico da água. pKw a 25 °C = 13,997 (CRC, 70ª ed.; 13,99 em Bandura & Lvov 2006, IAPWS); o valor de ensino 14,00 é o
# arredondamento a 25 °C e é o que os cálculos usam (`agua.pKw`). Tabela pKw(T) a 0,1 MPa: 0 °C de Bandura & Lvov (2006);
# 10–50 °C do CRC Handbook 70ª ed. (1990), ambos pela mesma página da Wikipédia. 37 °C não está na fonte (fica fora da tabela).
URL_PKW = "https://en.wikipedia.org/w/index.php?title=Self-ionization_of_water&oldid=1340047012"
PKW_TABELA = [(0, 14.95, "Bandura & Lvov 2006"), (10, 14.535, "CRC 70ª ed."), (20, 14.167, "CRC 70ª ed."), (25, 13.997, "CRC 70ª ed."),
              (30, 13.830, "CRC 70ª ed."), (40, 13.535, "CRC 70ª ed."), (50, 13.262, "CRC 70ª ed.")]
AGUA = {
    "pKw": 14.00, "temperaturaC": 25, "pKw25CPreciso": 13.997,
    "nota": "pKw = 14,00 vale só a 25 °C (água pura, força iônica zero); o valor medido é 13,997. A outras temperaturas use a tabela "
            "pKwPorTemperatura (ex.: 14,95 a 0 °C, neutralidade perto de pH 7,5; 13,26 a 50 °C, perto de pH 6,6).",
    "pKwPorTemperatura": [{"temperaturaC": t, "pKw": v, "referencia": ref} for t, v, ref in PKW_TABELA],
    "fonte": {"nome": "Wikipedia (en), \"Self-ionization of water\" (revisão 1340047012); cita Bandura & Lvov (2006), J. Phys. Chem. "
                      "Ref. Data 35, 15–30, e o CRC Handbook of Chemistry and Physics, 70ª ed. (1990)",
              "url": URL_PKW, "licenca": "CC BY-SA 4.0"},
}


# id -> {nome, unidade, origem, escopo, sinonimos}. `origem` = "<arquivo>.<campo>" do pacote.
PROPRIEDADES = {
    "numeroAtomico": ("Número atômico", "", "elementos.z", "elemento", ["número atômico", "z"]),
    "simbolo": ("Símbolo", "", "elementos.simbolo", "elemento", ["símbolo"]),
    "massaAtomica": ("Massa atômica", "u", "elementos.massaAtomica", "elemento", ["massa atômica", "peso atômico"]),
    "grupo": ("Grupo", "", "elementos.grupo", "elemento", ["grupo", "família"]),
    "periodo": ("Período", "", "elementos.periodo", "elemento", ["período"]),
    "bloco": ("Bloco", "", "elementos.bloco", "elemento", ["bloco"]),
    "categoria": ("Categoria", "", "elementos.categoria", "elemento", ["categoria", "classificação"]),
    "configuracaoEletronica": ("Configuração eletrônica", "", "elementos.configuracaoEletronica", "elemento",
                                ["configuração eletrônica", "distribuição eletrônica"]),
    "eletronegatividade": ("Eletronegatividade (Pauling)", "", "elementos.eletronegatividade", "elemento", ["eletronegatividade"]),
    "raioAtomicoPm": ("Raio atômico (van der Waals)", "pm", "elementos.raioAtomicoPm", "elemento", ["raio atômico", "raio de van der Waals"]),
    "afinidadeEletronicaKJmol": ("Afinidade eletrônica", "kJ/mol", "elementos.afinidadeEletronicaKJmol", "elemento",
                             ["afinidade eletrônica", "eletroafinidade"]),
    "energiaIonizacaoKJmol": ("Energia de ionização", "kJ/mol", "elementos.energiaIonizacaoKJmol", "elemento",
                         ["energia de ionização", "potencial de ionização"]),
    "pontoFusaoK": ("Ponto de fusão", "K", "elementos.pontoFusaoK", "elemento", ["ponto de fusão", "temperatura de fusão"]),
    "pontoEbulicaoK": ("Ponto de ebulição", "K", "elementos.pontoEbulicaoK", "elemento", ["ponto de ebulição", "temperatura de ebulição"]),
    "densidadeKgm3": ("Densidade", "kg/m³", "elementos.densidadeKgm3", "elemento", ["densidade", "massa específica"]),
    "estadoPadrao": ("Estado físico padrão", "", "elementos.estadoPadrao", "elemento", ["estado físico", "estado padrão"]),
    "estadosOxidacao": ("Estados de oxidação", "", "elementos.estadosOxidacao", "elemento", ["estados de oxidação", "nox"]),
    "descoberta": ("Descoberta", "", "elementos.descoberta", "elemento", ["descoberta", "quem descobriu", "quando foi descoberto", "descobriu"]),
    "massaMolar": ("Massa molar", "g/mol", "compostos.massaMolar", "composto", ["massa molar", "massa molecular", "peso molecular"]),
    "massaExata": ("Massa exata (monoisotópica)", "u", "compostos.massaExata", "composto", ["massa exata", "massa monoisotópica"]),
    "formula": ("Fórmula", "", "compostos.formula", "composto", ["fórmula", "fórmula molecular"]),
    "formulaHill": ("Fórmula de Hill", "", "compostos.formulaHill", "composto", ["fórmula de hill"]),
    "smiles": ("SMILES", "", "compostos.smiles", "composto", ["smiles"]),
    "inchiKey": ("InChIKey", "", "compostos.inchiKey", "composto", ["inchikey"]),
    "nomeIupac": ("Nome IUPAC (PubChem)", "", "compostos.nomeIupac", "composto", ["nome iupac", "nomenclatura iupac"]),
    "cas": ("Número CAS", "", "compostos.cas", "composto", ["cas", "número cas"]),
    "xlogp": ("XLogP", "", "compostos.propriedades.xlogp", "composto", ["xlogp", "logp"]),
    "tpsa": ("Área de superfície polar topológica (TPSA)", "Å²", "compostos.propriedades.tpsa", "composto", ["tpsa"]),
    "doadoresH": ("Doadores de ligação de hidrogênio", "", "compostos.propriedades.doadoresH", "composto", ["doadores de hidrogênio"]),
    "aceptoresH": ("Aceptores de ligação de hidrogênio", "", "compostos.propriedades.aceptoresH", "composto", ["aceptores de hidrogênio"]),
    "ligacoesRotaveis": ("Ligações rotáveis", "", "compostos.propriedades.ligacoesRotaveis", "composto", ["ligações rotáveis"]),
    "carga": ("Carga", "e", "compostos.propriedades.carga", "composto", ["carga"]),
    "pictogramas_ghs": ("Pictogramas GHS (classificação harmonizada)", "", "compostos.ghs.pictogramas", "composto", ["pictogramas", "perigos"]),
    "frases_h": ("Frases de perigo H (classificação harmonizada)", "", "compostos.ghs.frasesH", "composto", ["frases h", "advertências de perigo"]),
    "palavra_sinal": ("Palavra de advertência GHS", "", "compostos.ghs.palavraSinal", "composto", ["palavra de advertência"]),
    # propriedades medidas dos compostos (Wikidata, com origem por valor em compostos[].fontesPorPropriedade; DATA_CONTRACT §3.1).
    # Os ids seguem o vocabulário do modelo (`pka`, `solubilidade`: backend/modal/nlu_core.py, api/_lib/vocab.js).
    "solubilidade": ("Solubilidade em água", "g/100 g de água", "compostos.propriedades.solubilidadeAguaG100g", "composto",
                     ["solubilidade", "solubilidade em água", "coeficiente de solubilidade"]),
    "pka": ("pKa", "", "compostos.propriedades.pka", "composto", ["pka", "constante de acidez", "constante de dissociação ácida"]),
    # 17/10/2026 (docs/CALCULADORAS_2026-10-17.md §3): ΔHf° do chembox da Wikipédia en (CC BY-SA 4.0) e, onde falta, do Wikidata (P3078, CC0); base da calculadora de entalpia.
    "entalpiaFormacaoKJmol": ("Entalpia padrão de formação", "kJ/mol", "compostos.propriedades.entalpiaFormacaoKJmol", "composto",
                              ["entalpia de formação", "entalpia padrão de formação", "calor de formação"]),
    # 18/10/2026: ΔGf° e S° do mesmo chembox (já no pacote desde 17/10; agora com id no NLU, nlu_core.PROPRIEDADES)
    "energiaGibbsFormacaoKJmol": ("Energia livre de Gibbs padrão de formação", "kJ/mol", "compostos.propriedades.energiaGibbsFormacaoKJmol", "composto",
                                  ["energia livre de gibbs de formação", "energia de gibbs de formação", "δg de formação", "energia livre padrão de formação"]),
    "entropiaPadraoJmolK": ("Entropia molar padrão", "J/(mol·K)", "compostos.propriedades.entropiaPadraoJmolK", "composto",
                            ["entropia padrão", "entropia molar padrão", "entropia absoluta"]),
    # 18/10/2026: CALCULADA por regra a partir do elemento (sem fonte de dado própria; `origem` nula, `calculado: true`, regra em `calculo`)
    "particulas": ("Prótons, nêutrons e elétrons", "", None, "elemento",
                   ["prótons, nêutrons e elétrons", "número de prótons", "número de nêutrons", "número de massa", "partículas subatômicas",
                    "quantos prótons", "quantos nêutrons"]),
}

# Termoquímica e partículas (18/10/2026). ΔGf° e S° vêm SÓ do chembox (campos `DeltaGf`/`Entropy`; coleta_termo_wikipedia.py): o artigo é o
# sitelink `enwiki` do item do Wikidata do composto (mesmo QID), e o Wikidata não fornece esses dois valores (o P3078 com referência forte vale só para ΔHf°).
NOTA_GIBBS_PT = ("Energia livre de Gibbs padrão de formação (ΔGf°) a 298,15 K, em kJ/mol, com 2 casas: campo DeltaGf do chembox da Wikipédia em inglês "
                 "(CC BY-SA 4.0), no artigo ligado ao item do Wikidata do composto (mesmo QID); o Wikidata não fornece o valor. A fase da medida fica em "
                 "fontesPorPropriedade.condicoes. Substância simples no estado padrão tem ΔGf° = 0 por definição.")
NOTA_ENTROPIA_PT = ("Entropia molar padrão (S°) a 298,15 K, em J/(mol·K), com 2 casas: campo Entropy do chembox da Wikipédia em inglês (CC BY-SA 4.0), "
                    "no artigo ligado ao item do Wikidata do composto (mesmo QID); o Wikidata não fornece o valor. É absoluta (terceira lei), positiva "
                    "também para as substâncias simples; a fase da medida fica em fontesPorPropriedade.condicoes.")
CALCULO_PARTICULAS = {
    "entradas": ["elementos.z", "elementos.massaAtomica"],
    "protons": "z",
    "eletrons": "z - carga",
    "neutrons": "numeroMassa - z",
    "carga": "a da pergunta (íon: Fe2+, Fe²⁺, Fe+2, Cl-); sem carga, átomo neutro (0)",
    "numeroMassa": "o da pergunta (Fe-56, 56Fe, carbono-14); sem ele, massaAtomica arredondada ao inteiro (aproximação)",
    "aproximacao": "sem número de massa na pergunta, nêutrons e número de massa são aproximados: dependem do isótopo",
}
NOTA_PARTICULAS_PT = ("Calculado por regra, sem fonte de dado própria: prótons = Z; elétrons = Z − carga; nêutrons = A − Z. A carga e o número de massa A "
                      "vêm da pergunta (Fe2+, Cl-, Fe-56, carbono-14); sem A, usa-se a massa atômica do pacote arredondada, uma aproximação, porque o "
                      "número de nêutrons depende do isótopo.")

# Campos complementares por id (16/10/2026): a mesma propriedade pode existir em elementos E compostos. `origem`/`escopo` continuam
# como sempre (clientes antigos); `origens`/`escopos` listam todos os lugares; `unidades` dá a unidade de cada origem quando difere;
# `nota` explica a escala ou a definição (exibida em "Sobre os dados").
_PARA_COMPOSTOS = ("pontoFusaoK", "pontoEbulicaoK", "densidadeKgm3", "estadoPadrao")
PROPRIEDADES_EXTRA = {
    **{pid: {"origens": [f"elementos.{pid}", f"compostos.propriedades.{pid}"], "escopos": ["elemento", "composto"]} for pid in _PARA_COMPOSTOS},
    "eletronegatividade": {"nota": "Escala de Pauling, com os valores revisados (Allred, 1961) como no PubChem; livros que usam os valores "
                                   "originais de Pauling diferem em alguns elementos (ex.: W 1,7 × 2,36; Pb 1,8 × 2,33).", "escala": "Pauling"},
    "energiaIonizacaoKJmol": {"nota": "Primeira energia de ionização do átomo neutro em fase gasosa (valor do NIST ASD via Wikidata quando "
                                      "disponível; senão PubChem). Origem de cada valor em elementos[].fontesPorPropriedade."},
    "afinidadeEletronicaKJmol": {"nota": "Do PubChem (o Wikidata não tem a propriedade). Alguns valores diferem das tabelas atuais e vêm "
                                         "com aviso em elementos[].fontesPorPropriedade."},
    "estadoPadrao": {"origens": ["elementos.estadoPadrao", "compostos.propriedades.estadoPadrao"], "escopos": ["elemento", "composto"],
                     "nota": "Nos compostos, derivado a 298,15 K e 1 atm do ponto de fusão e de ebulição do pacote."},
    "solubilidade": {"origens": ["compostos.propriedades.solubilidadeAguaG100g", "compostos.propriedades.solubilidadeAguaGL"],
                     "unidades": {"compostos.propriedades.solubilidadeAguaG100g": "g/100 g de água",
                                  "compostos.propriedades.solubilidadeAguaGL": "g/L"},
                     "nota": "Solubilidade em água (solvente declarado no Wikidata), na temperatura de fontesPorPropriedade.condicoes."},
    "pka": {"origens": ["compostos.propriedades.pka", "compostos.propriedades.pkaValores"],
            "nota": "Menor pKa registrado (primeira dissociação); `pkaValores` traz todos quando há mais de um. Para bases, o Wikidata "
                    "costuma registrar o pKa do ácido conjugado. Ácidos fortes ficam sem pKa."},
    "entalpiaFormacaoKJmol": {"nota": "Entalpia padrão de formação (ΔHf°) a 298,15 K, em kJ/mol (chembox da Wikipédia em inglês; Wikidata P3078 onde o artigo não tem o campo); a fase da medida fica em "
                                      "fontesPorPropriedade.condicoes. Substância simples no estado padrão tem ΔHf° = 0 por definição.",
                              "casasDecimais": 2},
    "energiaGibbsFormacaoKJmol": {"nota": NOTA_GIBBS_PT, "casasDecimais": 2},
    "entropiaPadraoJmolK": {"nota": NOTA_ENTROPIA_PT, "casasDecimais": 2},
    "particulas": {"calculado": True, "calculo": CALCULO_PARTICULAS, "nota": NOTA_PARTICULAS_PT},
}


# Textos do pacote que antes só existiam em português (17/10/2026): `regras.propriedades[id].notaPorIdioma`,
# `elementos[].fontesPorPropriedade[campo].avisoPorIdioma`/`notaPorIdioma` e, nos compostos, `fontesPorPropriedade.estadoPadrao.nomePorIdioma`/
# `metodoPorIdioma`. O campo antigo (`nota`, `aviso`, `nome`, `metodo`) continua em português por compatibilidade. Mesma forma de
# `rotulos`/`sinonimosPorIdioma`: `{ "pt-BR": ..., "en": ..., "es": ..., "de": ..., "fr": ... }`, com `pt-BR` igual ao campo antigo.
# Traduções de agente com o glossário de docs/I18N.md §8 (marcadas `pendente` em `propriedadesRevisao`); os números são os mesmos, só o separador
# decimal muda por idioma; nomes de campo (`pontoFusaoK`, `fontesPorPropriedade`…), "PubChem", "Wikidata", "NIST ASD" e "SaibaTudo Química" não se traduzem.
AVISO_AFINIDADE_PT = ("valor do PubChem possivelmente desatualizado (difere das tabelas atuais; conferência de 11/10/2026); "
                      "o Wikidata não tem a propriedade")
NOTA_ELETRONEGATIVIDADE_PT = ("escala de Pauling com os valores revisados (Allred, 1961), como no PubChem; livros que usam os valores "
                              "originais de Pauling diferem (ex.: W 1,7 × 2,36; Pb 1,8 × 2,33)")
NOME_FONTE_DERIVADA_PT = "derivado (SaibaTudo Química)"
METODO_ESTADO_PADRAO_PT = "pontoFusaoK e pontoEbulicaoK do pacote comparados com 298,15 K (1 atm)"

AVISO_AFINIDADE_I18N = {
    "pt-BR": AVISO_AFINIDADE_PT,
    "en": "PubChem value possibly outdated (differs from current tables; checked on 11 Oct 2026); Wikidata does not have this property",
    "es": "valor de PubChem posiblemente desactualizado (difiere de las tablas actuales; comprobado el 11/10/2026); Wikidata no tiene la propiedad",
    "de": "PubChem-Wert möglicherweise veraltet (weicht von aktuellen Tabellen ab; geprüft am 11.10.2026); Wikidata hat diese Eigenschaft nicht",
    "fr": "valeur de PubChem peut-être périmée (diffère des tableaux actuels ; vérifiée le 11/10/2026) ; Wikidata n'a pas cette propriété",
}
NOTA_ELETRONEGATIVIDADE_I18N = {
    "pt-BR": NOTA_ELETRONEGATIVIDADE_PT,
    "en": "Pauling scale with the revised values (Allred, 1961), as in PubChem; books that use Pauling's original values differ (e.g. W 1.7 × 2.36; Pb 1.8 × 2.33)",
    "es": "escala de Pauling con los valores revisados (Allred, 1961), como en PubChem; los libros que usan los valores originales de Pauling difieren (p. ej., W 1,7 × 2,36; Pb 1,8 × 2,33)",
    "de": "Pauling-Skala mit den revidierten Werten (Allred, 1961), wie in PubChem; Lehrbücher mit den ursprünglichen Pauling-Werten weichen ab (z. B. W 1,7 × 2,36; Pb 1,8 × 2,33)",
    "fr": "échelle de Pauling avec les valeurs révisées (Allred, 1961), comme dans PubChem ; les manuels qui utilisent les valeurs originales de Pauling diffèrent (p. ex. W 1,7 × 2,36 ; Pb 1,8 × 2,33)",
}
NOME_FONTE_DERIVADA_I18N = {
    "pt-BR": NOME_FONTE_DERIVADA_PT, "en": "derived (SaibaTudo Química)", "es": "derivado (SaibaTudo Química)",
    "de": "abgeleitet (SaibaTudo Química)", "fr": "dérivé (SaibaTudo Química)",
}
METODO_ESTADO_PADRAO_I18N = {
    "pt-BR": METODO_ESTADO_PADRAO_PT,
    "en": "pontoFusaoK and pontoEbulicaoK from the package compared with 298.15 K (1 atm)",
    "es": "pontoFusaoK y pontoEbulicaoK del paquete comparados con 298,15 K (1 atm)",
    "de": "pontoFusaoK und pontoEbulicaoK des Pakets, verglichen mit 298,15 K (1 atm)",
    "fr": "pontoFusaoK et pontoEbulicaoK du jeu de données comparés à 298,15 K (1 atm)",
}

# `regras.propriedades[id].nota` por idioma (id -> {idioma: texto}); o pt-BR é a própria `nota` de PROPRIEDADES_EXTRA.
NOTAS_PROPRIEDADES_I18N = {
    "eletronegatividade": {
        "en": "Pauling scale, with the revised values (Allred, 1961) as in PubChem; books that use Pauling's original values differ for some elements (e.g. W 1.7 × 2.36; Pb 1.8 × 2.33).",
        "es": "Escala de Pauling, con los valores revisados (Allred, 1961) como en PubChem; los libros que usan los valores originales de Pauling difieren en algunos elementos (p. ej., W 1,7 × 2,36; Pb 1,8 × 2,33).",
        "de": "Pauling-Skala mit den revidierten Werten (Allred, 1961) wie in PubChem; Lehrbücher mit den ursprünglichen Pauling-Werten weichen bei einigen Elementen ab (z. B. W 1,7 × 2,36; Pb 1,8 × 2,33).",
        "fr": "Échelle de Pauling, avec les valeurs révisées (Allred, 1961) comme dans PubChem ; les manuels qui utilisent les valeurs originales de Pauling diffèrent pour certains éléments (p. ex. W 1,7 × 2,36 ; Pb 1,8 × 2,33)."},
    "energiaIonizacaoKJmol": {
        "en": "First ionization energy of the neutral gas-phase atom (NIST ASD value via Wikidata when available; otherwise PubChem). The origin of each value is in elementos[].fontesPorPropriedade.",
        "es": "Primera energía de ionización del átomo neutro en fase gaseosa (valor del NIST ASD vía Wikidata cuando existe; si no, PubChem). El origen de cada valor está en elementos[].fontesPorPropriedade.",
        "de": "Erste Ionisierungsenergie des neutralen Atoms in der Gasphase (NIST-ASD-Wert über Wikidata, wenn vorhanden; sonst PubChem). Die Herkunft jedes Werts steht in elementos[].fontesPorPropriedade.",
        "fr": "Première énergie d'ionisation de l'atome neutre en phase gazeuse (valeur du NIST ASD via Wikidata quand elle existe ; sinon PubChem). L'origine de chaque valeur figure dans elementos[].fontesPorPropriedade."},
    "afinidadeEletronicaKJmol": {
        "en": "From PubChem (Wikidata does not have this property). Some values differ from current tables and carry a warning in elementos[].fontesPorPropriedade.",
        "es": "De PubChem (Wikidata no tiene la propiedad). Algunos valores difieren de las tablas actuales y llevan un aviso en elementos[].fontesPorPropriedade.",
        "de": "Aus PubChem (Wikidata hat diese Eigenschaft nicht). Einige Werte weichen von aktuellen Tabellen ab und tragen einen Hinweis in elementos[].fontesPorPropriedade.",
        "fr": "De PubChem (Wikidata n'a pas cette propriété). Certaines valeurs diffèrent des tableaux actuels et portent un avertissement dans elementos[].fontesPorPropriedade."},
    "estadoPadrao": {
        "en": "For compounds, derived at 298.15 K and 1 atm from the melting and boiling points in the package.",
        "es": "En los compuestos, derivado a 298,15 K y 1 atm de los puntos de fusión y de ebullición del paquete.",
        "de": "Bei Verbindungen bei 298,15 K und 1 atm aus Schmelz- und Siedepunkt des Pakets abgeleitet.",
        "fr": "Pour les composés, dérivé à 298,15 K et 1 atm du point de fusion et du point d'ébullition du jeu de données."},
    "solubilidade": {
        "en": "Solubility in water (solvent as declared in Wikidata), at the temperature given in fontesPorPropriedade.condicoes.",
        "es": "Solubilidad en agua (disolvente declarado en Wikidata), a la temperatura indicada en fontesPorPropriedade.condicoes.",
        "de": "Löslichkeit in Wasser (in Wikidata angegebenes Lösungsmittel) bei der Temperatur aus fontesPorPropriedade.condicoes.",
        "fr": "Solubilité dans l'eau (solvant déclaré dans Wikidata), à la température indiquée dans fontesPorPropriedade.condicoes."},
    "pka": {
        "en": "Lowest recorded pKa (first dissociation); `pkaValores` has all of them when there is more than one. For bases, Wikidata usually records the pKa of the conjugate acid. Strong acids have no pKa.",
        "es": "Menor pKa registrado (primera disociación); `pkaValores` trae todos cuando hay más de uno. Para las bases, Wikidata suele registrar el pKa del ácido conjugado. Los ácidos fuertes no tienen pKa.",
        "de": "Kleinster erfasster pKs-Wert (erste Dissoziation); `pkaValores` enthält alle Werte, wenn es mehrere gibt. Für Basen erfasst Wikidata meist den pKs-Wert der konjugierten Säure. Starke Säuren haben keinen pKs-Wert.",
        "fr": "Plus petit pKa enregistré (première dissociation) ; `pkaValores` les contient tous quand il y en a plusieurs. Pour les bases, Wikidata enregistre en général le pKa de l'acide conjugué. Les acides forts n'ont pas de pKa."},
    "entalpiaFormacaoKJmol": {
        "en": "Standard enthalpy of formation (ΔHf°) at 298.15 K, in kJ/mol (English Wikipedia chembox; Wikidata P3078 where the article lacks the field); the phase of the measurement is in fontesPorPropriedade.condicoes. An element in its standard state has ΔHf° = 0 by definition.",
        "es": "Entalpía estándar de formación (ΔHf°) a 298,15 K, en kJ/mol (chembox de la Wikipedia en inglés; Wikidata P3078 donde el artículo no tiene el campo); la fase de la medida está en fontesPorPropriedade.condicoes. Una sustancia simple en su estado estándar tiene ΔHf° = 0 por definición.",
        "de": "Standardbildungsenthalpie (ΔHf°) bei 298,15 K in kJ/mol (Chembox der englischen Wikipedia; Wikidata P3078, wo der Artikel das Feld nicht hat); die Phase der Messung steht in fontesPorPropriedade.condicoes. Ein Element im Standardzustand hat per Definition ΔHf° = 0.",
        "fr": "Enthalpie standard de formation (ΔHf°) à 298,15 K, en kJ/mol (chembox de la Wikipédia en anglais ; Wikidata P3078 là où l'article n'a pas le champ) ; la phase de la mesure figure dans fontesPorPropriedade.condicoes. Un corps simple dans son état standard a ΔHf° = 0 par définition."},
    "energiaGibbsFormacaoKJmol": {
        "en": "Standard Gibbs free energy of formation (ΔGf°) at 298.15 K, in kJ/mol, with 2 decimal places: DeltaGf field of the English Wikipedia chembox (CC BY-SA 4.0), in the article linked to the compound's Wikidata item (same QID); Wikidata does not provide the value. The phase of the measurement is in fontesPorPropriedade.condicoes. An element in its standard state has ΔGf° = 0 by definition.",
        "es": "Energía libre de Gibbs estándar de formación (ΔGf°) a 298,15 K, en kJ/mol, con 2 decimales: campo DeltaGf del chembox de la Wikipedia en inglés (CC BY-SA 4.0), en el artículo vinculado al elemento de Wikidata del compuesto (mismo QID); Wikidata no proporciona el valor. La fase de la medida está en fontesPorPropriedade.condicoes. Una sustancia simple en su estado estándar tiene ΔGf° = 0 por definición.",
        "de": "Freie Standardbildungsenthalpie (ΔGf°) bei 298,15 K in kJ/mol mit 2 Nachkommastellen: Feld DeltaGf der Chembox der englischen Wikipedia (CC BY-SA 4.0), im Artikel, der mit dem Wikidata-Objekt der Verbindung verknüpft ist (gleiche QID); Wikidata liefert den Wert nicht. Die Phase der Messung steht in fontesPorPropriedade.condicoes. Ein Element im Standardzustand hat per Definition ΔGf° = 0.",
        "fr": "Enthalpie libre standard de formation (ΔGf°) à 298,15 K, en kJ/mol, avec 2 décimales : champ DeltaGf du chembox de la Wikipédia en anglais (CC BY-SA 4.0), dans l'article lié à l'élément Wikidata du composé (même QID) ; Wikidata ne fournit pas la valeur. La phase de la mesure figure dans fontesPorPropriedade.condicoes. Un corps simple dans son état standard a ΔGf° = 0 par définition."},
    "entropiaPadraoJmolK": {
        "en": "Standard molar entropy (S°) at 298.15 K, in J/(mol·K), with 2 decimal places: Entropy field of the English Wikipedia chembox (CC BY-SA 4.0), in the article linked to the compound's Wikidata item (same QID); Wikidata does not provide the value. It is absolute (third law) and positive, also for elements; the phase of the measurement is in fontesPorPropriedade.condicoes.",
        "es": "Entropía molar estándar (S°) a 298,15 K, en J/(mol·K), con 2 decimales: campo Entropy del chembox de la Wikipedia en inglés (CC BY-SA 4.0), en el artículo vinculado al elemento de Wikidata del compuesto (mismo QID); Wikidata no proporciona el valor. Es absoluta (tercera ley) y positiva, también para las sustancias simples; la fase de la medida está en fontesPorPropriedade.condicoes.",
        "de": "Molare Standardentropie (S°) bei 298,15 K in J/(mol·K) mit 2 Nachkommastellen: Feld Entropy der Chembox der englischen Wikipedia (CC BY-SA 4.0), im Artikel, der mit dem Wikidata-Objekt der Verbindung verknüpft ist (gleiche QID); Wikidata liefert den Wert nicht. Sie ist absolut (dritter Hauptsatz) und positiv, auch für Elemente; die Phase der Messung steht in fontesPorPropriedade.condicoes.",
        "fr": "Entropie molaire standard (S°) à 298,15 K, en J/(mol·K), avec 2 décimales : champ Entropy du chembox de la Wikipédia en anglais (CC BY-SA 4.0), dans l'article lié à l'élément Wikidata du composé (même QID) ; Wikidata ne fournit pas la valeur. Elle est absolue (troisième principe) et positive, aussi pour les corps simples ; la phase de la mesure figure dans fontesPorPropriedade.condicoes."},
    "particulas": {
        "en": "Calculated by rule, with no data source of its own: protons = Z; electrons = Z − charge; neutrons = A − Z. The charge and the mass number A come from the question (Fe2+, Cl-, Fe-56, carbon-14); without A, the package's atomic mass rounded to an integer is used, an approximation, because the number of neutrons depends on the isotope.",
        "es": "Calculado por regla, sin fuente de datos propia: protones = Z; electrones = Z − carga; neutrones = A − Z. La carga y el número de masa A vienen de la pregunta (Fe2+, Cl-, Fe-56, carbono-14); sin A, se usa la masa atómica del paquete redondeada, una aproximación, porque el número de neutrones depende del isótopo.",
        "de": "Per Regel berechnet, ohne eigene Datenquelle: Protonen = Z; Elektronen = Z − Ladung; Neutronen = A − Z. Ladung und Massenzahl A stammen aus der Frage (Fe2+, Cl-, Fe-56, Kohlenstoff-14); ohne A wird die gerundete Atommasse des Pakets verwendet, eine Näherung, denn die Neutronenzahl hängt vom Isotop ab.",
        "fr": "Calculé par règle, sans source de données propre : protons = Z ; électrons = Z − charge ; neutrons = A − Z. La charge et le nombre de masse A viennent de la question (Fe2+, Cl-, Fe-56, carbone 14) ; sans A, on utilise la masse atomique du jeu de données arrondie, une approximation, car le nombre de neutrons dépend de l'isotope."},
}


# Rótulos e sinônimos das propriedades em en/es/de/fr (docs/I18N.md §8: termos fixos de química, não são texto criativo; a
# tradução inicial é de agente e fica marcada "revisao": "pendente" em `propriedades.revisao`). pt-BR vem de PROPRIEDADES.
# id -> {idioma: (rótulo, [sinônimos])}
PROPRIEDADES_I18N = {
    "numeroAtomico": {"en": ("Atomic number", ["atomic number", "z"]), "es": ("Número atómico", ["número atómico", "z"]),
                      "de": ("Ordnungszahl", ["ordnungszahl", "kernladungszahl", "z"]), "fr": ("Numéro atomique", ["numéro atomique", "z"])},
    "simbolo": {"en": ("Symbol", ["symbol"]), "es": ("Símbolo", ["símbolo"]), "de": ("Symbol", ["symbol", "elementsymbol"]),
                "fr": ("Symbole", ["symbole"])},
    "massaAtomica": {"en": ("Atomic mass", ["atomic mass", "atomic weight"]), "es": ("Masa atómica", ["masa atómica", "peso atómico"]),
                     "de": ("Atommasse", ["atommasse", "atomgewicht"]), "fr": ("Masse atomique", ["masse atomique", "poids atomique"])},
    "grupo": {"en": ("Group", ["group", "family"]), "es": ("Grupo", ["grupo", "familia"]), "de": ("Gruppe", ["gruppe", "hauptgruppe"]),
              "fr": ("Groupe", ["groupe", "famille"])},
    "periodo": {"en": ("Period", ["period"]), "es": ("Período", ["período", "periodo"]), "de": ("Periode", ["periode"]),
                "fr": ("Période", ["période"])},
    "bloco": {"en": ("Block", ["block"]), "es": ("Bloque", ["bloque"]), "de": ("Block", ["block"]), "fr": ("Bloc", ["bloc"])},
    "categoria": {"en": ("Category", ["category", "classification"]), "es": ("Categoría", ["categoría", "clasificación"]),
                  "de": ("Kategorie", ["kategorie", "einteilung"]), "fr": ("Catégorie", ["catégorie", "classification"])},
    "configuracaoEletronica": {"en": ("Electron configuration", ["electron configuration", "electronic configuration"]),
                               "es": ("Configuración electrónica", ["configuración electrónica"]),
                               "de": ("Elektronenkonfiguration", ["elektronenkonfiguration"]),
                               "fr": ("Configuration électronique", ["configuration électronique"])},
    "eletronegatividade": {"en": ("Electronegativity (Pauling)", ["electronegativity"]), "es": ("Electronegatividad (Pauling)", ["electronegatividad"]),
                           "de": ("Elektronegativität (Pauling)", ["elektronegativität"]), "fr": ("Électronégativité (Pauling)", ["électronégativité"])},
    "raioAtomicoPm": {"en": ("Atomic radius (van der Waals)", ["atomic radius", "van der waals radius"]),
                      "es": ("Radio atómico (van der Waals)", ["radio atómico", "radio de van der waals"]),
                      "de": ("Atomradius (Van-der-Waals)", ["atomradius", "van-der-waals-radius"]),
                      "fr": ("Rayon atomique (van der Waals)", ["rayon atomique", "rayon de van der waals"])},
    "afinidadeEletronicaKJmol": {"en": ("Electron affinity", ["electron affinity"]), "es": ("Afinidad electrónica", ["afinidad electrónica"]),
                                 "de": ("Elektronenaffinität", ["elektronenaffinität"]), "fr": ("Affinité électronique", ["affinité électronique"])},
    "energiaIonizacaoKJmol": {"en": ("Ionization energy", ["ionization energy", "ionisation energy", "ionization potential"]),
                              "es": ("Energía de ionización", ["energía de ionización", "potencial de ionización"]),
                              "de": ("Ionisierungsenergie", ["ionisierungsenergie", "ionisationsenergie"]),
                              "fr": ("Énergie d'ionisation", ["énergie d'ionisation", "potentiel d'ionisation"])},
    "pontoFusaoK": {"en": ("Melting point", ["melting point", "melting temperature"]), "es": ("Punto de fusión", ["punto de fusión", "temperatura de fusión"]),
                    "de": ("Schmelzpunkt", ["schmelzpunkt", "schmelztemperatur"]), "fr": ("Point de fusion", ["point de fusion", "température de fusion"])},
    "pontoEbulicaoK": {"en": ("Boiling point", ["boiling point", "boiling temperature"]), "es": ("Punto de ebullición", ["punto de ebullición", "temperatura de ebullición"]),
                       "de": ("Siedepunkt", ["siedepunkt", "siedetemperatur"]), "fr": ("Point d'ébullition", ["point d'ébullition", "température d'ébullition"])},
    "densidadeKgm3": {"en": ("Density", ["density", "specific mass"]), "es": ("Densidad", ["densidad", "masa específica"]),
                      "de": ("Dichte", ["dichte"]), "fr": ("Densité", ["densité", "masse volumique"])},
    "estadoPadrao": {"en": ("Standard physical state", ["physical state", "standard state", "state of matter"]),
                     "es": ("Estado físico estándar", ["estado físico", "estado estándar"]),
                     "de": ("Aggregatzustand (Standardbedingungen)", ["aggregatzustand", "standardzustand"]),
                     "fr": ("État physique standard", ["état physique", "état standard"])},
    "estadosOxidacao": {"en": ("Oxidation states", ["oxidation states", "oxidation numbers"]), "es": ("Estados de oxidación", ["estados de oxidación", "números de oxidación"]),
                        "de": ("Oxidationsstufen", ["oxidationsstufen", "oxidationszahlen"]), "fr": ("États d'oxydation", ["états d'oxydation", "nombres d'oxydation"])},
    "descoberta": {"en": ("Discovery", ["discovery", "who discovered", "when was it discovered", "discovered"]),
                   "es": ("Descubrimiento", ["descubrimiento", "quién descubrió", "cuándo fue descubierto", "descubrió"]),
                   "de": ("Entdeckung", ["entdeckung", "wer entdeckte", "wann wurde entdeckt", "entdeckt"]),
                   "fr": ("Découverte", ["découverte", "qui a découvert", "quand a été découvert", "découvert"])},
    "massaMolar": {"en": ("Molar mass", ["molar mass", "molecular mass", "molecular weight"]), "es": ("Masa molar", ["masa molar", "masa molecular", "peso molecular"]),
                   "de": ("Molare Masse", ["molare masse", "molmasse", "molekülmasse", "molekulargewicht"]),
                   "fr": ("Masse molaire", ["masse molaire", "masse moléculaire", "poids moléculaire"])},
    "massaExata": {"en": ("Exact mass (monoisotopic)", ["exact mass", "monoisotopic mass"]), "es": ("Masa exacta (monoisotópica)", ["masa exacta", "masa monoisotópica"]),
                   "de": ("Exakte Masse (monoisotopisch)", ["exakte masse", "monoisotopische masse"]), "fr": ("Masse exacte (monoisotopique)", ["masse exacte", "masse monoisotopique"])},
    "formula": {"en": ("Formula", ["formula", "molecular formula", "chemical formula"]), "es": ("Fórmula", ["fórmula", "fórmula molecular", "fórmula química"]),
                "de": ("Formel", ["formel", "summenformel", "molekülformel", "chemische formel"]), "fr": ("Formule", ["formule", "formule moléculaire", "formule chimique"])},
    "formulaHill": {"en": ("Hill formula", ["hill formula"]), "es": ("Fórmula de Hill", ["fórmula de hill"]), "de": ("Hill-Formel", ["hill-formel"]),
                    "fr": ("Formule de Hill", ["formule de hill"])},
    "smiles": {"en": ("SMILES", ["smiles"]), "es": ("SMILES", ["smiles"]), "de": ("SMILES", ["smiles"]), "fr": ("SMILES", ["smiles"])},
    "inchiKey": {"en": ("InChIKey", ["inchikey"]), "es": ("InChIKey", ["inchikey"]), "de": ("InChIKey", ["inchikey"]), "fr": ("InChIKey", ["inchikey"])},
    "nomeIupac": {"en": ("IUPAC name (PubChem)", ["iupac name", "iupac nomenclature"]), "es": ("Nombre IUPAC (PubChem)", ["nombre iupac", "nomenclatura iupac"]),
                  "de": ("IUPAC-Name (PubChem)", ["iupac-name", "iupac-nomenklatur"]), "fr": ("Nom IUPAC (PubChem)", ["nom iupac", "nomenclature iupac"])},
    "cas": {"en": ("CAS number", ["cas", "cas number", "cas registry number"]), "es": ("Número CAS", ["cas", "número cas"]),
            "de": ("CAS-Nummer", ["cas", "cas-nummer"]), "fr": ("Numéro CAS", ["cas", "numéro cas"])},
    "xlogp": {"en": ("XLogP", ["xlogp", "logp"]), "es": ("XLogP", ["xlogp", "logp"]), "de": ("XLogP", ["xlogp", "logp"]), "fr": ("XLogP", ["xlogp", "logp"])},
    "tpsa": {"en": ("Topological polar surface area (TPSA)", ["tpsa", "polar surface area"]), "es": ("Área de superficie polar topológica (TPSA)", ["tpsa"]),
             "de": ("Topologische polare Oberfläche (TPSA)", ["tpsa"]), "fr": ("Surface polaire topologique (TPSA)", ["tpsa"])},
    "doadoresH": {"en": ("Hydrogen bond donors", ["hydrogen bond donors", "h-bond donors"]), "es": ("Donantes de enlace de hidrógeno", ["donantes de hidrógeno"]),
                  "de": ("Wasserstoffbrücken-Donatoren", ["wasserstoffbrückendonatoren", "h-donatoren"]), "fr": ("Donneurs de liaison hydrogène", ["donneurs d'hydrogène"])},
    "aceptoresH": {"en": ("Hydrogen bond acceptors", ["hydrogen bond acceptors", "h-bond acceptors"]), "es": ("Aceptores de enlace de hidrógeno", ["aceptores de hidrógeno"]),
                   "de": ("Wasserstoffbrücken-Akzeptoren", ["wasserstoffbrückenakzeptoren", "h-akzeptoren"]), "fr": ("Accepteurs de liaison hydrogène", ["accepteurs d'hydrogène"])},
    "ligacoesRotaveis": {"en": ("Rotatable bonds", ["rotatable bonds"]), "es": ("Enlaces rotables", ["enlaces rotables"]),
                         "de": ("Drehbare Bindungen", ["drehbare bindungen", "rotierbare bindungen"]), "fr": ("Liaisons rotatives", ["liaisons rotatives"])},
    "carga": {"en": ("Charge", ["charge"]), "es": ("Carga", ["carga"]), "de": ("Ladung", ["ladung"]), "fr": ("Charge", ["charge"])},
    "pictogramas_ghs": {"en": ("GHS pictograms (harmonised classification)", ["pictograms", "hazards"]),
                        "es": ("Pictogramas GHS (clasificación armonizada)", ["pictogramas", "peligros"]),
                        "de": ("GHS-Piktogramme (harmonisierte Einstufung)", ["piktogramme", "gefahren"]),
                        "fr": ("Pictogrammes SGH (classification harmonisée)", ["pictogrammes", "dangers"])},
    "frases_h": {"en": ("Hazard statements H (harmonised classification)", ["h statements", "hazard statements"]),
                 "es": ("Indicaciones de peligro H (clasificación armonizada)", ["frases h", "indicaciones de peligro"]),
                 "de": ("Gefahrenhinweise H (harmonisierte Einstufung)", ["h-sätze", "gefahrenhinweise"]),
                 "fr": ("Mentions de danger H (classification harmonisée)", ["mentions h", "mentions de danger"])},
    "palavra_sinal": {"en": ("GHS signal word", ["signal word"]), "es": ("Palabra de advertencia GHS", ["palabra de advertencia"]),
                      "de": ("GHS-Signalwort", ["signalwort"]), "fr": ("Mention d'avertissement SGH", ["mention d'avertissement"])},
    "solubilidade": {"en": ("Solubility in water", ["solubility", "water solubility", "solubility in water"]),
                     "es": ("Solubilidad en agua", ["solubilidad", "solubilidad en agua"]),
                     "de": ("Löslichkeit in Wasser", ["löslichkeit", "wasserlöslichkeit"]),
                     "fr": ("Solubilité dans l'eau", ["solubilité", "solubilité dans l'eau"])},
    "pka": {"en": ("pKa", ["pka", "acid dissociation constant"]), "es": ("pKa", ["pka", "constante de acidez"]),
            "de": ("pKs-Wert", ["pka", "pks", "pks-wert", "säurekonstante"]), "fr": ("pKa", ["pka", "constante d'acidité"])},
    "entalpiaFormacaoKJmol": {"en": ("Standard enthalpy of formation", ["enthalpy of formation", "standard enthalpy of formation", "heat of formation"]),
                              "es": ("Entalpía estándar de formación", ["entalpía de formación", "entalpía estándar de formación", "calor de formación"]),
                              "de": ("Standardbildungsenthalpie", ["bildungsenthalpie", "standardbildungsenthalpie", "bildungswärme"]),
                              "fr": ("Enthalpie standard de formation", ["enthalpie de formation", "enthalpie standard de formation", "chaleur de formation"])},
    "energiaGibbsFormacaoKJmol": {
        "en": ("Standard Gibbs free energy of formation", ["standard gibbs free energy of formation", "gibbs free energy of formation", "gibbs energy of formation", "δg of formation"]),
        "es": ("Energía libre de Gibbs estándar de formación", ["energía libre de gibbs de formación", "energía de gibbs de formación", "δg de formación"]),
        "de": ("Freie Standardbildungsenthalpie", ["freie standardbildungsenthalpie", "freie bildungsenthalpie", "gibbs-energie der bildung", "gibbs-bildungsenergie"]),
        "fr": ("Enthalpie libre standard de formation", ["enthalpie libre standard de formation", "enthalpie libre de formation", "énergie de gibbs de formation"])},
    "entropiaPadraoJmolK": {
        "en": ("Standard molar entropy", ["standard molar entropy", "standard entropy", "absolute entropy"]),
        "es": ("Entropía molar estándar", ["entropía molar estándar", "entropía estándar", "entropía absoluta"]),
        "de": ("Molare Standardentropie", ["molare standardentropie", "standardentropie", "absolute entropie"]),
        "fr": ("Entropie molaire standard", ["entropie molaire standard", "entropie standard", "entropie absolue"])},
    "particulas": {
        "en": ("Protons, neutrons and electrons", ["protons, neutrons and electrons", "number of protons", "number of neutrons", "mass number", "subatomic particles", "how many protons", "how many neutrons"]),
        "es": ("Protones, neutrones y electrones", ["protones, neutrones y electrones", "número de protones", "número de neutrones", "número de masa", "partículas subatómicas", "cuántos protones", "cuántos neutrones"]),
        "de": ("Protonen, Neutronen und Elektronen", ["protonen, neutronen und elektronen", "anzahl der protonen", "anzahl der neutronen", "neutronenzahl", "massenzahl", "wie viele protonen", "wie viele neutronen"]),
        "fr": ("Protons, neutrons et électrons", ["protons, neutrons et électrons", "nombre de protons", "nombre de neutrons", "nombre de masse", "particules subatomiques", "combien de protons", "combien de neutrons"])},
}


def propriedades(idiomas=None):
    """Tabela `propriedades` do regras.json: campos de sempre (nome, unidade, origem, escopo, sinonimos — pt-BR) mais `rotulos`,
    `sinonimosPorIdioma` e, onde há `nota`, `notaPorIdioma` ({idioma: ...}) para os idiomas pedidos (pt-BR sempre). Quem não tem
    tradução fica sem a chave."""
    idiomas = [i for i in IDIOMAS if i in (idiomas or IDIOMAS) or i == "pt-BR"]
    out = {}
    for pid, (nome, un, orig, esc, sin) in PROPRIEDADES.items():
        rot, sin_i = {"pt-BR": nome}, {"pt-BR": list(sin)}
        for idioma in idiomas:
            tr = PROPRIEDADES_I18N.get(pid, {}).get(idioma)
            if tr:
                rot[idioma], sin_i[idioma] = tr[0], list(tr[1])
        extra = PROPRIEDADES_EXTRA.get(pid, {})
        out[pid] = {"nome": nome, "unidade": un, "origem": orig, "escopo": esc, "sinonimos": sin, "rotulos": rot, "sinonimosPorIdioma": sin_i,
                    **extra}
        if "nota" in extra:  # `nota` (pt-BR) fica; as outras línguas vão em `notaPorIdioma`, como `rotulos` e `sinonimosPorIdioma`
            out[pid]["notaPorIdioma"] = {"pt-BR": extra["nota"], **{i: NOTAS_PROPRIEDADES_I18N[pid][i] for i in idiomas
                                                                    if i != "pt-BR" and i in NOTAS_PROPRIEDADES_I18N.get(pid, {})}}
    return out


def montar(hoje=None, idiomas=None):
    hoje = hoje or Q.hoje_iso()
    fontes = [
        Q.fonte("Autoria própria do SaibaTudo Química (regras de ensino de química geral)",
                "https://github.com/franciscoaleixoIOT/SaibaTudo", "MIT", hoje),
        Q.fonte("BIPM — SI Brochure (definições de unidades e prefixos do SI; fatos)", "https://www.bipm.org/en/publications/si-brochure",
                "fatos (definições do SI), citados", hoje),
        Q.fonte("IUPAC — Green Book, Quantities, Units and Symbols in Physical Chemistry (símbolos e unidades; fatos)",
                "https://iupac.org/what-we-do/books/greenbook/", "fatos (símbolos e unidades), citados; texto não copiado", hoje),
        Q.fonte("Wikipedia (en), \"Standard electrode potential (data page)\" (potenciais-padrão da série de reatividade; cita Vanýsek, "
                "CRC Handbook)", URL_POTENCIAIS, "CC BY-SA 4.0", hoje),
        *[Q.fonte(b["fonte"]["nome"] + f" — solubilidade de {b['formula']}", b["fonte"]["url"], b["fonte"]["licenca"], hoje)
          for b in SOLUBILIDADE_BASES],
        Q.fonte(AGUA["fonte"]["nome"] + " — pKw(T)", URL_PKW, "CC BY-SA 4.0", hoje),
    ]
    return {
        "versao": SCHEMA,
        "descricao": "Regras e tabelas de apoio: prefixos SI, unidades e fatores, série de reatividade (com E°), solubilidade, solubilidade das "
                     "bases pouco solúveis, pKw(T), ácidos e bases fortes, nomenclatura básica e propriedades suportadas. Autoria própria; "
                     "fatos conforme BIPM/IUPAC e valores de referência citados (Wikipédia CC BY-SA 4.0, com a referência primária).",
        "prefixosSI": [{"nome": n, "simbolo": s, "expoente": e, "fator": float(f"1e{e}")} for n, s, e in PREFIXOS_SI],
        "unidades": UNIDADES,
        "serieReatividadeMetais": {"ordem": SERIE_REATIVIDADE, "nota": SERIE_NOTA, "criterio": "E° (V, 25 °C) crescente",
                                   "potenciais": [{"simbolo": s, "par": par, "E0V": e} for s, par, e in POTENCIAIS_PADRAO],
                                   "fonte": {"nome": "Wikipedia (en), \"Standard electrode potential (data page)\" (revisão 1377006472); cita "
                                                     "Vanýsek, \"Electrochemical Series\", CRC Handbook of Chemistry and Physics",
                                             "url": URL_POTENCIAIS, "licenca": "CC BY-SA 4.0"}},
        "solubilidade": {"regras": SOLUBILIDADE, "nota": SOLUBILIDADE_NOTA},
        "solubilidadeBases": SOLUBILIDADE_BASES,
        "agua": AGUA,
        "acidosFortes": ACIDOS_FORTES,
        "basesFortes": BASES_FORTES,
        "nomenclatura": NOMENCLATURA,
        "coligativas": {"agua": {
            "kbKkgMol": 0.512, "kfKkgMol": 1.86,
            "nota": "Constantes ebulioscópica (Kb) e crioscópica (Kf) da água: ΔTb = Kb·m·i e ΔTf = Kf·m·i, com m em mol/kg e i o fator de van't Hoff. "
                    "Kf é o módulo do abaixamento do ponto de fusão (a fonte em português o escreve como −1,86 °C·kg/mol na convenção ΔTf = Tf(solução) − Tf(solvente)).",
            "fontes": [
                {"nome": "Wikipedia (en): \"Ebullioscopic constant\" (revisão 1344148227) — água: Kb = 0,512 K·kg/mol (tabela de solventes)",
                 "url": "https://en.wikipedia.org/w/index.php?title=Ebullioscopic_constant&oldid=1344148227", "licenca": "CC BY-SA 4.0", "acessadoEm": hoje},
                {"nome": "Wikipedia (pt): \"Propriedades coligativas\" (revisão 70112714) — Kf da água: 1,86 °C·kg/mol (ΔTf = molalidade × Kf × i)",
                 "url": "https://pt.wikipedia.org/w/index.php?title=Propriedades_coligativas&oldid=70112714", "licenca": "CC BY-SA 4.0", "acessadoEm": hoje},
            ]}},
        "eletroquimica": {
            "faradayCmol": 96485,
            "nota": "Constante de Faraday em valor didático arredondado (5 algarismos significativos de 96485,33212 C/mol); o valor exato CODATA 2022 "
                    "(F = N_A·e) está em constantes.json (id F). Eletrólise: Q = I·t e m = M·I·t/(n·F).",
            "fonte": {"nome": "Wikipedia (en): \"Faraday constant\" (revisão 1386614998); CODATA 2022 (NIST) — F = 96485,33212 C/mol (exata, N_A·e)",
                      "url": "https://en.wikipedia.org/w/index.php?title=Faraday_constant&oldid=1386614998", "licenca": "CC BY-SA 4.0", "acessadoEm": hoje}},
        "propriedades": propriedades(idiomas),
        "propriedadesRevisao": {"pt-BR": "humana", **{i: "pendente" for i in IDIOMAS if i != "pt-BR" and i in (idiomas or IDIOMAS)}},
        "fontes": fontes,
    }
