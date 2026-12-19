// Textos que a home cria em tempo de execução (home.js), por idioma da página (<html lang>). Os textos fixos da página vêm
// do build (src/portal/i18n/<idioma>.js). Mesmas chaves em todos os idiomas; pt-BR é a referência (o teste confere).
// Traduções en/es/de/fr por agente (12/10/2026); revisão por falante nativo pendente.
export const UI = {
  'pt-BR': {
    abrir: (n) => `Abrir ${n}`, play: 'Baixar na Google Play', emBreve: 'Em breve', repo: 'Repositório sugerido: ',
    tema: { SISTEMA: 'seguir o sistema', CLARO: 'claro', ESCURO: 'escuro' },
    temaAria: (r) => `Tema: ${r}. Toque para alternar entre sistema, claro e escuro.`,
    temaTitulo: (r) => `Tema: ${r}`, temaRot: { SISTEMA: 'Auto', CLARO: 'Claro', ESCURO: 'Escuro' },
    busca: {
      rotulo: 'Perguntar ou buscar em todos os apps SaibaTudo',
      placeholder: 'Ex.: H2O, IBS 2027, C - G - Am - F, king - man + woman…',
      ir: 'Ir ao app',
      dica: 'Roteamento 100% local no seu navegador — nada é enviado ao servidor.',
      detectado: (nome) => `Destino: ${nome}`,
      ambiguo: 'Escolha em qual app abrir sua consulta:',
      apps: { reforma: 'Reforma Tributária', quimica: 'Química', llms: 'LLMs', acordes: 'Acordes', acordesProg: 'Acordes (Progressão)', achavagaia: 'AchaVagaAI' },
      exemplos: ['IBS 2027', 'massa molar H2O', 'C - G - Am - F', 'king - man + woman'],
    },
  },
  en: {
    abrir: (n) => `Open ${n}`, play: 'Get it on Google Play', emBreve: 'Coming soon', repo: 'Suggested repository: ',
    tema: { SISTEMA: 'follow the system', CLARO: 'light', ESCURO: 'dark' },
    temaAria: (r) => `Theme: ${r}. Tap to switch between system, light and dark.`,
    temaTitulo: (r) => `Theme: ${r}`, temaRot: { SISTEMA: 'Auto', CLARO: 'Light', ESCURO: 'Dark' },
    busca: {
      rotulo: 'Ask or search across all SaibaTudo apps',
      placeholder: 'e.g. H2O, IBS 2027, C - G - Am - F, king - man + woman…',
      ir: 'Open app',
      dica: '100% local routing in your browser — nothing is sent to a server.',
      detectado: (nome) => `Destination: ${nome}`,
      ambiguo: 'Choose which app to open your query in:',
      apps: { reforma: 'Tax Reform', quimica: 'Chemistry', llms: 'LLMs', acordes: 'Chords', acordesProg: 'Chords (Progression)', achavagaia: 'AchaVagaAI' },
      exemplos: ['IBS 2027', 'molar mass H2O', 'C - G - Am - F', 'king - man + woman'],
    },
  },
  es: {
    abrir: (n) => `Abrir ${n}`, play: 'Descargar en Google Play', emBreve: 'Próximamente', repo: 'Repositorio sugerido: ',
    tema: { SISTEMA: 'seguir el sistema', CLARO: 'claro', ESCURO: 'oscuro' },
    temaAria: (r) => `Tema: ${r}. Toca para alternar entre sistema, claro y oscuro.`,
    temaTitulo: (r) => `Tema: ${r}`, temaRot: { SISTEMA: 'Auto', CLARO: 'Claro', ESCURO: 'Oscuro' },
    busca: {
      rotulo: 'Preguntar o buscar en todas las apps de SaibaTudo',
      placeholder: 'Ej.: H2O, IBS 2027, C - G - Am - F, king - man + woman…',
      ir: 'Ir a la app',
      dica: 'Enrutamiento 100% local en tu navegador — nada se envía a un servidor.',
      detectado: (nome) => `Destino: ${nome}`,
      ambiguo: 'Elige en qué app abrir tu consulta:',
      apps: { reforma: 'Reforma Tributaria', quimica: 'Química', llms: 'LLMs', acordes: 'Acordes', acordesProg: 'Acordes (Progresión)', achavagaia: 'AchaVagaAI' },
      exemplos: ['IBS 2027', 'masa molar H2O', 'C - G - Am - F', 'king - man + woman'],
    },
  },
  de: {
    abrir: (n) => `${n} öffnen`, play: 'Bei Google Play laden', emBreve: 'Demnächst', repo: 'Vorgeschlagenes Repository: ',
    tema: { SISTEMA: 'dem System folgen', CLARO: 'hell', ESCURO: 'dunkel' },
    temaAria: (r) => `Design: ${r}. Tippen Sie, um zwischen System, Hell und Dunkel zu wechseln.`,
    temaTitulo: (r) => `Design: ${r}`, temaRot: { SISTEMA: 'Auto', CLARO: 'Hell', ESCURO: 'Dunkel' },
    busca: {
      rotulo: 'In allen SaibaTudo-Apps fragen oder suchen',
      placeholder: 'z. B. H2O, IBS 2027, C - G - Am - F, king - man + woman…',
      ir: 'App öffnen',
      dica: '100% lokales Routing im Browser — nichts wird an einen Server gesendet.',
      detectado: (nome) => `Ziel: ${nome}`,
      ambiguo: 'Wählen Sie die App für Ihre Anfrage:',
      apps: { reforma: 'Steuerreform', quimica: 'Chemie', llms: 'LLMs', acordes: 'Akkorde', acordesProg: 'Akkorde (Folge)', achavagaia: 'AchaVagaAI' },
      exemplos: ['IBS 2027', 'molare Masse H2O', 'C - G - Am - F', 'king - man + woman'],
    },
  },
  zh: {
    abrir: (n) => `打开 ${n}`, play: '在 Google Play 下载', emBreve: '即将推出', repo: '建议的仓库：',
    tema: { SISTEMA: '跟随系统', CLARO: '浅色', ESCURO: '深色' },
    temaAria: (r) => `主题：${r}。点按可在系统、浅色和深色之间切换。`,
    temaTitulo: (r) => `主题：${r}`, temaRot: { SISTEMA: '自动', CLARO: '浅色', ESCURO: '深色' },
    busca: {
      rotulo: '在所有 SaibaTudo 应用中提问或搜索',
      placeholder: '例如：H2O、IBS 2027、C - G - Am - F、king - man + woman…',
      ir: '打开应用',
      dica: '在浏览器内 100% 本地路由 — 不会向服务器发送任何内容。',
      detectado: (nome) => `目标应用：${nome}`,
      ambiguo: '请选择打开此查询的应用：',
      apps: { reforma: '巴西税制改革', quimica: '化学', llms: '大语言模型', acordes: '和弦', acordesProg: '和弦进行', achavagaia: 'AchaVagaAI' },
      exemplos: ['IBS 2027', 'H2O 摩尔质量', 'C - G - Am - F', 'king - man + woman'],
    },
  },
  fr: {
    abrir: (n) => `Ouvrir ${n}`, play: 'Télécharger sur Google Play', emBreve: 'Bientôt', repo: 'Dépôt suggéré : ',
    tema: { SISTEMA: 'suivre le système', CLARO: 'clair', ESCURO: 'sombre' },
    temaAria: (r) => `Thème : ${r}. Touchez pour alterner entre système, clair et sombre.`,
    temaTitulo: (r) => `Thème : ${r}`, temaRot: { SISTEMA: 'Auto', CLARO: 'Clair', ESCURO: 'Sombre' },
    busca: {
      rotulo: 'Poser une question ou chercher dans toutes les apps SaibaTudo',
      placeholder: 'Ex. : H2O, IBS 2027, C - G - Am - F, king - man + woman…',
      ir: 'Ouvrir l’app',
      dica: 'Routage 100% local dans votre navigateur — rien n’est envoyé à un serveur.',
      detectado: (nome) => `Destination : ${nome}`,
      ambiguo: 'Choisissez l’application pour ouvrir votre recherche :',
      apps: { reforma: 'Réforme fiscale', quimica: 'Chimie', llms: 'LLMs', acordes: 'Accords', acordesProg: 'Accords (Progression)', achavagaia: 'AchaVagaAI' },
      exemplos: ['IBS 2027', 'masse molaire H2O', 'C - G - Am - F', 'king - man + woman'],
    },
  }
};

/** Aviso mostrado só na página em português a quem navega em outro idioma da home (texto no idioma oferecido). */
export const AVISO = {
  en: { texto: 'This page is also available in English', fechar: 'Dismiss' },
  es: { texto: 'Esta página también está disponible en español', fechar: 'Cerrar' },
  de: { texto: 'Diese Seite gibt es auch auf Deutsch', fechar: 'Schließen' },
  fr: { texto: 'Cette page est aussi disponible en français', fechar: 'Fermer' },
  zh: { texto: '本页也有中文版', fechar: '关闭' }
};
