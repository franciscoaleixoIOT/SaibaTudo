# SaibaTudo Acordes — guia para agentes de código

> App do ecossistema SaibaTudo (repositório único, pasta `apps/acordes/`). Guia da raiz: [`../../CLAUDE.md`](../../CLAUDE.md).
> O molde de estrutura é o SaibaTudo LLMs (`../llms/`), mas **nenhum arquivo é importado de outro app**: tudo aqui é cópia própria.
> Rode todos os comandos de dentro desta pasta. Estado e histórico: [`docs/PROJECT_MEMORY.md`](docs/PROJECT_MEMORY.md);
> o que falta: [`docs/PENDENCIAS.md`](docs/PENDENCIAS.md); desenho: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

O app **gera e mostra diagramas de acordes para qualquer instrumento de cordas, em qualquer afinação** (qualquer número de cordas,
ordens duplas, afinações reentrantes): a pessoa escolhe ou digita a afinação, digita a cifra e vê as posições da mais confortável para
a menos. Também identifica um acorde pelas casas, propõe **afinações abertas** para um acorde sem passar da tensão da afinação de
referência, e guarda um **banco de acordes** no navegador. Rota: `saibatudo.net/acordes/` (projeto Vercel `saibatudo-acordes`; rota, cartão da home e workflow de publicação prontos em 13/12/2026,
**primeira publicação pendente**: ordem em `docs/PENDENCIAS.md`).

## Regras que não se negociam
1. **Tudo é conta, feita no aparelho.** O núcleo (`web/src/acordes/js/nucleo/`) é JavaScript puro, sem dependência, sem rede e sem IA.
   Nenhuma posição, nota, nome de acorde ou percentual de tensão vem de tabela pronta ou de modelo: vem de cálculo com teste.
   O núcleo não toca em DOM, `localStorage` nem catálogo de idioma (devolve códigos e dados; a tela traduz).
2. **Sem conteúdo protegido.** Nenhuma letra, cifra de música, tabela ou diagrama copiado de livro ou site. Fórmulas de acordes,
   afinações e digitações são fatos: são geradas pelo código e conferidas por teste; os gabaritos em `web/test/fixtures/` foram
   escritos no projeto.
3. **Segurança das cordas.** Por padrão nenhuma corda sobe acima da afinação de referência; descer tem limite (padrão 4 semitons).
   Os tetos (`LIMITES` em `nucleo/tensao.js`: subir 2, descer 7) são fixos e nenhuma opção de quem chama passa deles. O app mostra só a
   **variação** de tensão (razão 2^(n/6)); tensão absoluta só entra com fonte de densidade de corda de licença aberta, citada
   (`docs/PENDENCIAS.md`). O aviso de segurança da tela de afinações não sai.
4. **Cinco idiomas, um código:** pt-BR (padrão), en, es, de, fr. Todo texto passa pelos catálogos
   (`web/src/acordes/js/i18n/catalogos/`); o teste recusa chave faltando, chave sem uso e frase fixa em português no código.
   Os nomes de notas seguem o idioma (Dó Ré Mi; C D E; alemão com H e B) e o que o app mostra pode ser digitado de volta.
   As cifras ficam em letras em todos os idiomas.
5. **Sem CDN, CSP estrita, sem analytics, sem anúncios, sem login, sem servidor.** Nada de `fetch` no app; nada de estilo ou script
   inline (o SVG do diagrama recebe só classes; as cores estão no CSS). Preferências, históricos e banco ficam no `localStorage`
   (`sta:prefs`, `sta:banco`) e são apagados em Configurações.
6. **Topo e tema iguais aos dos outros apps** (botão `#btn-tema`, link para a página principal, tema do site em `st26:prefs`):
   `web/test/tema.test.mjs` repete as conferências de `tests/tema.test.mjs` da raiz.
7. **Caixa de entrada** segue o que se aplica de [`../../docs/PADRAO_ASSISTENTE.md`](../../docs/PADRAO_ASSISTENTE.md): campo limpo
   ao enviar (texto recusado fica para corrigir), histórico com ↑/↓ e botões, item recuperado pode ser enviado na hora, X volta ao fim
   do histórico. Não há assistente nem nuvem.
8. **Segredos:** o app não usa nenhum. Não crie `secrets/` com conteúdo, nem variável de ambiente.

## Comandos
```bash
node --test "web/test/*.test.mjs"        # 105 testes: núcleo com gabarito, idiomas, tema, diagrama, build (sempre com o filtro de arquivos)
node web/build.mjs                       # gera web/dist/ (minifica, preenche o service worker)
node web/serve.mjs                       # serve web/dist em http://127.0.0.1:4173/acordes/ com os cabeçalhos do vercel.json (PORT=… muda a porta)
node web/tools/medir_gerador.mjs         # tempos do gerador de posições (4 a 12 cordas)
node web/tools/gerar_manifestos.mjs      # regrava os manifestos do PWA a partir dos catálogos (--check só confere)
node web/tools/gerar_icones.mjs          # regrava o ícone (brand/)
python -m unittest discover -s tools -p "test_*.py"   # validador de .github/workflows/acordes-*.yml (precisa de PyYAML)
gh workflow run acordes-deploy.yml       # publica (testes, build, vercel deploy --prod, conferência do site); push na main NÃO publica
```
No Windows/Git Bash use `npm.cmd` se for chamar os scripts do `web/package.json`.

## Ao mexer
- **Modelo de conforto** (`nucleo/posicoes.js`, comentário do topo): mudou um peso → rode `web/test/posicoes.test.mjs` (gabarito de
  71 acordes com limites de colocação) e `medir_gerador.mjs`, e atualize `docs/ARCHITECTURE.md` e a tela Sobre (catálogos).
- **Cifra nova ou sufixo novo** (`nucleo/cifra.js`): caso em `web/test/cifra.test.mjs`; o nome escrito tem de ser lido de volta.
- **Afinação predefinida nova** (`nucleo/afinacao.js`): nome nos cinco catálogos (`predefinicoes.<id>`); o teste de i18n cobra.
- **Texto novo:** chave nos cinco catálogos; depois `node web/tools/gerar_manifestos.mjs` se mexeu em `marca`, `app.abas` ou
  `html.descricao`.
- **Publicação:** só por `.github/workflows/acordes-deploy.yml` (manual), com `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID_ACORDES` e
  `VERCEL_TOKEN_TIME`; `tools/test_workflows.py` recusa Vercel ou segredo em qualquer outro workflow do app. Não há `/api/health`: a
  conferência lê `/acordes/js/build-info.js` (a versão do build) e o service worker. Rotas do domínio em
  `apps/eleicoes2026/vercel.json`; cartão e exclusão do service worker em `portal/` (cópia própria do ícone em
  `portal/src/portal/brand/svg/acordes-icon.svg`: mudou `brand/acordes-icon.svg` → copiar de novo).
