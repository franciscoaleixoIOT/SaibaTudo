# -*- coding: utf-8 -*-
"""
Os oito PROFESSORES e como cada CLI é chamada. Regras fixas desta bancada:
  - o processo roda com o diretório atual numa pasta VAZIA e temporária, fora dos repositórios;
  - o prompt vai por stdin (codex, kilo, claude) ou por argumento direto do processo, sem shell (agy, que não lê stdin);
  - NENHUMA opção que libere ferramenta, escrita ou aprovação automática é passada (testado em tests/test_professores.py);
  - as credenciais das CLIs não são lidas nem impressas: cada CLI usa o login que já tem.
A resposta é limpa (códigos ANSI, bloco de raciocínio, cerca de código em volta) sem reescrever o conteúdo.
"""
import json
import os
import re
import shutil
from pathlib import Path

ENVELOPE_VERSAO = "envelope-v1"
ENVELOPE = (
    "Você vai atuar como o modelo de um aplicativo. Abaixo estão, exatamente como o aplicativo envia ao modelo, a INSTRUÇÃO DE SISTEMA "
    "e a MENSAGEM DO USUÁRIO.\n"
    "Escreva SOMENTE a resposta final do assistente a essa mensagem, obedecendo à instrução de sistema (idioma, tamanho, citações e "
    "proibições). Não use ferramentas, não leia nem crie arquivos, não explique o que está fazendo e não acrescente prefácio, título, "
    "aspas em volta ou cerca de código.\n\n"
    "<<<SISTEMA>>>\n{system}\n<<<FIM DO SISTEMA>>>\n\n"
    "<<<USUARIO>>>\n{user}\n<<<FIM DO USUARIO>>>\n"
)

PROFESSORES = {
    "codex-terra": {"cli": "codex", "modelo": "gpt-6.1-terra"},
    "codex-sol": {"cli": "codex", "modelo": "gpt-6.2-sol"},
    "agy-neon": {"cli": "agy", "modelo": "Gemini 4 Neon (Medium)"},
    "kilo-qwen4-max": {"cli": "kilo", "modelo": "alibaba-token-plan/qwen4-max"},
    "kilo-glm-5.3": {"cli": "kilo", "modelo": "alibaba-token-plan/glm-5.3"},
    "kilo-deepseek-4.1": {"cli": "kilo", "modelo": "alibaba-token-plan/deepseek-v4.1-flash"},
    "claude-sonnet": {"cli": "claude", "modelo": "sonnet"},
    "claude-opus": {"cli": "claude", "modelo": "opus"},
}
CLIS = ("codex", "agy", "kilo", "claude")

# Opções que esta bancada NUNCA passa (liberam ferramenta, escrita ou aprovação automática).
OPCOES_PROIBIDAS = (
    "--dangerously-bypass-approvals-and-sandbox", "--dangerously-bypass-hook-trust", "--approve-for-me", "--add-dir", "--trust",
    "workspace-write", "danger-full-access", "--dangerously-skip-permissions", "--auto", "--mode", "accept-edits",
    "--allowedTools", "--allowed-tools", "--permission-mode", "--yolo",
)
MAX_ARGUMENTO = 30000  # o Windows limita a linha de comando a 32.767 caracteres; o agy recebe o prompt como argumento

RX_COTA = re.compile(
    r"rate.?limit|quota|usage limit|limit reached|too many requests|\b429\b|insufficient (?:balance|credit|quota)|exceeded your|"
    r"out of credits|resource.?exhausted|overloaded", re.IGNORECASE)
RX_ANSI = re.compile(r"\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]")
RX_THINK = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)


def montar_prompt(system: str, user: str) -> str:
    return ENVELOPE.format(system=system, user=user)


def _achar(*nomes, env=None):
    if env and os.environ.get(env):
        return os.environ[env]
    for n in nomes:
        p = shutil.which(n)
        if p:
            return p
    return None


def executavel(cli: str) -> list:
    """Prefixo do comando da CLI (sem shell). Levanta FileNotFoundError com a variável de ambiente que resolve."""
    if cli == "codex":
        p = _achar("codex", "codex-x86_64-pc-windows-msvc", env="CODEX_BIN")
        if p:
            return [p]
        raise FileNotFoundError("codex não encontrado no PATH (defina CODEX_BIN com o caminho do executável)")
    if cli == "agy":
        p = _achar("agy", env="AGY_BIN")
        if p:
            return [p]
        raise FileNotFoundError("agy não encontrado no PATH (defina AGY_BIN)")
    if cli == "claude":
        p = _achar("claude", env="CLAUDE_BIN")
        if p:
            return [p]
        raise FileNotFoundError("claude não encontrado no PATH (defina CLAUDE_BIN)")
    if cli == "kilo":
        # no Windows o `kilo` do npm é um .cmd (passa pelo cmd.exe, que estraga prompt com várias linhas): chama-se o node direto
        js = os.environ.get("KILO_JS")
        if not js:
            atalho = shutil.which("kilo")
            if atalho:
                cand = Path(atalho).resolve().parent / "node_modules" / "@kilocode" / "cli" / "bin" / "kilo"
                if cand.exists():
                    js = str(cand)
                elif not atalho.lower().endswith((".cmd", ".bat", ".ps1")):
                    return [atalho]
        node = _achar("node", env="NODE_BIN")
        if js and node:
            return [node, js]
        raise FileNotFoundError("kilo não encontrado (defina KILO_JS com .../node_modules/@kilocode/cli/bin/kilo)")
    raise ValueError(cli)


def comando(professor: str, prompt: str, arquivo_saida: str, timeout_s: int, prefixo=None) -> tuple:
    """(argv, stdin_texto). `arquivo_saida`: onde o codex grava a última mensagem."""
    p = PROFESSORES[professor]
    cli, modelo = p["cli"], p["modelo"]
    pre = list(prefixo) if prefixo is not None else executavel(cli)
    if cli == "codex":
        argv = pre + ["exec", "-m", modelo, "--skip-git-repo-check", "-s", "read-only", "--ephemeral", "--color", "never",
                      "-o", arquivo_saida, "-"]
        entrada = prompt
    elif cli == "agy":
        if len(prompt) > MAX_ARGUMENTO:
            raise ValueError(f"prompt com {len(prompt)} caracteres não cabe num argumento (agy não lê o prompt do stdin)")
        argv = pre + ["--model", modelo, "--print-timeout", f"{int(timeout_s)}s", "--output-format", "json", "-p", prompt]
        entrada = None
    elif cli == "kilo":
        argv = pre + ["run", "--agent", "ask", "-m", modelo, "--format", "json"]
        entrada = prompt
    elif cli == "claude":
        argv = pre + ["-p", "--model", modelo, "--tools", "", "--output-format", "json"]
        entrada = prompt
    else:
        raise ValueError(cli)
    proibidas = [a for a in argv[len(pre):] if a in OPCOES_PROIBIDAS and a != prompt]
    if proibidas:
        raise AssertionError(f"opção proibida no comando de {professor}: {proibidas}")
    return argv, entrada


def limpar(texto: str) -> str:
    """Limpa a saída de um modelo sem mexer no conteúdo: ANSI, CR, bloco <think>, cerca de código e aspas que envolvem TUDO."""
    t = RX_ANSI.sub("", str(texto or "")).replace("\r\n", "\n").replace("\r", "\n")
    t = RX_THINK.sub("", t).strip()
    m = re.fullmatch(r"```[\w-]*\n(.*?)\n?```", t, re.DOTALL)
    if m:
        t = m.group(1).strip()
    for a, b in (('"', '"'), ("“", "”"), ("«", "»")):
        if len(t) > 2 and t.startswith(a) and t.endswith(b) and a not in t[1:-1] and b not in t[1:-1]:
            t = t[1:-1].strip()
    return t


def extrair(professor: str, stdout: str, stderr: str, arquivo_saida: str) -> tuple:
    """(resposta_bruta | None, erro | None) a partir da saída da CLI."""
    cli = PROFESSORES[professor]["cli"]
    if cli == "codex":
        p = Path(arquivo_saida)
        if p.exists():
            txt = p.read_text(encoding="utf-8", errors="replace")
            if txt.strip():
                return txt, None
        return None, "codex não gravou a última mensagem"
    if cli == "agy":
        try:
            d = json.loads(stdout.strip().splitlines()[-1]) if stdout.strip() else {}
        except ValueError:
            return (stdout, None) if stdout.strip() and not stdout.lstrip().startswith("{") else (None, "saída do agy não é JSON")
        if d.get("status") != "SUCCESS" or not str(d.get("response") or "").strip():
            return None, f"agy status={d.get('status')}: {str(d.get('error') or d.get('message') or '')[:300]}"
        return d["response"], None
    if cli == "kilo":
        textos, erros = [], []
        for linha in stdout.splitlines():
            linha = linha.strip()
            if not linha.startswith("{"):
                continue
            try:
                ev = json.loads(linha)
            except ValueError:
                continue
            if ev.get("type") == "text":
                textos.append(str((ev.get("part") or {}).get("text") or ""))
            elif ev.get("type") == "error":
                erros.append(json.dumps(ev.get("error") or ev, ensure_ascii=False)[:300])
        if textos and "".join(textos).strip():
            return "\n".join(t for t in textos if t.strip()), None
        return None, "kilo sem texto" + (f": {erros[0]}" if erros else "")
    if cli == "claude":
        try:
            d = json.loads(stdout.strip())
        except ValueError:
            return None, "saída do claude não é JSON"
        if isinstance(d, list):  # alguns formatos devolvem a lista de eventos: o resultado é o último
            d = next((x for x in reversed(d) if isinstance(x, dict) and x.get("type") == "result"), {})
        if d.get("is_error") or not str(d.get("result") or "").strip():
            return None, f"claude erro: {str(d.get('result') or d.get('subtype') or '')[:300]}"
        return d["result"], None
    raise ValueError(cli)


def parece_cota(*textos) -> bool:
    return any(RX_COTA.search(t or "") for t in textos)
