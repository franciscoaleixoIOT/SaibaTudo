# -*- coding: utf-8 -*-
"""
Textos da Wikipédia (pt, en, es, de, fr) e do Wikilivros (Wikibooks) em português, CC BY-SA 4.0, pela API de ações da
Wikimedia (`/w/api.php`, requisições em série, 1 req/s por host, `User-Agent` com contato; ver robots.EXCECOES).

Wikipédia em português: introdução (seção 0) via `prop=extracts&exintro&explaintext`. Artigos escolhidos por:
  1. os 118 elementos (título do artigo = sitelink ptwiki do item do elemento no Wikidata);
  2. os compostos do núcleo que têm artigo: primeiro os FIXADOS — os que já estão no pacote publicado mais os da semente
     versionada `artigos_compostos_semente.json` (lista do pacote de 07/12/2026; decisão do mantenedor de 12/12/2026: a lista é a
     união das duas, sem repetição) —, se o composto continua no pacote, o artigo ainda existe e a licença do trecho continua
     valendo; depois, só se os fixados não chegarem a MAX_COMPOSTOS, os de mais sitelinks (`escolher_compostos`; o ranking de
     sitelinks muda toda semana e artigo publicado não pode ser trocado por isso). Nunca mais do que TETO_COMPOSTOS;
  3. conceitos: cada `chave` de cada tema de `dataset/topicos.json` (título exato; se não existir ou for página de
     desambiguação, a busca `list=search` e o melhor resultado relevante) e uma lista fixa de títulos (FIXOS_CONCEITOS).
Wikipédia nos outros idiomas (docs/I18N.md §4): os MESMOS artigos, escolhidos pelo item do Wikidata — sitelink `<lang>wiki`
dos 118 elementos, dos compostos do pacote (até MAX_COMPOSTOS, com a mesma regra de manter os publicados) e dos conceitos resolvidos em português
(item do artigo pt -> artigo no idioma). Nada de busca nem de tradução: o texto é o original do artigo naquele idioma,
com `idioma`, `fonte` "Wikipedia (en)" etc., `url`/`urlArtigo` do próprio wiki e `textoPt` ausente.
Wikilivros: só em português; livros "Introdução à Química", "Química Orgânica" e "Química inorgânica" (sem exercícios).

Cada trecho guarda `url` (permalink com oldid), `urlArtigo`, `revisao` (revid) e, para conceitos, `tema`.
"""
import json
import re
import urllib.parse
from pathlib import Path

import coleta_textos as T
import quimica_util as Q
from common import IDIOMAS, WIKI_POR_IDIOMA

API_WP = "https://pt.wikipedia.org/w/api.php"
API_WB = "https://pt.wikibooks.org/w/api.php"
NOME_WP = "Wikipédia em português"
NOME_WB = "Wikilivros em português"
# nome da fonte por idioma do projeto (igual a fontes.NOME_WIKIPEDIA)
NOME_WP_POR_IDIOMA = {"pt-BR": NOME_WP, "en": "Wikipedia (en)", "es": "Wikipedia (es)", "de": "Wikipedia (de)", "fr": "Wikipedia (fr)"}
LICENCA = "CC BY-SA 4.0"
LOTE_TITULOS = 20
MAX_COMPOSTOS = 500  # alvo do ranking: vaga só é preenchida por sitelinks enquanto houver menos artigos de compostos do que isto
# teto rígido de artigos de compostos por idioma. Comporta a união da lista de 07/12/2026 (semente) com a publicada em 11/12/2026:
# pt 745, en 748, es 704, de 738, fr 735. Acima do teto, os fixados de menos sitelinks ficam fora.
TETO_COMPOSTOS = 750
SEMENTE = Path(__file__).resolve().parent / "artigos_compostos_semente.json"


def api_wikipedia(idioma="pt-BR"):
    return f"https://{WIKI_POR_IDIOMA[idioma]}.wikipedia.org/w/api.php"


def host_wikipedia(idioma="pt-BR"):
    return f"{WIKI_POR_IDIOMA[idioma]}.wikipedia.org"

LIVROS_WIKILIVROS = [
    "Introdução à Química", "Química Orgânica", "Química inorgânica",
    "Química", "Bioquímica", "Curso de termodinâmica",
]

FIXOS_CONCEITOS = [
    "Química", "Matéria", "Átomo", "Molécula", "Elemento químico", "Substância química", "Composto químico", "Isótopo",
    "Íon", "Tabela periódica", "Número atómico", "Massa atómica", "Configuração electrónica", "Orbital atómico",
    "Modelo atómico de Bohr", "Mecânica quântica", "Ligação química", "Ligação iónica", "Ligação covalente",
    "Ligação metálica", "Ligação de hidrogénio", "Forças intermoleculares", "Regra do octeto", "Geometria molecular",
    "Número de oxidação", "Mol", "Constante de Avogadro", "Massa molar", "Estequiometria", "Reação química",
    "Equação química", "Reagente limitante", "Lei de conservação da massa", "Gás ideal", "Lei de Boyle-Mariotte",
    "Teoria cinética dos gases", "Solução (química)", "Solubilidade", "Concentração (química)", "Propriedade coligativa",
    "Osmose", "Ácido", "Base (química)", "Sal (química)", "Óxido", "pH", "Titulação", "Solução tampão", "Equilíbrio químico",
    "Princípio de Le Chatelier", "Termoquímica", "Entalpia", "Entropia", "Energia livre de Gibbs", "Cinética química",
    "Catalisador", "Energia de ativação", "Eletroquímica", "Eletrólise", "Pilha eletroquímica", "Corrosão",
    "Radioatividade", "Fissão nuclear", "Fusão nuclear", "Química orgânica", "Hidrocarboneto", "Alcano", "Alceno", "Alcino",
    "Álcool", "Aldeído", "Cetona", "Éster", "Ácido carboxílico", "Amina", "Isomeria", "Polímero", "Petróleo", "Carboidrato",
    "Lipídio", "Proteína", "Aminoácido", "Ácido nucleico", "Cromatografia", "Destilação", "Espectroscopia",
    "Química analítica", "Química inorgânica", "Química verde", "Alquimia", "História da química",
    # títulos exigidos por pares de conceito escritos à mão em dataset/conceitos/ (slug confere 1:1)
    "Sólido", "Solução aquosa", "Reação ácido–base", "Reação de Bosch", "Dispersão de Rayleigh",
    "Açúcar redutor", "Ânion enolato",
    # misturas clássicas, reagentes analíticos, reações nomeadas e processos industriais (CC BY-SA 4.0)
    "Água régia", "Água pesada", "Água dura", "Água de cal", "Solução piranha", "Gelo seco",
    "Peróxido de hidrogênio", "Hidróxido de sódio", "Ácido clorídrico", "Ácido nítrico", "Ácido sulfúrico",
    "Ácido acético", "Ácido fosfórico", "Ácido fluorídrico", "Ácido bórico", "Bicarbonato de sódio", "Hipoclorito de sódio",
    "Permanganato de potássio", "Dicromato de potássio", "Nitrato de prata", "Sulfato de cobre(II)", "Óxido de cálcio",
    "Solução de Fehling", "Reagente de Tollens", "Reagente de Benedict", "Reagente de Grignard",
    "Indicador ácido-base", "Fenolftaleína", "Papel de tornassol",
    "Processo Haber-Bosch", "Processo Ostwald", "Processo Solvay", "Processo de contato",
    "Saponificação", "Esterificação", "Fermentação", "Combustão",
    "Oxirredução", "Neutralização", "Precipitação (química)", "Hidrólise", "Pirólise", "Craqueamento",
    "Polimerização", "Vulcanização", "Galvanização", "Anodização", "Eletroforese", "Calorimetria",
    "Espectrometria de massa", "Ressonância magnética nuclear", "Cristalografia", "Efeito estufa", "Chuva ácida",
    "Camada de ozônio", "Bateria de íon-lítio", "Célula a combustível", "Coloide", "Emulsão", "Suspensão (química)",
    "Liga metálica", "Aço", "Catálise", "Equação de Nernst", "Lei de Hess",
    # química orgânica avançada e mecanismos (currículo Clayden / Solomons / March -> Wikipédia CC BY-SA 4.0)
    "Carbocátion", "Carbânion", "Radical livre", "Carbeno", "Reação de transposição",
    "Reação de Diels-Alder", "Reação de Friedel-Crafts", "Reação de Wittig", "Reação de Cannizzaro",
    "Condensação aldólica", "Ozonólise", "Hidrogenação", "Halogenação", "Nitração", "Sulfonação",
    "Tautomeria", "Hiperconjugação", "Impedimento estérico", "Análise retrossintética", "Quiralidade (química)",
    "Enantiômero", "Diastereoisómero", "Aromaticidade", "Regra de Hückel",
    # físico-química, termodinâmica e espectroscopia (currículo Atkins / Levine / Green Book -> Wikipédia CC BY-SA 4.0)
    "Gás real", "Equação de van der Waals", "Energia livre de Helmholtz", "Ciclo de Carnot",
    "Equação de Clausius-Clapeyron", "Fugacidade", "Atividade (química)", "Efeito Joule-Thomson",
    "Termodinâmica estatística", "Distribuição de Maxwell-Boltzmann", "Tensão superficial", "Adsorção",
    "Modelo de adsorção de Langmuir", "Difusão", "Viscosidade", "Fotoquímica", "Fluorescência", "Fosforescência",
    "Espectroscopia Raman", "Espectroscopia no infravermelho", "Espectroscopia ultravioleta-visível",
    "Lei de Beer-Lambert", "Função de onda", "Equação de Schrödinger", "Princípio da incerteza de Heisenberg",
    # inorgânica, estado sólido, analítica e bioquímica (currículo Miessler / Weller / CRC -> Wikipédia CC BY-SA 4.0)
    "Química organometálica", "Teoria do campo cristalino", "Teoria do campo ligante", "Série espectroquímica",
    "Efeito Jahn-Teller", "Teoria de bandas", "Supercondutividade", "Semicondutor", "Zeólita",
    "Grafeno", "Fulereno", "Alotropia", "Metalurgia", "Gravimetria (química)", "Potenciometria",
    "Espectrofotometria", "Cromatografia líquida de alta eficiência", "Cromatografia gasosa",
    "Recristalização", "Extração líquido-líquido", "Liofilização", "Centrifugação",
    "Fotossíntese", "Respiração celular", "Glicólise", "Ciclo de Krebs", "Trifosfato de adenosina", "Enzima",
    # química analítica clássica e instrumental (currículo Skoog / Vogel -> Wikipédia CC BY-SA 4.0)
    "Espectroscopia de absorção atômica", "Espectrometria de emissão óptica", "Plasma acoplado indutivamente",
    "Cromatografia em camada delgada", "Cromatografia de exclusão por tamanho", "Cromatografia de troca iônica",
    "Eletroforese capilar", "Voltamperometria", "Polarografia", "Coulometria", "Condutimetria",
    "Titulação ácido-base", "Titulação de complexação", "Ácido etilenodiaminotetracético", "Titulação de oxirredução",
    "Titulação de precipitação", "Teste de chama", "Análise qualitativa", "Análise quantitativa",
    "Curva de calibração", "Limite de detecção", "Padrão primário", "Eletrodo de vidro", "Eletrodo padrão de hidrogênio",
    "Efeito do íon comum", "Equilíbrio de solubilidade", "Difração de raios X", "Termogravimetria",
    "Calorimetria exploratória diferencial", "Autoionização da água", "Teoria HSAB", "Reação de eliminação",
    # bioquímica (currículo Lehninger -> Wikipédia CC BY-SA 4.0)
    "Peptídeo", "Ligação peptídica", "Estrutura de proteínas", "Desnaturação", "Cinética enzimática",
    "Cinética de Michaelis-Menten", "Inibição enzimática", "Coenzima", "Vitamina", "Nucleotídeo",
    "Ácido desoxirribonucleico", "Ácido ribonucleico", "Membrana plasmática", "Fosfolipídio",
    "Gliconeogênese", "Via das pentoses-fosfato", "Glicogênio", "Beta-oxidação", "Ciclo da ureia",
    "Fosforilação oxidativa", "Cadeia respiratória", "ATP sintase", "Hemoglobina", "Clorofila",
    "Química bioinorgânica",
    # química ambiental e energia (currículo Colin Baird -> Wikipédia CC BY-SA 4.0)
    "Química ambiental", "Química atmosférica", "Smog fotoquímico", "Clorofluorocarboneto", "Aquecimento global",
    "Sequestro de carbono", "Economia do hidrogênio", "Biocombustível", "Biodiesel", "Célula solar",
    "Pesticida", "Dibenzodioxinas policloradas", "Bifenilpoliclorado", "Poluentes orgânicos persistentes", "Metal pesado",
    "Eutrofização", "Demanda bioquímica de oxigênio", "Dureza da água", "Dessalinização", "Osmose reversa",
    "Tratamento de água", "Tratamento de esgoto", "Microplástico", "Radônio",
    # polímeros e materiais (currículo Rudin / Weller -> Wikipédia CC BY-SA 4.0)
    "Copolímero", "Termoplástico", "Termofixos", "Elastômero", "Fibra sintética", "Transição vítrea",
    "Polietileno", "Polipropileno", "Poliestireno", "Policloreto de vinila", "Politetrafluoretileno",
    "Politereftalato de etileno", "Poliamida", "Poliuretano", "Silicone", "Biopolímero",
    "Nanomaterial", "Nanotubo de carbono", "Cimento", "Vidro", "Cerâmica", "Fibra óptica",
    # processos químicos industriais e segurança laboratorial (currículo Shreve / Prudent Practices -> Wikipédia CC BY-SA 4.0)
    "Processo Hall-Héroult", "Processo cloro-álcali", "Indústria petroquímica", "Refino de petróleo",
    "Fertilizante", "Corante", "Pigmento", "Surfactante", "Sabão", "Detergente", "Celulose",
    "Capela de laboratório", "Equipamento de proteção individual",
    "Sistema Globalmente Harmonizado de Classificação e Rotulagem de Produtos Químicos",
    "FISPQ",
    # ciência e engenharia dos materiais (currículo Callister -> Wikipédia CC BY-SA 4.0)
    "Ciência dos materiais", "Defeito cristalino", "Lei de Fick", "Ensaio de tração", "Módulo de Young",
    "Dureza", "Tenacidade", "Ductilidade", "Fadiga de materiais", "Fluência",
    "Tratamento térmico", "Têmpera", "Recozimento", "Revenimento", "Aço inoxidável", "Ferro fundido",
    "Bronze", "Latão", "Material compósito", "Fibra de carbono", "Proteção catódica", "Passivação",
    "Corrosão galvânica", "Dopagem eletrônica", "Condutividade térmica", "Dilatação térmica",
    "Ferromagnetismo", "Paramagnetismo", "Diamagnetismo", "Piezoeletricidade", "Biomaterial", "Luminescência",
    # química nuclear e radioquímica
    "Química nuclear", "Radioquímica", "Datação radiométrica", "Ciclo do combustível nuclear", "Resíduo radioativo",
    "Radiofármaco", "Radiofarmácia", "Actinídeo", "Terras-raras", "Elemento transurânico", "Ilha de estabilidade",
    # físico-química computacional, organometálica e catálise
    "Teoria do funcional da densidade", "Química computacional", "Quimioinformática", "Ferroceno", "Reação de acoplamento",
    "Metátese de olefina", "Catálise heterogênea", "Metaloproteína", "Centro de ferro-enxofre",
    # química verde, energia e materiais avançados
    "Eficiência atômica", "Líquido iônico", "Fluido supercrítico", "Bateria de estado sólido", "Supercapacitor",
    "Nanopartícula", "Ponto quântico", "Estrutura metalorgânica", "Cristal líquido", "Aerogel", "Hidrogel", "Micela",
    "Potencial zeta", "Reologia", "Polímero condutor", "Deposição química em fase vapor", "Litografia", "Galvanoplastia",
    "Biogás", "Biomassa", "Gás de síntese",
    # química aplicada
    "Química supramolecular", "Química medicinal", "Química alimentar", "Reação de Maillard", "Química forense",
    "Toxicologia", "Produto natural", "Alcaloide", "Terpeno", "Flavonoide", "Óleo essencial", "Química do solo",
    "Argila", "Geoquímica", "Astroquímica", "Operação unitária", "Balanço de massa", "Reator químico", "Luminol",
    "Ciência arqueológica", "Microfluido", "Biossensores",
]

_STOP = {"para", "como", "entre", "sobre", "pela", "pelo", "dos", "das", "com", "uma", "que"}


# --------------------------------------------------------------------------------------------- API
def api(http, base, params):
    p = {"format": "json", "formatversion": "2"}
    p.update(params)
    r = http.get(base, params=p, cabecalhos={"Accept": "application/json"})
    if r.status != 200:
        raise RuntimeError(f"API Wikimedia devolveu HTTP {r.status}")
    return r.json()


def slug(titulo):
    t = Q.strip_accents(titulo).lower()
    t = re.sub(r"[^a-z0-9]+", "-", t).strip("-")
    return t or "sem-titulo"


def paginas_intro(http, titulos, idioma="pt-BR"):
    """{título pedido: página | None}. Segue normalizações e redirecionamentos; página = dict da API (com `pageprops.wikibase_item`,
    o QID do artigo, usado para achar o mesmo artigo nos outros idiomas)."""
    saida = {}
    for i in range(0, len(titulos), LOTE_TITULOS):
        lote = titulos[i:i + LOTE_TITULOS]
        d = api(http, api_wikipedia(idioma), {"action": "query", "prop": "extracts|revisions|info|pageprops", "exintro": 1, "explaintext": 1,
                                             "exlimit": "max", "rvprop": "ids", "inprop": "url", "ppprop": "disambiguation|wikibase_item",
                                             "redirects": 1, "titles": "|".join(lote)})
        q = d.get("query", {})
        norm = {n["from"]: n["to"] for n in q.get("normalized", [])}
        red = {r["from"]: r["to"] for r in q.get("redirects", [])}
        paginas = {p["title"]: p for p in q.get("pages", [])}
        for t in lote:
            x = norm.get(t, t)
            for _ in range(5):
                if x in red:
                    x = red[x]
            pg = paginas.get(x)
            saida[t] = None if (pg is None or pg.get("missing")) else pg
    return saida


def e_desambiguacao(pg):
    return "disambiguation" in (pg.get("pageprops") or {})


def qid_da_pagina(pg):
    return (pg.get("pageprops") or {}).get("wikibase_item")


def pesquisar(http, termo, n=4):
    d = api(http, API_WP, {"action": "query", "list": "search", "srsearch": termo, "srnamespace": 0, "srlimit": n,
                           "srprop": ""})
    return [r["title"] for r in d.get("query", {}).get("search", [])]


def relevante(chave, pg, todas=False):
    """Alguma (ou, com `todas`, cada) palavra significativa da chave aparece no título ou no começo da introdução."""
    palavras = [w for w in re.findall(r"\w+", Q.norm(chave)) if len(w) >= 4 and w not in _STOP]
    if not palavras:
        return True
    texto = Q.norm(pg["title"] + " " + (pg.get("extract") or "")[:500])
    achou = [w[:5] in texto for w in palavras]
    return all(achou) if todas else any(achou)


_VOCAB_QUIMICA = ("quimic", "quimica", "atomo", "atomic", "molecul", "composto", "acido", "solucao", "eletron", "ligacao",
                  "reacao", "substancia", "polimero", "oxid", "organic", "cristal", "mistura", "elemento")


def tem_vocabulario_quimica(pg):
    """Filtro dos resultados de BUSCA: a introdução precisa falar de química (evita 'Grupo étnico', 'Mick Thomson'...)."""
    texto = Q.norm((pg.get("extract") or "")[:800])
    return sum(1 for v in _VOCAB_QUIMICA if v in texto) >= 2


def buscar_artigo(http, chave):
    """Busca de reserva: só aceita resultado com vocabulário de química e todas as palavras da chave."""
    achados = []
    for consulta in (f"{chave} química", chave):
        achados += [t for t in pesquisar(http, consulta, 4) if t not in achados]
    if not achados:
        return None
    cand_pg = paginas_intro(http, achados)
    for t in achados:
        pg = cand_pg.get(t)
        if pg and not e_desambiguacao(pg) and relevante(chave, pg, todas=True) and tem_vocabulario_quimica(pg):
            return pg
    return None


# Chaves de dataset/topicos.json cujo artigo certo não é o primeiro resultado da busca (títulos conferidos na API).
SOBRESCRITAS = {
    "thomson": ["Joseph John Thomson"], "grupo": ["Grupo (química)"], "periodo": ["Período (química)"],
    "mar de eletrons": ["Ligação metálica"], "base": ["Base (química)"], "neutralizacao": ["Salificação"],
    "reacao de deslocamento": ["Reação de simples troca"], "composicao centesimal": ["Fórmula percentual"],
    "dispersao": ["Dispersão (química)"], "suspensao": ["Suspensão (química)"], "curva de solubilidade": ["Solubilidade"],
    "titulo": ["Título (química)"], "deslocamento de equilibrio": ["Princípio de Le Châtelier"],
    "hidrolise salina": ["Hidrólise"], "agente redutor": ["Redução"], "balanceamento redox": ["Oxirredução"],
    "carbono assimetrico": ["Isomeria espacial"], "espontaneidade": ["Processo espontâneo"],
    "ligante": ["Ligante (química inorgânica)"], "sn1": ["Reação SN1"], "sn2": ["Reação SN2"],
    "orientacao orto, meta e para": ["Substituição eletrofílica aromática"],
    "ressonancia magnetica nuclear": ["Espectroscopia NMR"], "condutividade": ["Condutividade elétrica"],
    "emissao": ["Emissão espontânea"], "absorcao": ["Absorção (química)"], "volumetria": ["Titulação"],
    "lei de velocidade": ["Cinética química"], "solucao saturada": ["Solução"],
    "algarismos significativos": ["Algarismo significativo"], "datacao por carbono-14": ["Carbono-14"],
    "produto de solubilidade": ["Equilíbrio de solubilidade"], "reciclagem de plasticos": ["Reciclagem de plástico"],
    "fila de reatividade": ["Reatividade"], "forca de london": ["Força de Van der Waals"],
    "nitrocomposto": ["Composto nitrogenado"], "regra das fases": ["Regra das fases de Gibbs"],
    "produto ionico da agua": ["Autoionização da água"], "acidos e bases duros e moles": ["Teoria HSAB"],
    "e1": ["Reação de eliminação"], "e2": ["Reação de eliminação"],
    "nomenclatura de acidos": ["Nomenclatura de compostos inorgânicos"],
    "ficha de seguranca": ["FISPQ"],
    "pureza": ["Substância pura"], "isomeria em complexos": ["Composto de coordenação"],
    "solvente nao aquoso": ["Solvente"], "temperatura de fusao de polimero": ["Ponto de fusão"],
}
CHAVES_IGNORADAS = {"prefixo", "indice de fluidez", "mistura de solucoes", "misturar produtos de limpeza"}


def titulos_ptwiki_por_qid(http, qids):
    """{QID: título do artigo na Wikipédia em português} via SPARQL (CC0)."""
    import wikidata as W
    saida = {}
    qids = sorted(set(qids))
    for i in range(0, len(qids), 150):
        lote = qids[i:i + 150]
        q = ("SELECT ?item ?t WHERE { VALUES ?item { %s } ?a schema:about ?item ; schema:isPartOf <https://pt.wikipedia.org/> ; "
             "schema:name ?t }" % " ".join("wd:" + x for x in lote))
        for l in W.sparql(http, q, post=True):
            saida[W.qid(l["item"])] = l["t"]
    return saida


# --------------------------------------------------------------------------------------------- registros
def _unidades(extract, titulo):
    return [{"cabecalho": titulo, "texto": T.limpar(p), "termos": []}
            for p in (extract or "").split("\n") if T.limpar(p)]


def _permalink(base_wiki, titulo, revid):
    return f"https://{base_wiki}/w/index.php?title={urllib.parse.quote(titulo.replace(' ', '_'))}&oldid={revid}"


def registros_pagina(pg, base_wiki, nome_fonte, dir_slug, hoje, extra=None, entidades=None, palavras=None, usados=None,
                     capitulo="", secao=None, unidades=None, idioma="pt-BR"):
    """Converte uma página em registros (trechos de 400-1200 caracteres). `usados`: conjunto de slugs já emitidos.
    `idioma`: código do projeto do texto; em português `textoPt` = texto e `idioma` do registro = "pt" (como sempre); nos outros
    idiomas `textoPt` fica None (nunca traduzimos) e `idioma` = "en" | "es" | "de" | "fr". `_chave` = slug do título (índice de lotes)."""
    titulo = pg["title"]
    revid = (pg.get("revisions") or [{}])[0].get("revid")
    unid = unidades if unidades is not None else _unidades(pg.get("extract"), titulo)
    trechos, curtos = T.empacotar(unid, minimo_absoluto=40)  # introduções curtas de elementos ainda valem
    base = slug(titulo)
    if usados is not None:
        n = 2
        orig = base
        while base in usados:
            base = f"{orig}-{n}"
            n += 1
        usados.add(base)
    permalink = _permalink(base_wiki, titulo, revid) if revid else f"https://{base_wiki}/wiki/{urllib.parse.quote(titulo.replace(' ', '_'))}"
    url_artigo = pg.get("fullurl") or f"https://{base_wiki}/wiki/{urllib.parse.quote(titulo.replace(' ', '_'))}"
    regs = []
    em_pt = idioma == "pt-BR"
    secao_padrao = {"pt-BR": "Introdução", "en": "Introduction", "es": "Introducción", "de": "Einleitung", "fr": "Introduction"}[idioma]
    for i, t in enumerate(trechos, 1):
        reg = {
            "_arquivo": f"{base}-{i:03d}.json", "_chave": base, "id": f"{dir_slug}-{base}-{i:03d}",
            "fonte": nome_fonte, "licenca": LICENCA, "url": permalink, "urlArtigo": url_artigo,
            "capitulo": capitulo or titulo, "secao": secao or secao_padrao, "titulo": t["cabecalho"],
            "textoOriginal": t["texto"], "textoPt": t["texto"] if em_pt else None,
            "traducao": "não se aplica (original em português)" if em_pt else "não se aplica (texto no idioma do artigo; sem tradução)",
            "idioma": WIKI_POR_IDIOMA[idioma], "revisao": revid, "palavrasChave": (palavras or [titulo.lower()])[:8],
            "entidades": entidades or {"elementos": [], "compostos": []},
            "fontes": [Q.fonte(f"{nome_fonte}: {titulo}", url_artigo, LICENCA, hoje)],
        }
        if extra:
            reg.update(extra)
        regs.append(reg)
    return regs, curtos


# --------------------------------------------------------------------------------------------- Wikipédia
def compostos_publicados(pasta_pacote, fonte="wikipedia-pt", log=print):
    """CIDs dos compostos que já têm artigo publicado em `textos/<fonte>/` do pacote em `pasta_pacote` (o anterior, lido antes da
    troca atômica). Só conta trecho de composto (`tipo: "composto"`) cuja licença ainda é a que o coletor aplica (LICENCA): trecho
    de outra licença não segura a vaga. Pacote ausente ou ilegível = conjunto vazio (a escolha volta a ser só pelo ranking)."""
    cids = set()
    pasta = Path(pasta_pacote) / "textos" / fonte
    if not pasta.is_dir():
        return cids
    try:
        for arq in sorted(pasta.glob("lote-*.json")):
            for r in json.loads(arq.read_text(encoding="utf-8")):
                if r.get("tipo") == "composto" and r.get("licenca") == LICENCA:
                    cids.update(int(c) for c in (r.get("entidades") or {}).get("compostos") or [])
    except (OSError, ValueError, TypeError, AttributeError) as exc:
        log(f"  [{fonte}] pacote anterior ilegível ({type(exc).__name__}: {exc}); artigos de compostos escolhidos só pelo ranking")
        return set()
    return cids


def semente_compostos(fonte="wikipedia-pt", caminho=None, log=print):
    """CIDs da semente versionada (artigos_compostos_semente.json) para `fonte`: os compostos que tinham artigo no pacote de
    07/12/2026. Valem como publicados (decisão do mantenedor de 12/12/2026: lista = união das duas, sem repetição). A semente só
    vale enquanto a licença registrada nela for a que o coletor aplica; arquivo ausente ou ilegível = conjunto vazio, com aviso."""
    try:
        d = json.loads(Path(caminho or SEMENTE).read_text(encoding="utf-8"))
        if d.get("licenca") != LICENCA:
            log(f"  [{fonte}] semente ignorada: licença {d.get('licenca')!r} não é a vigente ({LICENCA})")
            return set()
        return {int(a["cid"]) for a in (d.get("fontes") or {}).get(fonte) or []}
    except (OSError, ValueError, TypeError, KeyError, AttributeError) as exc:
        log(f"  [{fonte}] semente de artigos de compostos ilegível ({type(exc).__name__}: {exc}); ignorada")
        return set()


def compostos_fixados(pasta_pacote, fonte="wikipedia-pt", log=print, semente=None):
    """CIDs que têm prioridade sobre o ranking: os já publicados em `pasta_pacote` mais os da semente (união, sem repetição)."""
    return compostos_publicados(pasta_pacote, fonte, log=log) | semente_compostos(fonte, semente, log=log)


def escolher_compostos(candidatos, meta, maximo, publicados=(), teto=None, artigo=None):
    """(compostos escolhidos, quantos foram mantidos). `candidatos`: compostos do pacote que têm artigo; `publicados`: CIDs
    fixados (compostos_fixados: artigo já publicado ou na semente).

    Os fixados continuam todos, até `teto` (padrão: `maximo`); se forem menos do que `maximo`, as vagas até `maximo` são preenchidas
    pelo número de sitelinks, como antes. Sem fixados o resultado é o de sempre (os `maximo` com mais sitelinks). O composto que
    saiu do pacote ou perdeu o artigo não está em `candidatos`, então sai. `artigo`: função composto -> título do artigo; dois
    compostos que apontam para o mesmo artigo contam uma vez só (fica o fixado; entre iguais, o de mais sitelinks). A lista sai na
    ordem do ranking (a ordem de emissão não muda)."""
    ordem = sorted(candidatos, key=lambda c: -meta[c["cid"]]["sl"])  # estável: empate fica na ordem do pacote
    maximo = max(0, maximo)
    teto = maximo if teto is None else max(0, teto)
    publicados = set(publicados)
    if artigo is not None:  # sem repetição: um composto por artigo
        dono = {}
        for c in sorted(ordem, key=lambda c: c["cid"] not in publicados):  # estável: fixados na frente, cada grupo na ordem do ranking
            dono.setdefault(artigo(c), c["cid"])
        unicos = set(dono.values())
        ordem = [c for c in ordem if c["cid"] in unicos]
    mantidos = [c["cid"] for c in ordem if c["cid"] in publicados][:teto]  # acima do teto: ficam os de mais sitelinks
    escolhidos = set(mantidos)
    for c in ordem:
        if len(escolhidos) >= maximo:
            break
        escolhidos.add(c["cid"])
    return [c for c in ordem if c["cid"] in escolhidos], len(mantidos)


def ler_topicos(caminho):
    """{chave: [ids de tema]} e {tema id: nome}."""
    d = json.loads(Path(caminho).read_text(encoding="utf-8"))
    chaves, nomes = {}, {}
    for area in d.get("areas", []):
        for tema in area.get("temas", []):
            nomes[tema["id"]] = tema["nome"]
            for c in tema.get("chaves", []):
                chaves.setdefault(c.strip(), []).append(tema["id"])
    return chaves, nomes


def coletar_wikipedia(http, elementos, compostos, meta, topicos_json, hoje, limites=None, log=print, publicados=()):
    """Devolve (registros, stats). `limites`: {"elementos": n, "compostos": n, "conceitos": n} (modo rápido: alvo e teto).
    `publicados`: CIDs fixados (compostos_fixados: artigo no pacote anterior ou na semente); têm prioridade sobre o ranking."""
    lim = limites or {}
    stats = {"elementos": 0, "compostos": 0, "conceitos": 0, "trechos": 0, "trechosPorTema": {}, "temasSemArtigo": [],
             "chavesSemArtigo": [], "descartados": [], "trechosCurtos": 0}
    regs, usados, vistos_pageid, qid_pageid = [], set(), {}, {}

    def emitir(pg, **kw):
        if pg["pageid"] in vistos_pageid:
            return 0
        rs, curtos = registros_pagina(pg, "pt.wikipedia.org", NOME_WP, "wikipedia-pt", hoje, usados=usados, **kw)
        stats["trechosCurtos"] += curtos
        vistos_pageid[pg["pageid"]] = rs
        if qid_da_pagina(pg):
            qid_pageid[pg["pageid"]] = qid_da_pagina(pg)
        regs.extend(rs)
        return len(rs)

    # 1. elementos
    els = [e for e in elementos if e.get("wikidata")][: lim.get("elementos", 999)]
    tit_q = titulos_ptwiki_por_qid(http, [e["wikidata"] for e in els])
    pedidos = {e["z"]: tit_q.get(e["wikidata"]) or e["nome"] for e in els}
    paginas = paginas_intro(http, sorted(set(pedidos.values())))
    for e in els:
        pg = paginas.get(pedidos[e["z"]])
        if not pg or e_desambiguacao(pg):
            stats["descartados"].append({"tipo": "elemento", "z": e["z"], "titulo": pedidos[e["z"]]})
            continue
        if emitir(pg, entidades={"elementos": [e["simbolo"]], "compostos": []},
                  palavras=[pg["title"].lower(), e["nome"].lower(), e["simbolo"]], extra={"tipo": "elemento"}):
            stats["elementos"] += 1
    log(f"  [wikipedia] elementos: {stats['elementos']}")

    # 2. compostos: os que já têm artigo publicado continuam; as vagas restantes vão para os de mais sitelinks
    cand, stats["compostosMantidos"] = escolher_compostos(
        [c for c in compostos if meta.get(c["cid"], {}).get("ptwiki")], meta, lim.get("compostos", MAX_COMPOSTOS), publicados,
        teto=lim.get("compostos", TETO_COMPOSTOS), artigo=lambda c: meta[c["cid"]]["ptwiki"])
    paginas = paginas_intro(http, sorted({meta[c["cid"]]["ptwiki"] for c in cand}))
    for c in cand:
        pg = paginas.get(meta[c["cid"]]["ptwiki"])
        if not pg or e_desambiguacao(pg):
            stats["descartados"].append({"tipo": "composto", "cid": c["cid"], "titulo": meta[c["cid"]]["ptwiki"]})
            continue
        if emitir(pg, entidades={"elementos": [], "compostos": [c["cid"]]},
                  palavras=[pg["title"].lower(), c["nome"].lower(), c["formula"]], extra={"tipo": "composto"}):
            stats["compostos"] += 1
    log(f"  [wikipedia] compostos: {stats['compostos']} (mantidos do pacote anterior: {stats['compostosMantidos']})")

    # 3. conceitos: chaves dos temas + títulos fixos
    chaves, nomes_tema = ler_topicos(topicos_json) if topicos_json and Path(topicos_json).exists() else ({}, {})
    chaves_lista = list(chaves)[: lim.get("conceitos", 99999)]
    # sobrescritas manuais (título certo no lugar do resultado ambíguo da busca) e chaves sem artigo adequado
    sobre = {c: SOBRESCRITAS[Q.norm(c)] for c in chaves_lista if Q.norm(c) in SOBRESCRITAS}
    ignoradas = [c for c in chaves_lista if Q.norm(c) in CHAVES_IGNORADAS]
    paginas = paginas_intro(http, [c for c in chaves_lista if c not in sobre and c not in ignoradas])
    paginas_sobre = paginas_intro(http, sorted({t for ts in sobre.values() for t in ts}))
    resolvidos = {}
    for chave in chaves_lista:
        if chave in ignoradas:
            continue
        if chave in sobre:
            for t in sobre[chave]:
                pg = paginas_sobre.get(t)
                if pg and not e_desambiguacao(pg):
                    resolvidos[chave] = pg
                    break
            continue
        pg = paginas.get(chave)
        if pg and not e_desambiguacao(pg) and relevante(chave, pg):
            resolvidos[chave] = pg
    pendentes = [c for c in chaves_lista if c not in resolvidos and c not in ignoradas and c not in sobre]
    for chave in pendentes:
        pg = buscar_artigo(http, chave)
        if pg:
            resolvidos[chave] = pg
    temas_pagina, paginas_conceito, conceitos = {}, {}, []
    for chave in chaves_lista:
        pg = resolvidos.get(chave)
        if not pg:
            stats["chavesSemArtigo"].append(chave)
            continue
        paginas_conceito.setdefault(pg["pageid"], (pg, chave))
        temas_pagina.setdefault(pg["pageid"], set()).update(chaves[chave])
    for pid, (pg, chave) in paginas_conceito.items():
        if emitir(pg, palavras=[pg["title"].lower(), chave.lower()], extra={"tipo": "conceito"}):
            stats["conceitos"] += 1
        if qid_da_pagina(pg):  # o mesmo artigo nos outros idiomas (via sitelinks do item)
            conceitos.append({"qid": qid_da_pagina(pg), "chave": chave, "tituloPt": pg["title"]})
    # `tema` (primeiro) e `temas` (todos) em todos os trechos do artigo, inclusive os já emitidos como elemento/composto
    for pid, temas in temas_pagina.items():
        ts = sorted(temas)
        for r in vistos_pageid.get(pid, []):
            r["tema"] = ts[0]
            if len(ts) > 1:
                r["temas"] = ts
    contagem = {}
    for r in regs:
        for t in (r.get("temas") or ([r["tema"]] if r.get("tema") else [])):
            contagem[t] = contagem.get(t, 0) + 1
    stats["trechosPorTema"] = dict(sorted(contagem.items()))
    stats["temasSemArtigo"] = sorted(t for t in nomes_tema if not contagem.get(t))

    fixos = FIXOS_CONCEITOS[: lim.get("conceitos", 99999)]
    paginas = paginas_intro(http, fixos)
    for t in fixos:
        pg = paginas.get(t)
        if not pg or e_desambiguacao(pg):
            pg = buscar_artigo(http, t)
        if pg:
            if emitir(pg, palavras=[pg["title"].lower()], extra={"tipo": "conceito"}):
                stats["conceitos"] += 1
            if qid_da_pagina(pg) and pg["pageid"] not in paginas_conceito and qid_da_pagina(pg) not in {c["qid"] for c in conceitos}:
                conceitos.append({"qid": qid_da_pagina(pg), "chave": t, "tituloPt": pg["title"]})
    stats["trechos"] = len(regs)
    stats["artigos"] = len(vistos_pageid)
    # para os outros idiomas (chaves com sublinhado: build.py as retira antes de gravar stats.json)
    stats["_conceitos"] = conceitos
    stats["_temas"] = {qid_pageid[pid]: {"tema": sorted(ts)[0], "temas": sorted(ts)} for pid, ts in temas_pagina.items() if pid in qid_pageid}
    log(f"  [wikipedia] conceitos: {stats['conceitos']} | trechos: {len(regs)}")
    return regs, stats


def coletar_wikipedia_idioma(http, idioma, elementos, compostos, meta, conceitos, titulos, temas, hoje, limites=None, log=print,
                             publicados=()):
    """Wikipédia em `idioma` (en/es/de/fr): os mesmos artigos da coleta em português, achados pelo item do Wikidata.

    `titulos`: {QID: título do artigo neste idioma} (sitelinks, de wikidata.entidades); `conceitos`: [{"qid", "chave", "tituloPt"}]
    da coleta em português (stats["_conceitos"]); `temas`: {QID: {"tema", "temas"}} (stats["_temas"]); `publicados`: CIDs com artigo de
    composto NESTE idioma no pacote anterior (têm prioridade sobre o ranking de sitelinks). Devolve (registros, stats)."""
    lim = limites or {}
    lang = WIKI_POR_IDIOMA[idioma]
    nome_fonte, dir_slug, host = NOME_WP_POR_IDIOMA[idioma], f"wikipedia-{lang}", host_wikipedia(idioma)
    stats = {"idioma": idioma, "elementos": 0, "compostos": 0, "conceitos": 0, "trechos": 0, "artigos": 0, "semArtigoNoIdioma": 0,
             "descartados": [], "trechosCurtos": 0}
    regs, usados, vistos_pageid = [], set(), set()

    def emitir(pg, qid, **kw):
        if pg["pageid"] in vistos_pageid:
            return 0
        extra = dict(kw.pop("extra", {}) or {})
        if qid in temas:
            extra.update(temas[qid])
        rs, curtos = registros_pagina(pg, host, nome_fonte, dir_slug, hoje, usados=usados, idioma=idioma, extra=extra, **kw)
        stats["trechosCurtos"] += curtos
        vistos_pageid.add(pg["pageid"])
        regs.extend(rs)
        return len(rs)

    pedidos = []  # (qid, tipo, kwargs)
    for e in [e for e in elementos if e.get("wikidata")][: lim.get("elementos", 999)]:
        nome_idioma = (e.get("nomes") or {}).get(idioma) or e["nomeEn"]
        pedidos.append((e["wikidata"], "elemento", {"entidades": {"elementos": [e["simbolo"]], "compostos": []},
                                                    "palavras": [nome_idioma.lower(), e["simbolo"]], "extra": {"tipo": "elemento"}}))
    cand, stats["compostosMantidos"] = escolher_compostos(
        [c for c in compostos if meta.get(c["cid"], {}).get("qid") and titulos.get(meta[c["cid"]]["qid"])], meta,
        lim.get("compostos", MAX_COMPOSTOS), publicados, teto=lim.get("compostos", TETO_COMPOSTOS),
        artigo=lambda c: titulos[meta[c["cid"]]["qid"]])
    for c in cand:
        nome_idioma = (c.get("nomes") or {}).get(idioma) or c.get("nomeIupac") or c["nome"]
        pedidos.append((meta[c["cid"]]["qid"], "composto", {"entidades": {"elementos": [], "compostos": [c["cid"]]},
                                                            "palavras": [nome_idioma.lower(), c["formula"]], "extra": {"tipo": "composto"}}))
    for con in conceitos[: lim.get("conceitos", 99999)]:
        pedidos.append((con["qid"], "conceito", {"palavras": None, "extra": {"tipo": "conceito"}}))

    com_titulo = [(q, tipo, kw) for q, tipo, kw in pedidos if titulos.get(q)]
    stats["semArtigoNoIdioma"] = len(pedidos) - len(com_titulo)
    paginas = paginas_intro(http, sorted({titulos[q] for q, _, _ in com_titulo}), idioma=idioma)
    for qid, tipo, kw in com_titulo:
        pg = paginas.get(titulos[qid])
        if not pg or e_desambiguacao(pg):
            stats["descartados"].append({"tipo": tipo, "qid": qid, "titulo": titulos[qid]})
            continue
        if kw.get("palavras") is None:
            kw["palavras"] = [pg["title"].lower()]
        else:
            kw["palavras"] = [pg["title"].lower()] + [p for p in kw["palavras"] if p != pg["title"].lower()]
        if emitir(pg, qid, **kw):
            stats[tipo + "s"] += 1
    stats["trechos"] = len(regs)
    stats["artigos"] = len(vistos_pageid)
    log(f"  [wikipedia-{lang}] elementos: {stats['elementos']} | compostos: {stats['compostos']} | conceitos: {stats['conceitos']} | "
        f"trechos: {len(regs)} | sem artigo em {lang}: {stats['semArtigoNoIdioma']}")
    return regs, stats


# --------------------------------------------------------------------------------------------- Wikilivros
def paginas_do_livro(http, livro):
    titulos, cont = [], {}
    while True:
        d = api(http, API_WB, dict({"action": "query", "list": "allpages", "apprefix": livro, "apnamespace": 0, "aplimit": 500}, **cont))
        titulos += [p["title"] for p in d["query"]["allpages"]]
        if "continue" not in d:
            break
        cont = d["continue"]
    out = []
    for t in titulos:
        if t != livro and not t.startswith(livro + "/"):
            continue
        ultimo = t.rsplit("/", 1)[-1].lower()
        if ultimo.startswith(("exerc", "capa", "índice", "indice", "bibliografia", "autores", "licen")):
            continue
        out.append(t)
    return out


_CAB = re.compile(r"^(={2,6})\s*(.+?)\s*\1\s*$")


def unidades_wikitexto(extract, titulo):
    """Divide o texto simples da página nas seções "== X ==" e devolve as unidades (parágrafos) com o cabeçalho."""
    cab, unid = titulo, []
    for linha in (extract or "").split("\n"):
        linha = linha.strip()
        if not linha:
            continue
        m = _CAB.match(linha)
        if m:
            cab = T.limpar(m.group(2)) or titulo
            continue
        unid.append({"cabecalho": cab, "texto": T.limpar(linha), "termos": []})
    return unid


def tem_prosa(extract, minimo=0.5):
    """True se pelo menos `minimo` do texto está em linhas longas (parágrafos); sumários e listas de links ficam de fora."""
    linhas = [l.strip() for l in (extract or "").split("\n") if l.strip() and not _CAB.match(l.strip())]
    total = sum(len(l) for l in linhas)
    return total > 0 and sum(len(l) for l in linhas if len(l) >= 60) / total >= minimo


def coletar_wikilivros(http, hoje, limite_paginas=None, log=print):
    stats = {"livros": {}, "paginas": 0, "trechos": 0, "paginasCurtas": [], "trechosCurtos": 0}
    regs, usados = [], set()
    n_pag = 0
    for livro in LIVROS_WIKILIVROS:
        titulos = paginas_do_livro(http, livro)
        stats["livros"][livro] = len(titulos)
        for t in titulos:
            if limite_paginas is not None and n_pag >= limite_paginas:
                break
            d = api(http, API_WB, {"action": "query", "prop": "extracts|revisions|info", "explaintext": 1, "rvprop": "ids",
                                   "inprop": "url", "redirects": 1, "titles": t})
            pgs = d.get("query", {}).get("pages", [])
            pg = pgs[0] if pgs else None
            if not pg or pg.get("missing") or len(pg.get("extract") or "") < 250:
                stats["paginasCurtas"].append(t)
                continue
            if t == livro or not tem_prosa(pg["extract"]):
                stats["paginasCurtas"].append(t)
                continue
            n_pag += 1
            unid = unidades_wikitexto(pg["extract"], pg["title"])
            rs, curtos = registros_pagina(pg, "pt.wikibooks.org", NOME_WB, "wikilivros-pt", hoje, usados=usados,
                                          palavras=[livro.lower(), pg["title"].lower()], capitulo=livro,
                                          secao=pg["title"], unidades=unid, extra={"tipo": "livro"})
            stats["trechosCurtos"] += curtos
            regs.extend(rs)
        log(f"  [wikilivros] {livro}: {stats['livros'][livro]} páginas")
    stats["paginas"] = n_pag
    stats["trechos"] = len(regs)
    return regs, stats
