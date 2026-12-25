// Catálogo en español de la home. Mismas claves que pt-BR.js (referencia). Tratamiento: tú. Traducción por agente,
// 12/10/2026; revisión por hablante nativo pendiente.
export default {
  idioma: 'es',
  nomeNativo: 'Español',
  ogLocale: 'es_ES',
  revisao: 'pendente',
  meta: {
    titulo: 'SaibaTudo — Información verificada: Elecciones 2026 y Química',
    descricao: 'SaibaTudo: aplicaciones independientes, de código abierto y sin anuncios. Elecciones 2026 (Brasil, en portugués): candidaturas, encuestas registradas, reglas y resultados con datos abiertos del TSE. Química: tabla periódica, compuestos con estructura 2D, calculadoras paso a paso y seguridad química con datos abiertos.',
    ogDescricao: 'Aplicaciones independientes y de código abierto. Elecciones 2026 de Brasil con datos abiertos del TSE; Química con tabla periódica, compuestos, calculadoras y seguridad química a partir de fuentes abiertas.',
    ogImagemAlt: 'Símbolo de SaibaTudo: lupa con marca de verificación',
    twitterDescricao: 'Aplicaciones independientes y de código abierto, con datos oficiales y abiertos y sin anuncios: Elecciones 2026 (Brasil) y Química.'
  },
  topo: {
    pular: 'Ir al contenido',
    marcaAria: 'SaibaTudo — página de inicio',
    navAria: 'Principal',
    apps: 'Apps',
    telegram: 'Telegram',
    instalar: 'Instalar',
    projeto: 'Proyecto público',
    temaAria: 'Tema: seguir el sistema. Toca para alternar entre sistema, claro y oscuro.',
    temaAuto: 'Auto'
  },
  idiomas: { rotulo: 'Idioma' },
  hero: {
    logoAlt: 'SaibaTudo — Información cívica verificada',
    titulo: 'Información cívica verificada',
    sub: 'Aplicaciones independientes, de código abierto y sin anuncios, que reúnen datos oficiales y abiertos — de las elecciones a la química — para que consultes los hechos y decidas por tu cuenta.',
    abrirReforma: 'Abrir la app Reforma Tributaria',
    abrirEleicoes: 'Abrir la app Elecciones 2026',
    abrirQuimica: 'Abrir la app Química',
    abrirLLMs: 'Abrir la app LLMs',
    abrirAcordes: 'Abrir la app Acordes',
    abrirAchaVagaIA: 'Abrir AchaVagaAI',
    abrirSaibaPreco: 'Abrir SaibaPreço'
  },
  apps: { titulo: 'Nuestras apps' },
  reforma: {
    selo: 'Reforma Tributaria de Brasil — EC 132, LC 214/2025 y LC 227/2026',
    nome: 'SaibaTudo — Reforma Tributária',
    descricao: 'Simulador IBS/CBS/IS (2026–2033) y consulta verificada de las tablas oficiales de la Receita Federal (cClassTrib, CST, NCM, NBS y Anexos de la LC 214/2025). Pregunta en lenguaje natural en 5 idiomas: el motor local responde con datos oficiales firmados y cita la ley.',
    vantagens: [
      'Simulador determinista de IBS, CBS e Impuesto Selectivo (2026–2033), con transición anual, Split Payment y Cashback del CadÚnico',
      'Tablas oficiales de la Receita Federal (licencia MIT): 25 CST, 202 cClassTrib, 15 Anexos de la LC 214/2025, 1.135 NCM beneficiadas y 1.237 códigos NBS',
      'Seguimiento automático de normas del Senado Federal, Cámara de Diputados y Comité Gestor del IBS (CG-IBS)',
      'Funciona sin conexión con paquete firmado digitalmente (ECDSA P-256), sin anuncios y sin registro'
    ],
    abrir: 'Abrir la app Reforma Tributaria',
    nota: 'Carácter informativo: no sustituye a un contador, abogado tributario ni consulta formal ante la Receita Federal. Interfaz en 5 idiomas.'
  },
  eleicoes: {
    selo: 'Elecciones Generales 2026 de Brasil',
    nome: 'SaibaTudo — Eleições 2026',
    apenasPortugues: 'solo en portugués',
    descricao: 'Consulta candidaturas, encuestas registradas, reglas y resultados con datos abiertos del Tribunal Superior Electoral de Brasil (TSE). Pregunta en lenguaje natural: el asistente local responde solo con datos oficiales, cita la fuente y no recomienda candidatos.',
    vantagens: [
      'Candidaturas por cargo y estado, en orden fijo (cargo, estado y número)',
      'Situación oficial del registro — no es un certificado de antecedentes limpios («Ficha Limpa»)',
      'Encuestas registradas en el TSE y simulador educativo de la urna electrónica',
      'Funciona sin conexión y se actualiza con datos verificados por firma digital'
    ],
    abrir: 'Abrir la app Elecciones 2026',
    telegram: 'Bot en Telegram',
    play: 'Descargar en Google Play',
    emBreve: 'próximamente',
    playNota: 'La versión para Android en Google Play aún no se ha publicado. Mientras tanto, usa la app web: se puede instalar y funciona sin conexión.'
  },
  quimica: {
    selo: 'Química general — del bachillerato a la universidad',
    nome: 'SaibaTudo — Química',
    descricao: 'Tabla periódica, compuestos y calculadoras con datos abiertos y verificados. Pregunta en español — por ejemplo, «masa molar del agua» o «pH de HCl 0,01 mol/L» — y la respuesta sale de los datos, con la fuente de cada número y el paso a paso de los cálculos.',
    vantagens: [
      'Tabla periódica interactiva con los {num:elementos} elementos y sus propiedades (masa atómica, electronegatividad, radio, energía de ionización, fusión y ebullición)',
      '{num:compostos} compuestos con fórmula, masa molar, nombre IUPAC y estructura dibujada en 2D; {num:compostosComGhsHarmonizado} con los peligros oficiales de la etiqueta (SGA/GHS)',
      'Calculadoras paso a paso: masa molar, balanceo de ecuaciones, estequiometría, concentración y dilución, pH, gas ideal y conversión de unidades',
      'Fuentes abiertas citadas en cada respuesta: PubChem, Wikidata, CODATA, ChEBI, Wikipedia y Wikilibros',
      'La seguridad primero: las peticiones peligrosas se rechazan y los riesgos de cada sustancia aparecen en su ficha'
    ],
    abrir: 'Abrir la app Química',
    telegram: 'Bot en Telegram',
    nota: 'Funciona sin conexión y nada sale de tu dispositivo. La versión para Android está en preparación; mientras tanto, la app web se puede instalar.'
  },
  llms: {
    selo: 'Modelos de lenguaje — del vector de palabra al transformer',
    nome: 'SaibaTudo — LLMs',
    descricao: 'Entiende cómo funciona un modelo de lenguaje en un gráfico 3D interactivo: elige palabras, la app proyecta los vectores de GloVe en tres ejes, hace aritmética de vectores (king − man + woman ≈ queen) y muestra vecinos y producto escalar. Seis lecciones cortas y un asistente en seis idiomas, chino incluido.',
    vantagens: [
      '100 mil vectores de palabras de GloVe (Stanford, licencia PDDL), calculados en tu dispositivo y verificados por firma digital',
      'Explorador 3D: las 3 dimensiones de mayor varianza o PCA, analogías, vecinos y la dirección del plural',
      'Seis lecciones de autoría propia: tokens, embeddings, atención, capas, softmax y temperatura',
      'IA en la nube opcional, que solo explica, etiquetada con el nombre del modelo y verificada: ningún número viene del modelo'
    ],
    abrir: 'Abrir la app LLMs',
    telegram: 'Bot en Telegram',
    nota: 'Funciona sin conexión y nada sale de tu dispositivo sin tu toque. Interfaz en seis idiomas; las palabras son en inglés (el idioma de GloVe), con ejemplos traducidos por el glosario.'
  },
  acordes: {
    selo: 'Música — acordes en cualquier instrumento de cuerda',
    nome: 'SaibaTudo — Acordes',
    descricao: 'Diagramas de acordes para cualquier instrumento de cuerda, en cualquier afinación: elige o escribe la afinación, escribe el cifrado y mira las posiciones, de la más cómoda a la menos cómoda. Guitarra, ukelele, mandolina, banjo, cavaquinho, viola caipira y lo que afines.',
    vantagens: [
      'Cualquier número de cuerdas, cuerdas dobles y afinaciones reentrantes; las posiciones se calculan, no se copian de una tabla',
      'Afinaciones abiertas para un acorde sin forzar las cuerdas: por defecto ninguna sube por encima de la afinación de referencia, y la app muestra la variación de tensión de cada una',
      'Identifica el acorde por los trastes y guarda tu banco de acordes en el navegador',
      'Los cálculos se hacen en tu dispositivo, sin registro y sin anuncios; funciona sin conexión. La explicación con IA es opcional y solo envía afinación y acordes'
    ],
    abrir: 'Abrir la app Acordes',
    nota: 'Nada sale de tu dispositivo. Interfaz en cinco idiomas (portugués, inglés, español, alemán y francés); los cifrados van en letras en todos.'
  },
  saibapreco: {
    selo: 'Precios — cuánto costaba, año a año',
    emTeste: 'en prueba',
    apenasPortugues: 'solo en portugués',
    nome: 'SaibaTudo — SaibaPreço',
    descricao: 'Consulta el precio de un producto a lo largo de los años, con la inflación y el cambio de tamaño ya descontados: así se sabe si subió el precio o si encogió el envase.',
    vantagens: [
      'Historial de los combustibles desde 2001, con los precios relevados por la ANP, el regulador brasileño',
      'Estima cuánto costaba un producto cada año con la inflación oficial de su categoría, siempre marcado como estimación',
      'Compara los precios que anotaste, aunque los tamaños sean distintos',
      'Sin registro y sin anuncios'
    ],
    abrir: 'Abrir SaibaPreço',
    nota: 'Versión de prueba: la lista de productos con historial todavía es corta y va a crecer.'
  },
  achavagaia: {
    selo: 'Carrera — currículum ATS, empleo oficial e IA privada',
    nome: 'AchaVagaAI',
    descricao: 'Asistente personal de carrera: crea o importa tu currículum (.docx, .pdf, LinkedIn .zip o JSON), ejecuta el diagnóstico ATS local con IA especializada sin invención, consulta vacantes oficiales (Adzuna Brasil y enlaces directos) y practica entrevistas.',
    vantagens: [
      'Diagnóstico ATS local + importación sin conexión de Word (.docx), PDF y LinkedIn (.zip) con autocompletado',
      'IA especializada privada (SaibaTudo AchaVagaAI) o tu clave BYOK, verificada contra invención de datos en pt-BR, en y es',
      'Feed oficial de empleos (Adzuna Brasil) + búsqueda en canales oficiales (LinkedIn, Catho, Indeed, Gupy y otros) con afinidad local',
      'Bot @AchaVagaAibot con simulador de entrevistas STAR, guarda LGPD y biblioteca de prompts anonimizados'
    ],
    abrir: 'Abrir AchaVagaAI',
    telegram: 'Bot en Telegram',
    nota: 'Privacidad: tu currículum permanece 100 % en tu dispositivo y nada sale sin tu toque. Interfaz e IA en portugués, inglés y español.'
  },
  telegram: {
    titulo: 'Bots y Mini Apps en Telegram',
    intro: 'Usa SaibaTudo directamente en Telegram — por chat o abriendo las apps como Mini Apps sin instalar nada.',
    hubTitulo: '@SaibaTudoNetBot — Portal inteligente',
    hubTexto: 'Un solo punto de entrada: pregunta sobre química, LLMs, elecciones o búsqueda de empleo en el chat y el bot dirige automáticamente a la app adecuada.',
    hubBotao: 'Abrir @SaibaTudoNetBot',
    especialistasTitulo: 'Bots especialistas por app',
    nota: 'Los mismos datos firmados que en la web; en AchaVagaAI, los datos personales del currículum siguen 100% en tu dispositivo mediante la Mini App.'
  },
  confianca: {
    titulo: 'Por qué confiar',
    pilares: [
      { titulo: 'Datos oficiales y abiertos', texto: 'Elecciones: archivos abiertos del TSE. Química: PubChem, Wikidata, CODATA y textos abiertos. Cada respuesta trae su fuente; nada es simulado ni inventado.' },
      { titulo: 'Neutral, independiente y seguro', texto: 'Sin vínculos con el TSE, el gobierno ni los partidos: no recomendamos, comparamos ni predecimos candidatos. En química, las peticiones peligrosas se rechazan.' },
      { titulo: 'Abierto y sin anuncios', texto: 'Eleições 2026, Química y LLMs son de código abierto bajo licencia MIT, auditable por cualquier persona; AchaVagaAI y SaibaPreço mantienen su código privado por ahora. Sin anuncios y sin registro para consultar.' }
    ]
  },
  instalar: {
    titulo: 'Instálalo en tu dispositivo',
    intro: 'Las apps Elecciones 2026 y Química son PWA: funcionan en el navegador y se pueden instalar como aplicación, incluso para usarlas sin conexión con los datos ya cargados. Abre la app y usa el botón <strong>Instalar app</strong>, o sigue los pasos de tu dispositivo.',
    android: {
      titulo: 'Android',
      passos: [
        'Abre la app (Elecciones 2026 o Química) en Chrome o Edge.',
        'Toca <strong>Instalar app</strong> (o el menú ⋮ → <em>Instalar aplicación</em> / <em>Añadir a la pantalla de inicio</em>).',
        'Google Play: próximamente para las dos apps.'
      ]
    },
    ios: {
      titulo: 'iPhone y iPad',
      passos: [
        'Abre la app (Elecciones 2026 o Química) en Safari.',
        'Toca <strong>Compartir</strong> (el cuadrado con una flecha hacia arriba).',
        'Elige <strong>Añadir a pantalla de inicio</strong> y confirma.'
      ]
    },
    desktop: {
      titulo: 'Windows, Mac y Linux',
      passos: [
        'Abre la app (Elecciones 2026 o Química) en Chrome o Edge.',
        'Haz clic en el botón <strong>Instalar app</strong> o en el icono de instalación de la barra de direcciones.',
        'La app se abre en su propia ventana, como cualquier programa.'
      ]
    },
    abrirReforma: 'Abrir la app Reforma Tributaria',
    abrirEleicoes: 'Abrir la app Elecciones 2026',
    abrirQuimica: 'Abrir la app Química',
    abrirLLMs: 'Abrir la app LLMs',
    abrirAcordes: 'Abrir la app Acordes',
    abrirAchavaga: 'Abrir AchaVagaAI',
    portal: 'Instalar el portal SaibaTudo'
  },
  projeto: {
    titulo: 'Proyecto público',
    codigo: {
      titulo: 'Código abierto (MIT)',
      texto: 'En Eleições 2026, Química y LLMs, todo el código — sitio, app web, app Android, pipeline de datos y modelo de IA — es público y auditable. AchaVagaAI y SaibaPreço mantienen su repositorio privado por ahora.'
    },
    fontes: {
      titulo: 'Fuentes oficiales',
      reforma: 'Reforma Tributaria: legislación federal en dominio público (EC 132/2023, LC 214/2025, LC 227/2026), base oficial de la <a href="https://github.com/ReceitaFederal/calculadora-rtc-regime-regular" target="_blank" rel="noopener noreferrer">Receita Federal (MIT)</a> y APIs del Senado, Cámara e IBGE.',
      eleicoes: 'Elecciones: <a href="https://dadosabertos.tse.jus.br/" target="_blank" rel="noopener noreferrer">Portal de Datos Abiertos del TSE</a>, licencia CC BY 4.0; en caso de discrepancia, siempre prevalece el sitio oficial del TSE.',
      quimica: 'Química: PubChem (dominio público), Wikidata (CC0), CODATA/NIST, ChEBI (CC BY 4.0), Wikipedia y Wikilibros (CC BY-SA 4.0); la página «Sobre los datos» de la app indica la versión y la licencia de cada fuente.',
      llms: 'LLMs: vectores GloVe 6B (Universidad de Stanford, licencia PDDL 1.0); textos de las lecciones escritos por el proyecto, con referencias académicas.',
      acordes: 'Acordes: digitaciones, intervalos y tensión calculados determinísticamente en el dispositivo; 25 canciones en dominio público.',
      achavaga: 'AchaVagaAI: feed oficial de vacantes (Adzuna Brasil) y enlaces directos a portales oficiales de empleo, con análisis local del currículum.',
      saibapreco: 'SaibaPreço: precios de combustibles de la ANP e inflación oficial del IBGE (IPCA).',
      link: 'Sobre los datos: versión, fuentes y limitaciones (en portugués)'
    },
    neutralidade: {
      titulo: 'Neutralidad e independencia',
      texto: 'SaibaTudo es independiente: no tiene vínculos con el TSE, el gobierno ni los partidos. Las listas siguen un orden fijo (cargo, estado y número) y nunca clasifican candidatos.'
    },
    correcoes: {
      titulo: 'Canal de correcciones',
      texto: '¿Encontraste un error? Abre una <em>issue</em> pública en GitHub o usa el botón «Informar de un problema» de la app. Corregimos con transparencia.',
      link: 'Abrir una issue en GitHub'
    }
  },
  breve: {
    titulo: 'Próximamente',
    noscript: 'Las nuevas apps de SaibaTudo se anunciarán aquí.'
  },
  rodape: {
    navAria: 'Pie de página',
    privacidade: 'Privacidad (en portugués)',
    dados: 'Sobre los datos (en portugués)',
    github: 'GitHub',
    texto: 'SaibaTudo es independiente, apartidista y no tiene vínculos con el TSE, el gobierno ni los partidos. Datos electorales: Tribunal Superior Eleitoral (Tribunal Superior Electoral de Brasil) — Portal de Datos Abiertos, licencia CC BY 4.0. Datos de química: PubChem, Wikidata, CODATA/NIST, ChEBI, Wikipedia y Wikilibros. Código de Eleições 2026 y Química bajo licencia MIT.'
  }
};
