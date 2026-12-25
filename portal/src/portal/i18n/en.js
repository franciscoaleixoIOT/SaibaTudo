// English catalogue of the home. Same keys as pt-BR.js (reference). Translation by agent, 12/10/2026; native review pending.
export default {
  idioma: 'en',
  nomeNativo: 'English',
  ogLocale: 'en_US',
  revisao: 'pendente',
  meta: {
    titulo: 'SaibaTudo — Verified information: 2026 Elections and Chemistry',
    descricao: 'SaibaTudo: independent, open-source, ad-free apps. 2026 Elections (Brazil, in Portuguese): candidacies, registered polls, rules and results from the TSE’s open data. Chemistry: periodic table, compounds with 2D structures, step-by-step calculators and chemical safety from open data.',
    ogDescricao: 'Independent, open-source apps. Brazil’s 2026 Elections with the TSE’s open data; Chemistry with periodic table, compounds, calculators and chemical safety from open sources.',
    ogImagemAlt: 'SaibaTudo symbol: magnifying glass with a check mark',
    twitterDescricao: 'Independent, open-source, ad-free apps built on official open data: 2026 Elections (Brazil) and Chemistry.'
  },
  topo: {
    pular: 'Skip to content',
    marcaAria: 'SaibaTudo — home page',
    navAria: 'Main',
    apps: 'Apps',
    telegram: 'Telegram',
    instalar: 'Install',
    projeto: 'Public project',
    temaAria: 'Theme: follow the system. Tap to switch between system, light and dark.',
    temaAuto: 'Auto'
  },
  idiomas: { rotulo: 'Language' },
  hero: {
    logoAlt: 'SaibaTudo — Verified civic information',
    titulo: 'Verified civic information',
    sub: 'Independent, open-source, ad-free apps that bring together official open data — from elections to chemistry — so you can check the facts and decide for yourself.',
    abrirReforma: 'Open the Tax Reform app',
    abrirEleicoes: 'Open the 2026 Elections app',
    abrirQuimica: 'Open the Chemistry app',
    abrirLLMs: 'Open the LLMs app',
    abrirAcordes: 'Open the Chords app',
    abrirAchaVagaIA: 'Open AchaVagaAI',
    abrirSaibaPreco: 'Open SaibaPreço'
  },
  apps: { titulo: 'Our apps' },
  reforma: {
    selo: 'Brazil Tax Reform — EC 132, LC 214/2025 and LC 227/2026',
    nome: 'SaibaTudo — Reforma Tributária',
    descricao: 'IBS/CBS/IS tax simulator (2026–2033) and verified lookup of official Federal Revenue (Receita Federal) tables (cClassTrib, CST, NCM, NBS and LC 214/2025 Annexes). Ask in plain language in 5 languages: the local engine answers from digitally signed official data and cites the law.',
    vantagens: [
      'Deterministic IBS, CBS and Selective Tax (IS) simulator (2026–2033), including annual transition, Split Payment and CadÚnico Cashback',
      'Official Receita Federal open tables (MIT): 25 CST, 202 cClassTrib, 15 LC 214/2025 Annexes, 1,135 reduced/exempt NCMs and 1,237 NBS service codes',
      'Automated tracking of official rules from Brazil’s Senate, Chamber of Deputies and the IBS Management Committee (CG-IBS)',
      'Works offline with an ECDSA P-256 signed data pack, ad-free and with no sign-up required'
    ],
    abrir: 'Open the Tax Reform app',
    nota: 'Informational tool only: does not replace a certified accountant, tax lawyer or formal Receita Federal ruling. Interface in 5 languages.'
  },
  eleicoes: {
    selo: 'Brazil’s 2026 General Elections',
    nome: 'SaibaTudo — Eleições 2026',
    apenasPortugues: 'Portuguese only',
    descricao: 'Look up candidacies, registered polls, rules and results from the open data of Brazil’s Superior Electoral Court (TSE). Ask in plain language: the on-device assistant answers only with official data, cites its source and never recommends candidates.',
    vantagens: [
      'Candidacies by office and state, in a fixed order (office, state and ballot number)',
      'Official registration status — not a "clean record" ("Ficha Limpa") certificate',
      'Polls registered with the TSE and an educational voting-machine simulator',
      'Works offline and updates with digitally signed, verified data'
    ],
    abrir: 'Open the 2026 Elections app',
    telegram: 'Telegram Bot',
    play: 'Get it on Google Play',
    emBreve: 'coming soon',
    playNota: 'The Android version has not been published on Google Play yet. Meanwhile, use the web app: it can be installed and works offline.'
  },
  quimica: {
    selo: 'General chemistry — from high school to university',
    nome: 'SaibaTudo — Química',
    descricao: 'Periodic table, compounds and calculators built on open, verified data. Ask in English — for example, “molar mass of water” or “pH of 0.01 mol/L HCl” — and the answer comes from the data, with the source of every number and the steps of each calculation.',
    vantagens: [
      'Interactive periodic table with all {num:elementos} elements and their properties (atomic mass, electronegativity, radius, ionization energy, melting and boiling points)',
      '{num:compostos} compounds with formula, molar mass, IUPAC name and a 2D structure drawing; {num:compostosComGhsHarmonizado} with the official GHS label hazards',
      'Step-by-step calculators: molar mass, equation balancing, stoichiometry, concentration and dilution, pH, ideal gas and unit conversion',
      'Open sources cited in every answer: PubChem, Wikidata, CODATA, ChEBI, Wikipedia and Wikibooks',
      'Safety first: dangerous requests are refused and each substance’s hazards are shown on its page'
    ],
    abrir: 'Open the Chemistry app',
    telegram: 'Telegram Bot',
    nota: 'Works offline and nothing leaves your device. The Android version is in preparation; meanwhile, the web app can be installed.'
  },
  llms: {
    selo: 'Language models — from word vectors to the transformer',
    nome: 'SaibaTudo — LLMs',
    descricao: 'Understand how a language model works in an interactive 3D chart: pick words, the app projects their GloVe vectors onto three axes, does vector arithmetic (king − man + woman ≈ queen) and shows neighbours and dot products. Six short lessons and an assistant in six languages, Chinese included.',
    vantagens: [
      '100,000 GloVe word vectors (Stanford, PDDL licence), computed on your device and verified by digital signature',
      '3D explorer: the 3 dimensions with the largest variance or PCA, analogies, neighbours and the plural direction',
      'Six original lessons: tokens, embeddings, attention, layers, softmax and temperature',
      'Optional cloud AI that only explains, labelled with the model name and verified: no number comes from the model'
    ],
    abrir: 'Open the LLMs app',
    telegram: 'Telegram Bot',
    nota: 'Works offline and nothing leaves your device without your tap. Interface in six languages; the words are English (the language of GloVe), with example words translated by the glossary.'
  },
  acordes: {
    selo: 'Music — chords on any string instrument',
    nome: 'SaibaTudo — Acordes',
    descricao: 'Chord diagrams for any string instrument in any tuning: pick or type the tuning, type the chord symbol and see the fingerings, from the most comfortable to the least. Guitar, ukulele, mandolin, banjo, cavaquinho, Brazilian viola and whatever else you tune.',
    vantagens: [
      'Any number of strings, double courses and re-entrant tunings; the fingerings are calculated, not copied from a table',
      'Open tunings for a chord without straining the strings: by default no string goes above the reference tuning, and the app shows the change in tension of each one',
      'Identifies a chord from the frets and keeps your own chord bank in the browser',
      'The maths runs on your device, with no sign-up and no ads; works offline. The AI explanation is optional and sends only tuning and chords'
    ],
    abrir: 'Open the Chords app',
    nota: 'Nothing leaves your device. Interface in five languages (Portuguese, English, Spanish, German and French); chord symbols use letters in all of them.'
  },
  saibapreco: {
    selo: 'Prices — what it cost, year by year',
    emTeste: 'in testing',
    apenasPortugues: 'Portuguese only',
    nome: 'SaibaTudo — SaibaPreço',
    descricao: 'See the price of a product over the years, with inflation and size changes already taken out, so you can tell whether the price went up or the package shrank.',
    vantagens: [
      'Fuel price history since 2001, from the surveys of ANP, the Brazilian fuel regulator',
      'Estimates what a product cost each year from the official inflation for its category, always marked as an estimate',
      'Compares prices you wrote down yourself, even for different sizes',
      'No sign-up and no ads'
    ],
    abrir: 'Open SaibaPreço',
    nota: 'Test version: the list of products with a price history is still short and will grow.'
  },
  achavagaia: {
    selo: 'Careers — ATS résumé, official jobs and private AI',
    nome: 'AchaVagaAI',
    descricao: 'Personal career assistant: build or import your résumé (.docx, .pdf, LinkedIn .zip or JSON), run local ATS diagnostics with anti-fabrication specialized AI, search official jobs (Adzuna Brazil and direct channels) and practice interviews.',
    vantagens: [
      'Local ATS diagnostics + offline import for Word (.docx), PDF and LinkedIn (.zip) with structured auto-fill',
      'Private specialized AI (SaibaTudo AchaVagaAI) or your own BYOK key, verified against fabricated numbers in pt-BR, en and es',
      'Official job feed (Adzuna Brazil) + official channel links (LinkedIn, Catho, Indeed, Gupy and more) with local match score',
      '@AchaVagaAibot with STAR interview simulator, LGPD privacy guard and anonymized prompt library'
    ],
    abrir: 'Open AchaVagaAI',
    telegram: 'Telegram Bot',
    nota: 'Privacy: your résumé stays 100% on your device and nothing leaves without your tap. Interface and AI in Portuguese, English and Spanish.'
  },
  telegram: {
    titulo: 'Telegram Bots and Mini Apps',
    intro: 'Use SaibaTudo directly on Telegram — via chat or by opening the apps as Mini Apps with no install required.',
    hubTitulo: '@SaibaTudoNetBot — Smart portal',
    hubTexto: 'One entry point: ask about chemistry, LLMs, elections or job search right in the chat and the bot automatically routes to the right app.',
    hubBotao: 'Open @SaibaTudoNetBot',
    especialistasTitulo: 'Specialist bots by app',
    nota: 'The same signed datasets as the website; in AchaVagaAI, personal résumé data stays 100% on your device via Mini App.'
  },
  confianca: {
    titulo: 'Why trust it',
    pilares: [
      { titulo: 'Official, open data', texto: 'Elections: the TSE’s open files. Chemistry: PubChem, Wikidata, CODATA and open texts. Every answer carries its source; nothing is simulated or made up.' },
      { titulo: 'Neutral, independent and safe', texto: 'No ties to the TSE, the government or any party: we do not endorse, compare or predict candidates. In chemistry, dangerous requests are refused.' },
      { titulo: 'Open and ad-free', texto: 'Eleições 2026, Química and LLMs are open source under the MIT license, auditable by anyone; AchaVagaAI and SaibaPreço remain private for now. No ads and no sign-up required.' }
    ]
  },
  instalar: {
    titulo: 'Install it on your device',
    intro: 'The 2026 Elections and Chemistry apps are PWAs: they run in the browser and can be installed as apps, including for offline use with the data already loaded. Open the app and use the <strong>Install app</strong> button, or follow the steps for your device.',
    android: {
      titulo: 'Android',
      passos: [
        'Open the app (2026 Elections or Chemistry) in Chrome or Edge.',
        'Tap <strong>Install app</strong> (or the ⋮ menu → <em>Install app</em> / <em>Add to Home screen</em>).',
        'Google Play: coming soon for both apps.'
      ]
    },
    ios: {
      titulo: 'iPhone and iPad',
      passos: [
        'Open the app (2026 Elections or Chemistry) in Safari.',
        'Tap <strong>Share</strong> (the square with an upward arrow).',
        'Choose <strong>Add to Home Screen</strong> and confirm.'
      ]
    },
    desktop: {
      titulo: 'Windows, Mac and Linux',
      passos: [
        'Open the app (2026 Elections or Chemistry) in Chrome or Edge.',
        'Click the <strong>Install app</strong> button or the install icon in the address bar.',
        'The app opens in its own window, like any other program.'
      ]
    },
    abrirReforma: 'Open the Tax Reform app',
    abrirEleicoes: 'Open the 2026 Elections app',
    abrirQuimica: 'Open the Chemistry app',
    abrirLLMs: 'Open the LLMs app',
    abrirAcordes: 'Open the Chords app',
    abrirAchavaga: 'Open AchaVagaAI',
    portal: 'Install the SaibaTudo portal'
  },
  projeto: {
    titulo: 'Public project',
    codigo: {
      titulo: 'Open source (MIT)',
      texto: 'For Eleições 2026, Química and LLMs, all the code — website, web app, Android app, data pipeline and AI model — is public and auditable. AchaVagaAI and SaibaPreço keep their repositories private for now.'
    },
    fontes: {
      titulo: 'Official sources',
      reforma: 'Tax Reform: Brazilian federal legislation in the public domain (EC 132/2023, LC 214/2025, LC 227/2026), official <a href="https://github.com/ReceitaFederal/calculadora-rtc-regime-regular" target="_blank" rel="noopener noreferrer">Receita Federal open base (MIT)</a> and Senate, Chamber and IBGE APIs.',
      eleicoes: 'Elections: the <a href="https://dadosabertos.tse.jus.br/" target="_blank" rel="noopener noreferrer">TSE Open Data Portal</a>, CC BY 4.0 license; in case of discrepancy, the official TSE website always prevails.',
      quimica: 'Chemistry: PubChem (public domain), Wikidata (CC0), CODATA/NIST, ChEBI (CC BY 4.0), Wikipedia and Wikibooks (CC BY-SA 4.0); the app’s “About the data” page lists the version and license of each source.',
      llms: 'LLMs: GloVe 6B word vectors (Stanford University, PDDL 1.0 licence); lesson texts written by the project, with academic references.',
      acordes: 'Chords: fingerings, intervals and string tension computed deterministically on device; 25 public-domain songs.',
      achavaga: 'AchaVagaAI: official job feed (Adzuna Brazil) and direct links to official job boards, with local resume analysis.',
      saibapreco: 'SaibaPreço: fuel prices from ANP and official inflation from IBGE (IPCA).',
      link: 'About the data: version, sources and limitations (in Portuguese)'
    },
    neutralidade: {
      titulo: 'Neutrality and independence',
      texto: 'SaibaTudo is independent: it has no ties to the TSE, the government or any party. Lists follow a fixed order (office, state and ballot number) and never rank candidates.'
    },
    correcoes: {
      titulo: 'Corrections channel',
      texto: 'Found an error? Open a public <em>issue</em> on GitHub or use the "Report a problem" button in the app. We fix things transparently.',
      link: 'Open an issue on GitHub'
    }
  },
  breve: {
    titulo: 'Coming soon',
    noscript: 'New SaibaTudo apps will be announced here.'
  },
  rodape: {
    navAria: 'Footer',
    privacidade: 'Privacy (in Portuguese)',
    dados: 'About the data (in Portuguese)',
    github: 'GitHub',
    texto: 'SaibaTudo is independent and non-partisan, with no ties to the TSE, the government or any party. Election data: Tribunal Superior Eleitoral (Brazil’s Superior Electoral Court) — Open Data Portal, CC BY 4.0 license. Chemistry data: PubChem, Wikidata, CODATA/NIST, ChEBI, Wikipedia and Wikibooks. Eleições 2026 and Química code under the MIT license.'
  }
};
