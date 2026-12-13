# -*- coding: utf-8 -*-
"""
Valida os arquivos de .github/: YAML bem formado e estrutura mínima de cada workflow, e a SINTAXE DE SHELL de cada passo `run` (bash -n).
Motivo (visto em outro app do repositório): um bloco `run:` com uma linha na coluna 0 invalida o workflow, que falha em 0 s, sem log, e só se percebe depois do push.

Precisa de PyYAML (pip install pyyaml); sem ele os testes são pulados. A checagem de shell precisa de `bash` (há no runner do GitHub e no Git Bash).
Uso: python -m unittest discover -s tools -p "test_workflows.py"
"""
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

try:
    import yaml
except ImportError:  # pragma: no cover
    yaml = None

RAIZ = Path(__file__).resolve().parent.parent
# Repositório único (SaibaTudo): os workflows ficam na raiz do repositório, com o prefixo do app.
REPO = next(p for p in [RAIZ, *RAIZ.parents] if (p / ".github" / "workflows").is_dir())
GITHUB = REPO / ".github"
WORKFLOWS = sorted((GITHUB / "workflows").glob("acordes-*.yml"))
BASH = shutil.which("bash")
# O único workflow que publica (Vercel, projeto saibatudo-acordes) e os únicos segredos que ele pode ler.
PUBLICACAO = "acordes-deploy.yml"
SEGREDOS_DA_PUBLICACAO = {"VERCEL_ORG_ID", "VERCEL_PROJECT_ID_ACORDES", "VERCEL_TOKEN_TIME"}


def _carregar(p: Path):
    return yaml.safe_load(p.read_text(encoding="utf-8"))


@unittest.skipIf(yaml is None, "PyYAML não instalado")
class Yaml(unittest.TestCase):
    def test_ha_workflows(self):
        self.assertGreaterEqual(len(WORKFLOWS), 2)

    def test_todos_os_yaml_do_github_sao_validos(self):
        for p in [*WORKFLOWS, *GITHUB.glob("*.yml")]:
            with self.subTest(arquivo=p.name):
                self.assertIsInstance(_carregar(p), dict)

    def test_estrutura_minima_dos_workflows(self):
        for p in WORKFLOWS:
            with self.subTest(arquivo=p.name):
                d = _carregar(p)
                self.assertIn("name", d)
                self.assertTrue("on" in d or True in d, "gatilho (`on`; o YAML 1.1 lê `on` como True)")
                self.assertTrue(d.get("jobs"), "sem jobs")
                for nome, job in d["jobs"].items():
                    self.assertIn("runs-on", job, nome)
                    self.assertTrue(job.get("steps"), f"{nome}: sem steps")
                    for passo in job["steps"]:
                        self.assertTrue("run" in passo or "uses" in passo, f"{nome}: passo sem run/uses: {passo}")

    def test_workflows_com_escrita_declaram_permissoes(self):
        # quem faz push, abre issue ou PR precisa dizer o que pode (o padrão do repositório pode ser só leitura)
        for nome in (PUBLICACAO,):
            with self.subTest(arquivo=nome):
                self.assertIn("permissions", _carregar(GITHUB / "workflows" / nome))

    def test_so_o_workflow_de_publicacao_usa_vercel_e_segredos(self):
        # o app não tem segredo próprio nem API: só acordes-deploy.yml fala com a Vercel, e só com os três segredos de publicação
        self.assertIn(PUBLICACAO, [p.name for p in WORKFLOWS])
        for p in WORKFLOWS:
            if p.name == PUBLICACAO:
                continue
            with self.subTest(arquivo=p.name):
                texto = p.read_text(encoding="utf-8")
                self.assertNotIn("vercel", texto.lower(), f"só {PUBLICACAO} publica")
                self.assertNotIn("secrets.", texto, f"só {PUBLICACAO} usa segredo")

    def test_workflow_de_publicacao_e_manual_so_le_o_repositorio_e_usa_so_os_segredos_da_vercel(self):
        p = GITHUB / "workflows" / PUBLICACAO
        texto = p.read_text(encoding="utf-8")
        d = _carregar(p)
        gatilho = d.get("on", d.get(True))
        self.assertEqual(list(gatilho), ["workflow_dispatch"], "publicação só por acionamento manual (push não publica)")
        self.assertEqual(d["permissions"], {"contents": "read"})
        self.assertEqual(d["concurrency"]["group"], "acordes-deploy")
        self.assertIs(d["concurrency"]["cancel-in-progress"], False, "uma publicação não cancela a outra")
        self.assertEqual(set(re.findall(r"secrets\.([A-Za-z0-9_]+)", texto)), SEGREDOS_DA_PUBLICACAO)
        self.assertNotIn("vars.", texto, "o app não usa variável de ambiente")
        (job,) = d["jobs"].values()
        self.assertNotIn("permissions", job)
        self.assertEqual(job["env"]["VERCEL_PROJECT_ID"], "${{ secrets.VERCEL_PROJECT_ID_ACORDES }}")
        self.assertEqual(job["env"]["VERCEL_ORG_ID"], "${{ secrets.VERCEL_ORG_ID }}")
        passos = [str(s.get("run", "")) for s in job["steps"]]
        ordem = [next((i for i, s in enumerate(passos) if trecho in s), -1) for trecho in
                 ('node --test "web/test/*.test.mjs"', "node web/build.mjs", "vercel deploy --prod", "saibatudo-acordes.vercel.app/acordes")]
        self.assertTrue(all(i >= 0 for i in ordem) and ordem == sorted(ordem), f"testes → build → deploy → conferência: {ordem}")
        self.assertEqual(sum("vercel deploy" in s for s in passos), 1)
        self.assertIn("js/build-info.js", passos[ordem[3]], "confere a versão publicada (o app não tem /api/health)")
        self.assertNotIn("/api/", texto.replace("/api/health:", ""), "o app não tem API")

    def test_nenhum_workflow_usa_segredo_em_if_de_job_sem_env(self):
        # `secrets` não existe em `if:` de job/step: erro clássico que invalida o workflow
        for p in WORKFLOWS:
            with self.subTest(arquivo=p.name):
                for nome, job in _carregar(p)["jobs"].items():
                    for passo in job["steps"]:
                        cond = str(passo.get("if", ""))
                        self.assertNotIn("secrets.", cond, f"{nome}: `secrets` não pode ser usado em if (use env)")


    def test_regras_do_repositorio_unico(self):
        # CLAUDE.md da raiz, regra 2: pasta do app como diretório de trabalho, filtros de caminho só do app (ou do próprio workflow) e
        # concorrência com o prefixo do app
        for p in WORKFLOWS:
            with self.subTest(arquivo=p.name):
                d = _carregar(p)
                self.assertTrue(str(d["name"]).startswith("Acordes"), d["name"])
                self.assertEqual(d.get("defaults", {}).get("run", {}).get("working-directory"), "apps/acordes")
                gatilho = d.get("on", d.get(True)) or {}
                for evento in ("push", "pull_request"):
                    for caminho in (gatilho.get(evento) or {}).get("paths", []) if isinstance(gatilho, dict) else []:
                        self.assertTrue(caminho.lstrip("!").startswith("apps/acordes/") or caminho == f".github/workflows/{p.name}", caminho)
                if "concurrency" in d:
                    grupo = d["concurrency"]["group"] if isinstance(d["concurrency"], dict) else d["concurrency"]
                    self.assertTrue(str(grupo).startswith("acordes-"), grupo)

    def test_sintaxe_de_shell_de_cada_passo_run(self):
        for p in WORKFLOWS:
            for nome, job in _carregar(p)["jobs"].items():
                for i, passo in enumerate(job["steps"]):
                    script = passo.get("run")
                    if not script:
                        continue
                    with self.subTest(arquivo=p.name, job=nome, passo=passo.get("name", i)):
                        limpo = re.sub(r"\$\{\{.*?\}\}", "X", script, flags=re.S)  # expressões do Actions não são shell
                        with tempfile.NamedTemporaryFile("w", suffix=".sh", delete=False, encoding="utf-8", newline="\n") as f:
                            f.write(limpo)
                        try:
                            r = subprocess.run([BASH, "-n", f.name], capture_output=True, text=True)
                        finally:
                            Path(f.name).unlink(missing_ok=True)
                        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()
