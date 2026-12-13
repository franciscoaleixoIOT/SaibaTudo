// Deutscher Katalog: dieselben Schlüssel wie pt-BR.js (i18n-Test). Akkordsymbole werden nicht übersetzt; in der deutschen Schreibweise
// heißt die Note über A „H“ und „B“ ist das erniedrigte H.
const plural = (n, eins, viele) => (n === 1 ? eins : viele);

export default {
  marca: 'SaibaTudo Akkorde',
  html: {
    descricao: 'Akkorddiagramme für jedes Saiteninstrument in jeder Stimmung: Gitarre, Ukulele, Cavaquinho, Mandoline, Viola caipira und mehr. Stimmung und Akkord eingeben und die bequemsten Griffe sehen. Offene Stimmungen mit Berechnung der Saitenspannung. Funktioniert offline; nichts verlässt dein Gerät.',
    ogLocale: 'de_DE',
    pular: 'Zum Inhalt springen'
  },
  notas: { padrao: 'alema', silabas: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'], escrita: 'internacional' },
  formato: { porcento: '{n} %' },
  app: {
    tituloJanela: '{titulo} | SaibaTudo Akkorde',
    marcaAria: 'SaibaTudo Akkorde: Start',
    marcaSub: 'Jedes Instrument, jede Stimmung',
    secoes: 'Bereiche',
    abas: { acordes: 'Akkorde', afinacoes: 'Stimmungen', banco: 'Meine Akkorde', sobre: 'Über' },
    idioma: 'Sprache',
    idiomaTrocado: 'Sprache geändert.',
    configuracoes: 'Einstellungen',
    portal: 'SaibaTudo',
    portalAria: 'Startseite von SaibaTudo',
    temaAria: 'Design: {tema}. Design wechseln.',
    temaTitulo: 'Design: {tema}',
    temaRot: { SISTEMA: 'Auto', CLARO: 'Hell', ESCURO: 'Dunkel' },
    novaVersao: 'Die App wurde aktualisiert. Lade die Seite neu, um die neue Version zu nutzen.',
    rodape: { sobre: 'So funktioniert es', configuracoes: 'Einstellungen', projeto: 'SaibaTudo Akkorde: Alles wird auf deinem Gerät berechnet. Keine Werbung, keine Anmeldung, kein Tracking.' },
    naoEncontrada: { titulo: 'Seite nicht gefunden', texto: 'Diese Adresse gibt es in SaibaTudo Akkorde nicht.', inicio: 'Zum Start' },
    erro: { titulo: 'Etwas ist schiefgegangen', texto: 'Diese Ansicht konnte nicht angezeigt werden ({msg}).' }
  },
  prefs: {
    tema: { SISTEMA: 'Wie das Gerät', CLARO: 'Hell', ESCURO: 'Dunkel' },
    fonte: { PEQUENA: 'Klein', NORMAL: 'Normal', GRANDE: 'Groß', MUITO_GRANDE: 'Sehr groß' },
    notacao: { auto: 'Wie die Sprache ({nome})', letras: 'Englisch: C D E F G A B', silabas: 'Silben: Do Re Mi Fa Sol La Si', alema: 'Deutsch: C D E F G A H (B ist das erniedrigte H)' },
    escrita: { auto: 'Wie die Sprache ({nome})', internacional: 'International: Cmaj7, Cm7b5, Cdim, Cadd9', brasileira: 'Brasilianisch: C7M, Cm7(b5), C°, C(9)' },
    rotulos: { notas: 'Notennamen', graus: 'Akkordstufen (1, 3, 5, b7)', nada: 'Nichts' }
  },
  caixa: { limpar: 'Feld leeren', anterior: 'Vorherige Eingabe aus dem Verlauf', proximo: 'Nächste Eingabe aus dem Verlauf' },
  instrumentos: {
    violao: 'Gitarre', violao7: '7-saitige Gitarre', violao12: '12-saitige Gitarre', baixo: 'Bass', ukulele: 'Ukulele', cavaquinho: 'Cavaquinho',
    bandolim: 'Mandoline', viola: 'Viola caipira', banjo: 'Banjo'
  },
  predefinicoes: {
    violao: 'Gitarre: Standardstimmung', 'violao-meio-tom': 'Gitarre: einen Halbton tiefer', 'violao-drop-d': 'Gitarre: Drop D', 'violao-dadgad': 'Gitarre: DADGAD',
    'violao-sol-aberto': 'Gitarre: Open G', 'violao-re-aberto': 'Gitarre: Open D', 'violao-mi-aberto': 'Gitarre: Open E (drei Saiten höher)',
    violao7: '7-saitige Gitarre: 7. Saite auf C', 'violao7-si': '7-saitige Gitarre: 7. Saite auf H', violao12: '12-saitige Gitarre', baixo4: '4-saitiger Bass', baixo5: '5-saitiger Bass',
    ukulele: 'Sopran- oder Konzertukulele', 'ukulele-tenor': 'Tenorukulele', 'ukulele-sol-grave': 'Tenorukulele mit tiefem G', 'ukulele-baritono': 'Baritonukulele',
    cavaquinho: 'Cavaquinho: D G H D', 'cavaquinho-dgbe': 'Cavaquinho: D G H E', bandolim: 'Mandoline', 'viola-cebolao-re': 'Viola caipira: Cebolão in D',
    'viola-cebolao-mi': 'Viola caipira: Cebolão in E', 'viola-rio-abaixo': 'Viola caipira: Rio abaixo', banjo5: '5-saitiges Banjo: Open G', 'banjo-tenor': 'Tenorbanjo'
  },
  afinacao: {
    secao: 'Instrument und Stimmung',
    instrumento: 'Instrument',
    outra: 'Andere Stimmung (im Feld daneben eingeben)',
    cordas: 'Stimmung, von der tiefsten zur höchsten Saite',
    ajuda: 'Schreibe die Töne in der Reihenfolge der Saiten, von der dicksten zur dünnsten: E2 A2 D3 G3 H3 E4 oder nur E A D G H E. Die Zahl ist die Oktave (das A mit 440 Hz ist A4). Doppelsaiten: das Paar zusammenschreiben, zum Beispiel G3G3 D4D4.',
    resumo: ({ n, notas }) => `${n} ${plural(n, 'Saite', 'Saiten')}: ${notas}`,
    resumoOrdens: '{n} Chöre ({cordas} Saiten): {notas}',
    presumida: 'Du hast keine Oktaven angegeben und diese Stimmung ist keine der bekannten: Die Oktaven wurden aufsteigend angenommen. Prüfe sie oben und schreibe bei Bedarf die Zahlen dazu.'
  },
  acordes: {
    tituloAba: 'Akkorde',
    titulo: 'Jeden Akkord auf deinem Instrument greifen',
    sub: 'Wähle das Instrument oder gib die Stimmung ein, schreibe das Akkordsymbol und sieh dir die Griffe an, vom bequemsten zum unbequemsten.',
    campo: 'Akkord (Symbol)',
    exemplo: 'z. B. Cm7, F#m7b5, Bmaj7, D/F#',
    buscar: 'Griffe anzeigen',
    exemplos: 'Beispiele',
    exemploAria: 'Griffe für {cifra} anzeigen',
    ajuda: 'Beide Schreibweisen gelten: Cmaj7 oder C7M, Cm7b5 oder Cm7(b5), Cdim oder C°. Basston nach dem Schrägstrich: C/E. Mit ↑ und ↓ holst du frühere Eingaben zurück.',
    opcoes: 'Kapodaster, Anzahl der Bünde und Mensur',
    capo: 'Kapodaster (Bund)',
    capoAjuda: '0 = ohne Kapodaster. Das Symbol ist der klingende Akkord; die Bünde im Diagramm zählen ab dem Kapodaster.',
    casas: 'Bünde am Hals',
    casasAjuda: 'Bis zu welchem Bund gesucht wird.',
    escala: 'Mensur (mm)',
    escalaAjuda: 'Länge der leeren Saite. Sie bestimmt, wie weit die Hand greifen kann.',
    notasDoAcorde: 'Töne: ',
    baixo: '{nota} im Bass',
    posicaoN: 'Griff {n}',
    total: ({ n }) => `${n} ${plural(n, 'Griff gefunden', 'Griffe gefunden')}, vom bequemsten zum unbequemsten.`,
    mostrarMais: 'Mehr Griffe anzeigen',
    salvar: 'Speichern',
    semGraus: 'ohne {graus}',
    semPosicao: 'Für diesen Akkord wurde in dieser Stimmung kein Griff in Reichweite einer Hand gefunden. Versuche es mit mehr Bünden.',
    avisoCapo: 'Kapodaster im {n}. Bund: Die Bünde im Diagramm zählen ab dort.',
    avisoOmitidos: ({ graus, n }) => `Dieser Akkord hat mehr Töne, als das Instrument Saiten hat (${n}). Weggelassen: ${graus}.`,
    avisoBaixo: 'Es gibt keinen Griff mit {baixo} im Bass; die Griffe unten enthalten die Akkordtöne mit einem anderen Basston.',
    avisoTruncada: 'Bei so vielen Saiten wurde die Suche vorzeitig beendet: Die Griffe unten sind gut, es kann aber weitere geben.',
    anuncio: ({ nome, n }) => `${nome}: ${n} ${plural(n, 'Griff', 'Griffe')}.`
  },
  identificar: {
    titulo: 'Welcher Akkord ist das?',
    ajuda: 'Gib den Bund jeder Saite ein, von der tiefsten zur höchsten: x32010. x steht für eine abgedämpfte, 0 für eine leere Saite. Zweistellige Bünde mit Bindestrichen trennen: x-10-12-12-11-10.',
    campo: 'Bünde',
    exemplo: 'z. B. x32010',
    botao: 'Bestimmen',
    resultado: 'Möglich: ',
    incompleto: '(unvollständig)',
    invalido: ({ n }) => `Schreibe ${n} ${plural(n, 'Bund', 'Bünde')}, einen pro Saite, mit Zahlen, x oder 0.`,
    nada: 'Diese Töne ergeben keinen Akkord, den die App kennt.',
    anuncio: 'Akkord bestimmt: {nome}.'
  },
  diagrama: {
    casaInicial: '{n}.',
    casasRotulo: 'Bünde, von der tiefsten zur höchsten Saite: ',
    ouvir: '{nome} anhören',
    baixoEm: '{nota} im Bass ({cifra})',
    alt: {
      titulo: 'Diagramm von {nome}. {corpo}.',
      separador: '; ',
      capo: 'Kapodaster im {n}. Bund',
      baixo: 'Umkehrung mit {nota} im Bass',
      pestana: 'Barré mit Finger {dedo} im {casa}. Bund, von Saite {de} bis Saite {ate}',
      abafada: 'Saite {corda} abgedämpft',
      solta: 'Saite {corda} leer ({nota})',
      presa: 'Saite {corda}, Bund {casa}, Finger {dedo} ({nota})',
      presaSemDedo: 'Saite {corda}, Bund {casa} ({nota})'
    }
  },
  afinacoes: {
    tituloAba: 'Stimmungen',
    titulo: 'Offene Stimmungen, ohne die Saiten zu überlasten',
    sub: 'Gib an, welchen Akkord die leeren Saiten ergeben sollen. Die App sucht für jede Saite einen Ton mit möglichst wenig Änderung und geht nie über die Spannung der Referenzstimmung hinaus.',
    referencia: 'Referenzstimmung',
    referenciaAjuda: 'Die Stimmung, für die dein Saitensatz gemacht ist. Die Spannungen werden mit ihr verglichen.',
    campo: 'Akkord der leeren Saiten',
    exemplo: 'z. B. Cm, D, Gsus4, Em7',
    buscar: 'Stimmungen suchen',
    exemploAria: 'Stimmungen für {cifra} suchen',
    descer: 'Höchstens tiefer stimmen um',
    descerOpcao: ({ n, pct }) => `${n} ${plural(n, 'Halbton', 'Halbtöne')} (${pct} Spannung)`,
    descerAjuda: 'Eine zu schlaffe Saite schnarrt und hält die Stimmung nicht.',
    subir: 'Höchstens höher stimmen um',
    subirNunca: 'Nie höher stimmen (empfohlen)',
    subirOpcao: ({ n, pct }) => `${n} ${plural(n, 'Halbton', 'Halbtöne')} (${pct} Spannung)`,
    subirAjuda: 'Höher stimmen bringt die Saite über die Spannung, für die sie gemacht ist.',
    resultado: 'Leere Saiten in {nome}',
    opcaoN: 'Möglichkeit {n}:',
    igual: 'das ist die Referenz selbst',
    mudanca: ({ n }) => `insgesamt ${n} ${plural(n, 'Halbton geändert', 'Halbtöne geändert')}`,
    completo: 'alle Akkordtöne',
    faltam: 'ohne {graus}',
    baixoCerto: 'Basston des Akkords auf der tiefsten Saite',
    baixoOutro: 'anderer Ton auf der tiefsten Saite',
    sobe: 'eine Saite wird höher gestimmt',
    tabelaLegenda: 'Änderung jeder Saite für {nome}',
    colCorda: 'Saite',
    colDe: 'Von',
    colPara: 'Nach',
    colSemitons: 'Halbtöne',
    colTensao: 'Spannung',
    media: 'Durchschnittliche Spannungsänderung: {pct} (Näherung; jede Saite hat ihre eigene Spannung).',
    ouvir: 'Leere Saiten anhören',
    usar: 'Diese Stimmung verwenden',
    semSaida: ({ cordas, descer, subir }) => `Innerhalb der Grenzen (bis zu ${descer} tiefer, bis zu ${subir} höher) erreicht diese Saite keinen Akkordton: Saite ${cordas}. Erhöhe die Grenze nach unten oder wähle einen anderen Akkord.`,
    nenhuma: 'Keine Stimmung innerhalb der Grenzen gefunden.',
    avisoSubir: 'Du hast das Höherstimmen erlaubt: bis zu {pct} Spannung gegenüber der Referenz. Dabei kann eine Saite reißen oder das Instrument Schaden nehmen.',
    avisoTruncada: 'Bei so vielen Saiten wurde die Suche vorzeitig beendet: Es kann weitere Möglichkeiten geben.',
    avisoSeguranca: 'Die Prozentwerte vergleichen jede Saite mit sich selbst in der Referenzstimmung; sie sind keine gemessene Spannung. Halte dich an die Grenzen der Hersteller von Saiten und Instrument, stimme langsam und höre auf, wenn Saite oder Instrument Anzeichen von Überlastung zeigen.',
    anuncio: ({ nome, n }) => `${n} ${plural(n, 'Stimmung', 'Stimmungen')} für ${nome}.`
  },
  banco: {
    tituloAba: 'Meine Akkorde',
    titulo: 'Meine Akkordsammlung',
    sub: 'Deine gespeicherten Akkorde, nach Stimmung geordnet. Sie liegen nur in diesem Browser.',
    vazio: 'Du hast noch keinen Akkord gespeichert. Suche einen Akkord und tippe beim gewünschten Griff auf Speichern.',
    irParaAcordes: 'Einen Akkord suchen',
    exportar: 'Exportieren (Datei)',
    importar: 'Importieren (Datei)',
    exportado: 'Datei auf deinem Gerät erstellt.',
    importado: ({ novos, repetidos, invalidos }) => `Import abgeschlossen: ${novos} ${plural(novos, 'neuer Akkord', 'neue Akkorde')}, ${repetidos} schon vorhanden, ${invalidos} übersprungen.`,
    erroImportar: { json: 'Diese Datei ist keine Sammlung von SaibaTudo Akkorde.', formato: 'Diese Datei ist keine Sammlung von SaibaTudo Akkorde.', cheio: 'Die Sammlung ist voll (500 Akkorde). Lösche einige vor dem Import.' },
    salvo: '{nome} in deiner Sammlung gespeichert.',
    jaSalvo: 'Dieser Griff ist schon in deiner Sammlung.',
    semEspaco: 'Speichern nicht möglich: Der Browser hat den Speicher blockiert.',
    cheio: 'Die Sammlung ist voll (500 Akkorde).',
    afinacaoPropria: 'Eigene Stimmung',
    quantos: ({ n }) => `${n} ${plural(n, 'Akkord', 'Akkorde')}`,
    usarAfinacao: 'Diese Stimmung verwenden',
    nomeDe: 'Name von {nome}',
    renomeado: 'Name geändert.',
    subir: '{nome} nach vorn verschieben',
    descer: '{nome} nach hinten verschieben',
    movido: '{nome} wurde verschoben.',
    apagar: 'Löschen',
    confirmarApagar: 'Wirklich löschen?',
    apagado: '{nome} gelöscht.',
    capo: 'Kapodaster im {n}. Bund',
    aviso: 'Die Sammlung liegt nur in diesem Browser: Wer die Websitedaten löscht oder das Gerät wechselt, verliert sie. Exportiere eine Datei als Kopie.'
  },
  config: {
    titulo: 'Einstellungen',
    salva: 'Einstellung gespeichert.',
    idioma: 'Sprache',
    idiomaAjuda: 'Akkordsymbole werden in jeder Sprache gleich geschrieben; die Notennamen ändern sich.',
    aparencia: 'Darstellung',
    tema: 'Design',
    tamanhoTexto: 'Textgröße',
    notas: 'Noten und Akkordsymbole',
    notacao: 'Notennamen',
    notacaoAjuda: 'Gilt für das, was die App anzeigt, und für das, was du eingibst. In der deutschen Schreibweise ist B das erniedrigte H.',
    escrita: 'Schreibweise der Akkordsymbole',
    escritaAjuda: 'Wie die App den Akkordnamen schreibt. Bei der Eingabe gelten beide Schreibweisen.',
    diagrama: 'Diagramm',
    rotulos: 'Unter jeder Saite',
    canhoto: 'Linkshänder',
    canhotoAjuda: 'Spiegelt das Diagramm: Die tiefste Saite steht rechts.',
    som: 'Anhören-Schaltfläche',
    somAjuda: 'Spielt die Akkordtöne mit einem Klang, der auf dem Gerät selbst erzeugt wird.',
    instalar: 'App installieren',
    instalarApp: 'App installieren',
    jaInstalado: 'Die App ist auf diesem Gerät bereits installiert.',
    privacidade: 'Datenschutz und Daten',
    privacidadeTexto: 'SaibaTudo Akkorde hat keine Anmeldung, keine Werbung und kein Tracking und sendet nichts an einen Server: Gerechnet wird auf deinem Gerät. Einstellungen, der Verlauf deiner Eingaben und deine Akkordsammlung liegen nur in diesem Browser.',
    apagar: 'Daten auf diesem Gerät löschen',
    confirmar: 'Alles löschen, auch meine Sammlung?',
    apagados: 'Daten gelöscht.'
  },
  install: {
    ios: { titulo: 'Auf iPhone oder iPad:', passos: ['Öffne diese Seite in Safari.', 'Tippe auf Teilen.', 'Wähle „Zum Home-Bildschirm“.'] },
    geral: { titulo: 'In deinem Browser:', passos: ['Öffne das Browsermenü.', 'Wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.'] }
  },
  erros: {
    inesperado: 'Etwas ist schiefgegangen. Versuche es noch einmal.',
    ou: ' oder ',
    cifra: {
      vazia: 'Gib ein Akkordsymbol ein, zum Beispiel C, Am7 oder F#m7b5.',
      tonica: 'Ich konnte den Grundton in „{trecho}“ nicht erkennen. Beginne mit dem Ton: C, D, E, F, G, A, H oder B, bei Bedarf mit # oder b.',
      sufixo: 'Ich habe „{trecho}“ in diesem Symbol nicht verstanden. Beispiele, die gelten: m, 7, maj7, m7b5, dim, sus4, add9, 6/9, 7(#9).',
      ambigua: 'Dieses Symbol kann auf zwei Arten gelesen werden. Schreibe {sugestoes}.',
      naoSuportado: 'Die App kennt „{trecho}“ nicht. Schreibe die Alterationen aus, zum Beispiel 7(b9,#5).',
      baixo: 'Ich konnte den Basston „{trecho}“ nicht erkennen. Nach dem Schrägstrich steht ein Ton: C/E, D/F#.'
    },
    afinacao: {
      vazia: 'Gib die Töne der Saiten ein, von der tiefsten zur höchsten.',
      nota: 'Ich konnte „{trecho}“ nicht als Ton lesen. Schreibe zum Beispiel E2 A2 D3 G3 H3 E4.',
      oitavas: 'Schreibe die Oktavzahl zu allen Tönen oder zu keinem.',
      ordem: 'Ich habe die Gruppe „{trecho}“ nicht verstanden. Trenne die Saiten mit Leerzeichen; bei Doppelsaiten das Paar zusammenschreiben (G3G3).',
      limite: 'Die App nimmt bis zu 18 Saiten oder Chöre an.',
      faixa: 'Der Ton „{trecho}“ liegt außerhalb des Umfangs eines Saiteninstruments.'
    }
  },
  sobre: {
    titulo: 'So funktioniert SaibaTudo Akkorde',
    intro: 'Alles, was die App zeigt, wird direkt auf deinem Gerät aus Stimmung und Akkordsymbol berechnet. Es gibt keine Sammlung fertiger Diagramme und keine künstliche Intelligenz: Deshalb funktioniert es mit jeder Saitenzahl und jeder Stimmung.',
    versao: 'Version {build}',
    conforto: {
      titulo: 'Was ein bequemer Griff ist',
      texto: 'Die App probiert die Bundkombinationen in Reichweite einer Hand und weist jeder einen Aufwand zu; die mit dem geringsten Aufwand stehen vorn. Die Reichweite wird in Millimetern gemessen, nicht in Bünden: Die Bünde werden weiter weg vom Sattel und bei kurzer Mensur schmaler.',
      itens: [
        ({ dedos }) => `Höchstens ${dedos} Finger; ein quer gelegter Finger (Barré) zählt als einer, kostet aber mehr als ein gewöhnlicher Finger.`,
        ({ conforto, abertura }) => `Spanne der Hand: bis ${conforto} mm ist bequem, bis ${abertura} mm ist die Grenze. Darüber wird der Griff nicht angezeigt.`,
        'Leere Saiten helfen; eine abgedämpfte Saite zwischen klingenden erhöht den Aufwand stark, am Rand fällt sie weniger ins Gewicht.',
        'Der tiefste Ton zählt: Der Grundton im Bass ist am besten, außer das Symbol verlangt einen anderen Basston (C/E). Bei reentranten Stimmungen wie der Ukulele zählt das wenig.',
        'Nahe am Sattel kostet weniger als weit oben am Hals, aber die ersten angezeigten Griffe decken verschiedene Lagen ab.',
        'Jeder Griff enthält nur Akkordtöne. Bei Akkorden mit vier oder mehr Tönen darf die reine Quinte fehlen; hat das Instrument weniger Saiten als der Akkord Töne, sagt die App, was weggelassen wurde.'
      ]
    },
    tensao: {
      titulo: 'Die Spannungsrechnung hinter den Stimmungen',
      texto: 'Die Spannung einer Saite (T) hängt von der Masse pro Meter (μ), der schwingenden Länge (L) und der Frequenz (f) ab:',
      razao: 'Bei derselben Saite auf demselben Instrument ändern sich μ und L nicht: Die Spannung ändert sich mit dem Quadrat der Frequenz. Jeder Halbton multipliziert die Spannung mit 2^(1/6):',
      tabelaLegenda: 'Spannungsänderung pro Halbton',
      colSemitons: 'Halbtöne',
      colVariacao: 'Spannung',
      itens: [
        ({ descer }) => `Standardmäßig wird keine Saite über die Referenzstimmung hinaus gestimmt und keine um mehr als ${descer} Halbtöne tiefer.`,
        ({ subirTeto, descerTeto }) => `Du kannst bis zu ${subirTeto} Halbtöne höher und bis zu ${descerTeto} tiefer erlauben; darüber geht die App nie hinaus.`,
        'Die Möglichkeiten sind nach der kleinsten Gesamtänderung sortiert; bevorzugt werden solche mit allen Akkordtönen und dem Basston des Akkords auf der tiefsten Saite.',
        'Die App zeigt die Änderung gegenüber der Referenz, nicht die Spannung in Kilogramm: Dafür bräuchte man die Masse jeder Saite deines Satzes.'
      ]
    },
    notacao: {
      titulo: 'Noten und Akkordsymbole',
      itens: [
        'Akkordsymbole werden in jeder Sprache mit Buchstaben geschrieben. Die Notennamen folgen der Sprache, und du kannst sie in den Einstellungen ändern.',
        'Es gelten die internationale Schreibweise (Cmaj7, Cm7b5, Cdim) und die brasilianische (C7M, Cm7(b5), C°).',
        'C7+ wird abgelehnt, weil es zwei Bedeutungen hat (große Septime oder übermäßige Quinte): Schreibe Cmaj7 oder C7(#5). C2 ebenso: Schreibe Csus2 oder Cadd9.',
        'Die Oktaven folgen der wissenschaftlichen Tonhöhennotation: Das eingestrichene C ist C4 und das A mit 440 Hz ist A4. Die 6. Saite der Gitarre ist E2.',
        'In der deutschen Schreibweise ist H der Ton über A, und B ist das erniedrigte H. Wer B7 eingibt, bekommt also den Akkord auf dem erniedrigten H.'
      ]
    },
    limites: {
      titulo: 'Was die App nicht tut',
      itens: [
        'Sie bringt keine Lieder bei und enthält keine Liedtexte oder Akkordblätter.',
        'Der vorgeschlagene Fingersatz ist einer von mehreren möglichen: Hände und Instrumente sind verschieden.',
        'Die Bequemlichkeit ist ein Modell, keine Messung: Sie dient dazu, die Griffe zu ordnen, nicht dazu, einen Griff als für dich unmöglich zu bezeichnen.',
        'Sie ersetzt nicht den Rat eines Gitarrenbauers oder des Herstellers dazu, welche Spannung dein Instrument aushält.'
      ]
    },
    privacidade: {
      titulo: 'Datenschutz',
      texto: 'Keine Anmeldung, keine Werbung, kein Tracking und kein Server: Die App sendet nichts. Einstellungen, Verlauf und deine Akkordsammlung liegen nur in diesem Browser, und du kannst alles in den Einstellungen löschen.'
    },
    licencas: {
      titulo: 'Lizenzen',
      itens: [
        'Akkordformeln, Stimmungen und Fingersätze sind musikalische Tatsachen; die Diagramme erzeugt die App.',
        'Schrift Poppins: SIL Open Font License 1.1.',
        'Es wird keine Bibliothek von Dritten geladen.'
      ]
    }
  }
};
