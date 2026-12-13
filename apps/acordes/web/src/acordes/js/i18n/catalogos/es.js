// Catálogo en español: las mismas claves que pt-BR.js (prueba de i18n). Los cifrados (C, Am7, F#) no se traducen.
const plural = (n, uno, varios) => (n === 1 ? uno : varios);

export default {
  marca: 'SaibaTudo Acordes',
  html: {
    descricao: 'Diagramas de acordes para cualquier instrumento de cuerda y cualquier afinación: guitarra, ukelele, cavaquinho, mandolina, viola caipira y otros. Escribe la afinación y el cifrado y mira las posiciones más cómodas. Afinaciones abiertas con el cálculo de tensión. Funciona sin conexión; nada sale de tu dispositivo.',
    ogLocale: 'es_ES',
    pular: 'Ir al contenido'
  },
  notas: { padrao: 'silabas', silabas: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'], escrita: 'internacional' },
  formato: { porcento: '{n} %' },
  app: {
    tituloJanela: '{titulo} | SaibaTudo Acordes',
    marcaAria: 'SaibaTudo Acordes: inicio',
    marcaSub: 'Cualquier instrumento, cualquier afinación',
    secoes: 'Secciones',
    abas: { acordes: 'Acordes', afinacoes: 'Afinaciones', banco: 'Mi banco', sobre: 'Acerca de' },
    idioma: 'Idioma',
    idiomaTrocado: 'Idioma cambiado.',
    configuracoes: 'Configuración',
    portal: 'SaibaTudo',
    portalAria: 'Página principal de SaibaTudo',
    temaAria: 'Tema: {tema}. Cambiar el tema.',
    temaTitulo: 'Tema: {tema}',
    temaRot: { SISTEMA: 'Auto', CLARO: 'Claro', ESCURO: 'Oscuro' },
    novaVersao: 'La aplicación se actualizó. Recarga la página para usar la versión nueva.',
    rodape: { sobre: 'Cómo funciona', configuracoes: 'Configuración', projeto: 'SaibaTudo Acordes: todo se calcula en tu dispositivo. Sin anuncios, sin registro, sin rastreo.' },
    naoEncontrada: { titulo: 'Página no encontrada', texto: 'Esta dirección no existe en SaibaTudo Acordes.', inicio: 'Ir al inicio' },
    erro: { titulo: 'Algo salió mal', texto: 'No se pudo mostrar esta pantalla ({msg}).' }
  },
  prefs: {
    tema: { SISTEMA: 'Seguir el dispositivo', CLARO: 'Claro', ESCURO: 'Oscuro' },
    fonte: { PEQUENA: 'Pequeño', NORMAL: 'Normal', GRANDE: 'Grande', MUITO_GRANDE: 'Muy grande' },
    notacao: { auto: 'Según el idioma ({nome})', letras: 'Letras: C D E F G A B', silabas: 'Sílabas: Do Re Mi Fa Sol La Si', alema: 'Alemana: C D E F G A H (B es si bemol)' },
    escrita: { auto: 'Según el idioma ({nome})', internacional: 'Internacional: Cmaj7, Cm7b5, Cdim, Cadd9', brasileira: 'Brasileña: C7M, Cm7(b5), C°, C(9)' },
    rotulos: { notas: 'Nombre de las notas', graus: 'Grados del acorde (1, 3, 5, b7)', nada: 'Nada' }
  },
  caixa: { limpar: 'Borrar el campo', anterior: 'Texto anterior del historial', proximo: 'Texto siguiente del historial' },
  instrumentos: {
    violao: 'Guitarra', violao7: 'Guitarra de 7 cuerdas', violao12: 'Guitarra de 12 cuerdas', baixo: 'Bajo', ukulele: 'Ukelele', cavaquinho: 'Cavaquinho',
    bandolim: 'Mandolina', viola: 'Viola caipira', banjo: 'Banjo'
  },
  predefinicoes: {
    violao: 'Guitarra: afinación estándar', 'violao-meio-tom': 'Guitarra: medio tono abajo', 'violao-drop-d': 'Guitarra: drop D (6ª cuerda en re)', 'violao-dadgad': 'Guitarra: DADGAD',
    'violao-sol-aberto': 'Guitarra: sol abierto', 'violao-re-aberto': 'Guitarra: re abierto', 'violao-mi-aberto': 'Guitarra: mi abierto (tres cuerdas suben)',
    violao7: 'Guitarra de 7 cuerdas: 7ª en do', 'violao7-si': 'Guitarra de 7 cuerdas: 7ª en si', violao12: 'Guitarra de 12 cuerdas', baixo4: 'Bajo de 4 cuerdas', baixo5: 'Bajo de 5 cuerdas',
    ukulele: 'Ukelele soprano o concierto', 'ukulele-tenor': 'Ukelele tenor', 'ukulele-sol-grave': 'Ukelele tenor con sol grave', 'ukulele-baritono': 'Ukelele barítono',
    cavaquinho: 'Cavaquinho: re sol si re', 'cavaquinho-dgbe': 'Cavaquinho: re sol si mi', bandolim: 'Mandolina', 'viola-cebolao-re': 'Viola caipira: cebolão en re',
    'viola-cebolao-mi': 'Viola caipira: cebolão en mi', 'viola-rio-abaixo': 'Viola caipira: rio abaixo', banjo5: 'Banjo de 5 cuerdas: sol abierto', 'banjo-tenor': 'Banjo tenor'
  },
  afinacao: {
    secao: 'Instrumento y afinación',
    instrumento: 'Instrumento',
    outra: 'Otra afinación (escríbela al lado)',
    cordas: 'Afinación, de la cuerda más grave a la más aguda',
    ajuda: 'Escribe las notas en el orden de las cuerdas, de la cuerda más gruesa a la más fina: E2 A2 D3 G3 B3 E4, o solo E A D G B E. El número es la octava (el la de 440 Hz es A4). Cuerdas dobles: escribe el par junto, como G3G3 D4D4.',
    resumo: ({ n, notas }) => `${n} ${plural(n, 'cuerda', 'cuerdas')}: ${notas}`,
    resumoOrdens: '{n} órdenes ({cordas} cuerdas): {notas}',
    presumida: 'No indicaste las octavas y esta afinación no es una de las conocidas: las octavas se supusieron en orden ascendente. Revísalas arriba y, si hace falta, escribe los números.'
  },
  acordes: {
    tituloAba: 'Acordes',
    titulo: 'Cómo tocar cualquier acorde en tu instrumento',
    sub: 'Elige el instrumento o escribe la afinación, escribe el cifrado y mira las posiciones, de la más cómoda a la menos cómoda.',
    campo: 'Acorde (cifrado)',
    exemplo: 'Ej.: Cm7, F#m7b5, Bbmaj7, D/F#',
    buscar: 'Mostrar las posiciones',
    exemplos: 'Ejemplos',
    exemploAria: 'Mostrar las posiciones de {cifra}',
    ajuda: 'Valen las dos escrituras: Cmaj7 o C7M, Cm7b5 o Cm7(b5), Cdim o C°. Bajo después de la barra: C/E. Las flechas ↑ y ↓ recuperan lo que ya escribiste.',
    opcoes: 'Capo, número de trastes y escala',
    capo: 'Capo en el traste',
    capoAjuda: '0 = sin capo. El cifrado es el acorde que suena; los trastes del diagrama se cuentan desde el capo.',
    casas: 'Trastes del mástil',
    casasAjuda: 'Hasta qué traste buscar.',
    escala: 'Escala (mm)',
    escalaAjuda: 'Longitud de la cuerda al aire. Define cuánto alcanza la mano.',
    notasDoAcorde: 'Notas: ',
    baixo: 'bajo en {nota}',
    posicaoN: 'Posición {n}',
    total: ({ n }) => `${n} ${plural(n, 'posición encontrada', 'posiciones encontradas')}, de la más cómoda a la menos cómoda.`,
    mostrarMais: 'Mostrar más posiciones',
    salvar: 'Guardar',
    semGraus: 'sin {graus}',
    semPosicao: 'No se encontró ninguna posición para este acorde en esta afinación al alcance de una mano. Prueba con más trastes.',
    avisoCapo: 'Capo en el traste {n}: los trastes del diagrama se cuentan desde él.',
    avisoOmitidos: ({ graus, n }) => `Este acorde tiene más notas que cuerdas tiene el instrumento (${n}). Quedó fuera: ${graus}.`,
    avisoBaixo: 'No hay posición con el bajo en {baixo}; las posiciones siguientes tienen las notas del acorde con otro bajo.',
    avisoTruncada: 'Con tantas cuerdas, la búsqueda se interrumpió antes del final: las posiciones siguientes son buenas, pero puede haber otras.',
    anuncio: ({ nome, n }) => `${nome}: ${n} ${plural(n, 'posición', 'posiciones')}.`
  },
  identificar: {
    titulo: '¿Qué acorde es este?',
    ajuda: 'Escribe el traste de cada cuerda, de la más grave a la más aguda: x32010. Usa x para una cuerda silenciada y 0 para una cuerda al aire. Con trastes de dos cifras, sepáralos con guiones: x-10-12-12-11-10.',
    campo: 'Trastes',
    exemplo: 'Ej.: x32010',
    botao: 'Identificar',
    resultado: 'Puede ser: ',
    incompleto: '(incompleto)',
    invalido: ({ n }) => `Escribe ${n} ${plural(n, 'traste', 'trastes')}, uno por cuerda, con números, x o 0.`,
    nada: 'Estas notas no forman un acorde que la aplicación conozca.',
    anuncio: 'Acorde identificado: {nome}.'
  },
  diagrama: {
    casaInicial: '{n}º',
    casasRotulo: 'Trastes, de la cuerda más grave a la más aguda: ',
    ouvir: 'Escuchar {nome}',
    baixoEm: 'bajo en {nota} ({cifra})',
    alt: {
      titulo: 'Diagrama de {nome}. {corpo}.',
      separador: '; ',
      capo: 'capo en el traste {n}',
      baixo: 'inversión, con {nota} en el bajo',
      pestana: 'cejilla con el dedo {dedo} en el traste {casa}, de la cuerda {de} a la cuerda {ate}',
      abafada: 'cuerda {corda} silenciada',
      solta: 'cuerda {corda} al aire ({nota})',
      presa: 'cuerda {corda}, traste {casa}, dedo {dedo} ({nota})',
      presaSemDedo: 'cuerda {corda}, traste {casa} ({nota})'
    }
  },
  afinacoes: {
    tituloAba: 'Afinaciones',
    titulo: 'Afinaciones abiertas sin forzar las cuerdas',
    sub: 'Di qué acorde deben formar las cuerdas al aire. La aplicación busca la nota de cada cuerda cambiando lo mínimo posible, sin pasar de la tensión de la afinación de referencia.',
    referencia: 'Afinación de referencia',
    referenciaAjuda: 'La afinación para la que se fabricó tu juego de cuerdas. Las tensiones se comparan con ella.',
    campo: 'Acorde de las cuerdas al aire',
    exemplo: 'Ej.: Cm, D, Gsus4, Em7',
    buscar: 'Buscar afinaciones',
    exemploAria: 'Buscar afinaciones para {cifra}',
    descer: 'Bajar como máximo',
    descerOpcao: ({ n, pct }) => `${n} ${plural(n, 'semitono', 'semitonos')} (${pct} de tensión)`,
    descerAjuda: 'Una cuerda demasiado floja trastea y no mantiene la afinación.',
    subir: 'Subir como máximo',
    subirNunca: 'No subir nunca (recomendado)',
    subirOpcao: ({ n, pct }) => `${n} ${plural(n, 'semitono', 'semitonos')} (${pct} de tensión)`,
    subirAjuda: 'Subir aumenta la tensión por encima de la prevista para la cuerda.',
    resultado: 'Cuerdas al aire en {nome}',
    opcaoN: 'Opción {n}:',
    igual: 'es la afinación de referencia',
    mudanca: ({ n }) => `${n} ${plural(n, 'semitono cambiado', 'semitonos cambiados')} en total`,
    completo: 'todas las notas del acorde',
    faltam: 'sin {graus}',
    baixoCerto: 'bajo del acorde en la cuerda más grave',
    baixoOutro: 'otra nota en la cuerda más grave',
    sobe: 'alguna cuerda sube',
    tabelaLegenda: 'Cambio de cada cuerda para {nome}',
    colCorda: 'Cuerda',
    colDe: 'De',
    colPara: 'A',
    colSemitons: 'Semitonos',
    colTensao: 'Tensión',
    media: 'Media de las variaciones de tensión: {pct} (aproximación; cada cuerda tiene su tensión).',
    ouvir: 'Escuchar las cuerdas al aire',
    usar: 'Usar esta afinación',
    semSaida: ({ cordas, descer, subir }) => `Dentro de los límites (bajar hasta ${descer}, subir hasta ${subir}) no hay nota del acorde al alcance de: cuerda ${cordas}. Aumenta el límite de bajada o elige otro acorde.`,
    nenhuma: 'No se encontró ninguna afinación dentro de los límites.',
    avisoSubir: 'Permitiste subir cuerdas: hasta {pct} de tensión respecto a la referencia. Eso puede romper la cuerda o forzar el instrumento.',
    avisoTruncada: 'Con tantas cuerdas, la búsqueda se interrumpió antes del final: puede haber otras opciones.',
    avisoSeguranca: 'Los porcentajes comparan cada cuerda consigo misma en la afinación de referencia; no son la tensión medida. Respeta el límite indicado por el fabricante de las cuerdas y del instrumento, afina despacio y para si la cuerda o el instrumento dan señales de tensión excesiva.',
    anuncio: ({ nome, n }) => `${n} ${plural(n, 'afinación', 'afinaciones')} para ${nome}.`
  },
  banco: {
    tituloAba: 'Mi banco',
    titulo: 'Mi banco de acordes',
    sub: 'Los acordes que guardaste, separados por afinación. Se guardan solo en este navegador.',
    vazio: 'Todavía no guardaste ningún acorde. Busca un acorde y toca Guardar en la posición que prefieras.',
    irParaAcordes: 'Buscar un acorde',
    exportar: 'Exportar (archivo)',
    importar: 'Importar (archivo)',
    exportado: 'Archivo creado en tu dispositivo.',
    importado: ({ novos, repetidos, invalidos }) => `Importación terminada: ${novos} ${plural(novos, 'acorde nuevo', 'acordes nuevos')}, ${repetidos} ya ${plural(repetidos, 'existía', 'existían')}, ${invalidos} ${plural(invalidos, 'ignorado', 'ignorados')}.`,
    erroImportar: { json: 'Este archivo no es un banco de SaibaTudo Acordes.', formato: 'Este archivo no es un banco de SaibaTudo Acordes.', cheio: 'El banco está lleno (500 acordes). Borra algunos antes de importar.' },
    salvo: '{nome} guardado en tu banco.',
    jaSalvo: 'Esta posición ya está en tu banco.',
    semEspaco: 'No se pudo guardar: el navegador bloqueó el almacenamiento.',
    cheio: 'El banco está lleno (500 acordes).',
    afinacaoPropria: 'Afinación propia',
    quantos: ({ n }) => `${n} ${plural(n, 'acorde', 'acordes')}`,
    usarAfinacao: 'Usar esta afinación',
    nomeDe: 'Nombre de {nome}',
    renomeado: 'Nombre cambiado.',
    subir: 'Subir {nome} en la lista',
    descer: 'Bajar {nome} en la lista',
    movido: '{nome} cambió de lugar.',
    apagar: 'Borrar',
    confirmarApagar: '¿Borrar de verdad?',
    apagado: '{nome} borrado.',
    capo: 'capo en el traste {n}',
    aviso: 'El banco se guarda solo en este navegador: borrar los datos del sitio o cambiar de dispositivo lo elimina. Exporta un archivo para tener una copia.'
  },
  config: {
    titulo: 'Configuración',
    salva: 'Preferencia guardada.',
    idioma: 'Idioma',
    idiomaAjuda: 'Los cifrados se escriben igual en todos los idiomas; los nombres de las notas cambian.',
    aparencia: 'Apariencia',
    tema: 'Tema',
    tamanhoTexto: 'Tamaño del texto',
    notas: 'Notas y cifrados',
    notacao: 'Nombres de las notas',
    notacaoAjuda: 'Vale para lo que la aplicación muestra y para lo que escribes. En la notación alemana, B es si bemol y H es si.',
    escrita: 'Escritura de los cifrados',
    escritaAjuda: 'Cómo escribe la aplicación el nombre del acorde. Al escribir, valen las dos.',
    diagrama: 'Diagrama',
    rotulos: 'Debajo de cada cuerda',
    canhoto: 'Zurdo',
    canhotoAjuda: 'Refleja el diagrama: la cuerda más grave queda a la derecha.',
    som: 'Botón de escuchar',
    somAjuda: 'Toca las notas del acorde con un sonido sintetizado en el propio dispositivo.',
    instalar: 'Instalar la aplicación',
    instalarApp: 'Instalar la aplicación',
    jaInstalado: 'La aplicación ya está instalada en este dispositivo.',
    privacidade: 'Privacidad y datos',
    privacidadeTexto: 'SaibaTudo Acordes no tiene registro, anuncios ni rastreo, y no envía nada a ningún servidor: los cálculos se hacen en tu dispositivo. Las preferencias, el historial de lo que escribiste y tu banco de acordes se guardan solo en este navegador.',
    apagar: 'Borrar los datos de este dispositivo',
    confirmar: '¿Borrar todo, incluido mi banco?',
    apagados: 'Datos borrados.'
  },
  install: {
    ios: { titulo: 'En iPhone o iPad:', passos: ['Abre esta página en Safari.', 'Toca Compartir.', 'Elige "Añadir a la pantalla de inicio".'] },
    geral: { titulo: 'En tu navegador:', passos: ['Abre el menú del navegador.', 'Elige "Instalar aplicación" o "Añadir a la pantalla de inicio".'] }
  },
  erros: {
    inesperado: 'Algo salió mal. Inténtalo de nuevo.',
    ou: ' o ',
    cifra: {
      vazia: 'Escribe el cifrado de un acorde, como C, Am7 o F#m7b5.',
      tonica: 'No reconocí la nota del acorde en "{trecho}". Empieza por la nota: C, D, E, F, G, A o B (o Do, Re, Mi…), con # o b si hace falta.',
      sufixo: 'No entendí "{trecho}" en este cifrado. Ejemplos que valen: m, 7, maj7, m7b5, dim, sus4, add9, 6/9, 7(#9).',
      ambigua: 'Este cifrado se puede leer de dos maneras. Escribe {sugestoes}.',
      naoSuportado: 'La aplicación no conoce "{trecho}". Escribe las alteraciones, como 7(b9,#5).',
      baixo: 'No reconocí la nota del bajo "{trecho}". Después de la barra va una nota: C/E, D/F#.'
    },
    afinacao: {
      vazia: 'Escribe las notas de las cuerdas, de la más grave a la más aguda.',
      nota: 'No reconocí "{trecho}" como nota. Escribe, por ejemplo, E2 A2 D3 G3 B3 E4.',
      oitavas: 'Pon el número de la octava en todas las notas o en ninguna.',
      ordem: 'No entendí el grupo "{trecho}". Separa las cuerdas con espacios; en las cuerdas dobles, escribe el par junto (G3G3).',
      limite: 'La aplicación acepta hasta 18 cuerdas u órdenes.',
      faixa: 'La nota "{trecho}" está fuera del registro de un instrumento de cuerda.'
    }
  },
  sobre: {
    titulo: 'Cómo funciona SaibaTudo Acordes',
    intro: 'Todo lo que muestra la aplicación se calcula al momento, en tu dispositivo, a partir de la afinación y del cifrado. No hay un banco de diagramas hechos ni inteligencia artificial: por eso funciona con cualquier número de cuerdas y cualquier afinación.',
    versao: 'Versión {build}',
    conforto: {
      titulo: 'Qué es una posición cómoda',
      texto: 'La aplicación prueba las combinaciones de trastes al alcance de una mano y da a cada una un coste; las de menor coste aparecen primero. El alcance se mide en milímetros, no en trastes: los trastes se estrechan lejos de la cejuela y en instrumentos de escala corta.',
      itens: [
        ({ dedos }) => `Como máximo ${dedos} dedos; un dedo haciendo cejilla cuenta como uno, pero cuesta más que un dedo normal.`,
        ({ conforto, abertura }) => `Apertura de la mano: hasta ${conforto} mm es cómodo, hasta ${abertura} mm es el límite. Más allá, la posición no aparece.`,
        'Las cuerdas al aire ayudan; una cuerda silenciada entre las otras cuesta mucho, y en los extremos cuesta menos.',
        'La nota más grave pesa: la fundamental en el bajo es lo mejor, salvo que el cifrado pida otro bajo (C/E). En afinaciones reentrantes, como la del ukelele, esto pesa poco.',
        'Cerca de la cejuela cuesta menos que en los trastes altos, pero las primeras posiciones mostradas cubren zonas distintas del mástil.',
        'Toda posición tiene solo notas del acorde. En acordes de cuatro notas o más puede faltar la quinta justa; cuando el instrumento tiene menos cuerdas que notas tiene el acorde, la aplicación avisa de lo que quedó fuera.'
      ]
    },
    tensao: {
      titulo: 'El cálculo de tensión de las afinaciones',
      texto: 'La tensión de una cuerda (T) depende de la masa por metro (μ), de la longitud vibrante (L) y de la frecuencia (f):',
      razao: 'En la misma cuerda y el mismo instrumento, μ y L no cambian: la tensión varía con el cuadrado de la frecuencia. Cada semitono multiplica la tensión por 2^(1/6):',
      tabelaLegenda: 'Variación de tensión por semitono',
      colSemitons: 'Semitonos',
      colVariacao: 'Tensión',
      itens: [
        ({ descer }) => `Por defecto ninguna cuerda sube por encima de la afinación de referencia, y ninguna baja más de ${descer} semitonos.`,
        ({ subirTeto, descerTeto }) => `Puedes permitir subir hasta ${subirTeto} semitonos y bajar hasta ${descerTeto}; la aplicación nunca pasa de ahí.`,
        'Las opciones se ordenan por el menor cambio total, prefiriendo las que tienen todas las notas del acorde y el bajo del acorde en la cuerda más grave.',
        'La aplicación muestra la variación respecto a la referencia, no la tensión en kilos: para eso haría falta la masa de cada cuerda de tu juego.'
      ]
    },
    notacao: {
      titulo: 'Notas y cifrados',
      itens: [
        'Los cifrados se escriben con letras (C, D, E, F, G, A, B) en todos los idiomas. Los nombres de las notas siguen el idioma, y puedes cambiarlos en la configuración.',
        'Valen la escritura internacional (Cmaj7, Cm7b5, Cdim) y la brasileña (C7M, Cm7(b5), C°).',
        'C7+ se rechaza porque tiene dos sentidos (séptima mayor o quinta aumentada): escribe Cmaj7 o C7(#5). C2 también: escribe Csus2 o Cadd9.',
        'Las octavas siguen la notación científica: el do central es C4 y el la de 440 Hz es A4. La 6ª cuerda de la guitarra es E2.',
        'En la notación alemana, H es si y B es si bemol.'
      ]
    },
    limites: {
      titulo: 'Lo que la aplicación no hace',
      itens: [
        'No enseña canciones y no tiene letras ni cifrados de canciones.',
        'La digitación sugerida es una entre las posibles: las manos y los instrumentos varían.',
        'La comodidad es un modelo, no una medida: sirve para ordenar las posiciones, no para decir que una es imposible para ti.',
        'No sustituye el consejo de un lutier o del fabricante sobre la tensión que soporta tu instrumento.'
      ]
    },
    privacidade: {
      titulo: 'Privacidad',
      texto: 'Sin registro, sin anuncios, sin rastreo y sin servidor: la aplicación no envía nada. Las preferencias, el historial y tu banco de acordes se guardan solo en este navegador, y puedes borrarlo todo en la configuración.'
    },
    licencas: {
      titulo: 'Licencias',
      itens: [
        'Las fórmulas de acordes, las afinaciones y las digitaciones son hechos musicales; los diagramas los genera la aplicación.',
        'Fuente Poppins: SIL Open Font License 1.1.',
        'No se carga ninguna biblioteca de terceros.'
      ]
    }
  }
};
