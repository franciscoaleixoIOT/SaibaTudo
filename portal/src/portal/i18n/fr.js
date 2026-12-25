// Catalogue français de la page d'accueil. Mêmes clés que pt-BR.js (référence). Vouvoiement. Traduction par agent,
// 12/10/2026 ; relecture par un locuteur natif en attente.
export default {
  idioma: 'fr',
  nomeNativo: 'Français',
  ogLocale: 'fr_FR',
  revisao: 'pendente',
  meta: {
    titulo: 'SaibaTudo — Information vérifiée : Élections 2026 et Chimie',
    descricao: 'SaibaTudo : des applications indépendantes, open source et sans publicité. Élections 2026 (Brésil, en portugais) : candidatures, sondages enregistrés, règles et résultats à partir des données ouvertes du TSE. Chimie : tableau périodique, composés avec structure 2D, calculateurs pas à pas et sécurité chimique à partir de données ouvertes.',
    ogDescricao: 'Applications indépendantes et open source. Élections 2026 du Brésil avec les données ouvertes du TSE ; Chimie avec tableau périodique, composés, calculateurs et sécurité chimique à partir de sources ouvertes.',
    ogImagemAlt: 'Symbole SaibaTudo : loupe avec coche de vérification',
    twitterDescricao: 'Applications indépendantes, open source et sans publicité, fondées sur des données officielles ouvertes : Élections 2026 (Brésil) et Chimie.'
  },
  topo: {
    pular: 'Aller au contenu',
    marcaAria: 'SaibaTudo — page d’accueil',
    navAria: 'Principale',
    apps: 'Apps',
    telegram: 'Telegram',
    instalar: 'Installer',
    projeto: 'Projet public',
    temaAria: 'Thème : suivre le système. Touchez pour alterner entre système, clair et sombre.',
    temaAuto: 'Auto'
  },
  idiomas: { rotulo: 'Langue' },
  hero: {
    logoAlt: 'SaibaTudo — Information civique vérifiée',
    titulo: 'Information civique vérifiée',
    sub: 'Des applications indépendantes, open source et sans publicité, qui rassemblent des données officielles ouvertes — des élections à la chimie — pour que vous puissiez vérifier les faits et décider par vous-même.',
    abrirReforma: 'Ouvrir l’app Réforme fiscale',
    abrirEleicoes: 'Ouvrir l’app Élections 2026',
    abrirQuimica: 'Ouvrir l’app Chimie',
    abrirLLMs: 'Ouvrir l’app LLMs',
    abrirAcordes: 'Ouvrir l’app Accords',
    abrirAchaVagaIA: 'Ouvrir AchaVagaAI',
    abrirSaibaPreco: 'Ouvrir SaibaPreço'
  },
  apps: { titulo: 'Nos applications' },
  reforma: {
    selo: 'Réforme fiscale du Brésil — EC 132, LC 214/2025 et LC 227/2026',
    nome: 'SaibaTudo — Reforma Tributária',
    descricao: 'Simulateur IBS/CBS/IS (2026–2033) et consultation vérifiée des tables officielles de la Receita Federal (cClassTrib, CST, NCM, NBS et Annexes de la LC 214/2025). Posez vos questions en 5 langues : le moteur local répond avec des données officielles signées et cite la loi.',
    vantagens: [
      'Simulateur déterministe IBS, CBS et Impôt Sélectif (2026–2033), avec transition annuelle, Split Payment et Cashback CadÚnico',
      'Tables officielles de la Receita Federal (licence MIT) : 25 CST, 202 cClassTrib, 15 Annexes de la LC 214/2025, 1 135 NCM avantagées et 1 237 codes NBS',
      'Suivi automatique des textes du Sénat fédéral, de la Chambre des députés et du Comité de gestion de l’IBS (CG-IBS)',
      'Fonctionne hors ligne avec un paquet signé numériquement (ECDSA P-256), sans publicité et sans inscription'
    ],
    abrir: 'Ouvrir l’app Réforme fiscale',
    nota: 'À titre informatif uniquement : ne remplace pas un comptable, un avocat fiscaliste ni une consultation officielle de la Receita Federal. Interface en 5 langues.'
  },
  eleicoes: {
    selo: 'Élections générales 2026 du Brésil',
    nome: 'SaibaTudo — Eleições 2026',
    apenasPortugues: 'en portugais uniquement',
    descricao: 'Consultez les candidatures, les sondages enregistrés, les règles et les résultats à partir des données ouvertes du Tribunal supérieur électoral du Brésil (TSE). Posez vos questions en langage naturel : l’assistant local répond uniquement avec des données officielles, cite sa source et ne recommande aucun candidat.',
    vantagens: [
      'Candidatures par fonction et par État, dans un ordre fixe (fonction, État et numéro)',
      'Situation officielle de l’enregistrement — ce n’est pas un certificat de casier vierge (« Ficha Limpa »)',
      'Sondages enregistrés auprès du TSE et simulateur pédagogique de l’urne électronique',
      'Fonctionne hors ligne et se met à jour avec des données vérifiées par signature numérique'
    ],
    abrir: 'Ouvrir l’app Élections 2026',
    telegram: 'Bot Telegram',
    play: 'Télécharger sur Google Play',
    emBreve: 'bientôt',
    playNota: 'La version Android n’est pas encore publiée sur Google Play. En attendant, utilisez l’app web : elle peut être installée et fonctionne hors ligne.'
  },
  quimica: {
    selo: 'Chimie générale — du lycée à l’université',
    nome: 'SaibaTudo — Química',
    descricao: 'Tableau périodique, composés et calculateurs fondés sur des données ouvertes et vérifiées. Posez votre question en français — par exemple « masse molaire de l’eau » ou « pH de HCl 0,01 mol/L » — et la réponse vient des données, avec la source de chaque nombre et le détail pas à pas des calculs.',
    vantagens: [
      'Tableau périodique interactif avec les {num:elementos} éléments et leurs propriétés (masse atomique, électronégativité, rayon, énergie d’ionisation, fusion et ébullition)',
      '{num:compostos} composés avec formule, masse molaire, nom IUPAC et structure dessinée en 2D ; {num:compostosComGhsHarmonizado} avec les dangers officiels de l’étiquette (SGH/GHS)',
      'Calculateurs pas à pas : masse molaire, équilibrage des équations, stœchiométrie, concentration et dilution, pH, gaz parfait et conversion d’unités',
      'Sources ouvertes citées dans chaque réponse : PubChem, Wikidata, CODATA, ChEBI, Wikipédia et Wikilivres',
      'La sécurité d’abord : les demandes dangereuses sont refusées et les risques de chaque substance figurent sur sa fiche'
    ],
    abrir: 'Ouvrir l’app Chimie',
    telegram: 'Bot Telegram',
    nota: 'Fonctionne hors ligne et rien ne quitte votre appareil. La version Android est en préparation ; en attendant, l’app web peut être installée.'
  },
  llms: {
    selo: 'Modèles de langage — du vecteur de mot au transformer',
    nome: 'SaibaTudo — LLMs',
    descricao: 'Comprenez comment fonctionne un modèle de langage dans un graphique 3D interactif : choisissez des mots, l’app projette les vecteurs GloVe sur trois axes, fait de l’arithmétique de vecteurs (king − man + woman ≈ queen) et montre voisins et produit scalaire. Six leçons courtes et un assistant en six langues, chinois compris.',
    vantagens: [
      '100 000 vecteurs de mots GloVe (Stanford, licence PDDL), calculés sur votre appareil et vérifiés par signature numérique',
      'Explorateur 3D : les 3 dimensions de plus grande variance ou l’ACP, analogies, voisins et direction du pluriel',
      'Six leçons originales : tokens, embeddings, attention, couches, softmax et température',
      'IA dans le nuage optionnelle, qui explique seulement, étiquetée avec le nom du modèle et vérifiée : aucun nombre ne vient du modèle'
    ],
    abrir: 'Ouvrir l’app LLMs',
    telegram: 'Bot Telegram',
    nota: 'Fonctionne hors ligne et rien ne quitte votre appareil sans votre geste. Interface en six langues ; les mots sont en anglais (la langue de GloVe), avec des exemples traduits par le glossaire.'
  },
  acordes: {
    selo: 'Musique — accords sur tout instrument à cordes',
    nome: 'SaibaTudo — Acordes',
    descricao: 'Diagrammes d’accords pour tout instrument à cordes, dans n’importe quel accordage : choisissez ou saisissez l’accordage, saisissez l’accord chiffré et voyez les positions, de la plus confortable à la moins confortable. Guitare, ukulélé, mandoline, banjo, cavaquinho, viola caipira et tout ce que vous accordez.',
    vantagens: [
      'N’importe quel nombre de cordes, cordes doubles (chœurs) et accordages rentrants ; les positions sont calculées, pas copiées d’un tableau',
      'Accordages ouverts pour un accord sans forcer les cordes : par défaut, aucune ne monte au-dessus de l’accordage de référence, et l’app montre la variation de tension de chacune',
      'Identifie un accord à partir des cases et garde votre banque d’accords dans le navigateur',
      'Les calculs se font sur votre appareil, sans inscription et sans publicité ; fonctionne hors ligne. L’explication par IA est facultative et n’envoie que l’accordage et les accords'
    ],
    abrir: 'Ouvrir l’app Accords',
    nota: 'Rien ne quitte votre appareil. Interface en cinq langues (portugais, anglais, espagnol, allemand et français) ; les accords s’écrivent en lettres dans toutes.'
  },
  saibapreco: {
    selo: 'Prix — ce que ça coûtait, année par année',
    emTeste: 'en test',
    apenasPortugues: 'en portugais uniquement',
    nome: 'SaibaTudo — SaibaPreço',
    descricao: 'Le prix d’un produit au fil des ans, corrigé de l’inflation et des changements de taille : on voit si le prix a monté ou si l’emballage a rétréci.',
    vantagens: [
      'Historique des carburants depuis 2001, d’après les relevés de l’ANP, le régulateur brésilien',
      'Estime ce que coûtait un produit chaque année d’après l’inflation officielle de sa catégorie, toujours signalé comme estimation',
      'Compare les prix que vous avez notés, même pour des tailles différentes',
      'Sans inscription et sans publicité'
    ],
    abrir: 'Ouvrir SaibaPreço',
    nota: 'Version de test : la liste des produits avec historique est encore courte et va s’allonger.'
  },
  achavagaia: {
    selo: 'Carrière — CV ATS, offres officielles et IA privée',
    nome: 'AchaVagaAI',
    descricao: 'Assistant personnel de carrière : créez ou importez votre CV (.docx, .pdf, LinkedIn .zip ou JSON), lancez le diagnostic ATS local avec une IA spécialisée sans invention, consultez les offres officielles (Adzuna Brésil et canaux directs) et entraînez-vous aux entretiens.',
    vantagens: [
      'Diagnostic ATS local + import hors ligne Word (.docx), PDF et LinkedIn (.zip) avec remplissage automatique',
      'IA spécialisée privée (SaibaTudo AchaVagaAI) ou votre clé BYOK, vérifiée contre les chiffres inventés (pt-BR, en, es)',
      'Flux officiel d’offres (Adzuna Brésil) + liens officiels (LinkedIn, Catho, Indeed, Gupy et autres) avec score local',
      'Bot @AchaVagaAibot avec simulateur d’entretien STAR, garde LGPD et bibliothèque de prompts anonymisés'
    ],
    abrir: 'Ouvrir AchaVagaAI',
    telegram: 'Bot Telegram',
    nota: 'Confidentialité : votre CV reste 100 % sur votre appareil et rien ne sort sans votre geste. Interface et IA en portugais, anglais et espagnol.'
  },
  telegram: {
    titulo: 'Bots et Mini Apps sur Telegram',
    intro: 'Utilisez SaibaTudo directement sur Telegram — par chat ou en ouvrant les applications en Mini App sans rien installer.',
    hubTitulo: '@SaibaTudoNetBot — Portail intelligent',
    hubTexto: 'Un seul point d’entrée : posez une question sur la chimie, les LLMs, les élections ou la recherche d’emploi dans le chat et le bot oriente automatiquement vers la bonne app.',
    hubBotao: 'Ouvrir @SaibaTudoNetBot',
    especialistasTitulo: 'Bots spécialisés par application',
    nota: 'Les mêmes données signées que sur le site ; dans AchaVagaAI, les données personnelles du CV restent 100 % sur votre appareil via la Mini App.'
  },
  confianca: {
    titulo: 'Pourquoi nous faire confiance',
    pilares: [
      { titulo: 'Données officielles et ouvertes', texto: 'Élections : fichiers ouverts du TSE. Chimie : PubChem, Wikidata, CODATA et textes ouverts. Chaque réponse indique sa source ; rien n’est simulé ni inventé.' },
      { titulo: 'Neutre, indépendant et sûr', texto: 'Aucun lien avec le TSE, le gouvernement ou les partis : nous ne recommandons, ne comparons ni ne prédisons aucun candidat. En chimie, les demandes dangereuses sont refusées.' },
      { titulo: 'Ouvert et sans publicité', texto: 'Eleições 2026, Química et LLMs sont en code ouvert sous licence MIT, vérifiable par tous ; AchaVagaAI et SaibaPreço restent privés pour le moment. Sans publicité et sans inscription.' }
    ]
  },
  instalar: {
    titulo: 'Installez-les sur votre appareil',
    intro: 'Les apps Élections 2026 et Chimie sont des PWA : elles fonctionnent dans le navigateur et peuvent être installées comme des applications, y compris pour un usage hors ligne avec les données déjà chargées. Ouvrez l’app et utilisez le bouton <strong>Installer l’app</strong>, ou suivez les étapes pour votre appareil.',
    android: {
      titulo: 'Android',
      passos: [
        'Ouvrez l’app (Élections 2026 ou Chimie) dans Chrome ou Edge.',
        'Touchez <strong>Installer l’app</strong> (ou le menu ⋮ → <em>Installer l’application</em> / <em>Ajouter à l’écran d’accueil</em>).',
        'Google Play : bientôt pour les deux apps.'
      ]
    },
    ios: {
      titulo: 'iPhone et iPad',
      passos: [
        'Ouvrez l’app (Élections 2026 ou Chimie) dans Safari.',
        'Touchez <strong>Partager</strong> (le carré avec une flèche vers le haut).',
        'Choisissez <strong>Sur l’écran d’accueil</strong> et confirmez.'
      ]
    },
    desktop: {
      titulo: 'Windows, Mac et Linux',
      passos: [
        'Ouvrez l’app (Élections 2026 ou Chimie) dans Chrome ou Edge.',
        'Cliquez sur le bouton <strong>Installer l’app</strong> ou sur l’icône d’installation dans la barre d’adresse.',
        'L’app s’ouvre dans sa propre fenêtre, comme n’importe quel programme.'
      ]
    },
    abrirReforma: 'Ouvrir l’app Réforme fiscale',
    abrirEleicoes: 'Ouvrir l’app Élections 2026',
    abrirQuimica: 'Ouvrir l’app Chimie',
    abrirLLMs: 'Ouvrir l’app LLMs',
    abrirAcordes: 'Ouvrir l’app Accords',
    abrirAchavaga: 'Ouvrir AchaVagaAI',
    portal: 'Installer le portail SaibaTudo'
  },
  projeto: {
    titulo: 'Projet public',
    codigo: {
      titulo: 'Code ouvert (MIT)',
      texto: 'Pour Eleições 2026, Química et LLMs, tout le code — site, app web, app Android, pipeline de données et modèle d’IA — est public et vérifiable. Les dépôts d’AchaVagaAI et de SaibaPreço restent privés pour le moment.'
    },
    fontes: {
      titulo: 'Sources officielles',
      reforma: 'Réforme fiscale : législation fédérale brésilienne dans le domaine public (EC 132/2023, LC 214/2025, LC 227/2026), base officielle de la <a href="https://github.com/ReceitaFederal/calculadora-rtc-regime-regular" target="_blank" rel="noopener noreferrer">Receita Federal (MIT)</a> et API du Sénat, de la Chambre et de l’IBGE.',
      eleicoes: 'Élections : <a href="https://dadosabertos.tse.jus.br/" target="_blank" rel="noopener noreferrer">Portail de données ouvertes du TSE</a>, licence CC BY 4.0 ; en cas de divergence, le site officiel du TSE prévaut toujours.',
      quimica: 'Chimie : PubChem (domaine public), Wikidata (CC0), CODATA/NIST, ChEBI (CC BY 4.0), Wikipédia et Wikilivres (CC BY-SA 4.0) ; la page « À propos des données » de l’app indique la version et la licence de chaque source.',
      llms: 'LLMs : vecteurs de mots GloVe 6B (université Stanford, licence PDDL 1.0) ; textes des leçons écrits par le projet, avec des références académiques.',
      acordes: 'Accords : doigtés, intervalles et tension calculés de façon déterministe sur l’appareil ; 25 morceaux du domaine public.',
      achavaga: 'AchaVagaAI : flux officiel d’offres (Adzuna Brésil) et liens directs vers les portails officiels d’emploi, avec analyse locale du CV.',
      saibapreco: 'SaibaPreço : prix des carburants de l’ANP et inflation officielle de l’IBGE (IPCA).',
      link: 'À propos des données : version, sources et limites (en portugais)'
    },
    neutralidade: {
      titulo: 'Neutralité et indépendance',
      texto: 'SaibaTudo est indépendant : aucun lien avec le TSE, le gouvernement ou les partis. Les listes suivent un ordre fixe (fonction, État et numéro) et ne classent jamais les candidats.'
    },
    correcoes: {
      titulo: 'Canal de corrections',
      texto: 'Vous avez trouvé une erreur ? Ouvrez une <em>issue</em> publique sur GitHub ou utilisez le bouton « Signaler un problème » dans l’app. Nous corrigeons en toute transparence.',
      link: 'Ouvrir une issue sur GitHub'
    }
  },
  breve: {
    titulo: 'Bientôt',
    noscript: 'Les nouvelles apps SaibaTudo seront annoncées ici.'
  },
  rodape: {
    navAria: 'Pied de page',
    privacidade: 'Confidentialité (en portugais)',
    dados: 'À propos des données (en portugais)',
    github: 'GitHub',
    texto: 'SaibaTudo est indépendant, non partisan et sans lien avec le TSE, le gouvernement ou les partis. Données électorales : Tribunal Superior Eleitoral (Tribunal supérieur électoral du Brésil) — Portail de données ouvertes, licence CC BY 4.0. Données de chimie : PubChem, Wikidata, CODATA/NIST, ChEBI, Wikipédia et Wikilivres. Code d’Eleições 2026 et de Química sous licence MIT.'
  }
};
