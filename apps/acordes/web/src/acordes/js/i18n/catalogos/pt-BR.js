// Catálogo pt-BR (referência): toda chave existe aqui, e os outros quatro catálogos têm exatamente as mesmas chaves (teste de i18n).
// Valores: texto com {parametro}, função (plural/concordância) ou lista. Cifras (C, Am7, F#) não são traduzidas: são escritas em letras.
const plural = (n, um, varios) => (n === 1 ? um : varios);

export default {
  marca: 'SaibaTudo Acordes',
  html: {
    descricao: 'Diagramas de acordes para qualquer instrumento de cordas e qualquer afinação: violão, ukulele, cavaquinho, bandolim, viola caipira e outros. Digite a afinação e a cifra e veja as posições mais confortáveis. Afinações abertas com a conta de tensão. Funciona offline; nada sai do seu aparelho.',
    ogLocale: 'pt_BR',
    pular: 'Ir para o conteúdo'
  },
  notas: { padrao: 'silabas', silabas: ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'], escrita: 'brasileira' },
  formato: { porcento: '{n} %' },
  app: {
    tituloJanela: '{titulo} | SaibaTudo Acordes',
    marcaAria: 'SaibaTudo Acordes: início',
    marcaSub: 'Qualquer instrumento, qualquer afinação',
    secoes: 'Seções',
    abas: { acordes: 'Acordes', afinacoes: 'Afinações', banco: 'Meu banco', sobre: 'Sobre' },
    idioma: 'Idioma',
    idiomaTrocado: 'Idioma alterado.',
    configuracoes: 'Configurações',
    portal: 'SaibaTudo',
    portalAria: 'Página principal do SaibaTudo',
    temaAria: 'Tema: {tema}. Trocar o tema.',
    temaTitulo: 'Tema: {tema}',
    temaRot: { SISTEMA: 'Auto', CLARO: 'Claro', ESCURO: 'Escuro' },
    novaVersao: 'O app foi atualizado. Recarregue a página para usar a versão nova.',
    rodape: { sobre: 'Como funciona', configuracoes: 'Configurações', projeto: 'SaibaTudo Acordes: tudo é calculado no seu aparelho. Sem anúncios, sem cadastro, sem rastreamento.' },
    naoEncontrada: { titulo: 'Página não encontrada', texto: 'Este endereço não existe no SaibaTudo Acordes.', inicio: 'Ir para o início' },
    erro: { titulo: 'Algo deu errado', texto: 'Não foi possível mostrar esta tela ({msg}).' }
  },
  prefs: {
    tema: { SISTEMA: 'Seguir o aparelho', CLARO: 'Claro', ESCURO: 'Escuro' },
    fonte: { PEQUENA: 'Pequeno', NORMAL: 'Normal', GRANDE: 'Grande', MUITO_GRANDE: 'Muito grande' },
    notacao: { auto: 'A do idioma ({nome})', letras: 'Letras: C D E F G A B', silabas: 'Sílabas: Dó Ré Mi Fá Sol Lá Si', alema: 'Alemã: C D E F G A H (B é si bemol)' },
    escrita: { auto: 'A do idioma ({nome})', internacional: 'Internacional: Cmaj7, Cm7b5, Cdim, Cadd9', brasileira: 'Brasileira: C7M, Cm7(b5), C°, C(9)' },
    rotulos: { notas: 'Nome das notas', graus: 'Graus do acorde (1, 3, 5, b7)', nada: 'Nada' }
  },
  caixa: { limpar: 'Limpar o campo', anterior: 'Texto anterior do histórico', proximo: 'Texto seguinte do histórico' },
  instrumentos: {
    violao: 'Violão e guitarra', violao7: 'Violão de 7 cordas', violao12: 'Violão de 12 cordas', baixo: 'Baixo', ukulele: 'Ukulele', cavaquinho: 'Cavaquinho',
    bandolim: 'Bandolim', viola: 'Viola caipira', banjo: 'Banjo'
  },
  predefinicoes: {
    violao: 'Violão: afinação padrão', 'violao-meio-tom': 'Violão: meio tom abaixo', 'violao-drop-d': 'Violão: drop D (6ª corda em ré)', 'violao-dadgad': 'Violão: DADGAD',
    'violao-sol-aberto': 'Violão: sol aberto', 'violao-re-aberto': 'Violão: ré aberto', 'violao-mi-aberto': 'Violão: mi aberto (três cordas sobem)',
    violao7: 'Violão de 7 cordas: 7ª em dó', 'violao7-si': 'Violão de 7 cordas: 7ª em si', violao12: 'Violão de 12 cordas', baixo4: 'Baixo de 4 cordas', baixo5: 'Baixo de 5 cordas',
    ukulele: 'Ukulele soprano ou concerto', 'ukulele-tenor': 'Ukulele tenor', 'ukulele-sol-grave': 'Ukulele tenor com sol grave', 'ukulele-baritono': 'Ukulele barítono',
    cavaquinho: 'Cavaquinho: ré sol si ré', 'cavaquinho-dgbe': 'Cavaquinho: ré sol si mi', bandolim: 'Bandolim', 'viola-cebolao-re': 'Viola caipira: cebolão em ré',
    'viola-cebolao-mi': 'Viola caipira: cebolão em mi', 'viola-rio-abaixo': 'Viola caipira: rio abaixo', banjo5: 'Banjo de 5 cordas: sol aberto', 'banjo-tenor': 'Banjo tenor'
  },
  afinacao: {
    secao: 'Instrumento e afinação',
    instrumento: 'Instrumento',
    outra: 'Outra afinação (digite ao lado)',
    cordas: 'Afinação, da corda mais grave para a mais aguda',
    ajuda: 'Escreva as notas na ordem do braço, de cima para baixo: E2 A2 D3 G3 B3 E4, ou só E A D G B E. O número é a oitava (o lá de 440 Hz é A4). Cordas duplas: escreva o par junto, como G3G3 D4D4.',
    resumo: ({ n, notas }) => `${n} ${plural(n, 'corda', 'cordas')}: ${notas}`,
    resumoOrdens: '{n} ordens ({cordas} cordas): {notas}',
    presumida: 'Você não informou as oitavas e esta afinação não é uma das conhecidas: as oitavas foram supostas em ordem crescente. Confira acima e, se precisar, escreva com os números.'
  },
  acordes: {
    tituloAba: 'Acordes',
    titulo: 'Como tocar qualquer acorde no seu instrumento',
    sub: 'Escolha o instrumento ou digite a afinação, escreva a cifra e veja as posições, da mais confortável para a menos.',
    campo: 'Acorde (cifra)',
    exemplo: 'Ex.: Cm7, F#m7(b5), Bb7M, D/F#',
    buscar: 'Mostrar as posições',
    exemplos: 'Exemplos',
    exemploAria: 'Mostrar as posições de {cifra}',
    ajuda: 'Valem as duas escritas: C7M ou Cmaj7, Cm7(b5) ou Cm7b5, C° ou Cdim. Baixo depois da barra: C/E. As setas ↑ e ↓ trazem de volta o que você já digitou.',
    opcoes: 'Capotraste, número de casas e escala',
    capo: 'Capotraste na casa',
    capoAjuda: '0 = sem capotraste. A cifra é o acorde que soa; as casas do diagrama contam a partir do capotraste.',
    casas: 'Casas do braço',
    casasAjuda: 'Até que casa procurar.',
    escala: 'Escala (mm)',
    escalaAjuda: 'Comprimento da corda solta. Define o quanto a mão alcança.',
    notasDoAcorde: 'Notas: ',
    baixo: 'baixo em {nota}',
    posicaoN: 'Posição {n}',
    total: ({ n }) => `${n} ${plural(n, 'posição encontrada', 'posições encontradas')}, da mais confortável para a menos.`,
    mostrarMais: 'Mostrar mais posições',
    salvar: 'Salvar',
    semGraus: 'sem {graus}',
    semPosicao: 'Nenhuma posição encontrada para este acorde nesta afinação, com o alcance de uma mão. Tente aumentar o número de casas.',
    avisoCapo: 'Capotraste na casa {n}: as casas do diagrama contam a partir dele.',
    avisoOmitidos: ({ graus, n }) => `Este acorde tem mais notas do que o instrumento tem cordas (${n}). Ficou de fora: ${graus}.`,
    avisoBaixo: 'Não há posição com o baixo em {baixo}; as posições abaixo têm as notas do acorde com outro baixo.',
    avisoTruncada: 'Com tantas cordas, a busca foi interrompida antes do fim: as posições abaixo são boas, mas pode haver outras.',
    anuncio: ({ nome, n }) => `${nome}: ${n} ${plural(n, 'posição', 'posições')}.`
  },
  identificar: {
    titulo: 'Que acorde é este?',
    ajuda: 'Digite a casa de cada corda, da mais grave para a mais aguda: x32010. Use x para corda abafada e 0 para corda solta. Com casas de dois dígitos, separe com hífen: x-10-12-12-11-10.',
    campo: 'Casas',
    exemplo: 'Ex.: x32010',
    botao: 'Identificar',
    resultado: 'Pode ser: ',
    incompleto: '(incompleto)',
    invalido: ({ n }) => `Escreva ${n} ${plural(n, 'casa', 'casas')}, uma para cada corda, usando números, x ou 0.`,
    nada: 'Estas notas não formam um acorde que o app conheça.',
    anuncio: 'Acorde identificado: {nome}.'
  },
  diagrama: {
    casaInicial: '{n}ª',
    casasRotulo: 'Casas, da corda mais grave para a mais aguda: ',
    ouvir: 'Ouvir {nome}',
    baixoEm: 'baixo em {nota} ({cifra})',
    alt: {
      titulo: 'Diagrama de {nome}. {corpo}.',
      separador: '; ',
      capo: 'capotraste na casa {n}',
      baixo: 'inversão, com {nota} no baixo',
      pestana: 'pestana com o dedo {dedo} na casa {casa}, da corda {de} à corda {ate}',
      abafada: 'corda {corda} abafada',
      solta: 'corda {corda} solta ({nota})',
      presa: 'corda {corda}, casa {casa}, dedo {dedo} ({nota})',
      presaSemDedo: 'corda {corda}, casa {casa} ({nota})'
    }
  },
  afinacoes: {
    tituloAba: 'Afinações',
    titulo: 'Afinações abertas sem forçar as cordas',
    sub: 'Diga o acorde que as cordas soltas devem formar. O app procura as notas de cada corda mudando o mínimo possível, sem passar da tensão da afinação de referência.',
    referencia: 'Afinação de referência',
    referenciaAjuda: 'A afinação para a qual o seu encordoamento foi feito. As tensões são comparadas com ela.',
    campo: 'Acorde das cordas soltas',
    exemplo: 'Ex.: Cm, D, Gsus4, Em7',
    buscar: 'Procurar afinações',
    exemploAria: 'Procurar afinações para {cifra}',
    descer: 'Descer no máximo',
    descerOpcao: ({ n, pct }) => `${n} ${plural(n, 'semitom', 'semitons')} (${pct} de tensão)`,
    descerAjuda: 'Corda frouxa demais trasteja e perde a afinação.',
    subir: 'Subir no máximo',
    subirNunca: 'Nunca subir (recomendado)',
    subirOpcao: ({ n, pct }) => `${n} ${plural(n, 'semitom', 'semitons')} (${pct} de tensão)`,
    subirAjuda: 'Subir aumenta a tensão acima da prevista para a corda.',
    resultado: 'Cordas soltas em {nome}',
    opcaoN: 'Opção {n}:',
    igual: 'é a própria referência',
    mudanca: ({ n }) => `${n} ${plural(n, 'semitom alterado', 'semitons alterados')} no total`,
    completo: 'todas as notas do acorde',
    faltam: 'sem {graus}',
    baixoCerto: 'baixo do acorde na corda mais grave',
    baixoOutro: 'outra nota na corda mais grave',
    sobe: 'alguma corda sobe',
    tabelaLegenda: 'Mudança de cada corda para {nome}',
    colCorda: 'Corda',
    colDe: 'De',
    colPara: 'Para',
    colSemitons: 'Semitons',
    colTensao: 'Tensão',
    media: 'Média das variações de tensão: {pct} (aproximação; cada corda tem a sua tensão).',
    ouvir: 'Ouvir as cordas soltas',
    usar: 'Usar esta afinação',
    semSaida: ({ cordas, descer, subir }) => `Dentro dos limites (descer até ${descer}, subir até ${subir}), não há nota do acorde ao alcance de: corda ${cordas}. Aumente o limite de descida ou escolha outro acorde.`,
    nenhuma: 'Nenhuma afinação encontrada dentro dos limites.',
    avisoSubir: 'Você permitiu subir cordas: até {pct} de tensão em relação à referência. Isso pode arrebentar a corda ou forçar o instrumento.',
    avisoTruncada: 'Com tantas cordas, a busca foi interrompida antes do fim: pode haver outras opções.',
    avisoSeguranca: 'Os percentuais comparam cada corda com ela mesma na afinação de referência; não são a tensão medida. Respeite o limite indicado pelo fabricante das cordas e do instrumento, afine devagar e pare se a corda ou o instrumento der sinal de esforço.',
    anuncio: ({ nome, n }) => `${n} ${plural(n, 'afinação', 'afinações')} para ${nome}.`
  },
  banco: {
    tituloAba: 'Meu banco',
    titulo: 'Meu banco de acordes',
    sub: 'Os acordes que você salvou, separados por afinação. Ficam guardados só neste navegador.',
    vazio: 'Você ainda não salvou nenhum acorde. Procure um acorde e toque em Salvar na posição que preferir.',
    irParaAcordes: 'Procurar um acorde',
    exportar: 'Exportar (arquivo)',
    importar: 'Importar (arquivo)',
    exportado: 'Arquivo gerado no seu aparelho.',
    importado: ({ novos, repetidos, invalidos }) => `Importação concluída: ${novos} ${plural(novos, 'acorde novo', 'acordes novos')}, ${repetidos} já ${plural(repetidos, 'existia', 'existiam')}, ${invalidos} ${plural(invalidos, 'ignorado', 'ignorados')}.`,
    erroImportar: { json: 'Este arquivo não é um banco do SaibaTudo Acordes.', formato: 'Este arquivo não é um banco do SaibaTudo Acordes.', cheio: 'O banco está cheio (500 acordes). Apague alguns antes de importar.' },
    salvo: '{nome} salvo no seu banco.',
    jaSalvo: 'Esta posição já está no seu banco.',
    semEspaco: 'Não foi possível guardar: o navegador bloqueou o armazenamento.',
    cheio: 'O banco está cheio (500 acordes).',
    afinacaoPropria: 'Afinação própria',
    quantos: ({ n }) => `${n} ${plural(n, 'acorde', 'acordes')}`,
    usarAfinacao: 'Usar esta afinação',
    nomeDe: 'Nome de {nome}',
    renomeado: 'Nome alterado.',
    subir: 'Mover {nome} para antes',
    descer: 'Mover {nome} para depois',
    movido: '{nome} mudou de lugar.',
    apagar: 'Apagar',
    confirmarApagar: 'Apagar mesmo?',
    apagado: '{nome} apagado.',
    capo: 'capotraste na casa {n}',
    aviso: 'O banco fica só neste navegador: limpar os dados do site ou trocar de aparelho apaga tudo. Exporte um arquivo para guardar uma cópia.'
  },
  config: {
    titulo: 'Configurações',
    salva: 'Preferência salva.',
    idioma: 'Idioma',
    idiomaAjuda: 'As cifras são escritas do mesmo jeito em todos os idiomas; os nomes das notas mudam.',
    aparencia: 'Aparência',
    tema: 'Tema',
    tamanhoTexto: 'Tamanho do texto',
    notas: 'Notas e cifras',
    notacao: 'Nomes das notas',
    notacaoAjuda: 'Vale para o que o app mostra e para o que você digita. Na notação alemã, B é si bemol e H é si.',
    escrita: 'Escrita das cifras',
    escritaAjuda: 'Como o app escreve o nome do acorde. Ao digitar, as duas escritas valem.',
    diagrama: 'Diagrama',
    rotulos: 'Embaixo de cada corda',
    canhoto: 'Canhoto',
    canhotoAjuda: 'Espelha o diagrama: a corda mais grave fica à direita.',
    som: 'Botão de ouvir',
    somAjuda: 'Toca as notas do acorde com um som sintetizado no próprio aparelho.',
    instalar: 'Instalar o app',
    instalarApp: 'Instalar o app',
    jaInstalado: 'O app já está instalado neste aparelho.',
    privacidade: 'Privacidade e dados',
    privacidadeTexto: 'O SaibaTudo Acordes não tem cadastro, anúncios nem rastreamento, e não envia nada a servidor algum: as contas são feitas no seu aparelho. As preferências, o histórico do que você digitou e o seu banco de acordes ficam só neste navegador.',
    apagar: 'Apagar os dados deste aparelho',
    confirmar: 'Apagar tudo, inclusive o meu banco?',
    apagados: 'Dados apagados.'
  },
  install: {
    ios: { titulo: 'No iPhone ou iPad:', passos: ['Abra esta página no Safari.', 'Toque em Compartilhar.', 'Escolha "Adicionar à Tela de Início".'] },
    geral: { titulo: 'No seu navegador:', passos: ['Abra o menu do navegador.', 'Escolha "Instalar app" ou "Adicionar à tela inicial".'] }
  },
  erros: {
    inesperado: 'Algo deu errado. Tente de novo.',
    ou: ' ou ',
    cifra: {
      vazia: 'Digite a cifra de um acorde, como C, Am7 ou F#m7(b5).',
      tonica: 'Não reconheci a nota do acorde em "{trecho}". Comece pela nota: C, D, E, F, G, A ou B (ou Dó, Ré, Mi…), com # ou b se precisar.',
      sufixo: 'Não entendi "{trecho}" nesta cifra. Exemplos que valem: m, 7, 7M, maj7, m7(b5), dim, sus4, add9, 6/9, 7(#9).',
      ambigua: 'Esta cifra pode ser lida de dois jeitos. Escreva {sugestoes}.',
      naoSuportado: 'O app não conhece "{trecho}". Escreva as alterações, como 7(b9,#5).',
      baixo: 'Não reconheci a nota do baixo "{trecho}". Depois da barra vai uma nota: C/E, D/F#.'
    },
    afinacao: {
      vazia: 'Digite as notas das cordas, da mais grave para a mais aguda.',
      nota: 'Não reconheci "{trecho}" como nota. Escreva, por exemplo, E2 A2 D3 G3 B3 E4.',
      oitavas: 'Coloque o número da oitava em todas as notas ou em nenhuma.',
      ordem: 'Não entendi o grupo "{trecho}". Separe as cordas com espaço; nas cordas duplas, escreva o par junto (G3G3).',
      limite: 'O app aceita até 18 cordas ou ordens.',
      faixa: 'A nota "{trecho}" está fora da faixa de um instrumento de cordas.'
    }
  },
  sobre: {
    titulo: 'Como o SaibaTudo Acordes funciona',
    intro: 'Tudo o que o app mostra é calculado na hora, no seu aparelho, a partir da afinação e da cifra. Não há banco de diagramas prontos nem inteligência artificial: por isso funciona com qualquer número de cordas e qualquer afinação.',
    versao: 'Versão {build}',
    conforto: {
      titulo: 'O que é uma posição confortável',
      texto: 'O app testa as combinações de casas ao alcance de uma mão e dá a cada uma um custo; as de menor custo aparecem primeiro. O alcance é medido em milímetros, não em casas: as casas ficam mais estreitas longe da pestana e em instrumentos de escala curta.',
      itens: [
        ({ dedos }) => `No máximo ${dedos} dedos; um dedo deitado (pestana) conta como um, mas custa mais do que um dedo comum.`,
        ({ conforto, abertura }) => `Abertura da mão: até ${conforto} mm é confortável, até ${abertura} mm é o limite. Acima disso a posição não aparece.`,
        'Cordas soltas ajudam; corda abafada no meio das outras custa caro, e nas pontas custa menos.',
        'A nota mais grave pesa: a tônica no baixo é o melhor, a não ser que a cifra peça outro baixo (C/E). Em afinações reentrantes, como a do ukulele, isso pesa pouco.',
        'Perto da pestana custa menos que no alto do braço, mas as primeiras posições mostradas cobrem regiões diferentes do braço.',
        'Toda posição só tem notas do acorde. Em acordes de quatro notas ou mais, a quinta justa pode faltar; quando o instrumento tem menos cordas que o acorde tem notas, o app avisa o que ficou de fora.'
      ]
    },
    tensao: {
      titulo: 'A conta de tensão das afinações',
      texto: 'A tensão de uma corda (T) depende da massa por metro (μ), do comprimento vibrante (L) e da frequência (f):',
      razao: 'Na mesma corda e no mesmo instrumento, μ e L não mudam: a tensão varia com o quadrado da frequência. Cada semitom multiplica a tensão por 2^(1/6):',
      tabelaLegenda: 'Variação de tensão por semitom',
      colSemitons: 'Semitons',
      colVariacao: 'Tensão',
      itens: [
        ({ descer }) => `Por padrão nenhuma corda sobe acima da afinação de referência, e nenhuma desce mais que ${descer} semitons.`,
        ({ subirTeto, descerTeto }) => `Você pode permitir subir até ${subirTeto} semitons e descer até ${descerTeto}; o app nunca passa disso.`,
        'As opções são ordenadas pela menor mudança total, preferindo as que têm todas as notas do acorde e o baixo do acorde na corda mais grave.',
        'O app mostra a variação em relação à referência, não a tensão em quilos: para isso seria preciso a massa de cada corda do seu encordoamento.'
      ]
    },
    notacao: {
      titulo: 'Notas e cifras',
      itens: [
        'As cifras são escritas em letras (C, D, E, F, G, A, B) em todos os idiomas. Os nomes das notas seguem o idioma, e você pode trocar nas configurações.',
        'Valem a escrita brasileira (C7M, Cm7(b5), C°) e a internacional (Cmaj7, Cm7b5, Cdim).',
        'C7+ é recusada porque tem dois sentidos (sétima maior ou quinta aumentada): escreva C7M ou C7(#5). C2 também: escreva Csus2 ou Cadd9.',
        'As oitavas seguem a notação científica: o dó central é C4 e o lá de 440 Hz é A4. A 6ª corda do violão é E2.',
        'Na notação alemã, H é si e B é si bemol.'
      ]
    },
    limites: {
      titulo: 'O que o app não faz',
      itens: [
        'Não ensina músicas e não tem letras nem cifras de músicas.',
        'A digitação sugerida é uma entre as possíveis: mãos e instrumentos variam.',
        'O conforto é um modelo, não uma medida: serve para ordenar as posições, não para dizer que uma é impossível para você.',
        'Não substitui a orientação de um luthier ou do fabricante sobre a tensão que o seu instrumento suporta.'
      ]
    },
    privacidade: {
      titulo: 'Privacidade',
      texto: 'Sem cadastro, sem anúncios, sem rastreamento e sem servidor: o app não envia nada. As preferências, o histórico e o seu banco de acordes ficam só neste navegador, e você pode apagar tudo nas configurações.'
    },
    licencas: {
      titulo: 'Licenças',
      itens: [
        'Fórmulas de acordes, afinações e digitações são fatos musicais; os diagramas são gerados pelo app.',
        'Fonte Poppins: SIL Open Font License 1.1.',
        'Nenhuma biblioteca de terceiros é carregada.'
      ]
    }
  }
};
