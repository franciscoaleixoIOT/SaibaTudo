# -*- coding: utf-8 -*-
"""Assinatura e verificação ECDSA (NIST P-256 / SHA-256) do manifesto de dados."""
import argparse
import base64
import hashlib
import sys
from pathlib import Path
from ecdsa import BadSignatureError, NIST256p, SigningKey, VerifyingKey
from ecdsa.util import sigdecode_der, sigencode_der


def assinar(manifest_path: Path, key_path: Path) -> Path:
    sk = SigningKey.from_pem(key_path.read_text(encoding="utf-8"))
    dados = manifest_path.read_bytes()
    sig = sk.sign_deterministic(dados, hashfunc=hashlib.sha256, sigencode=sigencode_der)
    sig_path = manifest_path.with_suffix(".sig")
    sig_path.write_text(base64.b64encode(sig).decode("ascii") + "\n", encoding="utf-8", newline="\n")
    return sig_path


def verificar(manifest_path: Path, pub_path: Path) -> bool:
    vk = VerifyingKey.from_pem(pub_path.read_text(encoding="utf-8"))
    dados = manifest_path.read_bytes()
    sig = base64.b64decode(manifest_path.with_suffix(".sig").read_text(encoding="utf-8").strip())
    try:
        return bool(vk.verify(sig, dados, hashfunc=hashlib.sha256, sigdecode=sigdecode_der))
    except BadSignatureError:
        return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("acao", choices=["sign", "verify"])
    ap.add_argument("manifest", type=Path)
    ap.add_argument("--key", type=Path)
    ap.add_argument("--public", type=Path)
    a = ap.parse_args()
    if a.acao == "sign":
        assinar(a.manifest, a.key)
        print("Assinado:", a.manifest.with_suffix(".sig"))
        return 0
    ok = verificar(a.manifest, a.public)
    print("Assinatura OK" if ok else "ASSINATURA INVALIDA")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
