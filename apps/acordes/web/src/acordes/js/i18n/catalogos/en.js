// English catalogue: same keys as pt-BR.js (i18n test). Chord symbols (C, Am7, F#) are not translated.
const plural = (n, one, many) => (n === 1 ? one : many);

export default {
  marca: 'SaibaTudo Chords',
  html: {
    descricao: 'Chord diagrams for any string instrument in any tuning: guitar, ukulele, cavaquinho, mandolin, viola caipira and more. Type the tuning and the chord and see the most comfortable positions. Open tunings with string tension maths. Works offline; nothing leaves your device.',
    ogLocale: 'en_GB',
    pular: 'Skip to content'
  },
  notas: { padrao: 'letras', silabas: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'], escrita: 'internacional' },
  formato: { porcento: '{n}%' },
  app: {
    tituloJanela: '{titulo} | SaibaTudo Chords',
    marcaAria: 'SaibaTudo Chords: home',
    marcaSub: 'Any instrument, any tuning',
    secoes: 'Sections',
    abas: { acordes: 'Chords', afinacoes: 'Tunings', banco: 'My chords', sobre: 'About' },
    idioma: 'Language',
    idiomaTrocado: 'Language changed.',
    configuracoes: 'Settings',
    portal: 'SaibaTudo',
    portalAria: 'SaibaTudo home page',
    temaAria: 'Theme: {tema}. Change theme.',
    temaTitulo: 'Theme: {tema}',
    temaRot: { SISTEMA: 'Auto', CLARO: 'Light', ESCURO: 'Dark' },
    novaVersao: 'The app was updated. Reload the page to use the new version.',
    rodape: { sobre: 'How it works', configuracoes: 'Settings', projeto: 'SaibaTudo Chords: everything is calculated on your device. No ads, no sign-up, no tracking.' },
    naoEncontrada: { titulo: 'Page not found', texto: 'This address does not exist in SaibaTudo Chords.', inicio: 'Go to the start' },
    erro: { titulo: 'Something went wrong', texto: 'This screen could not be shown ({msg}).' }
  },
  prefs: {
    tema: { SISTEMA: 'Follow the device', CLARO: 'Light', ESCURO: 'Dark' },
    fonte: { PEQUENA: 'Small', NORMAL: 'Normal', GRANDE: 'Large', MUITO_GRANDE: 'Very large' },
    notacao: { auto: 'The one for this language ({nome})', letras: 'Letters: C D E F G A B', silabas: 'Syllables: Do Re Mi Fa Sol La Si', alema: 'German: C D E F G A H (B is B flat)' },
    escrita: { auto: 'The one for this language ({nome})', internacional: 'International: Cmaj7, Cm7b5, Cdim, Cadd9', brasileira: 'Brazilian: C7M, Cm7(b5), C°, C(9)' },
    rotulos: { notas: 'Note names', graus: 'Intervals (1, 3, 5, b7)', nada: 'Nothing' }
  },
  caixa: { limpar: 'Clear the field', anterior: 'Previous entry from history', proximo: 'Next entry from history' },
  instrumentos: {
    violao: 'Guitar', violao7: '7-string guitar', violao12: '12-string guitar', baixo: 'Bass', ukulele: 'Ukulele', cavaquinho: 'Cavaquinho',
    bandolim: 'Mandolin', viola: 'Viola caipira', banjo: 'Banjo'
  },
  predefinicoes: {
    violao: 'Guitar: standard tuning', 'violao-meio-tom': 'Guitar: half step down', 'violao-drop-d': 'Guitar: drop D', 'violao-dadgad': 'Guitar: DADGAD',
    'violao-sol-aberto': 'Guitar: open G', 'violao-re-aberto': 'Guitar: open D', 'violao-mi-aberto': 'Guitar: open E (three strings go up)',
    violao7: '7-string guitar: 7th string tuned to C', 'violao7-si': '7-string guitar: 7th string tuned to B', violao12: '12-string guitar', baixo4: '4-string bass', baixo5: '5-string bass',
    ukulele: 'Soprano or concert ukulele', 'ukulele-tenor': 'Tenor ukulele', 'ukulele-sol-grave': 'Tenor ukulele with low G', 'ukulele-baritono': 'Baritone ukulele',
    cavaquinho: 'Cavaquinho: D G B D', 'cavaquinho-dgbe': 'Cavaquinho: D G B E', bandolim: 'Mandolin', 'viola-cebolao-re': 'Viola caipira: cebolão in D',
    'viola-cebolao-mi': 'Viola caipira: cebolão in E', 'viola-rio-abaixo': 'Viola caipira: rio abaixo', banjo5: '5-string banjo: open G', 'banjo-tenor': 'Tenor banjo'
  },
  afinacao: {
    secao: 'Instrument and tuning',
    instrumento: 'Instrument',
    outra: 'Another tuning (type it in the next field)',
    cordas: 'Tuning, from the lowest string to the highest',
    ajuda: 'Write the notes in string order, from the thickest string to the thinnest: E2 A2 D3 G3 B3 E4, or just E A D G B E. The number is the octave (the 440 Hz A is A4). Double strings: write the pair together, as in G3G3 D4D4.',
    resumo: ({ n, notas }) => `${n} ${plural(n, 'string', 'strings')}: ${notas}`,
    resumoOrdens: '{n} courses ({cordas} strings): {notas}',
    presumida: 'You gave no octaves and this is not one of the known tunings: the octaves were assumed in ascending order. Check them above and, if needed, write the numbers.'
  },
  acordes: {
    tituloAba: 'Chords',
    titulo: 'How to play any chord on your instrument',
    sub: 'Pick the instrument or type the tuning, write the chord and see the positions, from the most comfortable to the least.',
    campo: 'Chord (symbol)',
    exemplo: 'E.g. Cm7, F#m7b5, Bbmaj7, D/F#',
    buscar: 'Show the positions',
    exemplos: 'Examples',
    exemploAria: 'Show the positions for {cifra}',
    ajuda: 'Both spellings work: Cmaj7 or C7M, Cm7b5 or Cm7(b5), Cdim or C°. Bass note after the slash: C/E. The ↑ and ↓ keys bring back what you typed before.',
    opcoes: 'Capo, number of frets and scale length',
    capo: 'Capo on fret',
    capoAjuda: '0 = no capo. The chord symbol is the chord that sounds; frets in the diagram are counted from the capo.',
    casas: 'Frets on the neck',
    casasAjuda: 'How far up the neck to search.',
    escala: 'Scale length (mm)',
    escalaAjuda: 'Length of the open string. It sets how far the hand can reach.',
    notasDoAcorde: 'Notes: ',
    baixo: '{nota} in the bass',
    posicaoN: 'Position {n}',
    total: ({ n }) => `${n} ${plural(n, 'position found', 'positions found')}, from the most comfortable to the least.`,
    mostrarMais: 'Show more positions',
    salvar: 'Save',
    semGraus: 'no {graus}',
    semPosicao: 'No position found for this chord in this tuning within the reach of one hand. Try a higher number of frets.',
    avisoCapo: 'Capo on fret {n}: frets in the diagram are counted from it.',
    avisoOmitidos: ({ graus, n }) => `This chord has more notes than the instrument has strings (${n}). Left out: ${graus}.`,
    avisoBaixo: 'There is no position with {baixo} in the bass; the positions below have the chord notes with another bass note.',
    avisoTruncada: 'With this many strings the search was stopped early: the positions below are good, but there may be others.',
    anuncio: ({ nome, n }) => `${nome}: ${n} ${plural(n, 'position', 'positions')}.`
  },
  identificar: {
    titulo: 'What chord is this?',
    ajuda: 'Type the fret of each string, from the lowest to the highest: x32010. Use x for a muted string and 0 for an open string. With two-digit frets, separate them with hyphens: x-10-12-12-11-10.',
    campo: 'Frets',
    exemplo: 'E.g. x32010',
    botao: 'Identify',
    resultado: 'Could be: ',
    incompleto: '(incomplete)',
    invalido: ({ n }) => `Write ${n} ${plural(n, 'fret', 'frets')}, one for each string, using numbers, x or 0.`,
    nada: 'These notes do not form a chord the app knows.',
    anuncio: 'Chord identified: {nome}.'
  },
  diagrama: {
    casaInicial: '{n}fr',
    casasRotulo: 'Frets, from the lowest string to the highest: ',
    ouvir: 'Listen to {nome}',
    baixoEm: '{nota} in the bass ({cifra})',
    alt: {
      titulo: 'Diagram of {nome}. {corpo}.',
      separador: '; ',
      capo: 'capo on fret {n}',
      baixo: 'inversion, with {nota} in the bass',
      pestana: 'barre with finger {dedo} on fret {casa}, from string {de} to string {ate}',
      abafada: 'string {corda} muted',
      solta: 'string {corda} open ({nota})',
      presa: 'string {corda}, fret {casa}, finger {dedo} ({nota})',
      presaSemDedo: 'string {corda}, fret {casa} ({nota})'
    }
  },
  afinacoes: {
    tituloAba: 'Tunings',
    titulo: 'Open tunings without straining the strings',
    sub: 'Enter the chord the open strings should form. The app looks for a note for each string with the least change, never going above the tension of the reference tuning.',
    referencia: 'Reference tuning',
    referenciaAjuda: 'The tuning your string set was made for. Tensions are compared with it.',
    campo: 'Open-string chord',
    exemplo: 'E.g. Cm, D, Gsus4, Em7',
    buscar: 'Find tunings',
    exemploAria: 'Find tunings for {cifra}',
    descer: 'Lower by at most',
    descerOpcao: ({ n, pct }) => `${n} ${plural(n, 'semitone', 'semitones')} (${pct} tension)`,
    descerAjuda: 'A string that is too slack buzzes and will not hold its pitch.',
    subir: 'Raise by at most',
    subirNunca: 'Never raise (recommended)',
    subirOpcao: ({ n, pct }) => `${n} ${plural(n, 'semitone', 'semitones')} (${pct} tension)`,
    subirAjuda: 'Raising puts the string above the tension it was made for.',
    resultado: 'Open strings in {nome}',
    opcaoN: 'Option {n}:',
    igual: 'this is the reference itself',
    mudanca: ({ n }) => `${n} ${plural(n, 'semitone changed', 'semitones changed')} in total`,
    completo: 'all the chord notes',
    faltam: 'no {graus}',
    baixoCerto: 'chord bass on the lowest string',
    baixoOutro: 'another note on the lowest string',
    sobe: 'some string goes up',
    tabelaLegenda: 'Change of each string for {nome}',
    colCorda: 'String',
    colDe: 'From',
    colPara: 'To',
    colSemitons: 'Semitones',
    colTensao: 'Tension',
    media: 'Average of the tension changes: {pct} (an approximation; each string has its own tension).',
    ouvir: 'Listen to the open strings',
    usar: 'Use this tuning',
    semSaida: ({ cordas, descer, subir }) => `Within the limits (down by up to ${descer}, up by up to ${subir}) no chord note is within reach of: string ${cordas}. Raise the lowering limit or pick another chord.`,
    nenhuma: 'No tuning found within the limits.',
    avisoSubir: 'You allowed strings to be raised: up to {pct} tension compared with the reference. That can break a string or strain the instrument.',
    avisoTruncada: 'With this many strings the search was stopped early: there may be other options.',
    avisoSeguranca: 'The percentages compare each string with itself in the reference tuning; they are not a measured tension. Respect the limit given by the makers of your strings and instrument, tune slowly and stop if the string or the instrument shows signs of strain.',
    anuncio: ({ nome, n }) => `${n} ${plural(n, 'tuning', 'tunings')} for ${nome}.`
  },
  banco: {
    tituloAba: 'My chords',
    titulo: 'My chord bank',
    sub: 'The chords you saved, grouped by tuning. They are kept only in this browser.',
    vazio: 'You have not saved any chords yet. Look up a chord and tap Save on the position you prefer.',
    irParaAcordes: 'Look up a chord',
    exportar: 'Export (file)',
    importar: 'Import (file)',
    exportado: 'File created on your device.',
    importado: ({ novos, repetidos, invalidos }) => `Import finished: ${novos} new ${plural(novos, 'chord', 'chords')}, ${repetidos} already there, ${invalidos} ignored.`,
    erroImportar: { json: 'This file is not a SaibaTudo Chords bank.', formato: 'This file is not a SaibaTudo Chords bank.', cheio: 'The bank is full (500 chords). Delete some before importing.' },
    salvo: '{nome} saved to your bank.',
    jaSalvo: 'This position is already in your bank.',
    semEspaco: 'It could not be stored: the browser blocked storage.',
    cheio: 'The bank is full (500 chords).',
    afinacaoPropria: 'Custom tuning',
    quantos: ({ n }) => `${n} ${plural(n, 'chord', 'chords')}`,
    usarAfinacao: 'Use this tuning',
    nomeDe: 'Name of {nome}',
    renomeado: 'Name changed.',
    subir: 'Move {nome} up',
    descer: 'Move {nome} down',
    movido: '{nome} moved.',
    apagar: 'Delete',
    confirmarApagar: 'Really delete?',
    apagado: '{nome} deleted.',
    capo: 'capo on fret {n}',
    aviso: 'The bank is kept only in this browser: clearing the site data or switching devices erases it. Export a file to keep a copy.'
  },
  config: {
    titulo: 'Settings',
    salva: 'Preference saved.',
    idioma: 'Language',
    idiomaAjuda: 'Chord symbols are written the same way in every language; note names change.',
    aparencia: 'Appearance',
    tema: 'Theme',
    tamanhoTexto: 'Text size',
    notas: 'Notes and chord symbols',
    notacao: 'Note names',
    notacaoAjuda: 'Applies to what the app shows and to what you type. In German notation, B is B flat and H is B.',
    escrita: 'Chord symbol spelling',
    escritaAjuda: 'How the app writes the chord name. When typing, both spellings work.',
    diagrama: 'Diagram',
    rotulos: 'Under each string',
    canhoto: 'Left-handed',
    canhotoAjuda: 'Mirrors the diagram: the lowest string is on the right.',
    som: 'Listen button',
    somAjuda: 'Plays the chord notes with a sound synthesised on the device itself.',
    instalar: 'Install the app',
    instalarApp: 'Install the app',
    jaInstalado: 'The app is already installed on this device.',
    privacidade: 'Privacy and data',
    privacidadeTexto: 'SaibaTudo Chords has no sign-up, ads or tracking, and sends nothing to any server: the maths runs on your device. Your preferences, the history of what you typed and your chord bank are kept only in this browser.',
    apagar: 'Erase the data on this device',
    confirmar: 'Erase everything, including my bank?',
    apagados: 'Data erased.'
  },
  install: {
    ios: { titulo: 'On iPhone or iPad:', passos: ['Open this page in Safari.', 'Tap Share.', 'Choose "Add to Home Screen".'] },
    geral: { titulo: 'In your browser:', passos: ['Open the browser menu.', 'Choose "Install app" or "Add to home screen".'] }
  },
  erros: {
    inesperado: 'Something went wrong. Try again.',
    ou: ' or ',
    cifra: {
      vazia: 'Type a chord symbol, such as C, Am7 or F#m7b5.',
      tonica: 'I could not find the root note in "{trecho}". Start with the note: C, D, E, F, G, A or B, with # or b if needed.',
      sufixo: 'I did not understand "{trecho}" in this chord. Examples that work: m, 7, maj7, m7b5, dim, sus4, add9, 6/9, 7(#9).',
      ambigua: 'This chord symbol can be read in two ways. Write {sugestoes}.',
      naoSuportado: 'The app does not know "{trecho}". Write out the alterations, as in 7(b9,#5).',
      baixo: 'I could not find the bass note "{trecho}". A note goes after the slash: C/E, D/F#.'
    },
    afinacao: {
      vazia: 'Type the notes of the strings, from the lowest to the highest.',
      nota: 'I could not read "{trecho}" as a note. Write, for example, E2 A2 D3 G3 B3 E4.',
      oitavas: 'Put the octave number on every note or on none.',
      ordem: 'I did not understand the group "{trecho}". Separate strings with spaces; for double strings, write the pair together (G3G3).',
      limite: 'The app accepts up to 18 strings or courses.',
      faixa: 'The note "{trecho}" is outside the range of a string instrument.'
    }
  },
  sobre: {
    titulo: 'How SaibaTudo Chords works',
    intro: 'Everything the app shows is calculated on the spot, on your device, from the tuning and the chord symbol. There is no library of ready-made diagrams and no artificial intelligence: that is why it works with any number of strings and any tuning.',
    versao: 'Version {build}',
    conforto: {
      titulo: 'What a comfortable position is',
      texto: 'The app tries the fret combinations within the reach of one hand and gives each a cost; the cheapest come first. Reach is measured in millimetres, not frets: frets get narrower away from the nut and on short-scale instruments.',
      itens: [
        ({ dedos }) => `At most ${dedos} fingers; a finger laid flat (a barre) counts as one, but costs more than an ordinary finger.`,
        ({ conforto, abertura }) => `Hand span: up to ${conforto} mm is comfortable, up to ${abertura} mm is the limit. Beyond that the position is not shown.`,
        'Open strings help; a muted string between sounding ones is expensive, and at the edges it costs less.',
        'The lowest note matters: the root in the bass is best, unless the chord symbol asks for another bass (C/E). In re-entrant tunings, like the ukulele, this weighs little.',
        'Near the nut costs less than high up the neck, but the first positions shown cover different regions of the neck.',
        'Every position has only chord notes. In chords of four notes or more the perfect fifth may be missing; when the instrument has fewer strings than the chord has notes, the app says what was left out.'
      ]
    },
    tensao: {
      titulo: 'The tension maths behind tunings',
      texto: 'The tension of a string (T) depends on its mass per metre (μ), its vibrating length (L) and the frequency (f):',
      razao: 'On the same string and the same instrument, μ and L do not change: tension varies with the square of the frequency. Each semitone multiplies the tension by 2^(1/6):',
      tabelaLegenda: 'Tension change per semitone',
      colSemitons: 'Semitones',
      colVariacao: 'Tension',
      itens: [
        ({ descer }) => `By default no string goes above the reference tuning, and none goes down more than ${descer} semitones.`,
        ({ subirTeto, descerTeto }) => `You can allow raising by up to ${subirTeto} semitones and lowering by up to ${descerTeto}; the app never goes past that.`,
        'Options are sorted by the smallest total change, preferring those with every chord note and the chord bass on the lowest string.',
        'The app shows the change relative to the reference, not the tension in kilograms: that would need the mass of each string in your set.'
      ]
    },
    notacao: {
      titulo: 'Notes and chord symbols',
      itens: [
        'Chord symbols are written in letters (C, D, E, F, G, A, B) in every language. Note names follow the language, and you can change them in the settings.',
        'Both the international spelling (Cmaj7, Cm7b5, Cdim) and the Brazilian one (C7M, Cm7(b5), C°) work.',
        'C7+ is not accepted because it has two meanings (major seventh or augmented fifth): write Cmaj7 or C7(#5). The same applies to C2: write Csus2 or Cadd9.',
        'Octaves follow scientific pitch notation: middle C is C4 and the 440 Hz A is A4. The 6th string of the guitar is E2.',
        'In German notation, H is B and B is B flat.'
      ]
    },
    limites: {
      titulo: 'What the app does not do',
      itens: [
        'It does not teach songs and has no lyrics or song chord sheets.',
        'The suggested fingering is one of several possible: hands and instruments vary.',
        'Comfort is a model, not a measurement: it is used to sort the positions, not to say that one is impossible for you.',
        'It does not replace the advice of a luthier or of the maker about the tension your instrument can take.'
      ]
    },
    privacidade: {
      titulo: 'Privacy',
      texto: 'No sign-up, no ads, no tracking and no server: the app sends nothing. Your preferences, history and chord bank are kept only in this browser, and you can erase everything in the settings.'
    },
    licencas: {
      titulo: 'Licences',
      itens: [
        'Chord formulas, tunings and fingerings are musical facts; the diagrams are generated by the app.',
        'Poppins font: SIL Open Font License 1.1.',
        'No third-party library is loaded.'
      ]
    }
  }
};
