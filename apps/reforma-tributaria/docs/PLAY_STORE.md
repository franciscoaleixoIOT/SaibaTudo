# Publicação na Google Play — SaibaTudo Reforma Tributária

Pacote sugerido: **`net.saibatudo.reformatributaria`** · Nome na loja: **SaibaTudo Reforma Tributária** · Versão inicial: `1.0.0` (`versionCode 1`) · `minSdk 24` · `targetSdk 37`
Site / PWA: `https://saibatudo.net/reforma-tributaria/` · Política de privacidade: `https://saibatudo.net/privacidade` · Código aberto (MIT): `https://github.com/franciscoaleixoIOT/SaibaTudo`

> **Política do Google Play para apps com informações governamentais (CRÍTICO):**
> Este aplicativo é **100% independente e não representa nem tem vínculo com o Governo Federal, a Receita Federal do Brasil, o Congresso Nacional ou o Comitê Gestor do IBS (CG-IBS)**. Esse aviso deve constar: (1) no topo da descrição na Play Store, (2) dentro do app (já presente em destaque em todos os 5 idiomas) e (3) na ficha do Console com links diretos para as fontes oficiais `.gov.br` e `.leg.br`.

## 1. Artefatos prontos e pendentes
| Item | Caminho / Status |
| :--- | :--- |
| App web / PWA (5 idiomas, Design System SaibaTudo, offline-first) | `apps/reforma-tributaria/web/src/reforma-tributaria/` — publicado em `https://saibatudo.net/reforma-tributaria/` ✅ |
| Pacote oficial assinado ECDSA P-256 | `apps/reforma-tributaria/data/reforma-tributaria/` (74 migrações MIT da Receita Federal + Senado + Câmara + IBGE) ✅ |
| Ícone vetorial e PNG 512×512 | `apps/reforma-tributaria/web/src/reforma-tributaria/brand/reforma-tributaria-icon.svg` + `pwa-512.png` ✅ |
| Gráfico de recursos 1024×500 + capturas 9:16 | Gerar em `apps/reforma-tributaria/store/play/` (Assistente, Simulador 2026–2033, Tabelas NCM/cClassTrib, Cronograma, Normas/Fontes, Tema escuro) |
| Empacotamento Android (`.aab`) | A criar (TWA verificado via `assetlinks.json` ou app nativo Compose) |
| Conta de serviço Play API | `secrets/play-service-account.json` (`play-publisher@play-deploy-1796783721.iam.gserviceaccount.com`) ✅ ativa |

## 2. Dados gerais da ficha
- **Nome (≤ 30):** `SaibaTudo Reforma Tributária` (28 caracteres)
- **Idioma padrão:** Português (Brasil) – `pt-BR`
- **Localizações adicionais:** `en-US`, `es-419`, `de-DE`, `fr-FR` (os 5 idiomas do app)
- **Categoria:** **Livros e referências** (ou **Negócios** / **Educação**; evitar "Finanças" para não acionar declarações de empréstimo/serviços financeiros regulados)
- **Preço:** gratuito, sem compras no app, sem anúncios
- **E-mail de contato:** `saibatudo@saibatudo.net` · **Site:** `https://saibatudo.net/reforma-tributaria/`

## 3. Textos da loja (5 idiomas)

### Português (Brasil) – `pt-BR`
- **Descrição curta (≤ 80):** `Simulador IBS/CBS/IS (2026–2033) e tabelas oficiais NCM/cClassTrib da Reforma.` (78/80)
- **Descrição completa (≤ 4000):**

```
AVISO DE INDEPENDÊNCIA: o SaibaTudo Reforma Tributária é um aplicativo independente, sem anúncios e de código aberto. NÃO representa nem tem vínculo com o Governo Federal, a Receita Federal do Brasil, o Congresso Nacional ou o Comitê Gestor do IBS (CG-IBS). Conteúdo exclusivamente informativo: não substitui contador, advogado tributarista ou consulta formal à Receita Federal.

Consulte as regras da Reforma Tributária do Consumo no Brasil (EC 132/2023, LC 214/2025 e LC 227/2026) com dados oficiais assinados digitalmente e simulador determinístico 2026–2033.

O QUE VOCÊ ENCONTRA
• Simulador IBS, CBS e Imposto Seletivo (2026–2033): simule operações ano a ano na transição, reduções legais (0%, 30%, 60% e 100%), incidência do IS na base (LC 214, art. 12), Regime Regular x Simples Nacional e Cashback do CadÚnico.
• Tabelas oficiais da Receita Federal (repositório aberto sob licença MIT): consulte 25 códigos CST, 202 classificações cClassTrib, 15 Anexos da LC 214/2025 (821 itens), 1.135 NCMs com benefícios/reduções, 331 NCMs do Imposto Seletivo e 1.237 códigos NBS de serviços (com correlação LC 116).
• Assistente em 5 idiomas (pt-BR, en, es, de, fr): pergunte sobre Cesta Básica Nacional, Cashback, Split Payment, Simples Nacional, MEI, CG-IBS ou um código NCM/cClassTrib específico — as respostas locais vêm do pacote oficial assinado com citação da norma.
• Explicação opcional com IA verificada: ao tocar em "Explicar com IA", um modelo especializado explica apenas os trechos oficiais selecionados, passando por verificador automático que bloqueia alíquotas, anos ou artigos inventados.
• Integridade fiscal: pedidos de sonegação, nota fria ou burla ao Split Payment são recusados automaticamente.
• Funciona offline, sem anúncios, sem cadastro e com tema claro/escuro.

FONTES OFICIAIS UTILIZADAS
• Legislação Federal (domínio público): Senado Federal (https://legis.senado.leg.br) e Câmara dos Deputados (https://dadosabertos.camara.leg.br) — EC 132/2023, LC 214/2025 e LC 227/2026.
• Base técnica oficial da Calculadora RTC (licença MIT): Receita Federal do Brasil (https://github.com/ReceitaFederal/calculadora-rtc-regime-regular — Portaria COTEC nº 342/2026).
• Classificação CNAE: IBGE (https://servicodados.ibge.gov.br/api/v2/cnae/secoes).

Código aberto (MIT): github.com/franciscoaleixoIOT/SaibaTudo
```

### English (United States) – `en-US`
- **Short description (≤ 80):** `Brazil Tax Reform simulator (IBS/CBS/IS 2026–2033) & official NCM/cClassTrib.` (77/80)
- **Full description:**

```
DISCLAIMER: SaibaTudo Reforma Tributária is an independent, ad-free, open-source civic app. It is NOT affiliated with or endorsed by the Brazilian Federal Government, Receita Federal, Congress, or CG-IBS. Informational only; does not replace an accountant or tax attorney.

Explore Brazil's Consumption Tax Reform (EC 132/2023, LC 214/2025, LC 227/2026) with a deterministic 2026–2033 IBS/CBS/Selective Tax simulator, Cashback rules, Split Payment, Simples Nacional, and official Receita Federal MIT tables (25 CST, 202 cClassTrib, 15 LC 214 Annexes, 1,135 NCM benefits, 331 Selective Tax NCMs, 1,237 NBS codes). Available in 5 languages (pt-BR, en, es, de, fr), offline-first with ECDSA P-256 signed data and optional fidelity-verified AI explanations.

Official government data sources:
• Brazilian Federal Senate: https://legis.senado.leg.br
• Chamber of Deputies Open Data: https://dadosabertos.camara.leg.br
• Receita Federal Open RTC Base (MIT): https://github.com/ReceitaFederal/calculadora-rtc-regime-regular
• IBGE CNAE API: https://servicodados.ibge.gov.br/api/v2/cnae/secoes

Open source (MIT): github.com/franciscoaleixoIOT/SaibaTudo
```

### Español (Latinoamérica) – `es-419`
- **Descripción corta (≤ 80):** `Simulador IBS/CBS/IS (2026–2033) y tablas oficiales de la Reforma en Brasil.` (76/80)
- **Descripción completa:**

```
AVISO DE INDEPENDENCIA: aplicación independiente, gratuita y de código abierto; NO representa ni tiene vínculo con el Gobierno de Brasil ni con la Receita Federal. Carácter estrictamente informativo.

Simulador determinista IBS/CBS/IS (2026–2033) y consulta sin conexión de las tablas oficiales (MIT) de la Receita Federal (cClassTrib, CST, NCM, NBS y 15 Anexos de la LC 214/2025) más normas de la EC 132/2023, LC 214/2025 y LC 227/2026 en 5 idiomas.

Fuentes oficiales: https://legis.senado.leg.br · https://dadosabertos.camara.leg.br · https://github.com/ReceitaFederal/calculadora-rtc-regime-regular · https://servicodados.ibge.gov.br/api/v2/cnae/secoes
```

### Deutsch – `de-DE`
- **Kurzbeschreibung (≤ 80):** `IBS/CBS/IS-Rechner (2026–2033) & amtliche Tabellen der Steuerreform Brasilien.` (78/80)
- **Vollständige Beschreibung:**

```
UNABHÄNGIGKEITSHINWEIS: Unabhängige, werbefreie Open-Source-App ohne Verbindung zur brasilianischen Regierung oder Receita Federal. Nur zu Informationszwecken; ersetzt keine Steuerberatung.

Deterministischer IBS/CBS/IS-Simulator (2026–2033) und Offline-Tabellen aus der offiziellen MIT-Datenbasis der Receita Federal (CST, cClassTrib, NCM, NBS, Anhänge der LC 214/2025) sowie Gesetzen (EC 132/2023, LC 214/2025, LC 227/2026) in 5 Sprachen.

Amtliche Quellen: https://legis.senado.leg.br · https://dadosabertos.camara.leg.br · https://github.com/ReceitaFederal/calculadora-rtc-regime-regular · https://servicodados.ibge.gov.br/api/v2/cnae/secoes
```

### Français (France) – `fr-FR`
- **Description courte (≤ 80):** `Simulateur IBS/CBS/IS (2026–2033) et tables officielles Réforme fiscale Brésil.` (79/80)
- **Description complète:**

```
AVIS D’INDÉPENDANCE : application indépendante, sans publicité et open source, sans aucun lien avec le gouvernement brésilien ni la Receita Federal. À titre informatif uniquement ; ne remplace pas un conseil fiscal ou juridique.

Simulateur déterministe IBS/CBS/IS (2026–2033) et consultation hors ligne des tables officielles (MIT) de la Receita Federal (CST, cClassTrib, NCM, NBS et 15 Annexes de la LC 214/2025) ainsi que des textes officiels (EC 132/2023, LC 214/2025, LC 227/2026) en 5 langues.

Sources officielles : https://legis.senado.leg.br · https://dadosabertos.camara.leg.br · https://github.com/ReceitaFederal/calculadora-rtc-regime-regular · https://servicodados.ibge.gov.br/api/v2/cnae/secoes
```

## 4. Declarações do Play Console (App content)
- **App governamental:** **Não** (declarar explicitamente não-afiliação governamental + informar todas as fontes `.gov.br`/`.leg.br` listadas acima — exigência da política *Misleading Claims / Government Apps*).
- **Anúncios:** Não · **Compras no app:** Não
- **Público-alvo:** `16–17` e `18+` (ou apenas `18+` — público adulto/estudantes/empresários/contadores)
- **Classificação IARC:** Referência/Educação — Livre / Everyone
- **Serviços financeiros:** **Não** (não oferece crédito, investimentos, pagamentos, contas bancárias nem assessoria financeira — é apenas simulador educacional de alíquotas previstas em lei).
- **Conteúdo gerado por IA:** Declarar o botão opcional "Explicar com IA", ancorado exclusivamente em trechos oficiais, com verificador determinístico server-side que rejeita percentuais/anos/artigos inventados e recusa automática de pedidos de evasão fiscal.
- **Notas ao revisor (inglês):** `"Independent open-source civic app, NOT affiliated with any government agency. Official public-domain sources (legis.senado.leg.br, dadosabertos.camara.leg.br, github.com/ReceitaFederal/calculadora-rtc-regime-regular, IBGE) are clearly cited in-app and in the store listing. No login required. All tables and the 2026-2033 tax simulator run 100% offline. Optional 'Explain with AI' is opt-in, grounded in official excerpts, and blocks tax evasion queries."`

## 5. Data safety
- **Coleta de dados:** Sem conta, sem CPF/CNPJ, sem localização, sem analytics, sem anúncios. Apenas opcional ao tocar em "Explicar com IA": o texto da pergunta (até 300 caracteres) é enviado de forma efêmera via HTTPS ao servidor para gerar a explicação e não é armazenado. Logs técnicos de infraestrutura (Vercel/Modal) registram IP temporariamente para segurança/rate-limit. Sem compartilhamento com terceiros.

## 6. Publicação pela API (`secrets/play-service-account.json`)
1. Empacotar o app Android (`.aab` assinado) para `net.saibatudo.reformatributaria`.
2. Criar o app uma única vez na Play Console e enviar o 1º `.aab` (ou após criação usar `publish.mjs --package net.saibatudo.reformatributaria --track alpha --status draft`).
3. Confirmar permissão da conta `play-publisher@play-deploy-1796783721.iam.gserviceaccount.com`.
