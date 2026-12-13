// Catalogue français : les mêmes clés que pt-BR.js (test i18n). Les symboles d'accords (C, Am7, F#) ne sont pas traduits.
const plural = (n, un, plusieurs) => (n <= 1 ? un : plusieurs);

export default {
  marca: 'SaibaTudo Accords',
  html: {
    descricao: 'Diagrammes d\'accords pour tout instrument à cordes et tout accordage : guitare, ukulélé, cavaquinho, mandoline, viola caipira et d\'autres. Saisissez l\'accordage et l\'accord, et voyez les positions les plus confortables. Accordages ouverts avec le calcul de tension. Fonctionne hors ligne ; rien ne quitte votre appareil.',
    ogLocale: 'fr_FR',
    pular: 'Aller au contenu'
  },
  notas: { padrao: 'silabas', silabas: ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'], escrita: 'internacional' },
  formato: { porcento: '{n} %' },
  app: {
    tituloJanela: '{titulo} | SaibaTudo Accords',
    marcaAria: 'SaibaTudo Accords : accueil',
    marcaSub: 'Tout instrument, tout accordage',
    secoes: 'Sections',
    abas: { acordes: 'Accords', afinacoes: 'Accordages', banco: 'Ma banque', sobre: 'À propos' },
    idioma: 'Langue',
    idiomaTrocado: 'Langue modifiée.',
    configuracoes: 'Réglages',
    portal: 'SaibaTudo',
    portalAria: 'Page d\'accueil de SaibaTudo',
    temaAria: 'Thème : {tema}. Changer de thème.',
    temaTitulo: 'Thème : {tema}',
    temaRot: { SISTEMA: 'Auto', CLARO: 'Clair', ESCURO: 'Sombre' },
    novaVersao: 'L\'application a été mise à jour. Rechargez la page pour utiliser la nouvelle version.',
    rodape: { sobre: 'Comment ça marche', configuracoes: 'Réglages', projeto: 'SaibaTudo Accords : tout est calculé sur votre appareil. Sans publicité, sans inscription, sans pistage.' },
    naoEncontrada: { titulo: 'Page introuvable', texto: 'Cette adresse n\'existe pas dans SaibaTudo Accords.', inicio: 'Aller à l\'accueil' },
    erro: { titulo: 'Un problème est survenu', texto: 'Impossible d\'afficher cet écran ({msg}).' }
  },
  prefs: {
    tema: { SISTEMA: 'Suivre l\'appareil', CLARO: 'Clair', ESCURO: 'Sombre' },
    fonte: { PEQUENA: 'Petit', NORMAL: 'Normal', GRANDE: 'Grand', MUITO_GRANDE: 'Très grand' },
    notacao: { auto: 'Ceux de la langue ({nome})', letras: 'Lettres : C D E F G A B', silabas: 'Syllabes : Do Ré Mi Fa Sol La Si', alema: 'Allemande : C D E F G A H (B est si bémol)' },
    escrita: { auto: 'Celle de la langue ({nome})', internacional: 'Internationale : Cmaj7, Cm7b5, Cdim, Cadd9', brasileira: 'Brésilienne : C7M, Cm7(b5), C°, C(9)' },
    rotulos: { notas: 'Nom des notes', graus: 'Degrés de l\'accord (1, 3, 5, b7)', nada: 'Rien' }
  },
  caixa: { limpar: 'Effacer le champ', anterior: 'Saisie précédente de l\'historique', proximo: 'Saisie suivante de l\'historique' },
  instrumentos: {
    violao: 'Guitare', violao7: 'Guitare à 7 cordes', violao12: 'Guitare à 12 cordes', baixo: 'Basse', ukulele: 'Ukulélé', cavaquinho: 'Cavaquinho',
    bandolim: 'Mandoline', viola: 'Viola caipira', banjo: 'Banjo'
  },
  predefinicoes: {
    violao: 'Guitare : accordage standard', 'violao-meio-tom': 'Guitare : un demi-ton plus bas', 'violao-drop-d': 'Guitare : drop D (6e corde en ré)', 'violao-dadgad': 'Guitare : DADGAD',
    'violao-sol-aberto': 'Guitare : open de sol', 'violao-re-aberto': 'Guitare : open de ré', 'violao-mi-aberto': 'Guitare : open de mi (trois cordes montent)',
    violao7: 'Guitare à 7 cordes : 7e en do', 'violao7-si': 'Guitare à 7 cordes : 7e en si', violao12: 'Guitare à 12 cordes', baixo4: 'Basse à 4 cordes', baixo5: 'Basse à 5 cordes',
    ukulele: 'Ukulélé soprano ou concert', 'ukulele-tenor': 'Ukulélé ténor', 'ukulele-sol-grave': 'Ukulélé ténor avec sol grave', 'ukulele-baritono': 'Ukulélé baryton',
    cavaquinho: 'Cavaquinho : ré sol si ré', 'cavaquinho-dgbe': 'Cavaquinho : ré sol si mi', bandolim: 'Mandoline', 'viola-cebolao-re': 'Viola caipira : cebolão en ré',
    'viola-cebolao-mi': 'Viola caipira : cebolão en mi', 'viola-rio-abaixo': 'Viola caipira : rio abaixo', banjo5: 'Banjo à 5 cordes : open de sol', 'banjo-tenor': 'Banjo ténor'
  },
  afinacao: {
    secao: 'Instrument et accordage',
    instrumento: 'Instrument',
    outra: 'Autre accordage (à saisir à côté)',
    cordas: 'Accordage, de la corde la plus grave à la plus aiguë',
    ajuda: 'Écrivez les notes dans l\'ordre des cordes, de la plus grosse à la plus fine : E2 A2 D3 G3 B3 E4, ou seulement E A D G B E. Le chiffre est l\'octave en notation anglo-saxonne (le la à 440 Hz est A4). Cordes doubles : écrivez la paire ensemble, comme G3G3 D4D4.',
    resumo: ({ n, notas }) => `${n} ${plural(n, 'corde', 'cordes')} : ${notas}`,
    resumoOrdens: '{n} chœurs ({cordas} cordes) : {notas}',
    presumida: 'Vous n\'avez pas indiqué les octaves et cet accordage ne fait pas partie de ceux qui sont connus : les octaves ont été supposées par ordre croissant. Vérifiez-les ci-dessus et, si besoin, écrivez les chiffres.'
  },
  acordes: {
    tituloAba: 'Accords',
    titulo: 'Jouer n\'importe quel accord sur votre instrument',
    sub: 'Choisissez l\'instrument ou saisissez l\'accordage, écrivez l\'accord et voyez les positions, de la plus confortable à la moins confortable.',
    campo: 'Accord (symbole)',
    exemplo: 'Ex. : Cm7, F#m7b5, Bbmaj7, D/F#',
    buscar: 'Afficher les positions',
    exemplos: 'Exemples',
    exemploAria: 'Afficher les positions de {cifra}',
    ajuda: 'Les deux écritures sont acceptées : Cmaj7 ou C7M, Cm7b5 ou Cm7(b5), Cdim ou C°. Basse après la barre oblique : C/E. Les flèches ↑ et ↓ rappellent ce que vous avez déjà saisi.',
    opcoes: 'Capodastre, nombre de cases et diapason',
    capo: 'Capodastre à la case',
    capoAjuda: '0 = sans capodastre. Le symbole est l\'accord qui sonne ; les cases du diagramme se comptent à partir du capodastre.',
    casas: 'Cases du manche',
    casasAjuda: 'Jusqu\'à quelle case chercher.',
    escala: 'Diapason (mm)',
    escalaAjuda: 'Longueur de la corde à vide. Elle détermine l\'écart que la main peut couvrir.',
    notasDoAcorde: 'Notes : ',
    baixo: 'basse en {nota}',
    posicaoN: 'Position {n}',
    total: ({ n }) => `${n} ${plural(n, 'position trouvée', 'positions trouvées')}, de la plus confortable à la moins confortable.`,
    mostrarMais: 'Afficher plus de positions',
    salvar: 'Enregistrer',
    semGraus: 'sans {graus}',
    semPosicao: 'Aucune position que la main puisse atteindre n\'a été trouvée pour cet accord dans cet accordage. Essayez avec plus de cases.',
    avisoCapo: 'Capodastre à la case {n} : les cases du diagramme se comptent à partir du capodastre.',
    avisoOmitidos: ({ graus, n }) => `Cet accord a plus de notes que l'instrument n'a de cordes (${n}). Laissé de côté : ${graus}.`,
    avisoBaixo: 'Il n\'y a pas de position avec {baixo} à la basse ; les positions ci-dessous ont les notes de l\'accord avec une autre basse.',
    avisoTruncada: 'Avec autant de cordes, la recherche a été interrompue avant la fin : les positions ci-dessous sont bonnes, mais il peut y en avoir d\'autres.',
    anuncio: ({ nome, n }) => `${nome} : ${n} ${plural(n, 'position', 'positions')}.`
  },
  identificar: {
    titulo: 'Quel est cet accord ?',
    ajuda: 'Saisissez la case de chaque corde, de la plus grave à la plus aiguë : x32010. Utilisez x pour une corde étouffée et 0 pour une corde à vide. Avec des cases à deux chiffres, séparez-les par des tirets : x-10-12-12-11-10.',
    campo: 'Cases',
    exemplo: 'Ex. : x32010',
    botao: 'Identifier',
    resultado: 'Cela peut être : ',
    incompleto: '(incomplet)',
    invalido: ({ n }) => `Écrivez ${n} ${plural(n, 'case', 'cases')}, une par corde, avec des chiffres, x ou 0.`,
    nada: 'Ces notes ne forment pas un accord que l\'application connaît.',
    anuncio: 'Accord identifié : {nome}.'
  },
  diagrama: {
    casaInicial: 'c. {n}',
    casasRotulo: 'Cases, de la corde la plus grave à la plus aiguë : ',
    ouvir: 'Écouter {nome}',
    baixoEm: 'basse en {nota} ({cifra})',
    alt: {
      titulo: 'Diagramme de {nome}. {corpo}.',
      separador: ' ; ',
      capo: 'capodastre à la case {n}',
      baixo: 'renversement, avec {nota} à la basse',
      pestana: 'barré avec le doigt {dedo} à la case {casa}, de la corde {de} à la corde {ate}',
      abafada: 'corde {corda} étouffée',
      solta: 'corde {corda} à vide ({nota})',
      presa: 'corde {corda}, case {casa}, doigt {dedo} ({nota})',
      presaSemDedo: 'corde {corda}, case {casa} ({nota})'
    }
  },
  afinacoes: {
    tituloAba: 'Accordages',
    titulo: 'Des accordages ouverts sans forcer les cordes',
    sub: 'Indiquez l\'accord que les cordes à vide doivent former. L\'application cherche la note de chaque corde en changeant le moins possible, sans dépasser la tension de l\'accordage de référence.',
    referencia: 'Accordage de référence',
    referenciaAjuda: 'L\'accordage pour lequel votre jeu de cordes a été conçu. Les tensions sont comparées à cet accordage.',
    campo: 'Accord des cordes à vide',
    exemplo: 'Ex. : Cm, D, Gsus4, Em7',
    buscar: 'Chercher des accordages',
    exemploAria: 'Chercher des accordages pour {cifra}',
    descer: 'Baisser au maximum de',
    descerOpcao: ({ n, pct }) => `${n} ${plural(n, 'demi-ton', 'demi-tons')} (${pct} de tension)`,
    descerAjuda: 'Une corde trop détendue frise et ne tient pas l\'accord.',
    subir: 'Monter au maximum de',
    subirNunca: 'Ne jamais monter (recommandé)',
    subirOpcao: ({ n, pct }) => `${n} ${plural(n, 'demi-ton', 'demi-tons')} (${pct} de tension)`,
    subirAjuda: 'Monter une corde la soumet à une tension supérieure à celle prévue.',
    resultado: 'Cordes à vide en {nome}',
    opcaoN: 'Option {n} :',
    igual: 'c\'est la référence elle-même',
    mudanca: ({ n }) => `${n} ${plural(n, 'demi-ton modifié', 'demi-tons modifiés')} au total`,
    completo: 'toutes les notes de l\'accord',
    faltam: 'sans {graus}',
    baixoCerto: 'basse de l\'accord sur la corde la plus grave',
    baixoOutro: 'autre note sur la corde la plus grave',
    sobe: 'une corde monte',
    tabelaLegenda: 'Changement de chaque corde pour {nome}',
    colCorda: 'Corde',
    colDe: 'De',
    colPara: 'Vers',
    colSemitons: 'Demi-tons',
    colTensao: 'Tension',
    media: 'Moyenne des variations de tension : {pct} (approximation ; chaque corde a sa propre tension).',
    ouvir: 'Écouter les cordes à vide',
    usar: 'Utiliser cet accordage',
    semSaida: ({ cordas, descer, subir }) => `Dans les limites (baisser jusqu'à ${descer}, monter jusqu'à ${subir}), aucune note de l\'accord n\'est accessible sur : corde ${cordas}. Augmentez la limite de baisse ou choisissez un autre accord.`,
    nenhuma: 'Aucun accordage trouvé dans les limites.',
    avisoSubir: 'Vous avez permis de monter des cordes : jusqu\'à {pct} de tension par rapport à la référence. Cela peut casser la corde ou forcer l\'instrument.',
    avisoTruncada: 'Avec autant de cordes, la recherche a été interrompue avant la fin : il peut y avoir d\'autres options.',
    avisoSeguranca: 'Les pourcentages comparent chaque corde à elle-même dans l\'accordage de référence ; ce n\'est pas une tension mesurée. Respectez la limite indiquée par le fabricant des cordes et de l\'instrument, accordez lentement et arrêtez si la corde ou l\'instrument montre des signes de fatigue.',
    anuncio: ({ nome, n }) => `${n} ${plural(n, 'accordage', 'accordages')} pour ${nome}.`
  },
  banco: {
    tituloAba: 'Ma banque',
    titulo: 'Ma banque d\'accords',
    sub: 'Les accords que vous avez enregistrés, classés par accordage. Ils sont conservés uniquement dans ce navigateur.',
    vazio: 'Vous n\'avez encore enregistré aucun accord. Cherchez un accord et touchez Enregistrer sur la position que vous préférez.',
    irParaAcordes: 'Chercher un accord',
    exportar: 'Exporter (fichier)',
    importar: 'Importer (fichier)',
    exportado: 'Fichier créé sur votre appareil.',
    importado: ({ novos, repetidos, invalidos }) => `Importation terminée : ${novos} ${plural(novos, 'nouvel accord', 'nouveaux accords')}, ${repetidos} déjà ${plural(repetidos, 'présent', 'présents')}, ${invalidos} ${plural(invalidos, 'ignoré', 'ignorés')}.`,
    erroImportar: { json: 'Ce fichier n\'est pas une banque de SaibaTudo Accords.', formato: 'Ce fichier n\'est pas une banque de SaibaTudo Accords.', cheio: 'La banque est pleine (500 accords). Supprimez-en avant d\'importer.' },
    salvo: '{nome} enregistré dans votre banque.',
    jaSalvo: 'Cette position est déjà dans votre banque.',
    semEspaco: 'Enregistrement impossible : le navigateur a bloqué le stockage.',
    cheio: 'La banque est pleine (500 accords).',
    afinacaoPropria: 'Accordage personnel',
    quantos: ({ n }) => `${n} ${plural(n, 'accord', 'accords')}`,
    usarAfinacao: 'Utiliser cet accordage',
    nomeDe: 'Nom de {nome}',
    renomeado: 'Nom modifié.',
    subir: 'Déplacer {nome} avant',
    descer: 'Déplacer {nome} après',
    movido: '{nome} a été déplacé.',
    apagar: 'Supprimer',
    confirmarApagar: 'Vraiment supprimer ?',
    apagado: '{nome} supprimé.',
    capo: 'capodastre à la case {n}',
    aviso: 'La banque est conservée uniquement dans ce navigateur : effacer les données du site ou changer d\'appareil la supprime. Exportez un fichier pour en garder une copie.'
  },
  config: {
    titulo: 'Réglages',
    salva: 'Préférence enregistrée.',
    idioma: 'Langue',
    idiomaAjuda: 'Les symboles d\'accords s\'écrivent de la même façon dans toutes les langues ; les noms des notes changent.',
    aparencia: 'Apparence',
    tema: 'Thème',
    tamanhoTexto: 'Taille du texte',
    notas: 'Notes et symboles d\'accords',
    notacao: 'Noms des notes',
    notacaoAjuda: 'Vaut pour ce que l\'application affiche et pour ce que vous saisissez. En notation allemande, B est si bémol et H est si.',
    escrita: 'Écriture des symboles d\'accords',
    escritaAjuda: 'Comment l\'application écrit le nom de l\'accord. À la saisie, les deux écritures sont acceptées.',
    diagrama: 'Diagramme',
    rotulos: 'Sous chaque corde',
    canhoto: 'Gaucher',
    canhotoAjuda: 'Inverse le diagramme : la corde la plus grave est à droite.',
    som: 'Bouton d\'écoute',
    somAjuda: 'Joue les notes de l\'accord avec un son synthétisé sur l\'appareil lui-même.',
    instalar: 'Installer l\'application',
    instalarApp: 'Installer l\'application',
    jaInstalado: 'L\'application est déjà installée sur cet appareil.',
    privacidade: 'Confidentialité et données',
    privacidadeTexto: 'SaibaTudo Accords n\'a ni inscription, ni publicité, ni pistage, et n\'envoie rien à aucun serveur : les calculs se font sur votre appareil. Les préférences, l\'historique de vos saisies et votre banque d\'accords sont conservés uniquement dans ce navigateur.',
    apagar: 'Effacer les données de cet appareil',
    confirmar: 'Tout effacer, y compris ma banque ?',
    apagados: 'Données effacées.'
  },
  install: {
    ios: { titulo: 'Sur iPhone ou iPad :', passos: ['Ouvrez cette page dans Safari.', 'Touchez Partager.', 'Choisissez « Sur l\'écran d\'accueil ».'] },
    geral: { titulo: 'Dans votre navigateur :', passos: ['Ouvrez le menu du navigateur.', 'Choisissez « Installer l\'application » ou « Ajouter à l\'écran d\'accueil ».'] }
  },
  erros: {
    inesperado: 'Un problème est survenu. Réessayez.',
    ou: ' ou ',
    cifra: {
      vazia: 'Saisissez le symbole d\'un accord, comme C, Am7 ou F#m7b5.',
      tonica: 'Je n\'ai pas reconnu la note de l\'accord dans « {trecho} ». Commencez par la note : C, D, E, F, G, A ou B (ou Do, Ré, Mi…), avec # ou b si besoin.',
      sufixo: 'Je n\'ai pas compris « {trecho} » dans ce symbole. Exemples acceptés : m, 7, maj7, m7b5, dim, sus4, add9, 6/9, 7(#9).',
      ambigua: 'Ce symbole peut se lire de deux façons. Écrivez {sugestoes}.',
      naoSuportado: 'L\'application ne connaît pas « {trecho} ». Écrivez les altérations, comme 7(b9,#5).',
      baixo: 'Je n\'ai pas reconnu la note de basse « {trecho} ». Après la barre oblique vient une note : C/E, D/F#.'
    },
    afinacao: {
      vazia: 'Saisissez les notes des cordes, de la plus grave à la plus aiguë.',
      nota: 'Je n\'ai pas reconnu « {trecho} » comme une note. Écrivez, par exemple, E2 A2 D3 G3 B3 E4.',
      oitavas: 'Mettez le chiffre de l\'octave sur toutes les notes ou sur aucune.',
      ordem: 'Je n\'ai pas compris le groupe « {trecho} ». Séparez les cordes par des espaces ; pour les cordes doubles, écrivez la paire ensemble (G3G3).',
      limite: 'L\'application accepte jusqu\'à 18 cordes ou chœurs.',
      faixa: 'La note « {trecho} » est hors de l\'étendue d\'un instrument à cordes.'
    }
  },
  sobre: {
    titulo: 'Comment fonctionne SaibaTudo Accords',
    intro: 'Tout ce que l\'application affiche est calculé sur le moment, sur votre appareil, à partir de l\'accordage et du symbole d\'accord. Il n\'y a ni banque de diagrammes tout faits ni intelligence artificielle : c\'est pourquoi cela fonctionne avec n\'importe quel nombre de cordes et n\'importe quel accordage.',
    versao: 'Version {build}',
    conforto: {
      titulo: 'Ce qu\'est une position confortable',
      texto: 'L\'application essaie les combinaisons de cases que la main peut atteindre et donne un coût à chacune ; les moins coûteuses apparaissent en premier. La portée se mesure en millimètres, pas en cases : les cases se resserrent loin du sillet et sur les instruments à diapason court.',
      itens: [
        ({ dedos }) => `Au maximum ${dedos} doigts ; un doigt couché (barré) compte pour un, mais coûte plus qu'un doigt ordinaire.`,
        ({ conforto, abertura }) => `Écart de la main : jusqu'à ${conforto} mm c'est confortable, jusqu'à ${abertura} mm c'est la limite. Au-delà, la position n'apparaît pas.`,
        'Les cordes à vide aident ; une corde étouffée entre les autres coûte cher, et sur les bords elle coûte moins.',
        'La note la plus grave compte : la fondamentale à la basse est le mieux, sauf si le symbole demande une autre basse (C/E). Dans les accordages rentrants, comme celui du ukulélé, cela compte peu.',
        'Jouer près du sillet coûte moins que haut sur le manche, mais les premières positions affichées couvrent des zones différentes du manche.',
        'Chaque position ne contient que des notes de l\'accord. Dans les accords de quatre notes ou plus, la quinte juste peut manquer ; quand l\'instrument a moins de cordes que l\'accord n\'a de notes, l\'application indique ce qui a été laissé de côté.'
      ]
    },
    tensao: {
      titulo: 'Le calcul de tension des accordages',
      texto: 'La tension d\'une corde (T) dépend de sa masse par mètre (μ), de sa longueur vibrante (L) et de la fréquence (f) :',
      razao: 'Sur la même corde et le même instrument, μ et L ne changent pas : la tension varie avec le carré de la fréquence. Chaque demi-ton multiplie la tension par 2^(1/6) :',
      tabelaLegenda: 'Variation de tension par demi-ton',
      colSemitons: 'Demi-tons',
      colVariacao: 'Tension',
      itens: [
        ({ descer }) => `Par défaut, aucune corde ne monte au-dessus de l'accordage de référence, et aucune ne descend de plus de ${descer} demi-tons.`,
        ({ subirTeto, descerTeto }) => `Vous pouvez permettre de monter jusqu\'à ${subirTeto} demi-tons et de descendre jusqu\'à ${descerTeto} ; l'application ne va jamais au-delà.`,
        'Les options sont classées par le plus petit changement total, en préférant celles qui ont toutes les notes de l\'accord et la basse de l\'accord sur la corde la plus grave.',
        'L\'application affiche la variation par rapport à la référence, pas la tension en kilos : il faudrait pour cela la masse de chaque corde de votre jeu.'
      ]
    },
    notacao: {
      titulo: 'Notes et symboles d\'accords',
      itens: [
        'Les symboles d\'accords s\'écrivent en lettres (C, D, E, F, G, A, B) dans toutes les langues. Les noms des notes suivent la langue, et vous pouvez les changer dans les réglages.',
        'L\'écriture internationale (Cmaj7, Cm7b5, Cdim) et la brésilienne (C7M, Cm7(b5), C°) sont acceptées.',
        'C7+ est refusé parce qu\'il a deux sens (septième majeure ou quinte augmentée) : écrivez Cmaj7 ou C7(#5). C2 aussi : écrivez Csus2 ou Cadd9.',
        'Les octaves suivent la notation scientifique anglo-saxonne : le do central est C4 et le la à 440 Hz est A4 (do3 et la3 dans l\'usage français). La 6e corde de la guitare est E2.',
        'En notation allemande, H est si et B est si bémol.'
      ]
    },
    limites: {
      titulo: 'Ce que l\'application ne fait pas',
      itens: [
        'Elle n\'enseigne pas de chansons et ne contient ni paroles ni grilles de chansons.',
        'Le doigté proposé est un doigté parmi d\'autres : les mains et les instruments varient.',
        'Le confort est un modèle, pas une mesure : il sert à classer les positions, pas à dire qu\'une position vous est impossible.',
        'Elle ne remplace pas l\'avis d\'un luthier ou du fabricant sur la tension que votre instrument supporte.'
      ]
    },
    privacidade: {
      titulo: 'Confidentialité',
      texto: 'Sans inscription, sans publicité, sans pistage et sans serveur : l\'application n\'envoie rien. Les préférences, l\'historique et votre banque d\'accords sont conservés uniquement dans ce navigateur, et vous pouvez tout effacer dans les réglages.'
    },
    licencas: {
      titulo: 'Licences',
      itens: [
        'Les formules d\'accords, les accordages et les doigtés sont des faits musicaux ; les diagrammes sont générés par l\'application.',
        'Police Poppins : SIL Open Font License 1.1.',
        'Aucune bibliothèque tierce n\'est chargée.'
      ]
    }
  }
};
