# Publicação na Google Play — SaibaTudo LLMs

> **Baseline de 10/12/2026.** O commit `0a42d776` criou o projeto Android TWA em `android/` e adicionou as artes da loja.

- **Pacote Android:** `net.saibatudo.llms` · **Nome na loja:** `SaibaTudo LLMs` (14/30)
- **Versão no Gradle:** `1.0.0` (`versionCode 1`) · **Alvo Android:** `minSdk 24` · `targetSdk 37` · compatibilidade com páginas de 16 KB a confirmar no AAB final
- **Site / PWA:** `https://saibatudo.net/llms/`
- **Política de privacidade (única e dedicada, sem login):** `https://saibatudo.net/llms/privacidade`
- **Código aberto (MIT):** `https://github.com/franciscoaleixoIOT/SaibaTudo`

## 1. Artefatos prontos e pendentes

| Item | Caminho / Status |
| :--- | :--- |
| App web / PWA (6 idiomas: `pt-BR`, `en`, `es`, `de`, `fr`, `zh`) | `apps/llms/web/src/llms/` — publicado em `https://saibatudo.net/llms/` ✅ |
| Política de privacidade dedicada (6 idiomas) | `apps/llms/web/src/llms/privacidade/` → `https://saibatudo.net/llms/privacidade` ✅ |
| Ícone Play 512×512 (quadrado, sem cantos arredondados) | `apps/llms/brand/png/play-icon-512.png` ✅ pronto *(nota: `og-llms-1200.png` é ativo web Open Graph, não substituto de arte da Play Store)* |
| Artes Play | Gráficos de recursos 1024×500 em seis idiomas e ícone 512×512 em `store/play/`. Há 4 capturas em `store/play/screenshots/`. |
| Capturas de telefone (1080×1920, 9:16) | Completar a seleção de 6–8 telas do Android final (Explorador 3D, Analogias vetoriais, Lições, Assistente, Tema escuro, Sobre os dados). |
| Projeto Android e AAB | TWA em `android/`. Há um `app-release.aab` local de 09/12 com assinatura de upload em `android/app/build/outputs/bundle/release/`. Validação do AAB para envio à Play **não verificada**. |
| Conta de serviço Play API | `secrets/play-service-account.json` (`play-publisher@play-deploy-1796783721.iam.gserviceaccount.com`) — validar permissão específica no pacote `net.saibatudo.llms` após criação no Console |

## 2. Dados gerais da ficha

- **Nome (≤ 30):** `SaibaTudo LLMs` (14/30 caracteres — igual em todos os idiomas)
- **Idioma padrão:** Português (Brasil) – `pt-BR`
- **Localizações adicionais:** `en-US`, `es-419`, `de-DE`, `fr-FR`, `zh-CN` (os 6 idiomas do app)
- **Categoria:** **Educação**
- **Preço:** gratuito, sem compras no app, sem anúncios
- **E-mail de suporte e privacidade:** `saibatudo@saibatudo.net`
- **Site:** `https://saibatudo.net/llms/`

## 3. Textos da loja (6 idiomas)

### Português (Brasil) – `pt-BR`
- **Descrição curta (≤ 80):** `Entenda modelos de linguagem em 3D: 100 mil vetores GloVe, lições e offline.` (76/80)
- **Descrição completa (≤ 4000):**

```
Entenda como um modelo de linguagem (LLM) funciona por dentro — num gráfico 3D interativo, com 100 mil vetores reais de palavras, seis lições curtas e uso offline após o carregamento inicial do pacote.

O QUE VOCÊ ENCONTRA
• Explorador 3D de embeddings: escolha palavras e veja vetores derivados do GloVe 6B (Universidade Stanford) projetados em três dimensões (maior variância ou PCA), com rotação, zoom e rótulos traduzidos pelo glossário.
• Aritmética de vetores na prática: teste analogias clássicas como king − man + woman ≈ queen, consulte vizinhos mais próximos por similaridade de cosseno, produto escalar e direção do plural.
• Seis lições originais e didáticas: tokens, embeddings, atenção (self-attention), camadas do Transformer, softmax e temperatura.
• Assistente local em seis idiomas: português do Brasil, inglês, espanhol, alemão, francês e chinês simplificado.
• Funciona offline após o cache inicial do pacote de 100 mil vetores (quantizados em int8, empacotados e assinados digitalmente pelo projeto SaibaTudo com ECDSA P-256).
• Tema claro, escuro ou do sistema, sem anúncios e sem cadastro.

IA NA NUVEM OPCIONAL
• Todos os cálculos vetoriais (distância, cosseno, produto escalar, PCA e analogias) acontecem 100% no seu aparelho.
• A explicação por IA na nuvem é opcional (acionada manualmente ou via modo automático configurável em Configurações), sai rotulada com o nome do modelo e passa por verificação contra números inventados.

FONTES E LICENÇAS
• Dados vetoriais: GloVe 6B — Stanford NLP (https://nlp.stanford.edu/projects/glove/), licença PDDL 1.0 (https://opendatacommons.org/licenses/pddl/1-0/).
• Código-fonte e lições/glossário de autoria do projeto: licença MIT (https://github.com/franciscoaleixoIOT/SaibaTudo).
```

### English (United States) – `en-US`
- **Short description (≤ 80):** `Explore how LLMs work in 3D: 100k GloVe vectors, lessons & offline mode.` (72/80)
- **Full description (≤ 4000):**

```
Understand how a Large Language Model (LLM) works under the hood — with an interactive 3D vector chart, 100,000 real word vectors, six concise lessons, and offline use once the initial data pack is cached.

WHAT YOU GET
• Interactive 3D embedding explorer: pick words and project Stanford GloVe 6B vectors onto 3 axes (top variance or PCA) with smooth orbit/zoom controls.
• Hands-on vector arithmetic: test classic analogies like king − man + woman ≈ queen, inspect nearest neighbours by cosine similarity, dot products, and the plural direction.
• Six original lessons: tokens, embeddings, attention, transformer layers, softmax, and temperature.
• Six languages: Brazilian Portuguese, English, Spanish, German, French, and Simplified Chinese.
• Offline-capable after initial cache: all 100,000 int8 vectors run locally on your device and are packaged/signed by the SaibaTudo project with ECDSA P-256.
• Light, dark, or system theme, no ads, and no sign-up required.

OPTIONAL CLOUD AI
• Every numerical calculation runs 100% on your device.
• Optional cloud AI explanations (manual tap or opt-in automatic mode in Settings) are labelled with the model name and checked server-side against fabricated numbers.

SOURCES & LICENSES
• Word vectors: GloVe 6B — Stanford NLP (https://nlp.stanford.edu/projects/glove/, PDDL 1.0).
• Code & original lessons: MIT license (https://github.com/franciscoaleixoIOT/SaibaTudo).
```

### Español (Latinoamérica) – `es-419`
- **Descripción corta (≤ 80):** `Entiende cómo funcionan los LLMs en 3D: 100 mil vectores GloVe y lecciones.` (75/80)
- **Descripción completa (≤ 4000):**

```
Entiende cómo funciona un modelo de lenguaje (LLM) por dentro en un gráfico 3D interactivo, con 100 000 vectores reales de palabras de GloVe (Stanford), seis lecciones breves y uso sin conexión tras descargar el paquete inicial.

QUÉ ENCONTRARÁS
• Explorador 3D de embeddings (varianza máxima o PCA), aritmética de vectores (king − man + woman ≈ queen), vecinos más cercanos y producto escalar.
• Seis lecciones propias: tokens, embeddings, atención, capas, softmax y temperatura.
• Seis idiomas (pt-BR, en, es, de, fr, zh), sin anuncios, sin registro y con paquete firmado digitalmente por el proyecto.
• IA en la nube opcional (manual o modo automático en Ajustes), etiquetada y verificada contra cifras inventadas.

Fuentes: GloVe 6B — Stanford NLP (https://nlp.stanford.edu/projects/glove/, PDDL 1.0) · Código abierto MIT: https://github.com/franciscoaleixoIOT/SaibaTudo
```

### Deutsch – `de-DE`
- **Kurzbeschreibung (≤ 80):** `Sprachmodelle in 3D verstehen: 100.000 GloVe-Vektoren, Lektionen & offline.` (75/80)
- **Vollständige Beschreibung (≤ 4000):**

```
Verstehen Sie in einem interaktiven 3D-Diagramm, wie große Sprachmodelle (LLMs) funktionieren: 100.000 GloVe-6B-Wortvektoren (Stanford, PDDL 1.0), Vektorarithmetik (king − man + woman ≈ queen), sechs kurze Original-Lektionen (Tokens, Embeddings, Attention, Schichten, Softmax, Temperatur) und Offline-Nutzung nach dem ersten Laden des Datenpakets in sechs Sprachen. Optionale Cloud-KI-Erklärung (manuell oder per Einstellung), ohne Werbung, ohne Anmeldung, Open Source (MIT): https://github.com/franciscoaleixoIOT/SaibaTudo
```

### Français (France) – `fr-FR`
- **Description courte (≤ 80):** `Comprendre les LLM en 3D : 100 000 vecteurs GloVe, leçons et hors ligne.` (72/80)
- **Description complète (≤ 4000):**

```
Comprenez le fonctionnement d’un modèle de langage (LLM) dans un graphique 3D interactif : 100 000 vecteurs de mots GloVe 6B (Stanford, PDDL 1.0), arithmétique vectorielle (king − man + woman ≈ queen), six leçons originales (tokens, embeddings, attention, couches, softmax, température) et mode hors ligne après le chargement initial en six langues. Explication IA cloud optionnelle (manuelle ou activable dans les réglages), sans publicité, sans inscription, open source (MIT) : https://github.com/franciscoaleixoIOT/SaibaTudo
```

### 中文（简体）– `zh-CN`
- **简短说明 (≤ 80):** `用三维交互图理解大语言模型：10万 GloVe 词向量、六节课程与离线使用。` (38/80)
- **完整说明 (≤ 4000):**

```
通过三维交互图表理解大语言模型（LLM）的工作原理：内置斯坦福 GloVe 6B（PDDL 1.0）的 10 万个词向量，支持主成分分析（PCA）、向量运算（king − man + woman ≈ queen）、近邻搜索与点积演示，附带六节原创课程（Token、词嵌入、注意力机制、Transformer 层、Softmax 与温度）。首次缓存数据包后可离线使用，支持六种语言与可选云端 AI 解释，无广告、免注册，MIT 开源：https://github.com/franciscoaleixoIOT/SaibaTudo
```

## 4. Notas de versão (Release notes ≤ 500 caracteres por idioma)

- **`pt-BR`:** `Versão inicial: explorador 3D interativo com 100 mil vetores GloVe 6B, aritmética vetorial, 6 lições originais sobre LLMs, assistente em 6 idiomas, tema claro/escuro, uso offline após o cache inicial e explicação opcional por IA verificada.` (242/500)
- **`en-US`:** `Initial release: interactive 3D explorer with 100k Stanford GloVe 6B word vectors, vector arithmetic, 6 original LLM lessons, 6-language assistant, light/dark theme, offline mode after initial cache, and optional verified cloud AI.` (231/500)
- **`es-419`:** `Versión inicial: explorador 3D interactivo con 100 000 vectores GloVe 6B, aritmética vectorial, 6 lecciones originales sobre LLMs, 6 idiomas, tema claro/oscuro, uso sin conexión tras caché inicial e IA opcional.` (212/500)
- **`de-DE`:** `Erstveröffentlichung: interaktiver 3D-Explorer mit 100.000 GloVe-6B-Vektoren, Vektorarithmetik, 6 LLM-Lektionen, 6 Sprachen, Hell-/Dunkelmodus, Offline-Betrieb nach erstem Cache und optionale Cloud-KI.` (201/500)
- **`fr-FR`:** `Version initiale : explorateur 3D interactif avec 100 000 vecteurs GloVe 6B, arithmétique vectorielle, 6 leçons LLM originales, 6 langues, thème clair/sombre, hors ligne après cache initial et IA cloud optionnelle.` (214/500)
- **`zh-CN`:** `首发版本：支持 10 万 GloVe 6B 词向量三维交互图、向量运算、6 节原创 LLM 课程、6 种语言、浅色/深色主题、首次缓存后离线使用及可选云端 AI 解释。` (82/500)

## 5. Declarações do Play Console (App content)

- **Acesso ao app (App access):** Tudo disponível sem login nem restrição.
- **Anúncios:** Não · **ID de publicidade (`AD_ID`):** Não usa.
- **Compras no app:** Não.
- **Público-alvo:** `13–15`, `16–17`, `18+` (não direcionado a crianças menores de 13 anos).
- **Classificação etária (IARC):** Preencher o questionário no Console (Educação/Referência → expectativa Livre / Everyone).
- **App governamental / Notícias / Financeiro / Saúde:** Não.
- **Conteúdo gerado por IA:** **Sim (opcional)** — acionado manualmente pelo botão de IA ou se o usuário ativar o modo automático em Configurações. Rotulado com o nome do modelo, verificado contra números inventados. **Ação antes do release Android:** oferecer botão de denúncia dentro do app (evitando abrir issue pública no GitHub preenchida com o texto digitado pelo usuário).
- **Permissões Android (a confirmar no manifesto mesclado do AAB final):** Apenas `INTERNET` (para baixar o pacote inicial de vetores e usar a IA opcional).
- **Notas ao revisor (inglês):**
  > `"No login required. Once the initial signed GloVe 6B vector pack is cached on device, 3D exploration, vector arithmetic (e.g. king - man + woman), and all 6 educational lessons run offline. Optional cloud AI explanation (manual button or opt-in automatic mode in Settings) is labelled with the model name and checked against fabricated numbers. Supports 6 languages (pt-BR, en, es, de, fr, zh)."`

## 6. Segurança de dados (Data safety — formato do formulário)

- **Uso local/offline (padrão sem IA na nuvem):** Sem conta, sem login, sem localização, sem analytics, sem anúncios. Preferências e histórico (até 50 perguntas) ficam apenas em `localStorage` no aparelho, com limpeza disponível nas Configurações.
- **Quando a IA na nuvem é acionada (toque manual ou modo automático ativado em Configurações):**
  - **Dados enviados (`js/nuvem.js` / `api/_lib/ask-handler.js`):** texto da pergunta (até **400 caracteres**), código de idioma (`idioma`), contexto do gráfico 3D e trechos selecionados, identificador de cliente e **UUID aleatório de instalação** (`installId`, usado apenas para controle de cota/rate-limit).
  - **Infraestrutura e retenção:** Tráfego criptografado em trânsito (HTTPS). Processamento pela API serverless (Vercel → Hugging Face/Modal); controle de cota por IP e `installId` via **Upstash Redis** (com expiração automática); cache temporário de resposta em memória no servidor (padrão de **1 hora**) sem vínculo a conta pessoal.
  - **Finalidade:** Funcionalidade do app e prevenção a fraudes/abuso (rate-limit).
  - **Opcionalidade:** Opcional — o usuário pode manter a IA na nuvem desativada e usar o app 100% localmente.
  - **Compartilhamento com terceiros:** Provedores atuam como operadores técnicos da requisição (validar exceção de *service provider* no formulário da Play Console; não há venda nem compartilhamento publicitário).
  - **Relato de problemas:** Revisar o fluxo de relato antes do AAB para não pré-preencher a pergunta do usuário em issue pública do GitHub.

## 7. Roteiro de publicação, pré-requisitos e comando API

### Pré-requisitos obrigatórios
1. Validar o AAB local, o alinhamento de 16 KB e o manifesto mesclado. O único SHA-256 versionado para o pacote no `assetlinks.json` coincide com o certificado de upload do AAB local. Confirmar no Play Console o SHA-256 do Play App Signing e incluí-lo em `https://saibatudo.net/.well-known/assetlinks.json` se for distinto. Certificado do Play App Signing **não verificado**.
2. Completar as 6–8 capturas do Android final e disponibilizar denúncia in-app para a resposta gerada. O fluxo de relato existente abre uma issue pública do GitHub.
3. Criar a entrada `net.saibatudo.llms` na Play Console e fazer o **1º upload manual do `.aab`**. Status da entrada, do primeiro upload e da permissão da conta de serviço no novo pacote **não verificado**.
4. Completar *App content* (Privacidade `https://saibatudo.net/llms/privacidade`, Data safety, IARC, IA generativa).
5. Se conta pessoal criada após 13/11/2023: cumprir **teste fechado com 12 testadores por 14 dias contínuos**. Tipo e data da conta e execução do teste **não verificados**. [Requisitos de teste do Google Play](https://support.google.com/googleplay/android-developer/answer/14151465)

### Publicação subsequente via API (`secrets/play-service-account.json`)
```powershell
node apps/eleicoes2026/tools/play/publish.mjs `
  --package net.saibatudo.llms `
  --aab apps/llms/android/app/build/outputs/bundle/release/app-release.aab `
  --track alpha `
  --status draft `
  --notes "Versão 1.0.0: explorador 3D de embeddings GloVe 6B, 6 lições originais e modo offline."
```
*(Nota: `--notes` envia apenas `pt-BR`; notas nos demais 5 idiomas devem ser enviadas por script multilíngue ou no Play Console.)*

## 8. Riscos de rejeição e conferência final

| Risco | Mitigação verificada |
| :--- | :--- |
| **Divergência Data safety × `nuvem.js`** | Formulário reflete o payload exato (400 chars, idioma, contexto, trechos, `installId`), modo automático opcional, Upstash Redis e cache em memória de 1h. |
| **Privacidade genérica** | URL única dedicada `https://saibatudo.net/llms/privacidade` (6 idiomas). |
| **Vazamento em issue pública de relato** | Substituir/ajustar envio de pergunta no título da issue do GitHub por denúncia segura antes de publicar o AAB. |
| **Atribuição e licença dos dados GloVe** | Link explícito para Stanford NLP (`PDDL 1.0`) separado da licença `MIT` do código/lições. |
| **Alegação de offline sem cache prévio** | Texto deixa claro que o funcionamento offline vale após o cache inicial do pacote no aparelho. |
