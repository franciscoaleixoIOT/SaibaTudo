# -*- coding: utf-8 -*-
"""
Apoio dos testes: carrega os módulos de SERVIÇO do app (Modal e Space) sem instalar nem executar modal, vllm, gradio, spaces, torch,
peft ou transformers. Os pacotes pesados viram módulos falsos permissivos só durante a importação; a função que monta as mensagens do
modelo roda de verdade, e o que ela entrega ao template de chat é capturado.
"""
import importlib.util
import inspect
import sys
import threading
import types
from pathlib import Path

RETRAIN = Path(__file__).resolve().parent.parent
APP = RETRAIN.parent.parent
if str(RETRAIN) not in sys.path:
    sys.path.insert(0, str(RETRAIN))


class Qualquer:
    """Aceita qualquer atributo, chamada, índice e iteração. Usado como decorador, devolve o próprio alvo."""

    def __getattr__(self, n):
        if n.startswith("__") and n.endswith("__"):
            raise AttributeError(n)
        return Qualquer()

    def __call__(self, *a, **k):
        if len(a) == 1 and not k and (inspect.isfunction(a[0]) or inspect.isclass(a[0])):
            return a[0]
        return Qualquer()

    def __getitem__(self, k):
        return Qualquer()

    def __iter__(self):
        return iter(())


class ModuloFalso(types.ModuleType):
    def __getattr__(self, n):
        if n.startswith("__") and n.endswith("__"):
            raise AttributeError(n)
        return Qualquer()


def carregar_com_falsos(nome: str, caminho: Path, pacotes: list):
    anteriores = {p: sys.modules.get(p) for p in pacotes}
    try:
        for p in pacotes:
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


class _Capturado(Exception):
    pass


def carregar_modal():
    return carregar_com_falsos("reforma_modal_teste", APP / "backend" / "modal" / "ask_reforma_app.py", ["modal"])


def mensagens_do_modal(servico, corpo) -> dict:
    """Roda `ReformaAsk._responder` VIVO até a chamada do modelo: {messages, max_tokens}."""
    cap = {}

    class Tok:
        def apply_chat_template(self, messages, **_k):
            cap["messages"] = messages
            return ""

    class Llm:
        def generate(self, _prompts, params, **_k):
            cap["params"] = params
            raise _Capturado()

    falso = types.ModuleType("vllm")
    falso.SamplingParams = lambda **k: dict(k)
    antigo = sys.modules.get("vllm")
    sys.modules["vllm"] = falso
    eu = types.SimpleNamespace(tok=Tok(), llm=Llm(), lock=threading.Lock(), version="teste", merged=False)
    try:
        servico.ReformaAsk._responder(eu, corpo)
    except _Capturado:
        pass
    finally:
        if antigo is None:
            sys.modules.pop("vllm", None)
        else:
            sys.modules["vllm"] = antigo
    return {"messages": cap.get("messages"), "max_tokens": (cap.get("params") or {}).get("max_tokens")}


def carregar_space():
    return carregar_com_falsos("reforma_space_teste", APP / "backend" / "hf_space_reforma" / "app.py", ["gradio", "spaces", "torch", "peft", "transformers"])


def mensagens_do_space(space, q, context, trechos_json, idioma) -> dict:
    """Roda `ask` VIVO do Space com o tokenizador e a geração trocados: {messages, max_new_tokens, retorno}."""
    cap = {}

    class Tok:
        def apply_chat_template(self, messages, **_k):
            cap["messages"] = messages
            return "PROMPT"

    def gerar(prompt, max_new_tokens=None):
        cap["max_new_tokens"] = max_new_tokens
        return "resposta", 0.0

    padrao = inspect.signature(space._gerar).parameters["max_new_tokens"].default
    space.tok, space._gerar = Tok(), (lambda prompt, max_new_tokens=padrao: gerar(prompt, max_new_tokens))
    retorno = space.ask(q, context, trechos_json, idioma)
    return {"messages": cap.get("messages"), "max_new_tokens": cap.get("max_new_tokens"), "retorno": retorno}
