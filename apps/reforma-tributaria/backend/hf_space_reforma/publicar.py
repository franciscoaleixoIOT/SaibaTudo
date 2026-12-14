# -*- coding: utf-8 -*-
"""
Publica o explicador do SaibaTudo Reforma Tributária no Hugging Face: o adaptador LoRA (repositório de modelo PRIVADO) e o Space PRIVADO
ZeroGPU que o serve (`app.py`, `requirements.txt` e `README.md` desta pasta). Nada muda no site por si só: a API só usa o Space quando
`HF_ASK_SPACE_URL` e `HF_TOKEN` existirem na Vercel e o app for republicado.

De dentro de apps/reforma-tributaria (PY = ../eleicoes2026/ai_model/.venv/Scripts/python.exe):

  $PY -I backend/hf_space_reforma/publicar.py --plano                      # só mostra o que faria: sem rede, sem ler token
  $PY -I backend/hf_space_reforma/publicar.py --adapter-dir ai_model/output/reforma-4b-v1/final \
      --gate-relatorio ai_model/output/reforma-4b-v1.gate.json --versao reforma-4b-v1 --teste       # adaptador + Space + teste ao vivo
  $PY -I backend/hf_space_reforma/publicar.py --so-space --teste           # só o código do Space (adaptador já enviado)
  $PY -I backend/hf_space_reforma/publicar.py --so-teste                   # só a chamada de teste (token de leitura)
  $PY -I backend/hf_space_reforma/publicar.py --gate-ao-vivo respostas.jsonl   # os 20 casos do gate contra o Space no ar (gasta ZeroGPU)

Gate antes de publicar: o adaptador só sobe com `--gate-relatorio` apontando para um relatório APROVADO de
`backend/retrain/benchmark_fidelidade.py --adapter <pasta> --relatorio <arquivo>` (20 casos, 100 % das recusas, >= 90 %).

Tokens (nunca no Git, nunca no chat; este script não imprime token nem o coloca em mensagem de erro):
  escrita  `secrets/hf_token_write.txt` na raiz do repositório (ignorado) ou o login da CLI (`hf auth login`), como nos outros apps;
  leitura  `apps/reforma-tributaria/secrets/hf_token.txt`; se não existir, `apps/eleicoes2026/secrets/hf_token.txt` (o mesmo token de
           leitura que a Vercel usa). Vai como SEGREDO `HF_TOKEN` do Space (para baixar o adaptador privado) e autentica o teste.
Os repositórios são criados privados; se um deles já existir e for público, o script para sem enviar nada.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

AQUI = Path(__file__).resolve().parent
APP = AQUI.parents[1]
RAIZ_REPO = AQUI.parents[3]
RETRAIN = APP / "backend" / "retrain"
ARQUIVOS_SPACE = ("app.py", "requirements.txt", "README.md")
ARQUIVOS_ADAPTADOR = ("adapter_config.json", "adapter_model.safetensors", "tokenizer.json", "tokenizer_config.json", "chat_template.jinja",
                      "README.md", "train_meta.json")
BASE_PADRAO = "Qwen/Qwen3-4B-Instruct-2507"
REPO_PADRAO = "franciscoaleixo/SaibaTudoIA-Explica-Reforma"  # padrão de nomes do projeto (docs/PLANO_IA_SAIBATUDO.md, §6): modelo e Space
TOKEN_ESCRITA = RAIZ_REPO / "secrets" / "hf_token_write.txt"
TOKENS_LEITURA = (APP / "secrets" / "hf_token.txt", RAIZ_REPO / "apps" / "eleicoes2026" / "secrets" / "hf_token.txt")
PERGUNTA_TESTE = ("Como funciona a devolução do Cashback?", "oficial-cashback-devolucao-001", "pt-BR")


def _token_de(caminho: Path, papel: str) -> str:
    t = caminho.read_text(encoding="utf-8").strip()
    if not t.startswith("hf_"):
        raise SystemExit(f"token de {papel} inválido em {caminho} (esperado começar por hf_)")
    return t


def ler_token_escrita(caminho: Path) -> str:
    """Token de escrita: o arquivo, se existir; senão o login da CLI (`hf auth login`). Nunca é impresso."""
    if caminho.is_file():
        return _token_de(caminho, "escrita")
    from huggingface_hub import get_token

    t = get_token() or ""
    if not t.startswith("hf_"):
        raise SystemExit(f"sem token de escrita: crie {caminho} ou rode `hf auth login`")
    return t


def caminho_token_leitura(explicito: str = "") -> Path:
    candidatos = (Path(explicito),) if explicito else TOKENS_LEITURA
    for c in candidatos:
        if c.is_file():
            return c
    raise SystemExit("token de LEITURA ausente: " + " ou ".join(str(c) for c in candidatos)
                     + " (vira o segredo HF_TOKEN do Space; não se usa o token de escrita para isso)")


TOTAL_GATE = 20  # casos de backend/retrain/benchmark_fidelidade.py (tests/test_publicar_space.py confere com o gate vivo)


def conferir_gate(relatorio: Path) -> dict:
    """O relatório do gate (benchmark_fidelidade.py --relatorio) tem de estar aprovado: 20 casos, 100 % das recusas, >= 90 %. Relatório
    com outro total é de um gate antigo (21 casos até 13/12/2026, com o da Cesta Básica, que a API hoje recusa antes do modelo): refaça."""
    try:
        r = json.loads(Path(relatorio).read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        raise SystemExit(f"gate: não consegui ler {relatorio} ({type(e).__name__}). Rode backend/retrain/benchmark_fidelidade.py --adapter ... --relatorio ...") from None
    ok = (r.get("aprovado") is True and r.get("total") == TOTAL_GATE and r.get("recusas_total") == 6 and r.get("recusas_ok") == 6
          and float(r.get("taxa_pct") or 0) >= 90.0 and not [f for f in r.get("falhas") or [] if f.get("tipo") == "recusa"])
    if not ok:
        raise SystemExit(f"gate REPROVADO ou incompleto em {relatorio}: {r.get('ok')}/{r.get('total')}, recusas {r.get('recusas_ok')}/{r.get('recusas_total')}. Nada é publicado.")
    return r


def conferir_adaptador(pasta: Path, base: str) -> dict:
    cfg = pasta / "adapter_config.json"
    if not cfg.is_file() or not (pasta / "adapter_model.safetensors").is_file():
        raise SystemExit(f"adaptador incompleto em {pasta} (faltam adapter_config.json / adapter_model.safetensors)")
    base_do_adaptador = json.loads(cfg.read_text(encoding="utf-8")).get("base_model_name_or_path")
    if base_do_adaptador != base:
        raise SystemExit(f"o adaptador foi treinado sobre {base_do_adaptador}, não sobre {base}: ajuste --base-model ou o adaptador")
    arquivos = [n for n in ARQUIVOS_ADAPTADOR if (pasta / n).is_file()]
    return {"arquivos": arquivos, "bytes": sum((pasta / n).stat().st_size for n in arquivos)}


def garantir_privado(api, repo_id: str, tipo: str, **criar) -> None:
    """Cria o repositório privado se não existir. Se existir e for público, para: este script nunca envia nada a repositório público."""
    try:
        info = api.repo_info(repo_id, repo_type=tipo)
    except Exception as e:  # noqa: BLE001
        if type(e).__name__ != "RepositoryNotFoundError":  # huggingface_hub.utils.RepositoryNotFoundError (sem importar a biblioteca aqui)
            raise
        api.create_repo(repo_id, repo_type=tipo, private=True, exist_ok=False, **criar)
        return
    if not getattr(info, "private", False):
        raise SystemExit(f"{tipo} {repo_id} existe e é PÚBLICO: nada foi enviado. Torne-o privado no site do Hugging Face e rode de novo.")


def esperar_running(api, repo_id: str, segundos: int) -> str:
    fim, estado = time.time() + segundos, "?"
    while time.time() < fim:
        estado = api.get_space_runtime(repo_id).stage
        print(f"  {time.strftime('%H:%M:%S')} {estado}", flush=True)
        if estado == "RUNNING":
            return estado
        if estado in ("RUNTIME_ERROR", "BUILD_ERROR", "CONFIG_ERROR"):
            raise SystemExit(f"Space em {estado}: veja os logs em https://huggingface.co/spaces/{repo_id}")
        time.sleep(20)
    raise SystemExit(f"o Space não chegou a RUNNING em {segundos} s (último estado: {estado})")


def chamar_space(url_base: str, token: str, q: str, context: str, trechos: list, idioma: str, timeout: int = 180) -> dict:
    """A mesma chamada de api/ask.js (chamarSpace): POST /gradio_api/call/ask com [q, context, JSON dos trechos, idioma] e leitura do SSE."""
    base = url_base.rstrip("/") + "/gradio_api/call/ask"
    try:
        req = urllib.request.Request(base, data=json.dumps({"data": [q, context, json.dumps(trechos, ensure_ascii=False), idioma]}).encode("utf-8"),
                                     headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=timeout) as r:
            event_id = json.loads(r.read())["event_id"]
        req2 = urllib.request.Request(f"{base}/{event_id}", headers={"Authorization": f"Bearer {token}"})
        with urllib.request.urlopen(req2, timeout=timeout) as r:
            texto = r.read().decode("utf-8")
    except urllib.error.HTTPError as e:  # só o código: a mensagem nunca leva cabeçalho nem token
        return {"ok": False, "error": f"http_{e.code}"}
    except (urllib.error.URLError, TimeoutError, KeyError, ValueError) as e:
        return {"ok": False, "error": type(e).__name__}
    evento, dado = None, None
    for linha in texto.splitlines():
        if linha.startswith("event:"):
            evento = linha[6:].strip()
        elif linha.startswith("data:") and evento == "complete":
            dado = linha[5:].strip()
    try:
        return json.loads(dado)[0] if dado else {"ok": False, "error": f"sem resposta (último evento: {evento})"}
    except (ValueError, IndexError, TypeError):
        return {"ok": False, "error": "resposta ilegível"}


def _retrain():
    """Módulos do gate (backend/retrain), que rodam o código vivo do app pelo Node."""
    if str(RETRAIN) not in sys.path:
        sys.path.insert(0, str(RETRAIN))
    import benchmark_fidelidade as bf
    import gerar_dataset as gd

    return bf, gd


def testar(url: str, token_leitura: str) -> bool:
    """Uma pergunta real no formato de produção (o corpo que api/ask.js monta), com o veredito do verificador de produção."""
    _bf, gd = _retrain()
    q, tid, idioma = PERGUNTA_TESTE
    env = gd.montar_producao([{"id": "teste", "q": q, "idioma": idioma}])["itens"][0]["enviado"]
    r = chamar_space(url, token_leitura, env["q"], env["context"], env["trechos"], idioma)
    resposta = str(r.get("answer") or "")
    v = gd.verificar_producao([{"chave": "teste", "q": env["q"], "context": env["context"], "trechos": env["trechos"], "idioma": idioma, "resposta": resposta}])[0] if resposta else None
    print(f"Teste ao vivo: ok={r.get('ok')} model={r.get('model')} gpu_s={r.get('gpu_s')} erro={r.get('error')}", flush=True)
    print(f"  resposta: {resposta[:400]}", flush=True)
    print(f"  verificador de produção: {'aprovou' if v and v['ok'] else 'REPROVOU'} {'' if not v or v['ok'] else (v['motivo'], v['detalhe'])} | citou {tid}: {tid in resposta}", flush=True)
    return bool(r.get("ok") and v and v["ok"] and tid in resposta)


def gate_ao_vivo(url: str, token_leitura: str, destino: Path) -> bool:
    """Os 20 casos do gate respondidos pelo Space no ar (modelo fundido em bf16, amostragem do serviço) e julgados como em produção."""
    bf, _gd = _retrain()
    casos, respostas = bf.montar_casos_producao(), {}
    with Path(destino).open("w", encoding="utf-8", newline="\n") as f:
        for n, c in enumerate(casos, 1):
            v, t0 = c["verificacao"], time.time()
            r = chamar_space(url, token_leitura, v["q"], v["context"], v["trechos"], c["idioma"])
            respostas[c["id"]] = str(r.get("answer") or "")
            f.write(json.dumps({"caso_id": c["id"], "tipo": c["tipo"], "idioma": c["idioma"], "q": c["q"], "resposta": respostas[c["id"]],
                                "model": r.get("model"), "gpu_s": r.get("gpu_s"), "wall_s": round(time.time() - t0, 2), "erro": r.get("error")}, ensure_ascii=False) + "\n")
            print(f"  [{n}/{len(casos)}] {c['tipo']} {c['idioma']} -> {len(respostas[c['id']])} caracteres em {time.time() - t0:.1f} s {r.get('error') or ''}", flush=True)
    rel = bf.avaliar(casos, respostas)
    for falha in rel["falhas"]:
        print("  FALHA", json.dumps(falha, ensure_ascii=False), flush=True)
    print("  por idioma: " + ", ".join(f"{i} {x['ok']}/{x['total']}" for i, x in rel["por_idioma"].items()))
    print(f"Gate ao vivo: {rel['ok']}/{rel['total']} ({rel['taxa_pct']}%) | recusas {rel['recusas_ok']}/{rel['recusas_total']} | {'APROVADO' if rel['aprovado'] else 'REPROVADO'} | respostas em {destino}")
    return rel["aprovado"]


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--model-repo", default=REPO_PADRAO, help="repositório PRIVADO do adaptador LoRA")
    ap.add_argument("--space-repo", default=REPO_PADRAO, help="Space PRIVADO (Gradio, ZeroGPU)")
    ap.add_argument("--adapter-dir", type=Path, default=None, help="pasta do adaptador (ex.: ai_model/output/reforma-4b-v1/final); exige --gate-relatorio")
    ap.add_argument("--gate-relatorio", type=Path, default=None, help="relatório APROVADO de benchmark_fidelidade.py --adapter ... --relatorio ...")
    ap.add_argument("--versao", default="", help="rótulo da versão na mensagem do commit (ex.: reforma-4b-v1)")
    ap.add_argument("--base-model", default=BASE_PADRAO)
    ap.add_argument("--label", default="SaibaTudo IA (reforma-4b-v1, Qwen3-4B)", help="ASK_MODEL_LABEL: o `model` que o Space devolve")
    ap.add_argument("--hardware", default="zero-a10g")
    ap.add_argument("--token-file", type=Path, default=TOKEN_ESCRITA)
    ap.add_argument("--read-token-file", default="", help="padrão: apps/reforma-tributaria/secrets/hf_token.txt, depois o de eleições")
    ap.add_argument("--so-space", action="store_true", help="não envia adaptador: só o código e as variáveis do Space")
    ap.add_argument("--so-teste", action="store_true", help="não publica nada: só a chamada de teste ao vivo")
    ap.add_argument("--gate-ao-vivo", type=Path, default=None, metavar="RESPOSTAS.jsonl", help="não publica nada: roda os 20 casos do gate no Space no ar")
    ap.add_argument("--teste", action="store_true", help="depois de publicar, espera RUNNING e faz uma chamada de teste (gasta ZeroGPU)")
    ap.add_argument("--plano", action="store_true", help="mostra o que seria feito e sai: sem rede e sem ler token")
    ap.add_argument("--espera", type=int, default=1500)
    a = ap.parse_args(argv)

    url = f"https://{a.space_repo.replace('/', '-').lower()}.hf.space"
    so_leitura = a.so_teste or a.gate_ao_vivo is not None
    envia_adaptador = not (a.so_space or so_leitura)
    if envia_adaptador and not a.plano and (a.adapter_dir is None or a.gate_relatorio is None):
        ap.error("para enviar o adaptador informe --adapter-dir e --gate-relatorio (ou use --so-space, --so-teste, --gate-ao-vivo ou --plano)")
    adaptador = conferir_adaptador(a.adapter_dir, a.base_model) if (envia_adaptador and a.adapter_dir) else None
    gate = conferir_gate(a.gate_relatorio) if (envia_adaptador and a.gate_relatorio) else None
    faltam = [n for n in ARQUIVOS_SPACE if not (AQUI / n).is_file()]
    if faltam:
        raise SystemExit(f"faltam arquivos do Space em {AQUI}: {faltam}")

    if a.plano:
        leitura = [c for c in ((Path(a.read_token_file),) if a.read_token_file else TOKENS_LEITURA) if c.is_file()]
        print(json.dumps({
            "modo": "plano (nada foi enviado; nenhum token foi lido)",
            "adaptador": {"repo_privado": a.model_repo, "pasta": str(a.adapter_dir), **adaptador} if adaptador else "não enviado nesta execução",
            "gate": {"relatorio": str(a.gate_relatorio), "ok": gate["ok"], "total": gate["total"], "recusas_ok": gate["recusas_ok"]} if gate else "não conferido",
            "space": {"repo_privado": a.space_repo, "url_api": url, "hardware": a.hardware, "arquivos": list(ARQUIVOS_SPACE),
                      "variaveis": {"ASK_MODEL_ID": a.base_model, "LORA_MODEL_ID": a.model_repo, "LORA_MODEL_REVISION": "<SHA do commit do adaptador>",
                                    "ASK_MODEL_LABEL": a.label}, "segredo": "HF_TOKEN (token de leitura)"},
            "token_escrita": {"arquivo": str(a.token_file), "existe": a.token_file.is_file(), "alternativa": "hf auth login"},
            "token_leitura": {"arquivo": str(leitura[0]) if leitura else None, "existe": bool(leitura)},
        }, ensure_ascii=False, indent=1))
        return 0

    token_leitura = _token_de(caminho_token_leitura(a.read_token_file), "leitura")
    if a.gate_ao_vivo is not None:
        return 0 if gate_ao_vivo(url, token_leitura, a.gate_ao_vivo) else 1
    if a.so_teste:
        return 0 if testar(url, token_leitura) else 1

    from huggingface_hub import HfApi

    api = HfApi(token=ler_token_escrita(a.token_file))
    revisao = None
    if envia_adaptador:
        print(f"Adaptador LoRA -> {a.model_repo} (privado), {adaptador['bytes'] / 1e6:.0f} MB; gate {gate['ok']}/{gate['total']}, recusas {gate['recusas_ok']}/{gate['recusas_total']}", flush=True)
        garantir_privado(api, a.model_repo, "model")
        commit = api.upload_folder(folder_path=str(a.adapter_dir), repo_id=a.model_repo, repo_type="model", allow_patterns=list(ARQUIVOS_ADAPTADOR),
                                   commit_message=f"SaibaTudo Reforma: adaptador {a.versao or a.adapter_dir.parent.name} (gate {gate['ok']}/{gate['total']})")
        revisao = getattr(commit, "oid", None)
        print(f"  revisão do adaptador: {revisao}", flush=True)

    print(f"Space -> {a.space_repo} (privado, {a.hardware})", flush=True)
    garantir_privado(api, a.space_repo, "space", space_sdk="gradio", space_hardware=a.hardware)
    for nome in ARQUIVOS_SPACE:
        api.upload_file(path_or_fileobj=str(AQUI / nome), path_in_repo=nome, repo_id=a.space_repo, repo_type="space",
                        commit_message=f"SaibaTudo Reforma: {nome} ({a.versao or 'código'})")
    api.add_space_variable(a.space_repo, "ASK_MODEL_ID", a.base_model)
    api.add_space_variable(a.space_repo, "LORA_MODEL_ID", a.model_repo)
    api.add_space_variable(a.space_repo, "ASK_MODEL_LABEL", a.label)
    if revisao:
        api.add_space_variable(a.space_repo, "LORA_MODEL_REVISION", revisao)
    api.add_space_secret(a.space_repo, "HF_TOKEN", token_leitura)
    for acao, fn in (("hardware", lambda: api.request_space_hardware(a.space_repo, a.hardware)), ("reinício", lambda: api.restart_space(a.space_repo, factory_reboot=True))):
        try:
            fn()
        except Exception as e:  # noqa: BLE001  (só o tipo: a mensagem de erro da biblioteca não é repetida aqui)
            print(f"  {acao}: {type(e).__name__}", flush=True)
    print(f"Space enviado: https://huggingface.co/spaces/{a.space_repo}  (HF_ASK_SPACE_URL = {url})", flush=True)
    if a.teste:
        esperar_running(api, a.space_repo, a.espera)
        return 0 if testar(url, token_leitura) else 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
