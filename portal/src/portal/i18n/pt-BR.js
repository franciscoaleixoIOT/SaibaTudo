// Catálogo de referência da home (português do Brasil): toda chave existe aqui; os outros idiomas são conferidos contra este.
// Valores são fragmentos de HTML confiáveis (só <strong>, <em> e <a> com os mesmos atributos em todos os idiomas).
// {num:chave} vira <span data-num="chave">número no formato do idioma</span>, com o número de NUMEROS_QUIMICA (apps.js).
// Nunca traduzir as marcas: "SaibaTudo", "SaibaTudo — Eleições 2026", "SaibaTudo — Química", "SaibaTudo — LLMs", "SaibaTudo — Acordes", "AchaVagaAI", "PubChem", "Wikidata".
export default {
  idioma: 'pt-BR',
  nomeNativo: 'Português (Brasil)',
  ogLocale: 'pt_BR',
  revisao: 'original',
  meta: {
    titulo: 'SaibaTudo — Informação verificada: Eleições 2026 e Química',
    descricao: 'SaibaTudo: aplicativos independentes, de código aberto e sem anúncios. Eleições 2026: candidaturas, pesquisas registradas, regras e resultados com dados abertos do TSE. Química: tabela periódica, compostos com estrutura 2D, calculadoras com passo a passo e segurança química com dados abertos.',
    ogDescricao: 'Aplicativos independentes e de código aberto. Eleições 2026 com dados abertos do TSE; Química com tabela periódica, compostos, calculadoras e segurança química a partir de fontes abertas.',
    ogImagemAlt: 'Símbolo SaibaTudo: lupa com marca de verificação',
    twitterDescricao: 'Aplicativos independentes e de código aberto, com dados oficiais e abertos e sem anúncios: Eleições 2026 e Química.'
  },
  topo: {
    pular: 'Ir para o conteúdo',
    marcaAria: 'SaibaTudo — página inicial',
    navAria: 'Principal',
    apps: 'Apps',
    telegram: 'Telegram',
    instalar: 'Instalar',
    projeto: 'Projeto público',
    temaAria: 'Tema: seguir o sistema. Toque para alternar entre sistema, claro e escuro.',
    temaAuto: 'Auto'
  },
  idiomas: { rotulo: 'Idioma' },
  hero: {
    logoAlt: 'SaibaTudo — Informação cívica verificada',
    titulo: 'Informação cívica verificada',
    sub: 'Aplicativos independentes, de código aberto e sem anúncios, que reúnem dados oficiais e abertos — das eleições à química — para você consultar os fatos e decidir por conta própria.',
    abrirReforma: 'Abrir app Reforma Tributária',
    abrirEleicoes: 'Abrir app Eleições 2026',
    abrirQuimica: 'Abrir app Química',
    abrirLLMs: 'Abrir app LLMs',
    abrirAcordes: 'Abrir app Acordes',
    abrirAchaVagaIA: 'Abrir o AchaVagaAI',
    abrirSaibaPreco: 'Abrir o SaibaPreço'
  },
  apps: { titulo: 'Nossos apps' },
  reforma: {
    selo: 'Reforma Tributária — EC 132, LC 214/2025 e LC 227/2026',
    nome: 'SaibaTudo — Reforma Tributária',
    descricao: 'Simulador IBS/CBS/IS (2026–2033) e consulta verificada às tabelas oficiais da Receita Federal (cClassTrib, CST, NCM, NBS e Anexos da LC 214/2025). Pergunte em linguagem natural em 5 idiomas: o motor local responde com dados oficiais assinados e cita a base legal.',
    vantagens: [
      'Simulador determinístico IBS, CBS e Imposto Seletivo (2026–2033), com transição anual, Split Payment e Cashback do CadÚnico',
      'Tabelas oficiais da Receita Federal (base MIT): 25 CST, 202 cClassTrib, 15 Anexos da LC 214/2025, 1.135 NCMs beneficiadas e 1.237 códigos NBS',
      'Acompanhamento automático de normas do Senado Federal, Câmara dos Deputados e Comitê Gestor do IBS (CG-IBS)',
      'Funciona offline com pacote assinado digitalmente (ECDSA P-256), sem anúncios e sem cadastro'
    ],
    abrir: 'Abrir app Reforma Tributária',
    nota: 'Caráter informativo: não substitui contador, advogado tributarista ou consulta formal à Receita Federal. Interface em 5 idiomas.'
  },
  eleicoes: {
    selo: 'Eleições Gerais 2026',
    nome: 'SaibaTudo — Eleições 2026',
    apenasPortugues: '',
    descricao: 'Consulte candidaturas, pesquisas registradas, regras e resultados com dados abertos do TSE. Pergunte em linguagem natural: o assistente local responde somente com dados oficiais, cita a fonte e não recomenda candidatos.',
    vantagens: [
      'Candidaturas por cargo e estado, em ordem fixa (cargo, estado e número)',
      'Situação oficial do registro — não é certidão de "Ficha Limpa"',
      'Pesquisas registradas no TSE e simulador educativo da urna',
      'Funciona offline e atualiza com dados verificados por assinatura digital'
    ],
    abrir: 'Abrir app Eleições 2026',
    telegram: 'Bot no Telegram',
    play: 'Baixar na Google Play',
    emBreve: 'em breve',
    playNota: 'A versão para Android na Google Play ainda não foi publicada. Enquanto isso, use o app web: ele pode ser instalado e funciona offline.'
  },
  quimica: {
    selo: 'Química geral — do ensino médio à graduação',
    nome: 'SaibaTudo — Química',
    descricao: 'Tabela periódica, compostos e calculadoras com dados abertos e verificados. Pergunte em português — por exemplo, “massa molar da água” ou “pH de HCl 0,01 mol/L” — e a resposta sai dos dados, com a fonte de cada número e o passo a passo dos cálculos.',
    vantagens: [
      'Tabela periódica interativa com os {num:elementos} elementos e suas propriedades (massa atômica, eletronegatividade, raio, energia de ionização, fusão e ebulição)',
      '{num:compostos} compostos com fórmula, massa molar, nome IUPAC e estrutura desenhada em 2D; {num:compostosComGhsHarmonizado} com os perigos oficiais do rótulo (GHS)',
      'Calculadoras com passo a passo: massa molar, balanceamento de equações, estequiometria, concentração e diluição, pH, gás ideal e conversão de unidades',
      'Fontes abertas citadas em cada resposta: PubChem, Wikidata, CODATA, ChEBI, Wikipédia e Wikilivros',
      'Segurança em primeiro lugar: pedidos perigosos são recusados e os riscos de cada substância aparecem na ficha'
    ],
    abrir: 'Abrir app Química',
    telegram: 'Bot no Telegram',
    nota: 'Funciona offline e nada sai do seu aparelho. A versão para Android está em preparação; enquanto isso, o app web pode ser instalado.'
  },
  llms: {
    selo: 'Modelos de linguagem — do vetor de palavra ao transformer',
    nome: 'SaibaTudo — LLMs',
    descricao: 'Entenda como um modelo de linguagem funciona num gráfico 3D interativo: escolha palavras, o app projeta os vetores do GloVe em três eixos, faz aritmética de vetores (king − man + woman ≈ queen) e mostra vizinhos e produto escalar. Seis lições curtas e um assistente em seis idiomas, inclusive chinês.',
    vantagens: [
      '100 mil vetores de palavras do GloVe (Stanford, licença PDDL), calculados no seu aparelho e verificados por assinatura digital',
      'Explorador 3D: as 3 dimensões de maior variância ou PCA, analogias, vizinhos e a direção do plural',
      'Seis lições de autoria própria: tokens, embeddings, atenção, camadas, softmax e temperatura',
      'IA na nuvem opcional, que só explica, rotulada com o nome do modelo e verificada: nenhum número vem do modelo'
    ],
    abrir: 'Abrir app LLMs',
    telegram: 'Bot no Telegram',
    nota: 'Funciona offline e nada sai do seu aparelho sem o seu toque. Interface em seis idiomas; as palavras são em inglês (o idioma do GloVe), com exemplos traduzidos pelo glossário.'
  },
  acordes: {
    selo: 'Música — acordes em qualquer instrumento de cordas',
    nome: 'SaibaTudo — Acordes',
    descricao: 'Diagramas de acordes para qualquer instrumento de cordas, em qualquer afinação: escolha ou digite a afinação, digite a cifra e veja as posições, da mais confortável para a menos. Violão, cavaquinho, viola caipira, bandolim, ukulele, banjo e o que mais você afinar.',
    vantagens: [
      'Qualquer número de cordas, cordas duplas e afinações reentrantes; as posições são calculadas, não copiadas de tabela',
      'Afinações abertas para um acorde sem forçar as cordas: por padrão nenhuma sobe acima da afinação de referência, e o app mostra a variação de tensão de cada uma',
      'Identifica o acorde pelas casas e guarda o seu banco de acordes no navegador',
      'As contas são feitas no aparelho, sem cadastro e sem anúncios; funciona offline. A explicação por IA é opcional e só envia afinação e acordes'
    ],
    abrir: 'Abrir app Acordes',
    nota: 'Nada sai do seu aparelho. Interface em cinco idiomas (português, inglês, espanhol, alemão e francês); as cifras ficam em letras em todos.'
  },
  saibapreco: {
    selo: 'Preços — quanto custava, ano a ano',
    emTeste: 'em teste',
    apenasPortugues: '',
    nome: 'SaibaTudo — SaibaPreço',
    descricao: 'Veja o preço de um produto ao longo dos anos, com a inflação e a mudança de tamanho já descontadas: dá para saber se o preço subiu ou se foi a embalagem que encolheu.',
    vantagens: [
      'Histórico dos combustíveis desde 2001, com os preços pesquisados pela ANP',
      'Estima quanto um produto custava em cada ano, pela inflação oficial do tipo dele, sempre marcado como estimativa',
      'Compara os preços que você anotou, mesmo com tamanhos diferentes',
      'Sem cadastro e sem anúncios'
    ],
    abrir: 'Abrir o SaibaPreço',
    nota: 'Versão de teste: a lista de produtos com histórico ainda é pequena e vai crescer.'
  },
  achavagaia: {
    selo: 'Carreira — currículo ATS, vagas oficiais e IA privada',
    nome: 'AchaVagaAI',
    descricao: 'Assistente pessoal de carreira: monte ou importe seu currículo (.docx, .pdf, LinkedIn .zip ou JSON), rode diagnóstico ATS no aparelho com IA especializada sem invenção, consulte vagas oficiais (Adzuna Brasil e canais diretos) e treine entrevistas.',
    vantagens: [
      'Diagnóstico ATS local + importação offline de Word (.docx), PDF e LinkedIn (.zip) com preenchimento automático',
      'IA especializada privada (SaibaTudo AchaVagaAI) ou sua chave BYOK, verificada contra invenção de dados e em pt-BR, en e es',
      'Feed oficial de vagas (Adzuna Brasil) + busca nos canais oficiais (LinkedIn, Catho, Indeed, Gupy e outros) com aderência local',
      'Bot @AchaVagaAibot com simulador de entrevista STAR, guarda LGPD e biblioteca de prompts anonimizados'
    ],
    abrir: 'Abrir o AchaVagaAI',
    telegram: 'Bot no Telegram',
    nota: 'Privacidade: seu currículo fica 100% no aparelho e nada sai sem o seu toque. Interface e IA em português, inglês e espanhol.'
  },
  telegram: {
    titulo: 'Bots e Mini Apps no Telegram',
    intro: 'Consulte o SaibaTudo direto no Telegram — pelo chat ou abrindo os aplicativos como Mini App sem instalar nada.',
    hubTitulo: '@SaibaTudoNetBot — Portal inteligente',
    hubTexto: 'Um só ponto de entrada: pergunte sobre química, LLMs, eleições ou busca de vagas direto no chat e o bot direciona automaticamente para o aplicativo certo.',
    hubBotao: 'Abrir @SaibaTudoNetBot',
    especialistasTitulo: 'Bots especialistas por aplicativo',
    nota: 'Os mesmos dados assinados do site; no AchaVagaAI, dados pessoais de currículo continuam 100% no seu aparelho via Mini App.'
  },
  confianca: {
    titulo: 'Por que confiar',
    pilares: [
      { titulo: 'Dados oficiais e abertos', texto: 'Eleições: arquivos abertos do TSE. Química: PubChem, Wikidata, CODATA e textos abertos. Cada resposta traz a fonte; nada é simulado ou inventado.' },
      { titulo: 'Neutro, independente e seguro', texto: 'Sem vínculo com o TSE, o governo ou partidos: não indicamos, comparamos nem prevemos candidatos. Em química, pedidos perigosos são recusados.' },
      { titulo: 'Aberto e sem anúncios', texto: 'Eleições 2026, Química e LLMs têm código aberto sob licença MIT, auditável por qualquer pessoa; o AchaVagaAI e o SaibaPreço mantêm código privado por enquanto. Sem anúncios e sem cadastro para consultar.' }
    ]
  },
  instalar: {
    titulo: 'Instale no seu aparelho',
    intro: 'Os apps Eleições 2026 e Química são PWAs: funcionam no navegador e podem ser instalados como aplicativo, inclusive para uso offline com os dados já carregados. Abra o app e use o botão <strong>Instalar app</strong>, ou siga o passo a passo do seu aparelho.',
    android: {
      titulo: 'Android',
      passos: [
        'Abra o app (Eleições 2026 ou Química) no Chrome ou Edge.',
        'Toque em <strong>Instalar app</strong> (ou no menu ⋮ → <em>Instalar aplicativo</em> / <em>Adicionar à tela inicial</em>).',
        'Google Play: em breve para os dois apps.'
      ]
    },
    ios: {
      titulo: 'iPhone e iPad',
      passos: [
        'Abra o app (Eleições 2026 ou Química) no Safari.',
        'Toque em <strong>Compartilhar</strong> (quadrado com seta para cima).',
        'Escolha <strong>Adicionar à Tela de Início</strong> e confirme.'
      ]
    },
    desktop: {
      titulo: 'Windows, Mac e Linux',
      passos: [
        'Abra o app (Eleições 2026 ou Química) no Chrome ou Edge.',
        'Clique no botão <strong>Instalar app</strong> ou no ícone de instalação na barra de endereço.',
        'O app abre em janela própria, como qualquer programa.'
      ]
    },
    abrirReforma: 'Abrir app Reforma Tributária',
    abrirEleicoes: 'Abrir app Eleições 2026',
    abrirQuimica: 'Abrir app Química',
    abrirLLMs: 'Abrir app LLMs',
    abrirAcordes: 'Abrir app Acordes',
    abrirAchavaga: 'Abrir AchaVagaAI',
    portal: 'Instalar o portal SaibaTudo'
  },
  projeto: {
    titulo: 'Projeto público',
    codigo: {
      titulo: 'Código aberto (MIT)',
      texto: 'Em Eleições 2026, Química e LLMs, todo o código — site, app web, app Android, pipeline de dados e modelo de IA — é público e auditável. O AchaVagaAI e o SaibaPreço mantêm o repositório privado por enquanto.'
    },
    fontes: {
      titulo: 'Fontes oficiais',
      reforma: 'Reforma Tributária: legislação federal em domínio público (EC 132/2023, LC 214/2025, LC 227/2026), base oficial da <a href="https://github.com/ReceitaFederal/calculadora-rtc-regime-regular" target="_blank" rel="noopener noreferrer">Receita Federal (MIT)</a> e APIs do Senado, Câmara e IBGE.',
      eleicoes: 'Eleições: <a href="https://dadosabertos.tse.jus.br/" target="_blank" rel="noopener noreferrer">Portal de Dados Abertos do TSE</a>, licença CC BY 4.0; em caso de divergência, vale sempre o site oficial do TSE.',
      quimica: 'Química: PubChem (domínio público), Wikidata (CC0), CODATA/NIST, ChEBI (CC BY 4.0), Wikipédia e Wikilivros (CC BY-SA 4.0); a página “Sobre os dados” do app lista versão e licença de cada fonte.',
      llms: 'LLMs: vetores GloVe 6B (Universidade Stanford, licença PDDL 1.0); textos das lições de autoria do projeto, com referências acadêmicas.',
      acordes: 'Acordes: digitações, intervalos e tensão calculados determinísticamente no aparelho; acervo de 25 músicas em domínio público.',
      achavaga: 'AchaVagaAI: feed oficial de vagas (Adzuna Brasil) e links diretos para portais oficiais de emprego, com análise local do currículo.',
      saibapreco: 'SaibaPreço: preços de combustíveis da ANP e inflação oficial do IBGE (IPCA).',
      link: 'Sobre os dados: versão, fontes e limitações'
    },
    neutralidade: {
      titulo: 'Neutralidade e independência',
      texto: 'O SaibaTudo é independente: não tem vínculo com o TSE, com o governo ou com partidos. Listas seguem ordem fixa (cargo, estado e número) e nunca ranqueiam candidatos.'
    },
    correcoes: {
      titulo: 'Canal de correções',
      texto: 'Encontrou um erro? Abra uma <em>issue</em> pública no GitHub ou use o botão "Relatar problema" no app. Corrigimos com transparência.',
      link: 'Abrir uma issue no GitHub'
    }
  },
  breve: {
    titulo: 'Em breve',
    noscript: 'Novos apps SaibaTudo serão anunciados aqui.'
  },
  rodape: {
    navAria: 'Rodapé',
    privacidade: 'Privacidade',
    dados: 'Sobre os dados',
    github: 'GitHub',
    texto: 'SaibaTudo é independente, apartidário e não tem vínculo com o TSE, com o governo ou com partidos. Dados eleitorais: Tribunal Superior Eleitoral — Portal de Dados Abertos, licença CC BY 4.0. Dados de química: PubChem, Wikidata, CODATA/NIST, ChEBI, Wikipédia e Wikilivros. Código de Eleições 2026 e Química sob licença MIT.'
  }
};
