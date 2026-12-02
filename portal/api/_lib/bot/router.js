// Hub e Roteador Inteligente do @SaibaTudoNetBot (Opção 1).
// Autocontido em portal/ (regra 1 do monorepo: zero imports de apps/*).
// Classifica perguntas nos 4 domínios (Química, LLMs, Eleições 2026, AchaVagaAI), aplica guarda LGPD antes de qualquer
// encaminhamento e consulta o endpoint interno do app especialista via X-SaibaTudo-Consulta: 1 (autenticado por segredo).
import { timingSafeEqual } from 'node:crypto';

export const API_TELEGRAM = 'https://api.telegram.org';
export const CABECALHO_SEGREDO = 'x-telegram-bot-api-secret-token';
export const CABECALHO_CONSULTA = 'x-saibatudo-consulta';
const ESPERA_RETENTATIVA_MS = 500;
const CONSULTA_TIMEOUT_MS = 18_000;

export const APPS_BOT = Object.freeze({
  quimica: {
    id: 'quimica',
    nome: 'SaibaTudo Química',
    bot: '@SaibaTudoQuimicaNetBot',
    botUrl: 'https://t.me/SaibaTudoQuimicaNetBot',
    appUrl: 'https://saibatudo.net/quimica/',
    endpointPadrao: 'https://saibatudo.net/quimica/api/bot/telegram',
    envUrl: 'BOT_URL_QUIMICA',
    envSecret: 'BOT_SECRET_QUIMICA',
  },
  llms: {
    id: 'llms',
    nome: 'SaibaTudo LLMs',
    bot: '@SaibaTudoLLMNetBot',
    botUrl: 'https://t.me/SaibaTudoLLMNetBot',
    appUrl: 'https://saibatudo.net/llms/',
    endpointPadrao: 'https://saibatudo.net/llms/api/bot/telegram',
    envUrl: 'BOT_URL_LLMS',
    envSecret: 'BOT_SECRET_LLMS',
  },
  eleicoes: {
    id: 'eleicoes',
    nome: 'SaibaTudo Eleições 2026',
    bot: '@SaibaTudoEleicoesNetBot',
    botUrl: 'https://t.me/SaibaTudoEleicoesNetBot',
    appUrl: 'https://saibatudo.net/eleicoes2026/',
    endpointPadrao: 'https://saibatudo.net/api/bot/telegram',
    envUrl: 'BOT_URL_ELEICOES',
    envSecret: 'BOT_SECRET_ELEICOES',
  },
  achavagaia: {
    id: 'achavagaia',
    nome: 'AchaVagaAI',
    bot: '@AchaVagaAibot',
    botUrl: 'https://t.me/AchaVagaAibot',
    appUrl: 'https://saibatudo.net/achavagaia/',
    endpointPadrao: 'https://saibatudo.net/achavagaia/api/bot/telegram',
    envUrl: 'BOT_URL_ACHAVAGAIA',
    envSecret: 'BOT_SECRET_ACHAVAGAIA',
  },
});

const RX_PII = [
  /[\p{L}\p{N}_.+-]+@[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+/u,
  /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/,
  /(?:\+55\s?)?(?<!\d)\(?\d{2}\)?\s?9?\d{4}-?\d{4}(?!\d)/,
  /(?<!\d)\d{5}-\d{3}(?!\d)/,
];

export const contemDadoPessoal = (texto) => RX_PII.some((rx) => rx.test(String(texto ?? '')));

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const REGRAS_DOMINIO = [
  {
    dominio: 'quimica',
    padroes: [
      /\b(quimica|tabela periodica|massa molar|massa atomica|numero atomico|eletronegatividade|configuracao eletronica|estequiometria|balancear|balanceamento|entalpia|equilibrio quimico|constante de equilibrio|nox|numero de oxidacao|gas ideal|molaridade|diluicao|solubilidade|ponto de fusao|ponto de ebulicao|ghs|pictograma|ficha de seguranca|acido|base|sal|oxido|molecula|composto|elemento quimico|ph|poh|pka|mol\/l|g\/mol|iupac|pubchem|isomero|ligacao covalente|ligacao ionica)\b/,
      /\b(h2o|nacl|hcl|h2so4|naoh|co2|nh3|ch4|kcl|caco3|fe2o3|o2|n2|h2|cl2|c6h12o6|hno3|h3po4|ch3cooh|kmnO4)\b/i,
      /\b(hidrogenio|helio|litio|carbono|nitrogenio|oxigenio|fluor|sodio|magnesio|aluminio|silicio|fosforo|enxofre|cloro|potassio|calcio|ferro|cobre|zinco|prata|ouro|mercurio|chumbo|uranio|etanol|metanol|acetona|benzeno|amonia|glicose|agua oxigenada|bicarbonato)\b/,
    ],
  },
  {
    dominio: 'llms',
    padroes: [
      /\b(llm|llms|modelo de linguagem|modelos de linguagem|embedding|embeddings|vetor de palavra|vetores de palavras|glove|word2vec|transformer|transformers|atencao|self-attention|token|tokens|tokenizacao|softmax|temperatura|camada mlp|parametros|cosseno|similaridade de cosseno|produto escalar|pca|analogia|vizinhos de|proximo token|king\s*-\s*man|rei\s*-\s*homem)\b/,
    ],
  },
  {
    dominio: 'eleicoes',
    padroes: [
      /\b(eleicao|eleicoes|tse|presidente|presidencia|governador|governadora|senador|senadora|deputado|deputada|candidato|candidata|candidaturas|urna|votar|voto|apuracao|segundo turno|primeiro turno|2o turno|1o turno|partido|coligacao|pesquisa eleitoral|pesquisas registradas|titulo de eleitor|zona eleitoral|secao eleitoral|justificativa|ficha limpa|plano de governo|patrimonio declarado|em quem devo votar)\b/,
    ],
  },
  {
    dominio: 'achavagaia',
    padroes: [
      /\b(achavaga|achavagaai|vaga|vagas|emprego|empregos|curriculo|curriculum|cv|linkedin|gupy|catho|indeed|recrutador|recrutadora|entrevista|candidatura de emprego|ats|triagem de curriculo|carta de apresentacao|negociar salario|negociar proposta|transicao de carreira|portfolio|prompt de carreira|home office|trabalho remoto)\b/,
    ],
  },
];

/** Classifica a pergunta no domínio mais provável ('quimica'|'llms'|'eleicoes'|'achavagaia'|null). */
export function classificarDominio(texto) {
  const s = norm(texto);
  if (!s) return null;
  const pontos = { quimica: 0, llms: 0, eleicoes: 0, achavagaia: 0 };
  for (const r of REGRAS_DOMINIO) {
    for (const rx of r.padroes) {
      if (rx.test(s) || rx.test(String(texto))) pontos[r.dominio] += 1;
    }
  }
  const ordenado = Object.entries(pontos).sort((a, b) => b[1] - a[1]);
  return ordenado[0][1] > 0 ? ordenado[0][0] : null;
}

export function lerConfigTelegram(env = process.env) {
  const ids = String(env.BOT_TELEGRAM_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return {
    ativo: (env.BOT_ENABLED ?? '').trim() === '1',
    token: (env.BOT_TELEGRAM_TOKEN ?? '').trim(),
    segredo: (env.BOT_TELEGRAM_SECRET ?? '').trim(),
    ids: new Set(ids),
  };
}

export const idAutorizado = (ids, remetenteId) => Boolean(ids && ids.size > 0 && (ids.has('*') || ids.has(String(remetenteId))));

export function verificarSegredo(request, segredo) {
  if (!segredo) return false;
  const recebido = request.headers.get(CABECALHO_SEGREDO);
  if (typeof recebido !== 'string') return false;
  const a = Buffer.from(recebido, 'utf8');
  const b = Buffer.from(segredo, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

const idStr = (v) => (v === undefined || v === null ? null : String(v));

export function lerUpdate(update) {
  if (!update || typeof update !== 'object' || !Number.isInteger(update.update_id)) return null;
  const eventoId = `tg:${update.update_id}`;
  const m = update.message;
  if (m && typeof m === 'object' && typeof m.text === 'string' && m.chat?.type === 'private' && m.from?.id != null) {
    return { canal: 'telegram', remetenteId: idStr(m.from.id), conversaId: idStr(m.chat.id), texto: m.text, acao: null, idioma: m.from.language_code ?? 'pt-BR', eventoId, callbackId: null };
  }
  const cb = update.callback_query;
  if (cb && typeof cb === 'object' && typeof cb.data === 'string' && cb.from?.id != null && cb.message?.chat?.id != null) {
    return { canal: 'telegram', remetenteId: idStr(cb.from.id), conversaId: idStr(cb.message.chat.id), texto: null, acao: cb.data, idioma: cb.from.language_code ?? 'pt-BR', eventoId, callbackId: idStr(cb.id) };
  }
  return null;
}

export const textoSemHtml = (html) => String(html ?? '').replace(/<\/?[a-z]+[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export function tecladoInline(botoes) {
  if (!Array.isArray(botoes) || !botoes.length) return undefined;
  const paraBtn = (b) => {
    if (b.webApp) return { text: b.rotulo, web_app: { url: b.webApp } };
    if (b.url) return { text: b.rotulo, url: b.url };
    return { text: b.rotulo, callback_data: b.acao };
  };
  return {
    inline_keyboard: botoes.map((item) => (Array.isArray(item) ? item.map(paraBtn) : [paraBtn(item)])),
  };
}

export function criarClienteTelegram({ token, fetchFn = (...a) => globalThis.fetch(...a), esperar = (ms) => new Promise((r) => setTimeout(r, ms)), log = () => {} }) {
  async function chamar(metodo, corpo) {
    try {
      const r = await fetchFn(`${API_TELEGRAM}/bot${token}/${metodo}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      return r.ok ? { ok: true, status: r.status } : { ok: false, status: r.status };
    } catch {
      return { ok: false, status: 0 };
    }
  }
  return {
    async enviar(chatId, html, { botoes = [] } = {}) {
      const corpo = { chat_id: chatId, text: html, parse_mode: 'HTML', disable_web_page_preview: true };
      const teclado = tecladoInline(botoes);
      if (teclado) corpo.reply_markup = teclado;
      let ultimo = { ok: false, status: 0 };
      for (let t = 0; t < 2; t++) {
        if (t > 0) await esperar(ESPERA_RETENTATIVA_MS);
        ultimo = await chamar('sendMessage', corpo);
        if (ultimo.ok) return true;
        if (ultimo.status === 400) break;
      }
      if (ultimo.status === 400) {
        const { parse_mode: _ign, ...simples } = corpo;
        simples.text = textoSemHtml(html);
        ultimo = await chamar('sendMessage', simples);
        if (ultimo.ok) return true;
      }
      log({ evt: 'bot_envio_falhou', status: ultimo.status });
      return false;
    },
    async responderCallback(callbackId, texto = '') {
      return (await chamar('answerCallbackQuery', { callback_query_id: callbackId, text: texto })).ok;
    },
  };
}

export function respostaMenuPortal() {
  const html = [
    '🌐 <b>SaibaTudo — Portal (@SaibaTudoNetBot)</b>',
    'Informação verificada, dados abertos e aplicativos independentes sem anúncios.',
    '',
    '<b>Pergunte direto aqui</b> (eu encaminho automaticamente para o especialista certo) ou abra um dos nossos bots:',
    '• 🧪 <b>Química</b> (@SaibaTudoQuimicaNetBot) — tabela periódica, compostos, cálculos e GHS',
    '• 🧠 <b>LLMs</b> (@SaibaTudoLLMNetBot) — embeddings GloVe, tokens, atenção e analogias',
    '• 🗳️ <b>Eleições 2026</b> (@SaibaTudoEleicoesNetBot) — dados oficiais do TSE, 100% apartidário',
    '• 💼 <b>AchaVagaAI</b> (@AchaVagaAibot) — vagas oficiais, /entrevista e currículo privado',
    '',
    '💡 <i>Experimente perguntar: "massa molar da água", "king - man + woman", "quem disputa a Presidência?" ou "vagas python remoto".</i>',
  ].join('\n');
  const botoes = [
    { rotulo: '🌐 Abrir Portal SaibaTudo (Mini App)', webApp: 'https://saibatudo.net/' },
    [
      { rotulo: '🧪 Química', url: APPS_BOT.quimica.botUrl },
      { rotulo: '🧠 LLMs', url: APPS_BOT.llms.botUrl },
    ],
    [
      { rotulo: '🗳️ Eleições 2026', url: APPS_BOT.eleicoes.botUrl },
      { rotulo: '💼 AchaVagaAI', url: APPS_BOT.achavagaia.botUrl },
    ],
  ];
  return { partes: [html], botoes, motivo: 'menu' };
}

/** Consulta o endpoint do app especialista via X-SaibaTudo-Consulta: 1 (timeout controlado, sem lançar). */
export async function consultarEspecialista(dominio, { texto, conversaId, idioma }, { env, fetchFn }) {
  const app = APPS_BOT[dominio];
  if (!app) return null;
  const e = env();
  const segredo = String(e[app.envSecret] ?? '').trim();
  const url = String(e[app.envUrl] ?? app.endpointPadrao).trim();
  if (!segredo || !url.startsWith('https://')) return null;

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), CONSULTA_TIMEOUT_MS);
  try {
    const r = await fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [CABECALHO_SEGREDO]: segredo,
        [CABECALHO_CONSULTA]: '1',
      },
      body: JSON.stringify({ texto, conversaId, idioma }),
      signal: ctl.signal,
    });
    if (!r.ok) return null;
    const dados = await r.json();
    if (!dados?.ok || dados.silencio || !Array.isArray(dados.partes) || dados.partes.length === 0) return null;
    return dados.partes;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function criarRoteadorPortal({ env = () => process.env, agora = () => Date.now(), fetchFn = (...a) => globalThis.fetch(...a), autorizado }) {
  const vistos = new Map();
  const janela = new Map();

  function limiteExcedido(id) {
    const t = agora();
    const arr = (janela.get(id) ?? []).filter((ts) => t - ts < 60_000);
    if (arr.length >= 12) return true;
    arr.push(t);
    janela.set(id, arr);
    return false;
  }

  return {
    async processar(msg) {
      if (!autorizado(msg)) return { silencio: true, motivo: 'nao_autorizado' };
      const t = agora();
      for (const [k, ts] of vistos) if (t - ts > 30 * 60_000) vistos.delete(k);
      if (vistos.has(msg.eventoId)) return { silencio: true, motivo: 'duplicado' };
      vistos.set(msg.eventoId, t);

      if (limiteExcedido(msg.conversaId)) {
        return { partes: ['Muitas mensagens em pouco tempo. Aguarde um minuto e tente de novo.'], botoes: [], motivo: 'limite' };
      }

      const texto = typeof msg.texto === 'string' ? msg.texto.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() : '';
      if (!texto || /^\/(start|apps|ajuda|help|sobre)\b/i.test(texto)) return respostaMenuPortal();

      // Guarda LGPD antes de qualquer encaminhamento externo
      if (texto.length > 500 || contemDadoPessoal(texto)) {
        return {
          partes: [
            '🔒 <b>Aviso de Privacidade (LGPD)</b>\n\nDetectei possíveis dados pessoais (e-mail, telefone, CPF ou texto longo). Por segurança, não encaminhei esta mensagem.\n\nPara currículo ou carreira com privacidade total no seu aparelho, use o Mini App do AchaVagaAI:',
          ],
          botoes: [
            { rotulo: '💼 Abrir AchaVagaAI (Privado no aparelho)', webApp: APPS_BOT.achavagaia.appUrl },
            { rotulo: 'Ir para @AchaVagaAibot', url: APPS_BOT.achavagaia.botUrl },
          ],
          motivo: 'lgpd_bloqueio',
        };
      }

      const dominio = classificarDominio(texto);
      if (!dominio) {
        const menu = respostaMenuPortal();
        return {
          partes: ['Não identifiquei de qual aplicativo é a sua pergunta. Escolha abaixo o assunto ou pergunte citando o tema (Química, LLMs, Eleições 2026 ou Vagas/Carreira):\n\n' + menu.partes[0]],
          botoes: menu.botoes,
          motivo: 'ambiguo',
        };
      }

      const app = APPS_BOT[dominio];
      const botoes = [
        { rotulo: `Continuar em ${app.bot}`, url: app.botUrl },
        { rotulo: `Abrir ${app.nome} (Mini App)`, webApp: app.appUrl },
      ];
      const partes = await consultarEspecialista(dominio, { texto: texto.slice(0, 300), conversaId: msg.conversaId, idioma: msg.idioma }, { env, fetchFn });
      if (partes) {
        return { partes, botoes, motivo: `rota_${dominio}` };
      }
      return {
        partes: [`<b>${app.nome}</b>\n\nPara esta consulta, fale diretamente com o bot especialista <b>${app.bot}</b> ou abra o Mini App abaixo:`],
        botoes,
        motivo: `indica_${dominio}`,
      };
    },
  };
}
