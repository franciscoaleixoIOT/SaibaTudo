# -*- coding: utf-8 -*-
"""
Peças comuns da bancada de PROFESSORES (destilação): caminhos dos apps, JSONL, hash, chamada dos scripts Node (que importam o
código VIVO dos apps) e carga de módulos Python dos apps por caminho. Só biblioteca padrão.

Nada dos apps é copiado para cá: prompts, limites e verificadores são lidos do código de cada app na hora de exportar e de verificar.
"""
import hashlib
import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
MONO = AQUI.parents[1]
ACHAVAGA = Path(os.environ.get("ACHAVAGA_DIR") or MONO.parent / "SaibaTudoAchaVagaIA")
APPS = {
    "reforma": MONO / "apps" / "reforma-tributaria",
    "quimica": MONO / "apps" / "quimica",
    "achavaga": ACHAVAGA,
}
OUT = AQUI / "out"
NODE = os.environ.get("NODE_BIN", "node")


def sha(texto: str, n: int = 64) -> str:
    return hashlib.sha256(texto.encode("utf-8")).hexdigest()[:n]


def ler_jsonl(caminho) -> list:
    p = Path(caminho)
    if not p.exists():
        return []
    saida = []
    for linha in p.read_text(encoding="utf-8").splitlines():
        linha = linha.strip()
        if linha:
            saida.append(json.loads(linha))
    return saida


def gravar_jsonl(caminho, itens) -> None:
    p = Path(caminho)
    p.parent.mkdir(parents=True, exist_ok=True)
    with p.open("w", encoding="utf-8", newline="\n") as f:
        for it in itens:
            f.write(json.dumps(it, ensure_ascii=False) + "\n")


def gravar_json(caminho, obj) -> None:
    p = Path(caminho)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, p)


def rodar_node(script: str, args: list, entrada) -> object:
    """Roda ia/professores/js/<script> com `entrada` (JSON) no stdin e devolve o JSON do stdout. Falha alto se o script falhar."""
    proc = subprocess.run(
        [NODE, str(AQUI / "js" / script), *[str(a) for a in args]],
        input=json.dumps(entrada, ensure_ascii=False).encode("utf-8"), capture_output=True, cwd=str(AQUI), check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"node {script} falhou ({proc.returncode}): {proc.stderr.decode('utf-8', 'replace')[-2000:]}")
    return json.loads(proc.stdout.decode("utf-8"))


def importar_por_caminho(nome: str, caminho, sys_path_extra=()):
    """Importa um arquivo .py de um app pelo caminho (o módulo é o do app, vivo). `sys_path_extra`: pastas que o módulo espera no sys.path."""
    for p in sys_path_extra:
        if str(p) not in sys.path:
            sys.path.insert(0, str(p))
    spec = importlib.util.spec_from_file_location(nome, str(caminho))
    if spec is None or spec.loader is None:
        raise ImportError(f"não consegui carregar {caminho}")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[nome] = mod
    spec.loader.exec_module(mod)
    return mod


def amostra_estratificada(itens: list, n: int, chave, id_de=lambda c: c["id"]) -> list:
    """Até `n` itens, um de cada estrato por vez (rodízio), em ordem estável: estratos em ordem alfabética e, dentro de cada um, por
    hash do id. Determinística: a mesma lista de entrada dá sempre a mesma amostra."""
    grupos = {}
    for it in itens:
        grupos.setdefault(chave(it), []).append(it)
    for g in grupos.values():
        g.sort(key=lambda c: sha(str(id_de(c))))
    ordem = sorted(grupos, key=str)
    saida = []
    while len(saida) < n and any(grupos[k] for k in ordem):
        for k in ordem:
            if grupos[k] and len(saida) < n:
                saida.append(grupos[k].pop(0))
    return saida
