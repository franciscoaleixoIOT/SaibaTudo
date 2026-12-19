# -*- coding: utf-8 -*-
"""Publica o Space privado ZeroGPU `franciscoaleixo/SaibaTudoIA-Explica-Acordes` no Hugging Face."""
import argparse
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parents[3]
REPO_PADRAO = "franciscoaleixo/SaibaTudoIA-Explica-Acordes"
ARQUIVOS = ("app.py", "requirements.txt", "README.md")


def main():
    ap = argparse.ArgumentParser(description="Publica Space privado ZeroGPU do SaibaTudo Acordes")
    ap.add_argument("--repo", default=REPO_PADRAO)
    ap.add_argument("--plano", action="store_true", help="Mostra o que faria sem chamar a rede")
    args = ap.parse_args()
    if args.plano:
        print(f"[plano] Space privado: {args.repo} | arquivos: {', '.join(ARQUIVOS)}")
        return
    from huggingface_hub import HfApi, get_token

    tok_arq = RAIZ / "secrets" / "hf_token_write.txt"
    token = tok_arq.read_text(encoding="utf-8").strip() if tok_arq.is_file() else (get_token() or "")
    if not token.startswith("hf_"):
        raise SystemExit("Token HF de escrita ausente: rode `hf auth login` ou crie secrets/hf_token_write.txt")
    api = HfApi(token=token)
    try:
        info = api.repo_info(args.repo, repo_type="space")
        if not getattr(info, "private", False):
            raise SystemExit(f"Space {args.repo} é público: abortado por segurança.")
    except Exception as exc:
        if type(exc).__name__ != "RepositoryNotFoundError":
            raise
        api.create_repo(args.repo, repo_type="space", space_sdk="gradio", space_hardware="zero-a10g", private=True, exist_ok=False)
    for nome in ARQUIVOS:
        api.upload_file(path_or_fileobj=str(AQUI / nome), path_in_repo=nome, repo_id=args.repo, repo_type="space")
    print(f"Space privado publicado: https://huggingface.co/spaces/{args.repo}")


if __name__ == "__main__":
    main()
