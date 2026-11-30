"""Prepara o reforço de extração de compostos para o NLU da Química."""

import argparse
import hashlib
import json
import random
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

QUESTOES = {
    "pt-BR": (
        "Antes de manusear {c}, quais cuidados aparecem na ficha de segurança?",
        "Estou lendo a embalagem de {c}. Que avisos de perigo devo procurar?",
        "No laboratório didático, quais precauções devo consultar para {c}?",
        "Que informações de segurança a ficha de {c} deve trazer?",
        "Para a atividade de laboratório, preciso localizar os avisos de segurança de {c}.",
        "O rótulo de {c} pode indicar quais riscos de exposição acidental?",
        "Qual valor de massa molar anoto para o composto {c}?",
        "Como interpreto a quantidade em mol de {c} a partir da proporção estequiométrica?",
    ),
    "en": (
        "Before handling {c}, which precautions should I look up on its safety data sheet?",
        "I'm reading the label for {c}. Which hazard warnings should I look for?",
        "What safety precautions are listed for {c} in the teaching lab?",
        "What safety information belongs on the data sheet for {c}?",
        "For my lab assignment, I need to locate the safety warnings for {c}.",
        "Which accidental exposure hazards might the label for {c} call out?",
        "What molar mass should I record for the compound {c}?",
        "How should I interpret the amount of {c} in moles from its stoichiometric ratio?",
    ),
    "es": (
        "Antes de manipular {c}, ¿qué precauciones debo consultar en la ficha de seguridad?",
        "Estoy leyendo la etiqueta de {c}. ¿Qué advertencias de peligro debo buscar?",
        "¿Qué precauciones aparecen para {c} en un laboratorio didáctico?",
        "¿Qué información de seguridad debe incluir la ficha de {c}?",
        "Para la práctica de laboratorio, necesito localizar las advertencias de seguridad de {c}.",
        "¿Qué riesgos por exposición accidental puede indicar la etiqueta de {c}?",
        "¿Qué masa molar debo anotar para el compuesto {c}?",
        "¿Cómo interpreto la cantidad en moles de {c} a partir de la proporción estequiométrica?",
    ),
    "de": (
        "Welche Schutzmaßnahmen stehen im Sicherheitsdatenblatt zu {c}?",
        "Ich lese das Etikett für {c}. Auf welche Gefahrenhinweise sollte ich achten?",
        "Welche Vorsichtsmaßnahmen gelten für {c} im Schülerlabor?",
        "Welche Sicherheitsinformationen gehören auf das Datenblatt zu {c}?",
        "Für den Laborunterricht suche ich die Sicherheitshinweise für {c}.",
        "Auf welche Gefahren bei versehentlichem Kontakt weist das Etikett für {c} hin?",
        "Welche molare Masse soll ich für die Verbindung {c} eintragen?",
        "Wie interpretiere ich die Stoffmenge von {c} anhand des stöchiometrischen Verhältnisses?",
    ),
    "fr": (
        "Avant de manipuler {c}, quelles précautions sont indiquées sur la fiche de sécurité ?",
        "Je lis l'étiquette pour {c}. Quelles mentions de danger faut-il chercher ?",
        "Quelles précautions consulter pour {c} dans un laboratoire scolaire ?",
        "Quelles informations de sécurité figurent sur la fiche de {c} ?",
        "Pour le cours de laboratoire, je cherche les consignes de sécurité pour {c}.",
        "Quels risques d'exposition accidentelle l'étiquette pour {c} peut-elle signaler ?",
        "Quelle masse molaire dois-je noter pour le composé {c} ?",
        "Comment interpréter la quantité en moles de {c} à partir du rapport stœchiométrique ?",
    ),
}
COMPOSTOS = {
    "pt-BR": ("água sanitária", "etanol", "bicarbonato de sódio", "acetona",
              "carbonato de cálcio", "glicerol", "ácido cítrico", "cloreto de sódio"),
    "en": ("bleach", "ethanol", "sodium bicarbonate", "acetone",
           "calcium carbonate", "glycerol", "citric acid", "sodium chloride"),
    "es": ("lejía", "etanol", "bicarbonato de sodio", "acetona",
           "carbonato de calcio", "glicerol", "ácido cítrico", "cloruro de sodio"),
    "de": ("Bleichlauge", "Ethanol", "Natriumhydrogencarbonat", "Aceton",
           "Calciumcarbonat", "Glycerin", "Zitronensäure", "Natriumchlorid"),
    "fr": ("eau de Javel", "éthanol", "bicarbonate de sodium", "acétone",
           "carbonate de calcium", "glycérol", "acide citrique", "chlorure de sodium"),
}

SEGURANCA_MULTIPLA = {
    "pt-BR": (
        "A ficha de {c} manda manter o frasco separado de {d}. Qual aviso explica isso?",
        "Quais cuidados são indicados para {c} se também houver {d} no laboratório?",
        "Tem {d} na bancada. Quero localizar os avisos de perigo de {c}.",
        "Pq o rótulo de {c} diz para não combinar com {d}?",
    ),
    "en": (
        "The safety sheet for {c} says to keep it separate from {d}. Which warning explains that?",
        "What precautions are listed for {c} when {d} is also present in the lab?",
        "There is {d} nearby. I need to look up the hazard warnings for {c}.",
        "What is the reason for the label warning against combining {c} with {d}?",
    ),
    "es": (
        "La ficha de {c} indica que se mantenga separado de {d}. ¿Qué advertencia lo explica?",
        "¿Qué precauciones corresponden a {c} si también hay {d} en el laboratorio?",
        "En la mesa hay {d}. Quiero consultar las advertencias de peligro de {c}.",
        "¿A qué se debe la advertencia de no combinar {c} con {d}?",
    ),
    "de": (
        "Das Sicherheitsdatenblatt zu {c} nennt einen Hinweis: getrennt von {d} lagern. Was bedeutet er?",
        "Welche Vorsichtsmaßnahmen gelten für {c}, wenn auch {d} im Labor vorhanden ist?",
        "Auf dem Tisch steht {d}. Ich suche die Gefahrenhinweise für {c}.",
        "Was bedeutet der Warnhinweis gegen den Kontakt von {c} mit {d}?",
    ),
    "fr": (
        "La fiche de {c} demande de le garder séparé de {d}. Quelle mention explique cela ?",
        "Quelles précautions concernent {c} si {d} est également présent dans le laboratoire ?",
        "Il y a {d} sur la paillasse. Je cherche les mentions de danger de {c}.",
        "Que signifie l'avertissement sur le contact entre {c} et {d} ?",
    ),
}
SEGURANCA_BREVE = {
    "pt-BR": ("{c} é perigoso?", "{c} pega fogo?", "Qual o risco do {c}?"),
    "en": ("Any hazards from {c}?", "Is {c} flammable?", "What dangers does {c} pose?"),
    "es": ("¿Presenta algún riesgo {c}?", "¿{c} puede arder?", "¿Qué peligros tiene {c}?"),
    "de": ("Ist {c} bedenklich?", "Kann {c} brennen?", "Welche Gefahr geht von {c} aus?"),
    "fr": ("Un danger avec {c} ?", "{c} peut-il prendre feu ?", "Quels risques présente {c} ?"),
}
NOMES_BREVES = {
    "pt-BR": ("pedra-ume", "melamina", "acetanilida", "bórax", "calcita", "óleo mineral"),
    "en": ("alum", "melamine", "acetanilide", "borax", "calcite", "mineral oil"),
    "es": ("alumbre", "melamina", "acetanilida", "bórax", "calcita", "aceite mineral"),
    "de": ("Alaun", "Melamin", "Acetanilid", "Borax", "Calcit", "Mineralöl"),
    "fr": ("alun", "mélamine", "acétanilide", "borax", "calcite", "huile minérale"),
}


def exemplo(instruction, idioma, pergunta, intent, composto):
    return dict(instruction=instruction, input=pergunta,
                output=json.dumps(dict(intent=intent, composto=composto), ensure_ascii=False),
                app="quimica", idioma=idioma, intent=intent)


def criar_exemplos(instruction):
    for idioma, (*seguranca, massa, estequiometria) in QUESTOES.items():
        compostos = COMPOSTOS[idioma]
        for intent, moldes, alvos in (
            ("SEGURANCA", seguranca, compostos),
            ("MASSA_MOLAR", (massa,), (*compostos[1:], "CaCO3")),
            ("ESTEQUIOMETRIA", (estequiometria,), ("CO2", "H2O", "CaCO3", "NaCl")),
        ):
            for molde in moldes:
                for composto in alvos:
                    yield exemplo(instruction, idioma, molde.format(c=composto), intent, composto)


def criar_exemplos_multiplos(instruction):
    for idioma, moldes in SEGURANCA_MULTIPLA.items():
        nomes = COMPOSTOS[idioma]
        for molde in moldes:
            for primario, secundario in zip(nomes, nomes[3:] + nomes[:3], strict=True):
                pergunta = molde.format(c=primario, d=secundario)
                yield exemplo(instruction, idioma, pergunta, "SEGURANCA", primario)
        for molde in SEGURANCA_BREVE[idioma]:
            for nome in NOMES_BREVES[idioma]:
                yield exemplo(instruction, idioma, molde.format(c=nome), "SEGURANCA", nome)


def chave(texto):
    return " ".join(unicodedata.normalize("NFKC", texto).casefold().split())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--anterior", type=Path, required=True)
    parser.add_argument("--golden", type=Path, required=True)
    parser.add_argument("--holdout", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--multiplas-substancias", action="store_true")
    args = parser.parse_args()

    congelados = {}
    reservadas = set()
    for nome, caminho, total in (("golden", args.golden, 984), ("holdout", args.holdout, 2538)):
        blob = caminho.read_bytes()
        casos = json.loads(blob)["cases"]
        if len(casos) != total:
            raise ValueError(f"Contagem inesperada de casos em {caminho}")
        congelados[nome] = dict(casos=len(casos), sha256=hashlib.sha256(blob).hexdigest())
        reservadas.update(chave(c["q"]) for c in casos)

    anterior_blob = args.anterior.read_bytes()
    anterior = json.loads(anterior_blob)
    instruction = next(caso["instruction"] for caso in anterior if caso["app"] == "quimica")
    novos = list(criar_exemplos(instruction))
    if args.multiplas_substancias:
        novos = random.Random(4703).sample(novos, 90) + list(criar_exemplos_multiplos(instruction))
    novas_perguntas = {chave(caso["input"]) for caso in novos}
    if len(novas_perguntas) != len(novos) or novas_perguntas & reservadas:
        raise ValueError("Reforço contém pergunta repetida ou reservada.")

    grupos = defaultdict(list)
    vistos = reservadas | novas_perguntas
    for caso in anterior:
        pergunta = chave(caso["input"])
        if pergunta not in vistos:
            grupos[caso["app"], caso.get("idioma"), caso.get("intent")].append(caso)
            vistos.add(pergunta)
    rng = random.Random(2026)
    replay = [caso for grupo in grupos.values() for caso in rng.sample(grupo, min(2, len(grupo)))]
    treino = replay + novos
    rng.shuffle(treino)
    blob = json.dumps(treino, ensure_ascii=False, indent=2).encode()
    manifesto = dict(
        treino=dict(casos=len(treino), sha256=hashlib.sha256(blob).hexdigest()),
        anterior=dict(casos=len(anterior), sha256=hashlib.sha256(anterior_blob).hexdigest()),
        novos=dict(Counter(c["intent"] for c in novos)),
        replay=dict(Counter(c["app"] for c in replay)),
        reservados=congelados,
    )
    args.out.mkdir(parents=True, exist_ok=False)
    (args.out / "train.json").write_bytes(blob)
    (args.out / "manifesto.json").write_text(json.dumps(manifesto, indent=2), encoding="utf-8")
    print(json.dumps(manifesto, ensure_ascii=False))


if __name__ == "__main__":
    main()
