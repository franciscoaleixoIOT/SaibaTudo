# Publicação na Google Play — SaibaTudo Reforma Tributária

> **Baseline de 10/12/2026.** O commit `0a42d776` criou o projeto Android TWA em `android/` e adicionou as artes da loja.

- **Pacote Android:** `net.saibatudo.reformatributaria` · **Nome na loja:** `SaibaTudo Reforma Tributária` (28/30)
- **Versão no Gradle:** `1.0.0` (`versionCode 1`) · **Alvo Android:** `minSdk 24` · `targetSdk 37` · compatibilidade com páginas de 16 KB a confirmar no AAB final
- **Site / PWA:** `https://saibatudo.net/reforma-tributaria/`
- **Política de privacidade (própria, pública e sem login):** `https://saibatudo.net/reforma-tributaria/privacidade`
- **Código aberto (MIT):** `https://github.com/franciscoaleixoIOT/SaibaTudo`

> **Política do Google Play para apps com informações governamentais (CRÍTICO):**
> Este aplicativo é **100% independente e não representa nem tem vínculo com o Governo Federal, a Receita Federal do Brasil, o Congresso Nacional ou o Comitê Gestor do IBS (CG-IBS)**. Esse aviso deve constar: (1) no topo da descrição em todos os 5 idiomas na Play Store, (2) dentro do app (já exibido em destaque em todos os idiomas) e (3) na declaração do Play Console com links diretos para as fontes oficiais `.gov.br` e `.leg.br`.

## 1. Artefatos prontos e pendentes

| Item | Caminho / Status |
| :--- | :--- |
| App web / PWA (5 idiomas, Design System SaibaTudo, tema claro/escuro, offline-first) | `apps/reforma-tributaria/web/src/reforma-tributaria/` — publicado em `https://saibatudo.net/reforma-tributaria/` ✅ |
| Política de privacidade dedicada (5 idiomas) | `apps/reforma-tributaria/web/src/reforma-tributaria/privacidade/index.html` → `https://saibatudo.net/reforma-tributaria/privacidade` ✅ |
| Pacote de dados oficial empacotado e assinado pelo projeto (ECDSA P-256) | `apps/reforma-tributaria/data/reforma-tributaria/` (74 migrações MIT da Receita Federal + Senado + Câmara + IBGE) ✅ |
| Ícone vetorial e PNG 512×512 | `apps/reforma-tributaria/web/src/reforma-tributaria/brand/reforma-tributaria-icon.svg` + `pwa-512.png` ✅ |
| Artes Play | Ícone 512×512, gráficos de recursos 1024×500 em cinco idiomas e 6 capturas em `store/play/`. |
| Projeto Android e AAB | TWA em `android/`. Há um `app-release.aab` local de 09/12 com assinatura de upload em `android/app/build/outputs/bundle/release/`. Validação do AAB para envio à Play **não verificada**. |
| Conta de serviço Play API | `secrets/play-service-account.json` (`play-publisher@play-deploy-1796783721.iam.gserviceaccount.com`) — validar permissão específica no pacote `net.saibatudo.reformatributaria` após criação no Console |

## 2. Dados gerais da ficha

- **Nome (≤ 30):** `SaibaTudo Reforma Tributária` (28/30 caracteres)
- **Idioma padrão:** Português (Brasil) – `pt-BR`
- **Localizações adicionais:** `en-US`, `es-419`, `de-DE`, `fr-FR` (os 5 idiomas da interface)
- **Categoria:** **Livros e referências**
- **Preço:** gratuito, sem compras no app, sem anúncios
- **E-mail de suporte e privacidade:** `saibatudo@saibatudo.net`
- **Site:** `https://saibatudo.net/reforma-tributaria/`

## 3. Textos da loja (5 idiomas)

### Português (Brasil) – `pt-BR`
- **Descrição curta (≤ 80):** `Simulador IBS/CBS/IS (2026–2033) e tabelas oficiais NCM/cClassTrib da Reforma.` (78/80)
- **Descrição completa (≤ 4000):**

```
AVISO DE INDEPENDÊNCIA: o SaibaTudo Reforma Tributária é um aplicativo independente, gratuito, sem anúncios e de código aberto. NÃO representa nem tem vínculo com o Governo Federal, a Receita Federal do Brasil, o Congresso Nacional ou o Comitê Gestor do IBS (CG-IBS). Conteúdo exclusivamente informativo: não substitui contador, advogado tributarista ou consulta formal à Receita Federal.

Consulte as regras da Reforma Tributária do Consumo no Brasil (EC 132/2023, LC 214/2025 e LC 227/2026) com pacote de dados derivado de fontes oficiais e simulador determinístico 2026–2033.

O QUE VOCÊ ENCONTRA
• Simulador IBS, CBS e Imposto Seletivo (2026–2033): simule operações ano a ano na transição (incluindo redução transitória de 0,1 p.p. da CBS em 2027–2028), reduções legais (0%, 30%, 60% e 100%), incidência do IS na base (LC 214, art. 12), Regime Regular, Simples Nacional (DAS) e Simples Híbrido (LC 214, art. 41), créditos B2B, tabela Antes × Depois e Cashback do CadÚnico (CBS a partir de 2027; IBS a partir de 2029).
• Tabelas técnicas da Receita Federal (repositório aberto sob licença MIT): consulte 25 códigos CST, 199 classificações cClassTrib, 15 Anexos da LC 214/2025 (821 itens ordenados), 1.135 NCMs com benefícios/reduções, 331 NCMs do Imposto Seletivo e 1.237 códigos NBS de serviços (com correlação LC 116).
• Assistente local em 5 idiomas (pt-BR, en, es, de, fr): pergunte sobre Cesta Básica Nacional, Cashback, Split Payment, Simples Nacional, MEI, ITCMD, saldos credores ou um código NCM/NBS/cClassTrib específico — as respostas locais citam a norma legal aplicável.
• Explicação opcional com IA verificada: ao tocar em "Explicar com IA", o servidor carrega apenas os trechos oficiais selecionados e passa a resposta por verificação automática de percentuais, anos e artigos, com botão "Relatar problema" dentro do app.
• Integridade fiscal: pedidos de sonegação, nota fria ou burla ao Split Payment são recusados automaticamente.
• Funciona offline após o primeiro carregamento do pacote no aparelho, sem anúncios, sem cadastro e com tema claro/escuro.

FONTES OFICIAIS UTILIZADAS
• Emenda Constitucional nº 132/2023 — Senado Federal:
https://legis.senado.leg.br/norma/37959796
• Lei Complementar nº 214/2025 — Senado Federal:
https://legis.senado.leg.br/norma/40180341
• Lei Complementar nº 227/2026 — Senado Federal:
https://legis.senado.leg.br/norma/42042119
• Câmara dos Deputados — Dados Abertos:
https://dadosabertos.camara.leg.br/
• Portal Nacional da Tributação sobre o Consumo (Fazenda / RFB / CG-IBS):
https://consumo.tributos.gov.br/
• Comitê Gestor do IBS (CG-IBS):
https://www.cgibs.gov.br/legislacoes
• Piloto CBS — Receita Federal:
https://piloto-cbs.tributos.gov.br/
• Base técnica aberta da Calculadora RTC (Portaria COTEC nº 342/2026, licença MIT):
https://github.com/ReceitaFederal/calculadora-rtc-regime-regular

Nota sobre assinatura: o pacote de dados distribuído pelo app é empacotado e assinado digitalmente pelo projeto SaibaTudo (ECDSA P-256) a partir das fontes públicas acima.
Código aberto (MIT):
https://github.com/franciscoaleixoIOT/SaibaTudo
```

### English (United States) – `en-US`
- **Short description (≤ 80):** `Brazil Tax Reform simulator (IBS/CBS/IS 2026–2033) & official NCM/cClassTrib.` (77/80)
- **Full description (≤ 4000):**

```
INDEPENDENCE DISCLAIMER: SaibaTudo Reforma Tributária is an independent, ad-free, open-source civic app. It is NOT affiliated with or endorsed by the Brazilian Federal Government, Receita Federal do Brasil, the National Congress, or CG-IBS. Informational only; does not replace a licensed accountant, tax attorney, or official tax ruling.

Explore Brazil's Consumption Tax Reform (EC 132/2023, LC 214/2025, LC 227/2026) with a deterministic 2026–2033 IBS/CBS/Selective Tax simulator (Regular, Simples Nacional, Hybrid Simples, B2B credits, Before×After transition, and CadÚnico Cashback), plus official Receita Federal MIT tables (25 CST, 199 cClassTrib, 15 LC 214 Annexes with 821 items, 1,135 NCM benefits, 331 Selective Tax NCMs, and 1,237 NBS service codes). Available in 5 languages (pt-BR, en, es, de, fr); works offline once the project-signed data pack is cached on device, with optional server-verified AI explanations and in-app issue reporting.

OFFICIAL GOVERNMENT SOURCES
• Constitutional Amendment 132/2023 (Brazilian Federal Senate):
https://legis.senado.leg.br/norma/37959796
• Complementary Law 214/2025 (Brazilian Federal Senate):
https://legis.senado.leg.br/norma/40180341
• Complementary Law 227/2026 (Brazilian Federal Senate):
https://legis.senado.leg.br/norma/42042119
• Chamber of Deputies Open Data:
https://dadosabertos.camara.leg.br/
• National Consumption Tax Portal (Ministry of Finance / RFB / CG-IBS):
https://consumo.tributos.gov.br/
• IBS Management Committee (CG-IBS):
https://www.cgibs.gov.br/legislacoes
• Receita Federal CBS Pilot:
https://piloto-cbs.tributos.gov.br/
• Receita Federal Open RTC Base (MIT):
https://github.com/ReceitaFederal/calculadora-rtc-regime-regular

Open source (MIT):
https://github.com/franciscoaleixoIOT/SaibaTudo
```

### Español (Latinoamérica) – `es-419`
- **Descripción corta (≤ 80):** `Simulador IBS/CBS/IS (2026–2033) y tablas oficiales de la Reforma en Brasil.` (76/80)
- **Descripción completa (≤ 4000):**

```
AVISO DE INDEPENDENCIA: SaibaTudo Reforma Tributária es una aplicación independiente, gratuita, sin anuncios y de código abierto. NO representa ni tiene vínculo con el Gobierno Federal de Brasil, la Receita Federal, el Congreso Nacional ni el Comité Gestor del IBS (CG-IBS). Carácter estrictamente informativo: no sustituye a un contador ni a un abogado tributarista.

Simulador determinista IBS/CBS/IS (2026–2033) con Régimen Regular, Simples Nacional/Híbrido, créditos B2B, comparación Antes×Después y Cashback CadÚnico, además de consulta de tablas oficiales (MIT) de la Receita Federal (25 CST, 199 cClassTrib, 15 Anexos de la LC 214/2025 con 821 ítems, 1.135 NCM, 331 IS y 1.237 NBS) en 5 idiomas. Funciona sin conexión tras cargar el paquete de datos en el dispositivo, con explicación opcional por IA verificada y botón para reportar problemas.

FUENTES OFICIALES
• Enmienda Constitucional 132/2023 (Senado Federal):
https://legis.senado.leg.br/norma/37959796
• Ley Complementaria 214/2025 (Senado Federal):
https://legis.senado.leg.br/norma/40180341
• Ley Complementaria 227/2026 (Senado Federal):
https://legis.senado.leg.br/norma/42042119
• Cámara de Diputados — Datos Abiertos:
https://dadosabertos.camara.leg.br/
• Portal Nacional de Tributación sobre el Consumo:
https://consumo.tributos.gov.br/
• Comité Gestor del IBS (CG-IBS):
https://www.cgibs.gov.br/legislacoes
• Piloto CBS — Receita Federal:
https://piloto-cbs.tributos.gov.br/
• Base RTC abierta de la Receita Federal (MIT):
https://github.com/ReceitaFederal/calculadora-rtc-regime-regular

Código abierto (MIT):
https://github.com/franciscoaleixoIOT/SaibaTudo
```

### Deutsch – `de-DE`
- **Kurzbeschreibung (≤ 80):** `IBS/CBS/IS-Rechner (2026–2033) & amtliche Tabellen der Steuerreform Brasilien.` (78/80)
- **Vollständige Beschreibung (≤ 4000):**

```
UNABHÄNGIGKEITSHINWEIS: SaibaTudo Reforma Tributária ist eine unabhängige, kostenlose, werbefreie Open-Source-App. Sie steht in KEINER Verbindung zur brasilianischen Bundesregierung, zur Receita Federal, zum Nationalkongress oder zum IBS-Verwaltungskomitee (CG-IBS). Nur zu Informationszwecken; ersetzt keine Steuer- oder Rechtsberatung.

Deterministischer IBS/CBS/IS-Simulator (2026–2033) inkl. Regelbesteuerung, Simples Nacional/Hybrid, B2B-Vorsteuer, Vorher-Nachher-Vergleich und CadÚnico-Cashback sowie amtliche MIT-Tabellen der Receita Federal (25 CST, 199 cClassTrib, 15 Anhänge des LC 214/2025 mit 821 Einträgen, 1.135 NCM, 331 IS, 1.237 NBS) in 5 Sprachen. Nach dem ersten Laden des Datenpakets offline nutzbar; optionale servergeprüfte KI-Erklärung mit Problem-melden-Funktion.

AMTLICHE QUELLEN
• Verfassungsänderung EC 132/2023 (Bundessenat):
https://legis.senado.leg.br/norma/37959796
• Ergänzungsgesetz LC 214/2025 (Bundessenat):
https://legis.senado.leg.br/norma/40180341
• Ergänzungsgesetz LC 227/2026 (Bundessenat):
https://legis.senado.leg.br/norma/42042119
• Abgeordnetenkammer — Offene Daten:
https://dadosabertos.camara.leg.br/
• Nationales Portal zur Verbrauchsbesteuerung:
https://consumo.tributos.gov.br/
• IBS-Verwaltungskomitee (CG-IBS):
https://www.cgibs.gov.br/legislacoes
• CBS-Pilot — Receita Federal:
https://piloto-cbs.tributos.gov.br/
• Offene RTC-Datenbasis der Receita Federal (MIT):
https://github.com/ReceitaFederal/calculadora-rtc-regime-regular

Open Source (MIT):
https://github.com/franciscoaleixoIOT/SaibaTudo
```

### Français (France) – `fr-FR`
- **Description courte (≤ 80):** `Simulateur IBS/CBS/IS (2026–2033) et tables officielles Réforme fiscale Brésil.` (79/80)
- **Description complète (≤ 4000):**

```
AVIS D’INDÉPENDANCE : SaibaTudo Reforma Tributária est une application indépendante, gratuite, sans publicité et open source. Elle n’est PAS affiliée au gouvernement fédéral brésilien, à la Receita Federal, au Congrès national ni au Comité de gestion de l’IBS (CG-IBS). À titre strictement informatif ; ne remplace pas un expert-comptable ou un avocat fiscaliste.

Simulateur déterministe IBS/CBS/IS (2026–2033) avec régime normal, Simples Nacional/Hybride, crédits B2B, comparaison Avant×Après et Cashback CadÚnico, ainsi que les tables officielles (MIT) de la Receita Federal (25 CST, 199 cClassTrib, 15 Annexes de la LC 214/2025 avec 821 éléments, 1 135 NCM, 331 IS, 1 237 NBS) en 5 langues. Utilisable hors ligne une fois le paquet de données mis en cache ; explication IA optionnelle vérifiée côté serveur avec signalement intégré.

SOURCES OFFICIELLES
• Amendement constitutionnel 132/2023 (Sénat fédéral) :
https://legis.senado.leg.br/norma/37959796
• Loi complémentaire 214/2025 (Sénat fédéral) :
https://legis.senado.leg.br/norma/40180341
• Loi complémentaire 227/2026 (Sénat fédéral) :
https://legis.senado.leg.br/norma/42042119
• Chambre des députés — Données ouvertes :
https://dadosabertos.camara.leg.br/
• Portail national de la fiscalité sur la consommation :
https://consumo.tributos.gov.br/
• Comité de gestion de l’IBS (CG-IBS) :
https://www.cgibs.gov.br/legislacoes
• Pilote CBS — Receita Federal :
https://piloto-cbs.tributos.gov.br/
• Base RTC ouverte de la Receita Federal (MIT) :
https://github.com/ReceitaFederal/calculadora-rtc-regime-regular

Open source (MIT) :
https://github.com/franciscoaleixoIOT/SaibaTudo
```

## 4. Notas de versão (Release notes ≤ 500 caracteres por idioma)

- **`pt-BR`:** `Versão inicial: simulador determinístico IBS/CBS/IS (2026–2033) com Cashback CadÚnico, Simples Híbrido, créditos B2B e tabela Antes × Depois; tabelas oficiais da Receita Federal (CST, cClassTrib, 15 Anexos da LC 214, NCM, IS e NBS); assistente em 5 idiomas; tema claro/escuro; funcionamento offline e explicação opcional com IA verificada.` (340/500)
- **`en-US`:** `Initial release: deterministic 2026–2033 IBS/CBS/IS simulator (Regular, Simples/Hybrid, B2B credits, Before×After, CadÚnico Cashback), official Receita Federal MIT tables (CST, cClassTrib, 15 LC 214 Annexes, NCM, IS, NBS), 5-language assistant, light/dark theme, offline cache, and optional verified AI explanations.` (313/500)
- **`es-419`:** `Versión inicial: simulador determinista IBS/CBS/IS (2026–2033) con Cashback CadÚnico, Simples Híbrido y Antes×Después; tablas oficiales de la Receita Federal (CST, cClassTrib, 15 Anexos LC 214, NCM, IS y NBS); asistente en 5 idiomas; tema claro/oscuro y modo sin conexión.` (272/500)
- **`de-DE`:** `Erstveröffentlichung: deterministischer IBS/CBS/IS-Simulator (2026–2033) mit CadÚnico-Cashback, Simples Hybrid und Vorher-Nachher-Vergleich; amtliche Tabellen der Receita Federal (CST, cClassTrib, 15 Anhänge LC 214, NCM, IS, NBS); 5 Sprachen; Hell-/Dunkelmodus und Offline-Betrieb.` (282/500)
- **`fr-FR`:** `Version initiale : simulateur déterministe IBS/CBS/IS (2026–2033) avec Cashback CadÚnico, Simples Hybride et Avant×Après ; tables officielles de la Receita Federal (CST, cClassTrib, 15 Annexes LC 214, NCM, IS et NBS) ; assistant en 5 langues ; thème clair/sombre et mode hors ligne.` (285/500)

## 5. Declarações do Play Console (App content)

- **Acesso ao app (App access):** Tudo disponível sem login nem restrição geográfica.
- **Anúncios:** Não · **ID de publicidade (`AD_ID`):** Não usa.
- **Compras no app:** Não.
- **Público-alvo:** `18+` (adultos, estudantes universitários, contadores, empreendedores e cidadãos).
- **Classificação etária (IARC):** Preencher o questionário no Console (perfil: Referência/Educação, sem violência/sexo/jogos de azar/UGC público → expectativa Livre / Everyone).
- **App governamental:** **Não é um app oficial do governo**, porém exibe informações governamentais públicas — preencher a declaração correspondente informando não-afiliação e listar os links diretos `.gov.br`/`.leg.br` da seção 3.
- **Notícias / Saúde / Recursos financeiros:** **Não** (preencher todos os formulários aplicáveis no Console conforme funcionalidade real; não oferece crédito, pagamentos, investimentos nem consultoria financeira).
- **Conteúdo gerado por IA:** **Sim (opcional, opt-in)** — o botão "Explicar com IA" é acionado apenas mediante toque explícito do usuário, recebe somente os trechos oficiais carregados no servidor, passa por checagem determinística de percentuais/anos/artigos (sem prometer eliminação absoluta de erros), bloqueia pedidos de evasão fiscal e oferece o botão **"Relatar problema"** logo abaixo da resposta.
- **Permissões Android (a confirmar no manifesto mesclado do AAB final):** Apenas `INTERNET` (para atualização do pacote oficial e botão opcional de IA). Sem câmera, microfone, contatos, localização ou armazenamento externo.
- **Notas ao revisor (inglês):**
  > `"Independent open-source civic app, NOT affiliated with any Brazilian government agency. Official public sources (legis.senado.leg.br/norma/37959796, /40180341, /42042119; dadosabertos.camara.leg.br; consumo.tributos.gov.br; cgibs.gov.br/legislacoes; piloto-cbs.tributos.gov.br; github.com/ReceitaFederal/calculadora-rtc-regime-regular) are cited in-app and in the store listing. No login required. Try querying 'Cesta básica' or 'NCM 1006' in the Assistant tab, or testing 2027/2033 in the Simulator tab. Optional 'Explain with AI' is opt-in, loads official excerpts server-side, checks numbers/years/articles, blocks tax evasion queries, and includes an in-app 'Report issue' action."`

## 6. Segurança de dados (Data safety — formato do formulário)

- **O app coleta ou compartilha dados obrigatórios do usuário?** Não para uso local/offline (sem conta, sem login, sem CPF/CNPJ, sem analytics, sem anúncios).
- **Coleta opcional (apenas se o usuário tocar em "Explicar com IA"):**
  - **Tipo de dado:** Mensagens / texto digitado pelo usuário (`q`, até 300 caracteres) + código de idioma (`idioma`) + IDs dos trechos oficiais consultados (`trechoIds`).
  - **Finalidade:** Funcionalidade do app (gerar explicação textual a partir dos trechos oficiais carregados no servidor).
  - **Opcionalidade:** Opcional (o usuário escolhe tocar no botão).
  - **Processamento e retenção:** Processamento efêmero em trânsito via HTTPS para o endpoint serverless (Vercel → Modal; opcionalmente Hugging Face Space se configurado como fallback). O código da aplicação não grava a pergunta em banco de dados. Infraestrutura (Vercel/Modal) mantém logs técnicos temporários de requisição/IP para segurança e proteção contra abuso.
  - **Compartilhamento com terceiros:** Não compartilha para publicidade/marketing; provedores de infraestrutura atuam apenas como processadores do pedido sob a política do serviço.
  - **Dados locais no aparelho:** Preferências de tema, idioma, tamanho de fonte e histórico recente de perguntas ficam somente em `localStorage` no aparelho e podem ser apagados a qualquer momento pelo botão "Limpar" ou limpando os dados do app.
  - **Exclusão de dados:** Como não há conta nem banco de dados de usuário, não há dados armazenados em servidor para exclusão; dados locais são apagados diretamente no aparelho.

## 7. Roteiro de publicação, pré-requisitos e comando API

### Pré-requisitos obrigatórios antes de produção
1. Validar o AAB local, o alinhamento de 16 KB e o manifesto mesclado. O único SHA-256 versionado para o pacote no `assetlinks.json` coincide com o certificado de upload do AAB local. Confirmar no Play Console o SHA-256 do Play App Signing e incluí-lo em `https://saibatudo.net/.well-known/assetlinks.json` se for distinto. Certificado do Play App Signing **não verificado**.
2. Conferir as 6 capturas versionadas contra o build Android final.
3. Criar a entrada `net.saibatudo.reformatributaria` na Play Console e fazer o **1º upload do `.aab` manualmente** (exigência do Google Play para apps novos). Status da entrada, do primeiro upload e da permissão da conta de serviço no novo pacote **não verificado**.
4. Completar todos os formulários de *App content* (Privacidade `/reforma-tributaria/privacidade/`, Data safety, IARC, Governo, IA generativa).
5. Se conta pessoal criada após 13/11/2023: cumprir **teste fechado com mínimo de 12 testadores inscritos continuamente por 14 dias** antes de solicitar acesso à produção. Tipo e data da conta e execução do teste **não verificados**. [Requisitos de teste do Google Play](https://support.google.com/googleplay/android-developer/answer/14151465)

### Publicação subsequente via API (`secrets/play-service-account.json`)
```powershell
node apps/eleicoes2026/tools/play/publish.mjs `
  --package net.saibatudo.reformatributaria `
  --aab apps/reforma-tributaria/android/app/build/outputs/bundle/release/app-release.aab `
  --track alpha `
  --status draft `
  --notes "Versão 1.0.0: simulador IBS/CBS/IS 2026-2033 e tabelas oficiais da Reforma Tributária."
```
*(Nota: `--notes` do script compartilhado envia apenas `pt-BR`; para atualizar notas em todos os 5 idiomas, usar script dedicado de listings/releases ou o Play Console.)*

## 8. Riscos de rejeição e conferência final

| Risco | Mitigação verificada |
| :--- | :--- |
| **Misleading Claims / Government Apps** | Aviso de independência no topo das 5 descrições + banner fixo dentro do app + links diretos `.gov.br`/`.leg.br` para EC 132, LC 214, LC 227, Piloto CBS e IBGE. |
| **Política de privacidade genérica ou quebrada** | Página própria em `https://saibatudo.net/reforma-tributaria/privacidade` (HTTP 200 sem login, 5 idiomas, acessível no rodapé do app). |
| **IA generativa sem moderação/denúncia** | Botão "Relatar problema" visível na resposta de IA + aviso de consentimento + filtro de evasão fiscal + verificação server-side de percentuais/anos/artigos. |
| **Desalinhamento Data safety × rede** | Payload real (`q`, `idioma`, `trechoIds`), provedores (Vercel/Modal/HF fallback) e retenção documentados exatamente como em `api/ask.js`. |
| **Promessa de recurso ausente na UI** | Cashback CadÚnico, CST (25 códigos), paginação "Mostrar mais", 5 idiomas e Simples Híbrido todos presentes e testados na interface antes das capturas. |
