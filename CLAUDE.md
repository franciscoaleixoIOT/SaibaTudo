# SaibaTudo — guia para agentes de código (repositório único)

Uma pasta por app. **Antes de mexer num app, leia o `CLAUDE.md` e o `docs/PROJECT_MEMORY.md` dele**: as regras de cada
app (neutralidade eleitoral e congelamento em eleições; licenças e segurança química em química; privacidade nos dois)
continuam valendo dentro da pasta.

- `portal/` — a home de saibatudo.net. Vercel `saibatudo-portal`, servida pelo proxy de eleições; publica a cada push.
- `apps/eleicoes2026/` — SaibaTudo Eleições 2026. Vercel `saibatudo`, que responde por saibatudo.net e encaminha a home e
  os outros apps.
  Congelamento do 2º turno (24 a 26/10/2026) **encerrado em 26/10** com o fim das eleições; a guarda (`eleicoes-congelamento.yml`) passa sozinha fora da janela.
- `apps/quimica/` — SaibaTudo Química. Vercel `saibatudo-quimica`, servido em saibatudo.net/quimica/ por proxy.
- `apps/llms/` — SaibaTudo LLMs (como um modelo de linguagem funciona: vetores de palavras em 3D, lições, assistente em seis idiomas com
  chinês). Vercel `saibatudo-llms`, servido em saibatudo.net/llms/ por proxy (rota no ar desde 26/10/2026; alias direto `saibatudo-llms.vercel.app/llms/`).
- `apps/acordes/` — SaibaTudo Acordes (diagramas de acordes para qualquer instrumento de cordas e afinação, afinações abertas sem forçar as
  cordas, banco pessoal; tudo calculado no aparelho, sem API nem dados; cinco idiomas, sem chinês). Vercel `saibatudo-acordes`, servido em
  saibatudo.net/acordes/ por proxy; publica só por `gh workflow run acordes-deploy.yml` (alias direto `saibatudo-acordes.vercel.app/acordes/`).

## Regras do repositório
1. **Cada app é autocontido.** Scripts e testes usam caminhos relativos à pasta do app: rode tudo de dentro dela.
   Nenhum app importa arquivo de outro.
2. **Workflows** ficam em `.github/workflows/<app>-*.yml`, com `defaults.run.working-directory: apps/<app>` e filtro
   `paths: apps/<app>/**`. Num workflow novo, prefixe também concorrência, etiquetas de issue, segredos e variáveis.
   O validador de cada app (`apps/<app>/tools/test_workflows.py`) confere os workflows do seu prefixo.
3. **Segredos nunca no Git nem no chat.** Locais: `apps/<app>/secrets/` (ignorado). No GitHub: eleições sem sufixo
   (legado), química com `_QUIMICA`, LLMs com `_LLMS`, Acordes com `_ACORDES` (só `VERCEL_PROJECT_ID_ACORDES`: o app não tem outro segredo); `VERCEL_ORG_ID` compartilhado. `VERCEL_TOKEN` só publica eleições (token restrito);
   portal, química, LLMs e Acordes usam `VERCEL_TOKEN_TIME` (acesso ao time inteiro). Arquivo local: `secrets/` na raiz (ignorado).
4. **Vercel:** cada app publica da própria pasta (`vercel deploy --prod` dentro de `apps/<app>`, com `.vercelignore`
   próprio). A CLI não lê o `.gitignore`. A cota de uploads é da conta inteira; medir antes de um deploy grande:
   `python apps/quimica/tools/vercel_cota.py --minimo N`.
5. **Domínio:** um app novo precisa de regras de proxy em `apps/eleicoes2026/vercel.json` (fora do congelamento), de
   exclusão no service worker da home (`portal/src/sw.js`) e de cartão em `portal/src/portal/apps.js`;
   `node --test "tests/*.test.mjs"` (raiz) confere os três. Passo a passo: `portal/README.md`.
6. **Cada app publica pelo próprio workflow**. Durante a pausa eleitoral, `eleicoes-data-refresh.yml` publica somente por acionamento manual e usa o snapshot assinado versionado por padrão. Química e LLMs usam seus próprios workflows; o Acordes publica só à mão por `acordes-deploy.yml` (push roda só `acordes-ci.yml`).
   A home (`portal/`) publica a cada push que a toca (`portal-ci.yml`). Mudou `apps/eleicoes2026/vercel.json` (rotas da
   home e dos apps)? Só vale depois do próximo `eleicoes-data-refresh.yml`. Depois de cada push, conferir todos os
   workflows disparados (`gh run list --limit 10`). **Push com mais de 300 arquivos** (ex.: pacote de dados regerado): o GitHub
   só avalia os filtros de caminho nos primeiros 300 e pode não disparar o workflow de outro projeto do mesmo commit —
   separe o commit de dados do de código, ou rode o workflow à mão (`gh workflow run <arquivo>.yml`).
7. **Assistente (caixa de pergunta e resposta):** todo app segue [`docs/PADRAO_ASSISTENTE.md`](docs/PADRAO_ASSISTENTE.md)
   (campo que cresce, limpo ao enviar, histórico com ↑/↓, contexto da conversa, origem e data dos dados, copiar, fechar,
   relatar, nuvem opt-in, acessibilidade). Melhoria num app → portar para os outros e atualizar o documento.
8. **IA dos apps:** plano para a **SaibaTudo IA** (substituir o Qwen genérico da nuvem por modelos próprios, base Qwen3, um NLU
   para todos os apps e um explicador treinado em comportamento) em [`docs/PLANO_IA_SAIBATUDO.md`](docs/PLANO_IA_SAIBATUDO.md);
   treino sempre local, gate antes de publicar, eleições só depois do congelamento.
9. **Windows:** `git config core.longpaths true` (alguns caminhos de química passam de 200 caracteres). Depois de usar o
   WSL, `wsl --shutdown`.
