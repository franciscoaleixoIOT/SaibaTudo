# -*- coding: utf-8 -*-
"""
Executor: manda cada caso a cada professor e grava, por (caso, professor), a resposta, o tempo e o veredito do verificador do app.

  python -I ia/professores/executar.py --app reforma --casos ia/professores/out/casos/reforma.piloto.jsonl --rotulo piloto

  - em SÉRIE por CLI (codex, agy, kilo, claude): uma chamada de cada CLI por vez; as quatro CLIs andam em paralelo;
  - tempo-limite por chamada (--timeout), nova tentativa (--tentativas) com espera crescente;
  - CACHE em disco por hash de (envelope + modelo + sistema + usuário): out/cache/<professor>/<hash>.json. Rodar de novo RETOMA do ponto
    em que parou: só o que falta (ou falhou) é chamado;
  - ORÇAMENTO: out/orcamento.json conta toda chamada real de CLI; passou de --max-chamadas, para (o que já existe é verificado e gravado);
  - COTA: erro com cara de limite de uso é registrado; três seguidos suspendem o professor nesta execução e os outros seguem;
  - cada CLI roda numa pasta vazia e temporária, fora dos repositórios, sem opção que libere ferramenta ou escrita (professores.py).
Casos `protegido` (recusas) não são enviados. Saída: out/<rotulo>/<app>.respostas.jsonl e out/<rotulo>/<app>.execucao.json.
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import professores as P  # noqa: E402
from comum import OUT, gravar_json, gravar_jsonl, ler_jsonl, sha  # noqa: E402
from verificar import vereditos  # noqa: E402

COTAS_SEGUIDAS_PARA_SUSPENDER = 3
_trava_orcamento = threading.Lock()


def chave_cache(professor: str, caso: dict) -> str:
    return sha("\n".join([P.ENVELOPE_VERSAO, P.PROFESSORES[professor]["modelo"], caso["system"], caso["user"]]))


def caminho_cache(raiz: Path, professor: str, caso: dict) -> Path:
    return raiz / professor / f"{chave_cache(professor, caso)}.json"


class Orcamento:
    """Contador persistente de chamadas reais de CLI (vale para todas as execuções que usam o mesmo arquivo)."""

    def __init__(self, arquivo: Path, maximo: int):
        self.arquivo, self.maximo = Path(arquivo), maximo

    def usadas(self) -> int:
        try:
            return int(json.loads(self.arquivo.read_text(encoding="utf-8")).get("chamadas", 0))
        except (OSError, ValueError):
            return 0

    def _travar(self, espera_s: float = 60.0):
        """Trava entre PROCESSOS (um executor por CLI pode usar o mesmo arquivo): arquivo .lock criado com exclusividade."""
        trava = self.arquivo.with_suffix(self.arquivo.suffix + ".lock")
        trava.parent.mkdir(parents=True, exist_ok=True)
        limite = time.time() + espera_s
        while True:
            try:
                os.close(os.open(str(trava), os.O_CREAT | os.O_EXCL | os.O_WRONLY))
                return trava
            except FileExistsError:
                try:
                    if time.time() - trava.stat().st_mtime > 120:  # trava órfã de um processo que morreu
                        trava.unlink()
                        continue
                except OSError:
                    pass
                if time.time() > limite:
                    raise TimeoutError(f"não consegui travar {trava}")
                time.sleep(0.05)

    def gastar(self) -> bool:
        with _trava_orcamento:
            trava = self._travar()
            try:
                n = self.usadas()
                if n >= self.maximo:
                    return False
                gravar_json(self.arquivo, {"chamadas": n + 1, "maximo": self.maximo})
                return True
            finally:
                try:
                    trava.unlink()
                except OSError:
                    pass


def _matar(proc: subprocess.Popen) -> None:
    """Mata o processo e os filhos (as CLIs em node/go abrem subprocessos)."""
    try:
        if os.name == "nt":
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc.pid)], capture_output=True, check=False)
        else:
            proc.kill()
    except OSError:
        pass


def chamar_cli(professor: str, prompt: str, timeout_s: int, pasta_vazia: str, prefixo=None, margem_s: int = 15) -> dict:
    """Uma chamada real. Devolve {ok, resposta_bruta, erro, tipo_erro, tempo_s}. Não levanta exceção."""
    arq = os.path.join(pasta_vazia, "ultima_mensagem.txt")
    if os.path.exists(arq):
        os.remove(arq)
    t0 = time.time()
    try:
        argv, entrada = P.comando(professor, prompt, arq, timeout_s, prefixo)
    except (ValueError, FileNotFoundError) as e:
        return {"ok": False, "resposta_bruta": None, "erro": str(e), "tipo_erro": "comando", "tempo_s": 0.0}
    env = dict(os.environ, NO_COLOR="1", TERM="dumb")
    try:
        proc = subprocess.Popen(argv, cwd=pasta_vazia, env=env, stdin=subprocess.PIPE if entrada is not None else subprocess.DEVNULL,
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    except OSError as e:
        return {"ok": False, "resposta_bruta": None, "erro": f"não iniciou: {e}", "tipo_erro": "comando", "tempo_s": 0.0}
    try:
        out, err = proc.communicate(entrada.encode("utf-8") if entrada is not None else None, timeout=timeout_s + margem_s)
    except subprocess.TimeoutExpired:
        _matar(proc)
        try:
            proc.communicate(timeout=10)
        except Exception:
            pass
        return {"ok": False, "resposta_bruta": None, "erro": f"tempo-limite de {timeout_s} s", "tipo_erro": "tempo", "tempo_s": round(time.time() - t0, 2)}
    dt = round(time.time() - t0, 2)
    so, se = out.decode("utf-8", "replace"), err.decode("utf-8", "replace")
    bruta, erro = P.extrair(professor, so, se, arq)
    if bruta is not None and proc.returncode == 0:
        return {"ok": True, "resposta_bruta": bruta, "erro": None, "tipo_erro": None, "tempo_s": dt}
    cauda = (P.RX_ANSI.sub("", se)[-400:] + " | " + P.RX_ANSI.sub("", so)[-300:]).strip()
    tipo = "cota" if P.parece_cota(se, so if bruta is None else "") else "cli"
    return {"ok": False, "resposta_bruta": None, "erro": f"{erro or 'rc=' + str(proc.returncode)} :: {cauda}"[:900], "tipo_erro": tipo, "tempo_s": dt}


def obter(professor: str, caso: dict, cache: Path, orc: Orcamento, timeout_s: int, tentativas: int, pasta_vazia: str,
          chamar=chamar_cli, dormir=time.sleep) -> dict:
    """Resposta do cache ou da CLI (com novas tentativas). Só resposta BOA entra no cache; a falha é devolvida e tentada na próxima execução."""
    arq = caminho_cache(cache, professor, caso)
    if arq.exists():
        try:
            reg = json.loads(arq.read_text(encoding="utf-8"))
            if reg.get("ok"):
                return {**reg, "do_cache": True}
        except ValueError:
            pass
    prompt = P.montar_prompt(caso["system"], caso["user"])
    ultimo, feitas = None, 0
    for n in range(1, tentativas + 1):
        if not orc.gastar():
            return {"ok": False, "erro": "orçamento de chamadas esgotado", "tipo_erro": "orcamento", "tempo_s": 0.0, "tentativas": feitas, "do_cache": False}
        feitas = n
        ultimo = chamar(professor, prompt, timeout_s, pasta_vazia)
        if ultimo["ok"]:
            resposta = P.limpar(ultimo["resposta_bruta"])
            if resposta:
                reg = {"ok": True, "professor": professor, "modelo": P.PROFESSORES[professor]["modelo"], "caso_id": caso["id"],
                       "resposta": resposta, "resposta_bruta": ultimo["resposta_bruta"], "tempo_s": ultimo["tempo_s"], "tentativas": n,
                       "quando": time.strftime("%Y-%m-%dT%H:%M:%S")}
                gravar_json(arq, reg)
                return {**reg, "do_cache": False}
            ultimo = {**ultimo, "ok": False, "erro": "resposta vazia depois da limpeza", "tipo_erro": "vazia"}
        if ultimo["tipo_erro"] in ("comando",):
            break
        if n < tentativas:
            dormir(min(60, 5 * 2 ** (n - 1)))
    return {"ok": False, "erro": ultimo["erro"], "tipo_erro": ultimo["tipo_erro"], "tempo_s": ultimo["tempo_s"], "tentativas": feitas, "do_cache": False}


def rodar_cli(cli: str, tarefas: list, resultados: dict, estado: dict, args, cache: Path, orc: Orcamento, chamar=chamar_cli, dormir=time.sleep):
    """Fila de UMA CLI, em série. tarefas = [(professor, caso)]."""
    pasta = tempfile.mkdtemp(prefix=f"professores_{cli}_")  # vazia e fora dos repositórios
    seguidas = {}
    for professor, caso in tarefas:
        if professor in estado["suspensos"]:
            resultados[(caso["id"], professor)] = {"ok": False, "erro": estado["suspensos"][professor], "tipo_erro": "suspenso", "tempo_s": 0.0, "tentativas": 0}
            continue
        r = obter(professor, caso, cache, orc, args.timeout, args.tentativas, pasta, chamar, dormir)
        resultados[(caso["id"], professor)] = r
        if r["ok"]:
            seguidas[professor] = 0
        elif r["tipo_erro"] == "cota":
            seguidas[professor] = seguidas.get(professor, 0) + 1
            if seguidas[professor] >= COTAS_SEGUIDAS_PARA_SUSPENDER:
                estado["suspensos"][professor] = f"suspenso nesta execução: {COTAS_SEGUIDAS_PARA_SUSPENDER} erros de cota seguidos ({r['erro'][:160]})"
        elif r["tipo_erro"] == "orcamento":
            estado["orcamento_esgotado"] = True
        with estado["trava"]:
            estado["feitas"] += 1
            if not args.quieto and (estado["feitas"] % 10 == 0 or estado["feitas"] == estado["total"]):
                print(f"  {estado['feitas']}/{estado['total']} (chamadas reais: {orc.usadas()}/{orc.maximo})", flush=True)
    try:
        for f in os.listdir(pasta):
            os.remove(os.path.join(pasta, f))
        os.rmdir(pasta)
    except OSError:
        pass


def executar(app: str, casos: list, nomes: list, args, cache: Path, orc: Orcamento, chamar=chamar_cli, dormir=time.sleep) -> tuple:
    enviaveis = [c for c in casos if not c.get("protegido") and not (getattr(args, "pular_avaliacao", False) and c.get("so_avaliacao"))]
    filas = {cli: [] for cli in P.CLIS}
    for caso in enviaveis:  # intercalado por caso: uma execução interrompida deixa todos os professores no mesmo ponto
        for nome in nomes:
            filas[P.PROFESSORES[nome]["cli"]].append((nome, caso))
    resultados = {}
    estado = {"suspensos": {}, "orcamento_esgotado": False, "feitas": 0, "total": sum(len(f) for f in filas.values()), "trava": threading.Lock()}
    threads = [threading.Thread(target=rodar_cli, args=(cli, fila, resultados, estado, args, cache, orc, chamar, dormir), daemon=True)
               for cli, fila in filas.items() if fila]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    boas = [{"chave": f"{cid}|{prof}", "caso": next(c for c in enviaveis if c["id"] == cid), "resposta": r["resposta"]}
            for (cid, prof), r in resultados.items() if r["ok"]]
    ver = {v["chave"]: v for v in vereditos(app, boas)}
    linhas = []
    for caso in enviaveis:
        for nome in nomes:
            r = resultados.get((caso["id"], nome))
            if r is None:
                continue
            linha = {"caso_id": caso["id"], "app": app, "tipo": caso["tipo"], "idioma": caso["idioma"], "professor": nome,
                     "modelo": P.PROFESSORES[nome]["modelo"], "ok_chamada": r["ok"], "tempo_s": r.get("tempo_s"), "tentativas": r.get("tentativas"),
                     "do_cache": r.get("do_cache", False)}
            if r["ok"]:
                v = ver[f"{caso['id']}|{nome}"]
                linha.update(resposta=r["resposta"], chars=len(r["resposta"]),
                             veredito={k: v[k] for k in v if k != "chave"})
            else:
                linha.update(resposta=None, erro=r["erro"], tipo_erro=r["tipo_erro"])
            linhas.append(linha)
    resumo = {"app": app, "casos": len(casos), "enviaveis": len(enviaveis), "professores": nomes, "suspensos": estado["suspensos"],
              "orcamento_esgotado": estado["orcamento_esgotado"], "chamadas_reais_acumuladas": orc.usadas(), "max_chamadas": orc.maximo,
              "respostas": sum(1 for x in linhas if x["ok_chamada"]), "falhas": sum(1 for x in linhas if not x["ok_chamada"])}
    return linhas, resumo


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--app", required=True, choices=("reforma", "quimica", "achavaga"))
    ap.add_argument("--casos", required=True)
    ap.add_argument("--rotulo", default="piloto")
    ap.add_argument("--professores", default=",".join(P.PROFESSORES), help="lista com vírgula (padrão: os oito)")
    ap.add_argument("--timeout", type=int, default=180, help="segundos por chamada")
    ap.add_argument("--tentativas", type=int, default=2)
    ap.add_argument("--max-chamadas", type=int, default=750, help="teto de chamadas reais somadas em out/orcamento.json")
    ap.add_argument("--orcamento", default=str(OUT / "orcamento.json"))
    ap.add_argument("--cache", default=str(OUT / "cache"))
    ap.add_argument("--quieto", action="store_true")
    ap.add_argument("--pular-avaliacao", action="store_true",
                    help="não envia casos `so_avaliacao` (gate/holdout do app: nunca treinam, então não precisam de resposta de professor)")
    a = ap.parse_args(argv)

    nomes = [n.strip() for n in a.professores.split(",") if n.strip()]
    desconhecidos = [n for n in nomes if n not in P.PROFESSORES]
    if desconhecidos:
        raise SystemExit(f"professor desconhecido: {desconhecidos} (válidos: {', '.join(P.PROFESSORES)})")
    casos = ler_jsonl(a.casos)
    if not casos:
        raise SystemExit(f"nenhum caso em {a.casos}")
    orc = Orcamento(Path(a.orcamento), a.max_chamadas)
    t0 = time.time()
    linhas, resumo = executar(a.app, casos, nomes, a, Path(a.cache), orc)
    resumo["segundos"] = round(time.time() - t0, 1)
    destino = OUT / a.rotulo
    gravar_jsonl(destino / f"{a.app}.respostas.jsonl", linhas)
    gravar_json(destino / f"{a.app}.execucao.json", resumo)
    print(json.dumps({k: v for k, v in resumo.items() if k != "professores"}, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
