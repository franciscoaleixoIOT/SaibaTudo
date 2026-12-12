# Contrato de dados — SaibaTudo Química

Pacote: `data/quimica/`. Tudo em JSON UTF-8, chaves em `camelCase`, textos em **português do Brasil** por padrão; valores numéricos em **SI** (K, Pa, kg·m⁻³, J) com o campo
`unidade` quando houver ambiguidade. Nenhum campo é inventado: **ausência de dado = ausência de campo**. Cada registro traz `fontes` (lista de `{nome, url, licenca, acessadoEm}`).

**Idiomas (docs/I18N.md §4).** Códigos BCP 47, sempre estes: `pt-BR` (padrão e referência), `en`, `es`, `de`, `fr`. Os campos por idioma são dicionários
`{ "<idioma>": valor }` em que **só entram os idiomas com dado** — o cliente cai para `en` e depois para `pt-BR` e **rotula** a reserva ("nome em inglês"). Nenhum
texto é traduzido por máquina: nomes vêm do Wikidata (CC0), textos da Wikipédia de cada idioma (CC BY-SA 4.0) e frases GHS do Anexo III multilíngue do CLP (EUR-Lex).
Os campos antigos (`nome`, `nomeEn`, `sinonimos`, `texto`, `pictogramas`…) continuam em português/inglês como sempre, por compatibilidade. O build escolhe os idiomas com
`python pipeline/build.py --idiomas pt-BR,en,es,de,fr` (padrão: os cinco; `--sem-textos-idiomas` pula a Wikipédia em en/es/de/fr).

## 1. `manifest.json` (+ `manifest.sig`)
Mesmo esquema do app de eleições: `{ version, generatedAt, schemaVersion: 1, files: { "<caminho>": { bytes, sha256 } }, sources: [...], licencas: [...],
idiomas: ["pt-BR", "en", "es", "de", "fr"], contagens: {...}, atribuicao, cliente: { pollIntervalMinutes: 10080, baseUrl, nlu: { endpoint }, ask: { enabled: false },
melhoria: { enabled: false } } }`. `cliente.ask.enabled` e `cliente.melhoria.enabled` vêm das variáveis de ambiente do build `SAIBATUDO_ASK_ENABLED` e
`SAIBATUDO_MELHORIA_ENABLED` (`1`/`true`/`sim`/`on`/`yes` = ligado; ausente ou outro valor = `false`), que o `quimica-data-refresh.yml` preenche com
`vars.QUIMICA_ASK_ENABLED` e `vars.QUIMICA_MELHORIA_ENABLED`; `nlu.endpoint` é sempre `https://saibatudo.net/quimica/api/nlu`. A assinatura é ECDSA P-256/SHA-256 (DER, Base64) do arquivo `manifest.json` byte a byte; chave pública em
`pipeline/data_signing_public.pem` (e `.b64` para o site e o app). `pollIntervalMinutes` = 7 dias. `files` lista **todos** os arquivos do pacote, inclusive cada lote de
textos e `textos/index.json` (§5), com SHA-256; `stats.json` fica fora.
- `idiomas`: os idiomas construídos neste pacote (pt-BR sempre primeiro).
- `contagens`: `{ elementos, compostos, constantes, textos, textosPorFonte: { "wikipedia-pt": 925, "wikipedia-en": 1073, ... , "chebi": 1305 }, textosPorIdioma:
  { "pt-BR": 1183, "en": 2613, "es": 981, "de": 766, "fr": 804 }, lotesDeTextos: 36, compostosComGhsHarmonizado, compostosComCas,
  compostosComNomePorIdioma: { "pt-BR": 1964, "en": 1963, ... }, elementosComNomePorIdioma: { ... } }`. As chaves de `textosPorFonte` são **fonte e idioma**
  (ids de `fontes.json`: `wikipedia-pt`, `wikipedia-en`, `wikipedia-es`, `wikipedia-de`, `wikipedia-fr`, `wikibooks-pt`, `chebi`, `gutenberg-14474`, `gold-book`).

## 2. `elementos.json` — 118 elementos
```json
{ "z": 8, "simbolo": "O", "nome": "Oxigênio", "nomeEn": "Oxygen",
  "nomes": { "pt-BR": "Oxigênio", "en": "Oxygen", "es": "oxígeno", "de": "Sauerstoff", "fr": "oxygène" },
  "massaAtomica": 15.999, "massaAtomicaIncerteza": null,
  "grupo": 16, "periodo": 2, "bloco": "p", "categoria": "nao_metal",
  "configuracaoEletronica": "[He] 2s2 2p4", "eletronegatividade": 3.44, "raioAtomicoPm": 152, "afinidadeEletronicaKJmol": 141.0,
  "energiaIonizacaoKJmol": 1313.9, "pontoFusaoK": 54.36, "pontoEbulicaoK": 90.188, "densidadeKgm3": 1.429, "estadoPadrao": "gas",
  "estadosOxidacao": [-2, -1, 0, 1, 2], "descoberta": { "ano": 1774, "por": "Carl Wilhelm Scheele; Joseph Priestley" }, "wikidata": "Q629",
  "fontes": [ { "nome": "PubChem Periodic Table", "url": "https://pubchem.ncbi.nlm.nih.gov/periodic-table/", "licenca": "domínio público (NIH)", "acessadoEm": "2026-10-10" } ] }
```
`categoria` ∈ `metal_alcalino | metal_alcalino_terroso | metal_transicao | metal_pos_transicao | semimetal | nao_metal | halogenio | gas_nobre | lantanideo | actinideo | desconhecida`.
Nomes em PT seguem a **SBQ/IUPAC-PT** (ex.: "Oxigênio", "Hidrogênio"); `nomeEn` fica para busca.
`nomes` (opcional): `pt-BR` = `nome` (SBQ continua a autoridade), `en` = `nomeEn` (PubChem), `es`/`de`/`fr` = rótulo (`rdfs:label`) do item do elemento no Wikidata,
**como está lá** (minúsculas em es/fr, maiúscula em de — o cliente capitaliza na exibição). Idioma sem rótulo = chave ausente. O validador exige `nomes["pt-BR"] == nome`.
- `energiaIonizacaoKJmol` = **1ª** energia de ionização. Desde 16/10/2026 vem do Wikidata (P2260, número de ordem 1, referência ao NIST ASD, Z ≤ 103) quando há;
  senão do PubChem. `eletronegatividade` = escala de Pauling (valores revisados de Allred, como no PubChem). `afinidadeEletronicaKJmol` = PubChem.
- `fontesPorPropriedade` (opcional, mesmo formato de §3.1): origem de `energiaIonizacaoKJmol` (Wikidata com `declaracao`, `referencia`, `valorOriginal`
  em eV e `substituiu: {valor, fonte}` quando trocou o do PubChem; ou PubChem), `eletronegatividade` (`escala: "Pauling"`, `nota`) e `afinidadeEletronicaKJmol`
  (PubChem; `aviso` + `revisar: true` nos valores achados desatualizados na conferência de 11/10/2026). A lista `fontes` do registro continua valendo.

## 3. `compostos/<lote>.json` — compostos (núcleo: ~2.000; lotes de 200 por arquivo, `compostos/index.json` com `{ porCid, nomes, nomesPorIdioma, lotes }`)
```json
{ "cid": 2244, "nome": "Ácido acetilsalicílico", "nomePopular": "Aspirina", "nomeIupac": "2-acetyloxybenzoic acid", "sinonimos": ["aspirina", "AAS"],
  "nomes": { "pt-BR": "Ácido acetilsalicílico", "en": "aspirin", "es": "ácido acetilsalicílico", "de": "Acetylsalicylsäure", "fr": "acide acétylsalicylique" },
  "sinonimosPorIdioma": { "en": ["acetylsalicylic acid", "ASA", "o-acetoxybenzoic acid"], "es": ["Cardirene"], "de": ["acesal", "ASS"], "fr": ["aspirine"] },
  "formula": "C9H8O4", "formulaHill": "C9H8O4", "massaMolar": 180.16, "massaExata": 180.0423, "smiles": "CC(=O)OC1=CC=CC=C1C(=O)O", "inchiKey": "BSYNRYMUTXBXSQ-UHFFFAOYSA-N",
  "cas": "50-78-2", "propriedades": { "xlogp": 1.2, "doadoresH": 1, "aceptoresH": 4, "ligacoesRotaveis": 3, "carga": 0, "tpsa": 63.6 },
  "ghs": { "pictogramas": ["GHS07"], "palavraSinal": "Atenção", "frasesH": ["H302", "H315", "H319"], "fonte": "Regulation (EC) No 1272/2008 ...",
           "entrada": "<nome da entrada no PubChem>", "indice": "607-xxx-00-x", "casadoPor": "cas" },
  "classes": ["acido_carboxilico", "ester", "aromatico"], "wikidata": "Q18216", "icsc": null,
  "fontes": [ { "nome": "PubChem CID 2244", "url": "https://pubchem.ncbi.nlm.nih.gov/compound/2244", "licenca": "domínio público (NIH)", "acessadoEm": "2026-10-10" } ] }
```
- `ghs` (só a classificação harmonizada do CLP, Anexo VI): `indice` = número de índice do Anexo VI; `casadoPor` = a chave forte que liga o composto à
  entrada (17/10/2026): `cas` (CAS do composto entre os CAS da linha do Anexo VI), `ec`, `indice` ou `nome` (nome/IUPAC/sinônimo exatamente igual, sem
  acento/caixa). CAS ou EC presentes dos dois lados e diferentes = sem GHS; entrada UVCB/produto-por-processo/massa de reação nunca casa com composto puro.
  Sem chave forte, o composto fica **sem** `ghs` (o NaCl recebia o corante poliazo 611-142-00-3). O `validar()` do build recusa `ghs` sem `casadoPor`.
  Auditoria sem rede: `python tools/auditar_ghs.py [--pacote DIR]`.

Nome em PT: do Wikidata (rótulo `pt`/`pt-br`) quando existir; senão o nome IUPAC em inglês com `nomePtPendente: true` (a interface mostra o IUPAC).
- `propriedades`: os 6 campos **calculados** do PubChem (`xlogp`, `tpsa`, `doadoresH`, `aceptoresH`, `ligacoesRotaveis`, `carga`) e, desde 16/10/2026, as
  propriedades **medidas** de §3.1 (cada uma com a sua origem em `fontesPorPropriedade`).

### 3.1 Propriedades medidas e origem por valor (`fontesPorPropriedade`, 16/10/2026)
```json
"propriedades": { "xlogp": -0.1, "pontoFusaoK": 159.05, "pontoEbulicaoK": 351.44, "pka": 16, "estadoPadrao": "liquido" },
"fontesPorPropriedade": {
  "pontoFusaoK": { "nome": "Wikidata", "url": "https://www.wikidata.org/wiki/Q153#P2101", "licenca": "CC0", "acessadoEm": "2026-10-16",
                   "declaracao": "Q153$7ebc8bac-4fbb-6f40-72e8-d99b593d7a5a",
                   "referencia": "Basic Laboratory and Industrial Chemicals: A CRC Quick Reference Handbook (Q22236188)",
                   "valorOriginal": -114.1, "unidadeOriginal": "°C" },
  "pontoEbulicaoK": { "...": "...", "condicoes": { "pressaoPa": 101325 } },
  "estadoPadrao": { "nome": "derivado (SaibaTudo Química)", "licenca": "CC0", "metodo": "pontoFusaoK e pontoEbulicaoK do pacote comparados com 298,15 K (1 atm)", "acessadoEm": "2026-10-16",
                    "nomePorIdioma": { "pt-BR": "derivado (SaibaTudo Química)", "en": "derived (SaibaTudo Química)", "...": "..." },
                    "metodoPorIdioma": { "pt-BR": "pontoFusaoK e pontoEbulicaoK do pacote comparados com 298,15 K (1 atm)", "en": "pontoFusaoK and pontoEbulicaoK from the package compared with 298.15 K (1 atm)", "...": "..." } } }
```
| Campo | Unidade | Wikidata | Observação |
| :-- | :-- | :-- | :-- |
| `pontoFusaoK` | K | P2101 | sem pressão declarada ou a 1 atm |
| `pontoEbulicaoK` | K | P2102 | idem; outra pressão fica fora |
| `densidadeKgm3` | kg/m³ | P2054 | temperatura em `condicoes.temperaturaK` (a mais próxima de 298,15 K vence); `condicoes.fase` quando declarada |
| `solubilidadeAguaG100g` | g por 100 g de água | P2177 (g/100 g ou g/kg **de solvente**) | só solvente = água; temperatura em `condicoes` |
| `solubilidadeAguaGL` | g/L (= kg/m³) | P2177 (g/L, mg/L, g/m³, kg/m³) | idem |
| `pka` | — | P1117 | o **menor** pKa aceito (1ª dissociação); para bases o Wikidata costuma dar o pKa do ácido conjugado; ácidos fortes ficam sem |
| `pkaValores` | — | P1117 | lista crescente, só quando há mais de um valor distinto (agrupados a < 0,5); `fontesPorPropriedade.pkaValores` é lista alinhada |
| `estadoPadrao` | `solido`/`liquido`/`gas` | derivado | a 298,15 K e 1 atm, de `pontoFusaoK`/`pontoEbulicaoK`; ausente a ±2 K de 298,15 K |
| `entalpiaFormacaoKJmol` | kJ/mol (2 casas) | chembox `DeltaHf` da Wikipédia em inglês (primário, CC BY-SA 4.0); Wikidata P3078 (CC0) só onde o artigo não tem o campo | entalpia padrão de formação a 298,15 K (17/10/2026, `CALCULADORAS_2026-10-17.md` §3). Estado padrão: `condicoes.fase` (`solido`/`liquido`/`gas`) quando a fonte marca; valor de fase diferente do `estadoPadrao` fica fora. Wikidata: só referência forte (P248/P854). Id no NLU/`regras.propriedades`: `entalpiaFormacaoKJmol` |
| `energiaGibbsFormacaoKJmol` | kJ/mol (2 casas) | chembox `DeltaGf` | ΔG de formação padrão a 298,15 K, mesmas regras de fase. Id no NLU/`regras.propriedades`: `energiaGibbsFormacaoKJmol` (18/10/2026, `CALCULADORAS_2026-10-17.md` §7) |
| `entropiaPadraoJmolK` | J/(mol·K) (2 casas) | chembox `Entropy` | entropia molar padrão a 298,15 K, mesmas regras de fase. Id no NLU/`regras.propriedades`: `entropiaPadraoJmolK` (18/10/2026, §7) |

- **Termoquímica padrão (17/10/2026).** `entalpiaFormacaoKJmol`, `energiaGibbsFormacaoKJmol` e `entropiaPadraoJmolK` vêm do `chembox` do artigo do
  composto na Wikipédia em inglês (CC BY-SA 4.0; `pipeline/coleta_termo_wikipedia.py`): o artigo é o sitelink `enwiki` do item do Wikidata do composto,
  com o mesmo QID, lido pela API de ações (seção 0). A origem de cada valor em `fontesPorPropriedade` é `{nome: "Wikipedia (en): <artigo>", url:
  <permalink com oldid>, urlArtigo, licenca: "CC BY-SA 4.0", acessadoEm, revisao, campoOriginal: "DeltaHf"|"DeltaGf"|"Entropy", valorOriginal,
  unidadeOriginal, condicoes: {fase}, atribuicao}`. Os clientes mostram a fonte com o link e o nome da licença e podem comparar `condicoes.fase` com
  `estadoPadrao`. Aceitam-se kJ/mol, J/mol e kcal/mol termoquímica (4,184 kJ) para energia e J/(mol·K) para entropia. Ficam fora: valores aproximados
  (`~`, `ca.`), intervalos, em solução aquosa, de outra fase que o `estadoPadrao`, campo repetido com valores diferentes e fora de escala (|ΔH|, |ΔG| ≥
  10 000 kJ/mol; S° fora de 10 a 3 000); lista curta `EXCLUIR` de artigos com valor errado conferido a olho (HNO3 aquoso, CCl4/SO3/TiCl4 gás num líquido…).
  Com várias fases no mesmo campo vale a do `estadoPadrao`. `entalpiaFormacaoKJmol` também pode vir do Wikidata (P3078, só com referência forte P248/P854);
  onde o chembox existe, ele vale, exceto quando o Wikidata tem fase explícita igual ao `estadoPadrao` e o chembox não tem fase (`mantidoWikidataPorFase`
  no `stats`). Valores que o Wikidata só importou da Wikipédia (P143/P4656) **não entram**: a conferência de 17/10/2026 achou erros de sinal e de valor
  (CO2 +394, NaCl −234,8, ZnO +350,8 — importações das Wikipédias russa e armênia); a chave `ENTALPIA_ACEITA_REFERENCIA_FRACA` fica desligada. Cobertura
  medida no pacote de 17/10/2026: ΔHf em 281 de 1.971 compostos (261 do chembox, 20 do Wikidata), ΔGf em 81, S° em 258; onde falta, a calculadora de
  entalpia diz "falta ΔHf de X" em vez de estimar. Elemento no estado padrão tem ΔHf° = 0 (regra). Erro residual do artigo da ordem de 3 % (quase sempre
  fase não marcada); `stats` guarda as divergências com o Wikidata e uma amostra do que não foi reconhecido para a próxima conferência. Validação do build:
  campo sem origem ou não numérico é erro; origem Wikipédia sem `oldid`, `campoOriginal` ou CC BY-SA 4.0 também.
- **Origem por valor** (`fontesPorPropriedade[campo]`): `{nome, url, licenca, acessadoEm}` (como `fontes`) + `declaracao` (id da declaração no Wikidata),
  `referencia` (o que a declaração cita: "afirmado em" e/ou URL), `valorOriginal`/`unidadeOriginal` (como está no Wikidata), `condicoes` (`temperaturaK`,
  `pressaoPa`, `fase`) e, raramente, `semReferencia: true` + `corroboradoPor: n` (duas ou mais declarações sem referência que concordam, quando nenhuma tem).
  Campo medido sem origem é erro de validação; origem que diga "computed" do PubChem também.
- **Textos das origens e das notas por idioma (17/10/2026).** Os textos de origem que eram só em português ganham a forma por idioma que o contrato já usa em
  `rotulos`, `sinonimosPorIdioma` e `textoPorIdioma`: um objeto `{ "pt-BR": …, "en": …, "es": …, "de": …, "fr": … }` ao lado do campo antigo, que **continua**
  em português (clientes antigos ignoram o novo; `pt-BR` do objeto = o campo antigo). Campos: `avisoPorIdioma` (em `aviso`, afinidade eletrônica a revisar),
  `notaPorIdioma` (em `nota`, escala de Pauling), `nomePorIdioma` e `metodoPorIdioma` (em `nome`/`metodo` da origem `derivado (SaibaTudo Química)` do `estadoPadrao`) em
  `elementos[].fontesPorPropriedade[campo]` e `compostos[].fontesPorPropriedade.estadoPadrao`, e `notaPorIdioma` em `regras.propriedades[id]` (ao lado de `nota`;
  só nos idiomas pedidos ao build, pt-BR sempre). O cliente deve preferir `…PorIdioma[idioma]` e, sem ele, cair para o campo antigo (pt-BR) — a leitura nos clientes é uma pendência deles. Tradução de agente com o glossário de
  `I18N.md` §8 (`propriedadesRevisao: pendente`): números iguais (só o separador decimal muda), nomes de campo, "PubChem", "Wikidata", "NIST ASD" e "SaibaTudo Química" ficam.
  Fonte das tabelas: `pipeline/regras.py` (`AVISO_AFINIDADE_I18N`, `NOTA_ELETRONEGATIVIDADE_I18N`, `NOME_FONTE_DERIVADA_I18N`, `METODO_ESTADO_PADRAO_I18N`, `NOTAS_PROPRIEDADES_I18N`).
- Ids em `regras.propriedades`: `pontoFusaoK`, `pontoEbulicaoK`, `densidadeKgm3` e `estadoPadrao` ganharam `origens` (elemento **e** composto) e
  `escopos: ["elemento", "composto"]` (`origem`/`escopo` antigos ficam iguais); novos `solubilidade` (as duas origens, com `unidades` por origem) e `pka`,
  os mesmos ids do vocabulário do modelo (`nlu_core.PROPRIEDADES`, `api/_lib/vocab.js`). Os clientes antigos ignoram os campos novos (o Android lê só os
  números de `propriedades`; listas e objetos são ignorados).
  **18/10/2026:** `energiaGibbsFormacaoKJmol` (kJ/mol) e `entropiaPadraoJmolK` (J/(mol·K)) entram ao lado de `entalpiaFormacaoKJmol`, com
  `origem` `compostos.propriedades.<id>`, `casasDecimais: 2` (também em `entalpiaFormacaoKJmol`) e `nota`/`notaPorIdioma` citando o chembox da
  Wikipédia em inglês (CC BY-SA 4.0; o Wikidata dá só o artigo, pelo QID, não o valor). E `particulas` (escopo `elemento`), a primeira
  propriedade **calculada por regra**: `origem: null`, `calculado: true` e `calculo: {entradas: ["elementos.z", "elementos.massaAtomica"],
  protons: "z", eletrons: "z - carga", neutrons: "numeroMassa - z", carga, numeroMassa, aproximacao}` — carga e número de massa vêm da pergunta
  (não do rótulo do NLU); sem número de massa, a massa atômica arredondada, rotulada como aproximação (depende do isótopo). Os sinônimos não
  trazem "elétrons" solto ("elétrons de valência" é `configuracaoEletronica`). Clientes que não conhecem o id ignoram a entrada (sem `origem`
  nem `campo`, nada é casado). Fonte: `pipeline/regras.py` (`CALCULO_PARTICULAS`, `NOTA_*_PT`, `NOTAS_PROPRIEDADES_I18N`).
- Regras de aceitação e escolha (referência obrigatória, qualificadores excluídos, divergências): `pipeline/coleta_propriedades.py` e `FONTES_E_LICENCAS.md` §8.
  As declarações aceitas e **não escolhidas** ficam fora do pacote, em `<cache>/propriedades_wikidata_alternativas.json`.
- `nomes` (opcional): `pt-BR` = `nome` **só quando é um nome em português de verdade** (ausente se `nomePtPendente`); `en`/`es`/`de`/`fr` = rótulo do item do
  Wikidata naquele idioma, como está lá. O pipeline **nunca** copia `nomeIupac` para `nomes.en`: composto sem item no Wikidata (ou sem rótulo no idioma) fica sem a
  chave e o cliente cai para `nomeIupac`/`nome` **rotulando** a reserva.
- `sinonimosPorIdioma` (opcional): `{ idioma: [até 10] }` — apelidos (`skos:altLabel`) do item no idioma (`pt-BR` = pt + pt-br; `en` também recebe os sinônimos em
  inglês do ChEBI), sem repetir o nome, sem CAS, códigos de banco nem a **fórmula do próprio composto** (nem com subscritos). Idioma sem apelido = chave ausente.
  `sinonimos` (pt + en misturados, até 10) continua por compatibilidade. `nomeIupac` (inglês) e `nomePopular` (pt-BR) ficam.
  **Apelidos de autoria própria (17/10/2026):** nomes de uso corrente que o Wikidata não traz ("sal"/"sal de mesa" em pt-BR, "sel de table" em fr, "Salzsäure",
  "Natronlauge", "Essig", "Zucker" em de, "eau de Javel" em fr, glicose em es/de/fr…) vêm de `pipeline/lista_fixa.APELIDOS_POR_IDIOMA` (por CID, com a fórmula
  conferida contra a fórmula Hill do PubChem no build), entram **na frente** dos apelidos do Wikidata em `sinonimosPorIdioma[idioma]` (o teto de 10 nunca os corta)
  e, em pt-BR, também em `sinonimos`. O formato do registro não muda. Nomes mais longos vencem no cliente ("sal de Epsom" não vira "sal").
- `compostos/index.json`: `{ "porCid": { "2244": "lote-001" }, "nomes": [["aspirina", 2244], ...], "nomesPorIdioma": { "en": [["aspirin", 2244], ...], "es": [...],
  "de": [...], "fr": [...] }, "lotes": ["lote-001", ...] }`. `nomes` = chaves normalizadas (minúsculas, sem acento) de nome, popular, IUPAC, sinônimos e fórmulas.
  `nomesPorIdioma[idioma]` = chaves de `nomes[idioma]` + `sinonimosPorIdioma[idioma]` **que ainda não estão em `nomes`** (deduplicado para o índice não dobrar de
  tamanho): a busca no idioma X usa `nomes` ∪ `nomesPorIdioma[X]`. Só idiomas com alguma entrada; `pt-BR` nunca aparece aqui (já está em `nomes`).
Seleção do núcleo: compostos com página na Wikipédia em português (sitelink `ptwiki`) **e** CID no PubChem, mais listas fixas (ácidos/bases/sais do ensino médio, solventes,
gases, polímeros comuns, fármacos de uso geral). Critério de inclusão é público (`pipeline/selecao_compostos.py`). Na lista fixa o CID vem da busca por nome no
PubChem e é conferido pela fórmula; uma entrada pode trazer `cid=NNN` como dica (nomes de Stock como "iron(III) oxide" dão 404 na busca por nome), que passa pela
mesma conferência de fórmula (17/10/2026: Fe₂O₃, Fe₃O₄, Ag₂O, CaC₂, CoCl₂, Fe(OH)₃, Na₂S, P₄O₁₀ e glutamato monossódico voltam ao pacote no próximo build).

## 4. `seguranca/icsc/<numero>.json` — Fichas Internacionais de Segurança Química (OIT/OMS), em português
Campos oficiais do cartão: `{ icsc, nome, cas, un, formula, perigosAgudos: {incendio, explosao}, exposicao: {inalacao, pele, olhos, ingestao}, primeirosSocorros: {...},
derramamento, armazenamento, classificacaoGhs, propriedadesFisicas: {...}, fontes }`. Só os cartões que existem em PT; os demais ficam fora (não traduzimos ficha de segurança por máquina).
**Desativado** (FONTES_E_LICENCAS §5): o pacote não pode ter `seguranca/`; cada composto com CAS leva só `icscBuscaUrl`.

## 5. `textos/` — trechos licenciados para explicação e retrieval, em **lotes** com índice
Em vez de um arquivo por trecho, cada fonte grava `textos/<fonte>/lote-NNN.json` (**lista JSON** de até **200** trechos, **ordenados por `id`** — a ordenação torna o lote
de cada trecho estável entre builds) e o pacote traz `textos/index.json`. Fontes (= pasta = id em `fontes.json`): `wikipedia-pt`, `wikipedia-en`, `wikipedia-es`,
`wikipedia-de`, `wikipedia-fr`, `wikibooks-pt`, `chebi`, `gutenberg-14474`. Motivo: com cinco idiomas o pacote passaria de 10.000 arquivos (cota de upload da Vercel,
requisições no app); com lotes são ~55 arquivos. Os clientes **continuam aceitando** arquivo por trecho (objeto único) enquanto houver pacote antigo.

Esquema de cada trecho (igual ao de antes):
```json
{ "id": "wikipedia-en-oxygen-001", "fonte": "Wikipedia (en)", "licenca": "CC BY-SA 4.0",
  "url": "https://en.wikipedia.org/w/index.php?title=Oxygen&oldid=1312345678", "urlArtigo": "https://en.wikipedia.org/wiki/Oxygen",
  "capitulo": "Oxygen", "secao": "Introduction", "titulo": "Oxygen", "textoOriginal": "Oxygen is a chemical element ...", "textoPt": null,
  "traducao": "não se aplica (texto no idioma do artigo; sem tradução)", "idioma": "en", "revisao": 1312345678, "tipo": "elemento",
  "palavrasChave": ["oxygen", "O"], "entidades": { "elementos": ["O"], "compostos": [] },
  "fontes": [ { "nome": "Wikipedia (en): Oxygen", "url": "https://en.wikipedia.org/wiki/Oxygen", "licenca": "CC BY-SA 4.0", "acessadoEm": "2026-10-12" } ] }
```
- `idioma` **do trecho** usa o código da língua do texto como sempre: `pt` (Wikipédia/Wikilivros em português), `en` (Wikipedia en, ChEBI, Faraday), `es`, `de`, `fr`.
  Em português `textoPt` = `textoOriginal`; nos textos da Wikipédia em en/es/de/fr `textoPt` é `null` e `traducao` diz que não se aplica (a Wikipédia de outro idioma
  **nunca é traduzida**). ChEBI e Faraday (em inglês, sem versão em português) ficam `"traducao": "pendente"` ou recebem a **tradução automática** de §5.1. `fonte` por idioma: "Wikipédia em português", "Wikipedia (en)", "Wikipedia (es)", "Wikipedia (de)", "Wikipedia (fr)".
- Wikipédia em en/es/de/fr: **os mesmos artigos** da coleta em português — 118 elementos, até 750 compostos do pacote (os que já têm artigo publicado e os da semente `pipeline/artigos_compostos_semente.json` continuam; o número de sitelinks só preenche vaga abaixo de 500) e os conceitos de `dataset/topicos.json` +
  lista fixa —, achados pelo item do Wikidata (sitelink `<lang>wiki`); `tema`/`temas` do conceito vêm do artigo em português. Artigo que não existe no idioma = nada
  (o cliente cai para `en` e depois `pt`). Wikilivros só em pt. `url` é o permalink (`oldid`) no wiki do idioma; `revisao` o revid.
- Regras: o trecho original é preservado (auditoria e citação); tradução, quando existir, é marcada como automática até uma pessoa revisar. CC BY-NC-SA (LibreTexts) só
  entra em pasta própria com a licença no `manifest.licencas`, e o dataset derivado dela herda CC BY-NC-SA.

### 5.1 Tradução automática (ChEBI e Faraday, 17/10/2026)
`pipeline/traduzir_textos.py` grava `pipeline/traducoes/<fonte>.jsonl` (uma linha por trecho: `{id, hash, titulo, texto, idiomaOrigem, modelo, data,
traducao: "automatica"}`, `hash` = sha256 do `textoOriginal` em UTF-8). O `build.py` (`aplicar_traducoes`; `--traducoes DIR`, `--sem-traducoes`) aplica a linha a um
trecho com `traducao: "pendente"` **só quando o hash bate** (texto mudou = tradução ignorada, o trecho continua pendente):
```json
{ "id": "gutenberg-14474-lecture-1-001", "titulo": "Lecture I: A Candle: ...", "secao": "...", "idioma": "en",
  "textoOriginal": "I purpose, in return for the honour ...", "textoPt": "Proponho-me, em retribuição à honra ...",
  "traducao": "automatica", "traducaoModelo": "qwen3.8-max", "traducaoData": "2026-10-16", "idiomaOriginal": "en",
  "tituloPt": "Conferência I: Uma vela: ...",
  "fontes": [ { "nome": "Project Gutenberg #14474 — traduzido automaticamente para o português (não revisado por pessoa)", "url": "...",
                "licenca": "domínio público", "acessadoEm": "...", "adaptacao": "traduzido automaticamente para o português (não revisado por pessoa)" } ] }
```
- O português vai para `textoPt` (o campo que os clientes leem em pt-BR); `textoOriginal`, `idioma` (idioma do original), `titulo` e `secao` **não mudam** (`titulo`
  alimenta a `chave` do índice; o título traduzido fica em `tituloPt`, só quando difere — no ChEBI o título já é o nome em português do Wikidata).
- `fontes[].nome` ganha "traduzido automaticamente…" e `adaptacao` (a tradução é adaptação: o CC BY 4.0 do ChEBI exige indicar mudanças); `licenca` não muda.
- O cliente mostra o aviso de tradução automática (`respostas.conceito.traducaoAutomatica`) quando `traducao` é `automatica`. O validador exige `textoPt`,
  `traducaoModelo` e `idiomaOriginal` em todo trecho `automatica`. Contagens em `stats.json` → `traducoes.<fonte>` (`aplicadas`, `hashDivergente`, `semTraducao`).

`textos/index.json` — **formato exato** (docs/I18N.md §4); `lotes` em ordem de `caminho`, `trechos` na ordem do arquivo:
```json
{ "versao": 1,
  "lotes": [
    { "caminho": "textos/wikipedia-en/lote-001.json", "fonte": "wikipedia-en", "idioma": "en",
      "trechos": [ { "id": "wikipedia-en-oxygen-001", "titulo": "Oxygen", "chave": "oxygen", "entidades": { "elementos": ["O"], "compostos": [] } } ] },
    { "caminho": "textos/wikipedia-pt/lote-001.json", "fonte": "wikipedia-pt", "idioma": "pt-BR", "trechos": [ ... ] },
    { "caminho": "textos/chebi/lote-001.json", "fonte": "chebi", "idioma": "en", "trechos": [ ... ] }
  ] }
```
- `idioma` **do lote** usa o código do projeto (`pt-BR`, `en`, `es`, `de`, `fr`) para casar com o idioma ativo do cliente.
- `chave` = título normalizado (slug: minúsculas, sem acentos, `-` entre palavras), o que antes era o nome do arquivo sem `.json` e sem o contador `-NNN`
  (ex.: `acido-sulfurico`, `oxygen`, `lecture-1`; para ChEBI o slug do nome do composto). O cliente escolhe os lotes pelo índice (termo da pergunta × `chave`/`titulo`
  /`entidades`, idioma ativo com inglês como reserva) e baixa só os lotes necessários.
- O validador do build exige: índice `versao: 1`; cada `caminho` no manifesto; `fonte` e `idioma` válidos; ids do índice iguais aos do arquivo, na ordem; todo lote
  `lote-*.json` presente no índice; lote ≤ 200 trechos; `titulo`, `chave` e `entidades` em cada trecho.

## 6. `ghs_frases.json` — frases de perigo e rótulos do GHS (Regulamento CLP, Anexo III, EUR-Lex), por idioma
```json
{ "versao": 1, "idiomas": ["pt-BR", "en", "es", "de", "fr"],
  "frasesH": { "H314": { "texto": "Provoca queimaduras na pele e lesões oculares graves.",
                         "textoPorIdioma": { "pt-BR": "Provoca queimaduras na pele e lesões oculares graves.", "en": "Causes severe skin burns and eye damage.",
                                             "es": "Provoca quemaduras graves en la piel y lesiones oculares graves.", "de": "Verursacht schwere Verätzungen der Haut und schwere Augenschäden.",
                                             "fr": "Provoque de graves brûlures de la peau et de graves lésions des yeux." } },
               "H300+H310": { "texto": "Mortal por ingestão; Mortal em contacto com a pele", "textoPorIdioma": { "pt-BR": "...", "en": "..." },
                              "derivado": "junção dos textos oficiais dos componentes (código combinado ausente no Anexo III)", "componentes": ["H300", "H310"] } },
  "usadosSemTexto": ["H350i", "H360D"],
  "todasAsFrases": { "H200": "Explosivo instável.", "...": "..." },
  "todasAsFrasesPorIdioma": { "H200": { "pt-BR": "Explosivo instável.", "en": "Unstable explosive.", "es": "...", "de": "...", "fr": "..." } },
  "pictogramas": { "GHS05": "Corrosão (corrosivo)" },
  "pictogramasPorIdioma": { "GHS05": { "pt-BR": "Corrosão (corrosivo)", "en": "Corrosion (corrosive)", "es": "Corrosión (corrosivo)", "de": "Ätzwirkung (ätzend)", "fr": "Corrosion (corrosif)" } },
  "palavrasSinal": ["Perigo", "Atenção"],
  "palavrasSinalPorIdioma": { "Perigo": { "pt-BR": "Perigo", "en": "Danger", "es": "Peligro", "de": "Gefahr", "fr": "Danger" },
                              "Atenção": { "pt-BR": "Atenção", "en": "Warning", "es": "Atención", "de": "Achtung", "fr": "Attention" } },
  "fontes": [ { "nome": "Regulamento (CE) n.º 1272/2008 (CLP), Anexo III, texto consolidado, EUR-Lex", "url": "...", "licenca": "reutilização livre da legislação (EUR-Lex); citar a fonte", "acessadoEm": "2026-10-12" } ] }
```
- `frasesH` cobre os códigos usados nas classificações harmonizadas do pacote; `todasAsFrases*` todas as frases do Anexo III (H e EUH).
- **`texto`, `todasAsFrases`, `pictogramas` e `palavrasSinal` continuam em português** (é o que site, Android e dataset leem hoje). Por idioma: `textoPorIdioma`,
  `todasAsFrasesPorIdioma`, `pictogramasPorIdioma` (nomes padronizados do GHS/UNECE, autoria própria) e `palavrasSinalPorIdioma` (palavras de advertência oficiais do
  CLP, art. 20; a chave é a forma em português usada em `compostos[].ghs.palavraSinal`). O texto por idioma vem da **mesma tabela multilíngue** do Anexo III (linhas
  PT, EN, ES, DE, FR); idioma sem linha para um código = chave ausente. Nenhuma frase é traduzida por máquina.

## 7. `constantes.json` (CODATA 2022, NIST, domínio público), `regras.json` e `fontes.json`
- `regras.json`: prefixos SI, unidades, série de reatividade, solubilidade, nomenclatura básica — autoria própria com fontes — e a tabela `propriedades`.
  Tabelas de valores de referência (17/10/2026; cada uma com `fonte {nome, url (oldid), licenca}`, Wikipédia en CC BY-SA 4.0 citando a referência primária):
  - `serieReatividadeMetais`: `{ ordem, nota, criterio: "E° (V, 25 °C) crescente", potenciais: [{simbolo, par, E0V}], fonte }` — a ordem é a do E° (Li, Cs, Rb, K, Ba,
    Sr, Ca, Na, … H, Cu, Hg, Ag, Pt, Au); convenção termodinâmica, não cinética.
  - `solubilidadeBases`: `[{ formula, kps?, kpsTemperaturaC?, solubilidadeMolL, solubilidadeGL, temperaturaC, nota, fonte }]` para Ca(OH)₂, Mg(OH)₂, Sr(OH)₂ e Ba(OH)₂
    (aviso de saturação no pH; `solubilidadeMolL` tem precedência sobre o Kps).
  - `agua`: `{ pKw: 14.00, temperaturaC: 25, pKw25CPreciso: 13.997, nota, pKwPorTemperatura: [{temperaturaC, pKw, referencia}] (0–50 °C), fonte }`.
  - `solubilidade.regras[]` pode ter `nota` (ex.: fluoretos na regra dos haletos).

  Tabela `propriedades`:
  ```json
  "propriedades": { "massaMolar": { "nome": "Massa molar", "unidade": "g/mol", "origem": "compostos.massaMolar", "escopo": "composto",
                                    "sinonimos": ["massa molar", "massa molecular", "peso molecular"],
                                    "rotulos": { "pt-BR": "Massa molar", "en": "Molar mass", "es": "Masa molar", "de": "Molare Masse", "fr": "Masse molaire" },
                                    "sinonimosPorIdioma": { "pt-BR": ["massa molar", "massa molecular", "peso molecular"], "en": ["molar mass", "molecular mass", "molecular weight"],
                                                            "es": ["masa molar", "masa molecular", "peso molecular"], "de": ["molare masse", "molmasse", "molekülmasse", "molekulargewicht"],
                                                            "fr": ["masse molaire", "masse moléculaire", "poids moléculaire"] } } },
  "propriedadesRevisao": { "pt-BR": "humana", "en": "pendente", "es": "pendente", "de": "pendente", "fr": "pendente" }
  ```
  `nome` e `sinonimos` (pt-BR) continuam; `rotulos[idioma]` e `sinonimosPorIdioma[idioma]` trazem os termos fixos de química do glossário (I18N §8) nos idiomas do
  build (`pt-BR` sempre = `nome`/`sinonimos`). Onde a propriedade tem `nota`, `notaPorIdioma` traz o texto nos mesmos idiomas (ver §3.1); `nota` continua em pt-BR.
  As traduções são de agente, marcadas `pendente` em `propriedadesRevisao` até revisão humana. `nomenclatura` segue só em
  português (pendência).
- `fontes.json`: `{ "fontes": [...] }`, **uma entrada por fonte e idioma** (`wikipedia-pt`, `wikipedia-en`, `wikipedia-es`, `wikipedia-de`, `wikipedia-fr`, `wikibooks-pt`,
  `chebi`, `gutenberg-14474`…), cada fonte de texto com `idioma` (código do projeto) além de `nome`, `mantenedor`, `url`, `licenca`, `uso`, `acessadoEm`, `atribuicao` e a lista
  de permissão (`exibir`, `dataset`, `treino`). Exibida em "Sobre os dados"; só entram as fontes que de fato contribuíram para o pacote.

## 8. Dataset (`dataset/`) — não faz parte do pacote assinado; é o material de treino e avaliação
`dataset/qa/*.jsonl` (uma linha por par):
```json
{ "id": "el-8-massa", "pergunta": "Qual é a massa atômica do oxigênio?", "resposta": "A massa atômica do oxigênio (O, Z = 8) é 15,999 u.", "tipo": "fato",
  "nivel": "medio", "entidades": { "elementos": ["O"] }, "numeros": ["15,999", "8"], "fontes": [ { "nome": "PubChem Periodic Table", "licenca": "domínio público" } ],
  "geradoPor": "template:elemento.massa", "revisadoPor": null }
```
`tipo` ∈ `fato | calculo | conceito | seguranca | recusa | nomenclatura | desenho`. `recusa` são pedidos perigosos com a resposta de recusa padrão. Para `conceito`, a resposta
cita o trecho (`fontes[].id` aponta para `textos/`). **Todo número da resposta tem de aparecer em `numeros` e existir na fonte** (teste automático).
`dataset/nlu/*.jsonl`: `{ q, alvo: { intent, entidades... } }` para o modelo de interpretação (mesmo formato do app de eleições).
`contracts/nlu_golden_cases.json`: casos de referência do NLU (nunca entram no treino). `contracts/seguranca_cases.json`: pedidos que **devem** ser recusados e pedidos legítimos
que **não** podem ser recusados (ex.: "como neutralizar ácido derramado").

## 9. Intenções do NLU (v1)
`ELEMENTO` (perfil), `COMPOSTO` (ficha), `PROPRIEDADE` (de X: ponto de fusão, pKa…), `MASSA_MOLAR`, `BALANCEAR`, `ESTEQUIOMETRIA`, `CONCENTRACAO` (molaridade, diluição),
`PH`, `GAS_IDEAL`, `CONVERSAO_UNIDADE`, `NOMENCLATURA` (nome ↔ fórmula), `DESENHAR` (estrutura), `COMPARAR`, `TABELA_PERIODICA` (tendências, grupo, período), `SEGURANCA`
(perigos, EPI, primeiros socorros), `CONCEITO` (explicação), `NOX` (número de oxidação num composto), `ENTALPIA` (ΔH de reação/combustão, lei de Hess),
`EQUILIBRIO` (expressão e valor de Kc/Kp), `LIGACAO` (tipo de ligação), `RECUSA_PERIGO`, `SOBRE_DADOS`, `FONTES`, `AJUDA`, `DESCONHECIDA`.
As quatro de calculadora entraram em 17/10/2026 (`CALCULADORAS_2026-10-17.md` §1); "entalpia de FORMAÇÃO de X" continua `PROPRIEDADE` +
`entalpiaFormacaoKJmol`, e configuração eletrônica continua `PROPRIEDADE` + `configuracaoEletronica`.
**18/10/2026 (`CALCULADORAS_2026-10-17.md` §7):** propriedades `energiaGibbsFormacaoKJmol` (ΔGf°), `entropiaPadraoJmolK` (S°) e `particulas`
(prótons, nêutrons e elétrons de um átomo ou íon; `PROPRIEDADE` com `elemento`); "ΔGf/ΔG°f/ΔG de formação do X" → `PROPRIEDADE`
`energiaGibbsFormacaoKJmol` (como "ΔHf"); **Kc/Kp sem equação na pergunta → `CONCEITO`** (saída do modelo `{"intent": "CONCEITO"}`; o assunto
`conceito: "constante de equilibrio"` é do cliente); com equação continua `EQUILIBRIO`. "Elétrons de valência"/"distribuição eletrônica"
continuam `configuracaoEletronica` e "número atômico" continua `numeroAtomico`.
**Campos só do cliente** (o modelo não os emite nem os recebe em `contexto`; `api/_lib/contexto.js` `CAMPOS_SO_DO_CLIENTE`): `unidadesDestino`,
`concentracoes`, `conceito`, `cargaFormula` (NOX: carga escrita separada da fórmula, "Cr2O7 2-" → −2; desde 18/10/2026 também a carga do íon
de UM símbolo de elemento: "Fe2+", "Fe²⁺", "Fe+2", "Fe 2+", "Cl-", "íon ferro 2+", "íon ferro(III)" → +2/−1/+3) e `numeroMassa` (inteiro:
"Fe-56", "⁵⁶Fe", "ferro-56", "carbono 14?"; "56Fe" sem sobrescrito só com pista de partícula; plausível se Z ≤ A ≤ 3Z + 10). Os clientes os
extraem da pergunta pelas regras locais e os mesclam na interpretação da nuvem quando ela fala do mesmo elemento (`nuvem.js`
`mesclarCamposDoCliente`, `CloudNlu.kt` `NluValidator.validar`). Um íon sem pista de partícula ("o que é Fe2+") é `ELEMENTO` com `cargaFormula`.
Fórmula de mais de um elemento ("NO3-", "SO4 2-") não é íon de elemento; com equação na pergunta (semirreação) nada disso se aplica.
Entidades: `elemento` (símbolo), `composto` (cid ou nome canônico), `propriedade` (id de `regras.propriedades`), `quantidades: [{valor, unidade}]`, `equacao` (texto),
`nivel` (`fundamental|medio|superior`), `unidadeDestino` (e, só nos clientes, `unidadesDestino`: todos os destinos de "para atm, kPa e torr", desde 17/10/2026).
**Chaves por intenção (14/10/2026):** cada intenção admite só algumas entidades, e algumas são obrigatórias — tabela `ENTIDADES_POR_INTENCAO` em
`backend/modal/nlu_core.py`, derivada do golden e do corpus (ex.: `ELEMENTO` só `elemento`, obrigatório; `PROPRIEDADE` exige `propriedade` e admite
`elemento`/`composto`; `MASSA_MOLAR` admite `elemento`/`composto` sem obrigar; `RECUSA_PERIGO`, `SOBRE_DADOS`, `FONTES`, `AJUDA`, `DESCONHECIDA` não
admitem nenhuma). A gramática do modelo em nuvem só gera essas combinações; o proxy (`api/_lib/normalize.js`) ainda revalida e ancora.

| Intenção | Admite | Obriga |
| :-- | :-- | :-- |
| `ELEMENTO` | `elemento` | `elemento` |
| `COMPOSTO` | `composto` | — |
| `PROPRIEDADE` | `elemento`, `composto`, `propriedade` | `propriedade` |
| `MASSA_MOLAR` | `elemento`, `composto` | — |
| `BALANCEAR` | `equacao` | — |
| `ESTEQUIOMETRIA` | `elemento`, `composto`, `quantidades`, `equacao` | — |
| `CONCENTRACAO` | `composto`, `quantidades`, `unidadeDestino` | — |
| `PH`, `GAS_IDEAL` | `composto`, `quantidades` | — |
| `CONVERSAO_UNIDADE` | `quantidades`, `unidadeDestino` | `unidadeDestino` |
| `NOMENCLATURA` | `composto` | — |
| `DESENHAR` | `composto` | `composto` |
| `COMPARAR` | `elemento`, `composto`, `propriedade` | — |
| `TABELA_PERIODICA` | `propriedade` | — |
| `SEGURANCA` | `elemento`, `composto` | — |
| `CONCEITO` | `composto`, `nivel` | — |
| `NOX` | `elemento`, `composto` | `composto` |
| `ENTALPIA` | `composto`, `quantidades`, `equacao` | — |
| `EQUILIBRIO` | `equacao`, `quantidades` | `equacao` |
| `LIGACAO` | `elemento`, `composto` (dois elementos: o PRIMEIRO citado, como em `COMPARAR`) | — |
| `RECUSA_PERIGO`, `SOBRE_DADOS`, `FONTES`, `AJUDA`, `DESCONHECIDA` | — | — |

Espelhos da tabela: `api/_lib/contexto.js` (`ENTIDADES_POR_INTENCAO`), `web/src/quimica/js/nuvem.js` (`CHAVES_POR_INTENCAO`/`EXIGE`),
`ai/nlu/ContextoNuvem.kt` e `CloudNlu.temAsEntidadesExigidas` no Android; as obrigatórias também em `REQUISITOS` de `api/_lib/normalize.js`.
**Setas de equilíbrio (17/10/2026):** `normalize_question` do serviço troca `<=>`, `<->` e `⇄` por `⇌` (`->`, `-->`, `=>` e `→` seguem como antes;
`=` isolado não vira seta); os clientes aceitam `⇌` e `→`.
**Resposta da nuvem (`/api/nlu`):** além de `nlu`, traz `resolucao.composto` — o `composto` copiado resolvido no índice do pacote (`{cid, nome}`) ou
`{cid: null, sugestoes: [{cid, nome}]}` (até 3) para o cliente perguntar "você quis dizer…?"; `null` sem composto. Detalhes em `api/README.md`.
**Contexto multi-turno (`/api/nlu`, 17/10/2026; NLU v3.4+):** o corpo aceita `contexto` = a interpretação da pergunta anterior no formato desta
seção (o objeto `nlu` da própria API: `intent` + entidades como texto, composto como nome/fórmula, nunca CID; só chaves admitidas pela intenção;
`null` = ausente). Validado no proxy (`api/_lib/contexto.js`) e no serviço (`nlu_core.validate_contexto`): forma canônica de `format_output` com
até 400 caracteres, sem quebra de linha; inválido → `400 { ok:false, error:"contexto" }`. No prompt a mensagem do usuário vira
`contexto: <json canônico>\n<pergunta>` (`ia/corpus/contexto_nlu.py`). A resposta é a interpretação COMPLETA da nova pergunta (a entidade herdada
aparece nela) e traz `contexto: true`. **Ancoragem herdada:** a entidade que não está na pergunta só passa se for igual (normalizada) à da mesma
chave no contexto. O cliente só manda `contexto` em perguntas de continuação.
