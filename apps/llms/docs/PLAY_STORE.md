# Publicação na Google Play — SaibaTudo LLMs

Pacote sugerido: **`net.saibatudo.llms`** · Nome na loja: **SaibaTudo LLMs** · Versão inicial: `1.0.0` (`versionCode 1`) · `minSdk 24` · `targetSdk 37`
Site / PWA: `https://saibatudo.net/llms/` · Política de privacidade: `https://saibatudo.net/privacidade` (ou `/llms/privacidade`) · Código aberto (MIT): `https://github.com/franciscoaleixoIOT/SaibaTudo`

## 1. Artefatos prontos e pendentes
| Item | Caminho / Status |
| :--- | :--- |
| App web / PWA (6 idiomas) | `apps/llms/web/src/llms/` — publicado em `https://saibatudo.net/llms/` |
| Ícone 512×512 (quadrado, sem cantos) | `apps/llms/brand/png/play-icon-512.png` ✅ pronto |
| Gráfico OG 1200×1200 | `apps/llms/brand/png/og-llms-1200.png` ✅ pronto |
| Gráfico de recursos 1024×500 | Gerar a partir da identidade `llms-icon.svg` + Poppins (`store/play/feature-graphic-1024x500*.png`) |
| Capturas de telefone (1080×1920, 9:16) | Capturar 6–8 telas do app Android (Explorador 3D, Analogias vetoriais, Lições, Assistente, Tema escuro, Sobre os dados) |
| Empacotamento Android (`.aab`) | A criar (TWA com `assetlinks.json` verificado em `saibatudo.net/.well-known/assetlinks.json` ou app nativo Compose) |
| Conta de serviço Play API | `secrets/play-service-account.json` (`play-publisher@play-deploy-1796783721.iam.gserviceaccount.com`) ✅ ativa |

## 2. Dados gerais da ficha
- **Nome (≤ 30):** `SaibaTudo LLMs` (14 caracteres — igual em todos os idiomas)
- **Idioma padrão:** Português (Brasil) – `pt-BR`
- **Localizações adicionais:** `en-US`, `es-419`, `de-DE`, `fr-FR`, `zh-CN` (os 6 idiomas do app)
- **Categoria:** **Educação**
- **Preço:** gratuito, sem compras no app, sem anúncios
- **E-mail de contato:** `saibatudo@saibatudo.net` · **Site:** `https://saibatudo.net/llms/`

## 3. Textos da loja (6 idiomas)

### Português (Brasil) – `pt-BR`
- **Descrição curta (≤ 80):** `Entenda modelos de linguagem em 3D: 100 mil vetores GloVe, lições e offline.` (76/80)
- **Descrição completa (≤ 4000):**

```
Entenda como um modelo de linguagem (LLM) funciona por dentro — num gráfico 3D interativo, com 100 mil vetores reais de palavras, seis lições curtas e funcionamento offline.

O QUE VOCÊ ENCONTRA
• Explorador 3D de embeddings: escolha palavras e veja os vetores do GloVe 6B (Universidade Stanford) projetados em três dimensões (maior variância ou PCA), com rotação, zoom e rótulos traduzidos pelo glossário.
• Aritmética de vetores na prática: teste analogias clássicas como king − man + woman ≈ queen, consulte vizinhos mais próximos por similaridade de cosseno, produto escalar e direção do plural.
• Seis lições originais e didáticas: tokens, embeddings, atenção (self-attention), camadas do Transformer, softmax e temperatura.
• Assistente local em seis idiomas: português do Brasil, inglês, espanhol, alemão, francês e chinês simplificado.
• Funciona offline: o pacote de 100 mil vetores (quantizados em int8) é calculado diretamente no seu aparelho e verificado por assinatura digital (ECDSA P-256).
• Tema claro, escuro ou do sistema, sem anúncios e sem cadastro.

IA NA NUVEM OPCIONAL E VERIFICADA
• Todos os cálculos vetoriais (distância, cosseno, produto escalar, PCA e analogias) acontecem 100% no seu aparelho.
• A opção "Explicar com IA" é opcional e só envia a pergunta e o contexto estruturado quando você toca no botão; a resposta sai rotulada com o nome do modelo e passa por verificação contra números inventados.

FONTES E LICENÇAS
Vetores GloVe 6B (Stanford University, licença PDDL 1.0); lições e glossário de autoria do projeto com referências acadêmicas. Código aberto sob licença MIT: github.com/franciscoaleixoIOT/SaibaTudo
```

### English (United States) – `en-US`
- **Short description (≤ 80):** `Explore how LLMs work in 3D: 100k GloVe vectors, lessons & offline mode.` (72/80)
- **Full description:**

```
Understand how a Large Language Model (LLM) works under the hood — with an interactive 3D vector chart, 100,000 real word vectors, six concise lessons and full offline support.

WHAT YOU GET
• Interactive 3D embedding explorer: pick words and project Stanford GloVe 6B vectors onto 3 axes (top variance or PCA) with smooth orbit/zoom controls.
• Hands-on vector arithmetic: test classic analogies like king − man + woman ≈ queen, inspect nearest neighbours by cosine similarity, dot products and the plural direction.
• Six original lessons: tokens, embeddings, attention, transformer layers, softmax and temperature.
• Six languages: Brazilian Portuguese, English, Spanish, German, French and Simplified Chinese.
• Offline-first & digitally signed: all 100,000 vectors run locally on your device and are verified with ECDSA P-256 signatures.
• Light, dark or system theme, no ads and no sign-up required.

OPTIONAL VERIFIED CLOUD AI
• Every numerical calculation runs 100% on your device — never invented by a language model.
• "Explain with AI" is strictly opt-in, labelled with the model name, and verified server-side against fabricated numbers.

Open source (MIT license): github.com/franciscoaleixoIOT/SaibaTudo
```

### Español (Latinoamérica) – `es-419`
- **Descripción curta (≤ 80):** `Entiende cómo funcionan los LLMs en 3D: 100 mil vectores GloVe y lecciones.` (75/80)
- **Descripción completa:**

```
Entiende cómo funciona un modelo de lenguaje (LLM) por dentro en un gráfico 3D interactivo, con 100 000 vectores reales de palabras de GloVe (Stanford), seis lecciones breves y funcionamiento sin conexión.

QUÉ ENCONTRARÁS
• Explorador 3D de embeddings (varianza máxima o PCA), aritmética de vectores (king − man + woman ≈ queen), vecinos más cercanos y producto escalar.
• Seis lecciones propias: tokens, embeddings, atención, capas, softmax y temperatura.
• Seis idiomas (pt-BR, en, es, de, fr, zh), sin anuncios, sin registro y con datos verificados por firma digital.
• IA en la nube opcional ("Explicar con IA"), etiquetada y verificada contra cifras inventadas.

Código abierto (licencia MIT): github.com/franciscoaleixoIOT/SaibaTudo
```

### Deutsch – `de-DE`
- **Kurzbeschreibung (≤ 80):** `Sprachmodelle in 3D verstehen: 100.000 GloVe-Vektoren, Lektionen & offline.` (75/80)
- **Vollständige Beschreibung:**

```
Verstehen Sie in einem interaktiven 3D-Diagramm, wie große Sprachmodelle (LLMs) funktionieren: 100.000 echte GloVe-Wortvektoren (Stanford), Vektorarithmetik (king − man + woman ≈ queen), sechs kurze Lektionen (Tokens, Embeddings, Attention, Schichten, Softmax, Temperatur) und Offline-Modus in sechs Sprachen. Ohne Werbung, ohne Anmeldung, Open Source (MIT).
```

### Français (France) – `fr-FR`
- **Description courte (≤ 80):** `Comprendre les LLM en 3D : 100 000 vecteurs GloVe, leçons et hors ligne.` (72/80)
- **Description complète:**

```
Comprenez le fonctionnement d’un modèle de langage (LLM) dans un graphique 3D interactif : 100 000 vecteurs de mots GloVe (Stanford), arithmétique vectorielle (king − man + woman ≈ queen), six leçons originales (tokens, embeddings, attention, couches, softmax, température) et mode hors ligne en six langues. Sans publicité, sans inscription, open source (MIT).
```

### 中文（简体）– `zh-CN`
- **简短说明 (≤ 80):** `用三维交互图理解大语言模型：10万 GloVe 词向量、六节课程与离线使用。` (35/80)
- **完整说明:**

```
通过三维交互图表理解大语言模型（LLM）的工作原理：内置斯坦福 GloVe 6B 的 10 万个词向量，支持主成分分析（PCA）、向量运算（king − man + woman ≈ queen）、近邻搜索与点积演示，附带六节原创课程（Token、词嵌入、注意力机制、Transformer 层、Softmax 与温度）。支持六种语言、离线运行、数字签名校验，无广告、免注册，MIT 开源。
```

## 4. Declarações do Play Console (App content)
- **Anúncios:** Não
- **Público-alvo:** `13–15`, `16–17`, `18+` (não voltado a crianças menores de 13)
- **Classificação IARC:** Referência/Educação — Livre / Everyone
- **App governamental / Notícias / Financeiro / Saúde:** Não
- **Conteúdo gerado por IA:** Declarar que a opção "Explicar com IA" é opt-in, ancorada nos dados locais, rotulada com o nome do modelo, verificada contra números inventados e possui canal de relato público no GitHub.
- **Notas ao revisor (inglês):** `"No login required. All 3D vector exploration, arithmetic (e.g. king - man + woman), and 6 educational lessons work 100% offline with signed Stanford GloVe 6B vectors. Optional 'Explain with AI' button is opt-in and server-verified against fabricated numbers. Supports 6 languages (pt-BR, en, es, de, fr, zh)."`

## 5. Data safety
- **Coleta de dados:** Apenas opcional ao tocar em "Explicar com IA" (texto da pergunta até 300 caracteres enviado de forma efêmera para gerar explicação, não armazenado) + IP nos logs técnicos do provedor (Vercel/HF). Sem conta, sem login, sem localização, sem analytics, sem compartilhamento com terceiros. Criptografia em trânsito (HTTPS).

## 6. Publicação pela API (`secrets/play-service-account.json`)
1. Criar o app `net.saibatudo.llms` na Play Console e enviar o 1º `.aab` manualmente (ou após criação, usar `publish.mjs --package net.saibatudo.llms --track alpha --status draft`).
2. Confirmar permissão da conta `play-publisher@play-deploy-1796783721.iam.gserviceaccount.com`.
