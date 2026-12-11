# -*- coding: utf-8 -*-
"""
Carrega um módulo de SERVIÇO de um app (Modal, Space do Hugging Face) sem instalar nem executar modal, torch, gradio ou vllm:
os pacotes pesados viram módulos falsos permissivos só durante a importação, e o que interessa — a função que monta as mensagens do
modelo — roda de verdade. É assim que a bancada lê o prompt VIVO do serviço em vez de manter uma cópia.
"""
import importlib.util
import inspect
import sys
import types


class Qualquer:
    """Objeto que aceita qualquer atributo, chamada, índice e iteração. Usado como decorador, devolve o próprio alvo."""

    def __init__(self, nome="stub"):
        object.__setattr__(self, "_nome", nome)

    def __getattr__(self, n):
        if n.startswith("__") and n.endswith("__"):
            raise AttributeError(n)
        return Qualquer(f"{self._nome}.{n}")

    def __call__(self, *a, **k):
        if len(a) == 1 and not k and (inspect.isfunction(a[0]) or inspect.isclass(a[0])):
            return a[0]  # @decorador sem argumentos, ou segunda chamada de @decorador(...)
        return Qualquer(f"{self._nome}()")

    def __getitem__(self, k):
        return Qualquer(f"{self._nome}[]")

    def __iter__(self):
        return iter(())

    def __repr__(self):
        return f"<stub {self._nome}>"


class ModuloFalso(types.ModuleType):
    def __getattr__(self, n):
        if n.startswith("__") and n.endswith("__"):
            raise AttributeError(n)
        return Qualquer(f"{self.__name__}.{n}")


def carregar_com_stubs(nome: str, caminho, pacotes_falsos, sys_path_extra=()):
    """Executa o arquivo `caminho` como módulo `nome`, com `pacotes_falsos` (nomes) trocados por módulos permissivos. Os módulos
    reais que já estavam em sys.modules voltam ao lugar depois."""
    anteriores = {p: sys.modules.get(p) for p in pacotes_falsos}
    adicionados = []
    for p in sys_path_extra:
        if str(p) not in sys.path:
            sys.path.insert(0, str(p))
            adicionados.append(str(p))
    try:
        for p in pacotes_falsos:
            sys.modules[p] = ModuloFalso(p)
        spec = importlib.util.spec_from_file_location(nome, str(caminho))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod
    finally:
        for p, antigo in anteriores.items():
            if antigo is None:
                sys.modules.pop(p, None)
            else:
                sys.modules[p] = antigo
        for p in adicionados:
            if p in sys.path:
                sys.path.remove(p)
