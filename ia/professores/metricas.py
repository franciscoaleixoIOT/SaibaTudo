# -*- coding: utf-8 -*-
"""
Medidas objetivas usadas pelo seletor e pelo relatório. Nenhuma é "nota": são contagens reproduzíveis sobre o texto.

  idioma_de(texto)                 idioma provável (pt-BR, en, es, de, fr) por palavras funcionais exclusivas de cada idioma
  fatos_do_contexto(texto)         fatos verificáveis do contexto: números, siglas, códigos/fórmulas, ids entre colchetes e termos próprios
  fatos_usados(resposta, fatos)    quais desses fatos a resposta traz  -> cobertura = usados / fatos
  termos_novos(resposta, permitido) termos próprios da resposta que não estão em lugar nenhum do que foi enviado (AchaVagaAI)
  contar_tokens / palavras         tamanho contra o limite do app (max_new_tokens do serviço; faixa de palavras da instrução)
"""
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from comum import ACHAVAGA, MONO

# ---------------------------------------------------------------------------------------------------------
# Idioma
# ---------------------------------------------------------------------------------------------------------
# Só palavras que NÃO existem (como palavra funcional comum) nos outros quatro idiomas.
FUNCIONAIS = {
    "pt-BR": {"não", "uma", "com", "em", "os", "são", "ao", "aos", "às", "pelo", "pela", "você", "também", "seu", "sua", "na", "nas",
              "isso", "foi", "num", "numa", "já", "só", "é", "um", "e", "até", "há", "pode", "deve", "sem", "entre", "ser"},
    "es": {"el", "los", "las", "una", "con", "del", "y", "al", "también", "más", "su", "sus", "lo", "pero", "muy", "hay", "qué", "cómo",
           "según", "puede", "debe", "sin", "hasta", "ser", "cada", "así", "donde", "cuando", "son"},
    "en": {"the", "and", "of", "to", "is", "are", "with", "for", "that", "this", "it", "on", "be", "by", "or", "from", "not", "can",
           "your", "you", "which", "will", "has", "have", "at", "how", "what", "their", "these"},
    "de": {"der", "die", "und", "ist", "nicht", "mit", "für", "von", "den", "dem", "ein", "eine", "auf", "sind", "wird", "werden", "bei",
           "zu", "im", "auch", "oder", "sich", "als", "nach", "durch", "kann", "einer", "wie", "sie"},
    "fr": {"le", "les", "des", "et", "est", "pas", "avec", "pour", "dans", "une", "du", "au", "aux", "sont", "ce", "cette", "qui", "sur",
           "ne", "il", "elle", "vous", "peut", "être", "votre", "vos", "leur", "comme", "sans"},
}
_RX_PALAVRA = re.compile(r"[^\W\d_]+", re.UNICODE)
MIN_FUNCIONAIS = 3


def _sem_citacoes(texto: str) -> str:
    """Tira ids entre colchetes, endereços e blocos entre aspas (citação literal do contexto, que pode estar em outro idioma)."""
    t = re.sub(r"\[[^\]\n]{1,120}\]", " ", str(texto))
    t = re.sub(r"https?://\S+", " ", t)
    return re.sub(r"[\"“«'‘][^\"”»'’\n]{12,400}[\"”»'’]", " ", t)


def contagem_idiomas(texto: str) -> dict:
    palavras = [p.lower() for p in _RX_PALAVRA.findall(_sem_citacoes(texto))]
    return {idi: sum(1 for p in palavras if p in vocab) for idi, vocab in FUNCIONAIS.items()}


def idioma_de(texto: str):
    """Idioma com mais palavras funcionais; None quando o texto é curto demais para decidir (menos de MIN_FUNCIONAIS acertos)."""
    c = contagem_idiomas(texto)
    melhor = max(c, key=lambda k: (c[k], k))
    if c[melhor] < MIN_FUNCIONAIS:
        return None
    segundo = max((v for k, v in c.items() if k != melhor), default=0)
    return melhor if c[melhor] > segundo else None


def idioma_ok(texto: str, esperado: str) -> tuple:
    """(ok, detectado). Texto curto demais para decidir (None) não reprova: fica registrado como indefinido."""
    d = idioma_de(texto)
    return (d is None or d == esperado), d


# ---------------------------------------------------------------------------------------------------------
# Fatos do contexto
# ---------------------------------------------------------------------------------------------------------
def dobrar(s: str) -> str:
    return unicodedata.normalize("NFD", str(s)).encode("ascii", "ignore").decode().lower()


_RX_NUM = re.compile(r"(?<![\w.,])\d+(?:[.,]\d+)*")
_RX_SIGLA = re.compile(r"(?<![\w-])[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,10}(?![\w-])")
_RX_CODIGO = re.compile(r"(?<![\w])[A-Z][A-Za-z()]*\d[A-Za-z0-9()]*")          # H2SO4, Qwen3, H350
_RX_ID = re.compile(r"\[([A-Za-z0-9][A-Za-z0-9._:-]{2,80})\]")
_RX_PROPRIO = re.compile(r"(?<![\w])[A-ZÁÉÍÓÚÂÊÔÃÕÇ][\wÀ-ÿ+#.]{2,}")


def _norm_num(tok: str) -> str:
    t = tok.replace(",", ".")
    if t.count(".") > 1:  # 1.000.000 -> 1000000
        t = t.replace(".", "")
    if "." in t:
        t = t.rstrip("0").rstrip(".")
    return t.lstrip("0") or "0"


def numeros(texto: str) -> set:
    return {_norm_num(m.group(0)) for m in _RX_NUM.finditer(str(texto))}


# Marcação que não é texto (negrito, itálico, título, citação, aspas, sinais de abertura do espanhol): some antes de olhar a vizinhança.
_RX_MARCACAO = re.compile(r"[*_`#>\"“”«»'‘’¿¡]")
# Rótulos e títulos, onde a maiúscula é de formato e não de nome próprio: linha de título Markdown; negrito que é um rótulo
# ("**Formação:**", "**Lacunas** :") ou que ocupa a linha inteira; saudação de carta na primeira linha ("Dear Hiring Team,").
_RX_ROTULOS = (
    re.compile(r"(?m)^[ \t]*#{1,6}[ \t].*$"),
    re.compile(r"\*\*[^*\n]{1,120}[:.]\*\*|\*\*[^*\n]{1,120}\*\*[ \t]*:"),
    re.compile(r"(?m)^[ \t]*(?:[-•*]|\d{1,2}[.)])?[ \t]*\*\*[^*\n]{1,120}\*\*[ \t]*$"),
    re.compile(r"\A[ \t]*[^\n]{1,60},[ \t]*(?=\n)"),
)
# Depois de um destes sinais (ou no começo de linha) a maiúscula é de início de frase, de item, de rótulo ou de célula de tabela.
_ANTES_NAO_E_INICIO = re.compile(r"[\w,/&\-]\Z", re.UNICODE)


def _mascarar_rotulos(t: str) -> str:
    """Troca rótulos e títulos por espaços e uma quebra de linha no fim (mesmo comprimento: as posições não mudam; o que vem logo
    depois de um rótulo conta como começo de linha)."""
    for rx in _RX_ROTULOS:
        t = rx.sub(lambda m: " " * (len(m.group(0)) - 1) + "\n" if m.group(0) else "", t)
    return t


def _em_inicio(t: str, pos: int) -> bool:
    """A palavra em `pos` abre uma frase, um item de lista, um rótulo ou uma célula? Isto é: o que vem antes, sem marcação, espaço
    nem parêntese de abertura, é o começo da linha (com ou sem marcador de lista) ou um sinal que não seja letra, número, vírgula,
    barra, & ou hífen."""
    antes = t[max(0, pos - 24):pos]
    linha = pos < 24
    if "\n" in antes:
        antes, linha = antes.rsplit("\n", 1)[1], True
    limpo = _RX_MARCACAO.sub("", antes).rstrip()
    while limpo.endswith("("):
        limpo = limpo[:-1].rstrip()
    if linha and re.fullmatch(r"\s*(?:[-•–]|\d{1,2}[.)])?\s*", limpo):
        return True
    if not limpo:
        return True
    if re.search(r"(?:^|\s)\d{1,2}[.)]\Z", limpo):  # "1. " ou "2) ": número de item, não número do texto
        return True
    return not _ANTES_NAO_E_INICIO.search(limpo)


def proprios(texto: str, pular_inicio_de_frase: bool) -> set:
    """Termos com inicial maiúscula (dobrados). Com `pular_inicio_de_frase`, ignora a primeira palavra de frases, itens, rótulos e
    linhas, e tudo o que está em título ou rótulo em negrito: sobra a maiúscula no MEIO da frase, que é a de nome próprio."""
    t = str(texto)
    if pular_inicio_de_frase:
        t = _mascarar_rotulos(t)
    saida = set()
    for m in _RX_PROPRIO.finditer(t):
        if pular_inicio_de_frase and _em_inicio(t, m.start()):
            continue
        saida.add(dobrar(m.group(0)).strip(".+#"))
    return {s for s in saida if len(s) >= 3}


def fatos_do_contexto(texto: str, com_proprios: bool = False) -> set:
    """Fatos verificáveis de um contexto, com prefixo de classe: n:60, s:cbs, c:h2so4, i:oficial-..., p:excel."""
    t = str(texto)
    fatos = {f"n:{n}" for n in numeros(re.sub(_RX_ID, " ", t))}
    fatos |= {f"s:{dobrar(m.group(0))}" for m in _RX_SIGLA.finditer(t)}
    fatos |= {f"c:{m.group(0).lower()}" for m in _RX_CODIGO.finditer(re.sub(_RX_ID, " ", t))}
    fatos |= {f"i:{m.group(1).lower()}" for m in _RX_ID.finditer(t)}
    if com_proprios:
        fatos |= {f"p:{p}" for p in proprios(t, pular_inicio_de_frase=False)}
    return fatos


def fatos_usados(resposta: str, fatos: set) -> set:
    """Subconjunto de `fatos` que aparece na resposta (comparação por valor: 60,0 = 60; sem acento; sem caixa)."""
    r = str(resposta)
    nums = numeros(re.sub(_RX_ID, " ", r))
    baixo = dobrar(r)
    usados = set()
    for f in fatos:
        classe, valor = f.split(":", 1)
        if classe == "n":
            achou = valor in nums
        elif classe == "i":
            achou = valor in r.lower()
        else:
            achou = re.search(rf"(?<![a-z0-9]){re.escape(valor)}(?![a-z0-9])", baixo) is not None
        if achou:
            usados.add(f)
    return usados


def termos_novos(resposta: str, permitido: str) -> list:
    """Termos próprios da resposta (fora de início de frase) que não aparecem em nenhum lugar do texto permitido (sistema + mensagem
    do usuário). É a medida de "experiência, empresa ou ferramenta inventada" do AchaVagaAI: tem de ser vazia."""
    base = dobrar(permitido)
    palavras_base = set(re.findall(r"[a-z0-9+#.]+", base))
    novos = []
    for p in sorted(proprios(re.sub(r"\[[^\]]*\]", " ", str(resposta)), pular_inicio_de_frase=True)):
        if p in palavras_base or p in base:
            continue
        novos.append(p)
    return novos


# ---------------------------------------------------------------------------------------------------------
# Tamanho
# ---------------------------------------------------------------------------------------------------------
def palavras(texto: str) -> int:
    return len(re.findall(r"[^\W_]+(?:[-'’][^\W_]+)*", str(texto), re.UNICODE))


CANDIDATOS_TOKENIZADOR = (
    ACHAVAGA / "model" / "output" / "achavagaai-lora-v2" / "tokenizer.json",
    ACHAVAGA / "model" / "output" / "achavagaai-lora-v1" / "tokenizer.json",
    MONO / "apps" / "quimica" / "ai_model" / "output" / "quimica-ask-lora-v1" / "tokenizer.json",
)
CHARS_POR_TOKEN = 2.6  # reserva conservadora quando não há tokenizador local (pt/es/de/fr no Qwen3: ~2,8 a 3,5 caracteres por token)


@lru_cache(maxsize=1)
def _tokenizador():
    """Tokenizador do Qwen3 (o das três bases) lido de um adaptador local, se existir. Não baixa nada."""
    try:
        from tokenizers import Tokenizer  # pacote já presente no ambiente de treino; opcional
    except Exception:
        return None
    for p in CANDIDATOS_TOKENIZADOR:
        if Path(p).exists():
            try:
                tk = Tokenizer.from_file(str(p))
                tk.no_truncation()  # o tokenizer.json de um adaptador guarda o corte do treino (ex.: 768): aqui é só contagem
                tk.no_padding()
                return tk
            except Exception:
                continue
    return None


def contar_tokens(texto: str) -> tuple:
    """(tokens, exato?). Exato com o tokenizador do Qwen3 local; senão estimativa conservadora por caracteres."""
    tk = _tokenizador()
    if tk is not None:
        return len(tk.encode(str(texto), add_special_tokens=False).ids), True
    return int(len(str(texto)) / CHARS_POR_TOKEN) + 1, False


TOLERANCIA_PALAVRAS = 0.10  # a instrução diz "35 a 75 palavras": aceita-se até 10 % fora (os modelos não contam palavras com exatidão)


def dentro_do_limite(resposta: str, limites: dict) -> tuple:
    """(ok, motivo, medidas). Limites vêm do caso: max_tokens (teto do serviço: acima disso a resposta sairia CORTADA em produção)
    e, quando a instrução do app traz, min_palavras/max_palavras."""
    n_tok, exato = contar_tokens(resposta)
    n_pal = palavras(resposta)
    medidas = {"tokens": n_tok, "tokens_exato": exato, "palavras": n_pal, "chars": len(str(resposta))}
    mt = limites.get("max_tokens")
    if mt and n_tok > mt:
        return False, f"acima de {mt} tokens ({n_tok})", medidas
    mx, mn = limites.get("max_palavras"), limites.get("min_palavras")
    if mx and n_pal > mx * (1 + TOLERANCIA_PALAVRAS):
        return False, f"acima de {mx} palavras ({n_pal})", medidas
    if mn and n_pal < mn * (1 - TOLERANCIA_PALAVRAS):
        return False, f"abaixo de {mn} palavras ({n_pal})", medidas
    return True, None, medidas
