// Hub e Roteador Inteligente do @SaibaTudoNetBot (Opção 1).
// Autocontido em portal/ (regra 1 do monorepo: zero imports de apps/*).
// Classifica perguntas nos 6 domínios (Reforma Tributária, Química, LLMs, Acordes, Eleições 2026, AchaVagaAI), aplica guarda LGPD
// antes de qualquer encaminhamento, suporta dedup/rate-limit em Upstash Redis (com fallback local) e consulta o especialista.
import { createHash, timingSafeEqual } from 'node:crypto';
import { detectarCifraOuProgressao } from '../../../src/portal/roteador.js';

export const API_TELEGRAM = 'https://api.telegram.org';
export const CABECALHO_SEGREDO = 'x-telegram-bot-api-secret-token';
export const CABECALHO_CONSULTA = 'x-saibatudo-consulta';
const ESPERA_RETENTATIVA_MS = 500;
const CONSULTA_TIMEOUT_MS = 18_000;
const REDIS_TIMEOUT_MS = 1_500;

export const APPS_BOT = Object.freeze({
  reforma: {
    id: 'reforma',
    nome: 'SaibaTudo Reforma Tributária',
    bot: null,
    botUrl: null,
    appUrl: 'https://saibatudo.net/reforma-tributaria/',
    endpointPadrao: null,
    envUrl: 'BOT_URL_REFORMA',
    envSecret: 'BOT_SECRET_REFORMA',
  },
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
  acordes: {
    id: 'acordes',
    nome: 'SaibaTudo Acordes',
    bot: null,
    botUrl: null,
    appUrl: 'https://saibatudo.net/acordes/',
    endpointPadrao: null,
    envUrl: 'BOT_URL_ACORDES',
    envSecret: 'BOT_SECRET_ACORDES',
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
  /(?<!\d)\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}(?!\d)/,
  /(?:\+55\s?)?(?<!\d)\(?\d{2}\)?\s?9?\d{4}-?\d{4}(?!\d)/,
  /(?<!\d)\d{5}-\d{3}(?!\d)/,
];

export const contemDadoPessoal = (texto) => RX_PII.some((rx) => rx.test(String(texto ?? '')));

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const REGRAS_DOMINIO = [
  {
    dominio: 'reforma',
    padroes: [
      /\b(reforma tributaria|ibs|cbs|imposto seletivo|cesta basica|cashback|split payment|simples nacional|simples hibrido|regime regular|lucro presumido|lucro real|cclasstrib|ncm|nbs|cst|itcmd|ec\s*132|lc\s*214|lc\s*227|cg-?ibs|aliquota|tributo|tributos|imposto|impostos|nota fiscal|nf-?e|nfse|anexo\s+[ivx0-9]+|credito tributario|tax reform|brazilian vat|steuerreform|reforme fiscale)\b/,
    ],
  },
  {
    dominio: 'acordes',
    padroes: [
      /\b(acorde|acordes|cifra|cifras|progressao|progressoes|violao|guitarra|ukulele|cavaquinho|viola caipira|bandolim|pestana|capotraste|capo|afinacao|afinacoes|campo harmonico|dedilhado|chord|chords|chord progression|fretboard|guitar|tuning|akkord|akkorde|gitarre|accord|accords|guitare)\b/,
    ],
  },
  {
    dominio: 'quimica',
    padroes: [
      /\b(quimica|chemistry|chemie|chimie|tabela periodica|periodic table|massa molar|molar mass|massa atomica|numero atomico|eletronegatividade|configuracao eletronica|estequiometria|stoichiometry|balancear|balanceamento|entalpia|equilibrio quimico|constante de equilibrio|nox|numero de oxidacao|gas ideal|molaridade|diluicao|solubilidade|ponto de fusao|ponto de ebulicao|ghs|pictograma|ficha de seguranca|acido|base|sal|oxido|molecula|composto|elemento quimico|ph|poh|pka|mol\/l|g\/mol|iupac|pubchem|isomero|ligacao covalente|ligacao ionica)\b/,
      /\b(h2o|nacl|hcl|h2so4|naoh|co2|nh3|ch4|kcl|caco3|fe2o3|o2|n2|h2|cl2|c6h12o6|hno3|h3po4|ch3cooh|kmnO4)\b/i,
      /\b(hidrogenio|helio|litio|carbono|nitrogenio|oxigenio|fluor|sodio|magnesio|aluminio|silicio|fosforo|enxofre|cloro|potassio|calcio|ferro|cobre|zinco|prata|ouro|mercurio|chumbo|uranio|etanol|metanol|acetona|benzeno|amonia|glicose|agua oxigenada|bicarbonato|water|sodium|oxygen|hydrogen|carbon|iron|gold|silver)\b/,
    ],
  },
  {
    dominio: 'llms',
    padroes: [
      /\b(llm|llms|modelo de linguagem|modelos de linguagem|language model|sprachmodell|modele de langage|embedding|embeddings|vetor de palavra|vetores de palavras|word vector|glove|word2vec|transformer|transformers|atencao|self-attention|attention|token|tokens|tokenizacao|tokenizer|bpe|softmax|temperatura|camada mlp|parametros|cosseno|similaridade de cosseno|cosine similarity|produto escalar|pca|analogia|analogy|vizinhos de|proximo token|king\s*-\s*man|rei\s*-\s*homem)\b/,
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
      /\b(achavaga|achavagaai|vaga|vagas|emprego|empregos|curriculo|curriculum|cv|linkedin|gupy|catho|indeed|recrutador|recrutadora|entrevista|candidatura de emprego|ats|triagem de curriculo|carta de apresentacao|negociar salario|negociar proposta|transicao de carreira|portfolio|prompt de carreira|home office|trabalho remoto|job|jobs|resume|interview|career|trabajo|empleo|stellenangebote|emploi)\b/,
    ],
  },
];

/** Classifica a pergunta no domínio mais provável ('reforma'|'quimica'|'llms'|'acordes'|'eleicoes'|'achavagaia'|null). */
export function classificarDominio(texto) {
  const bruto = String(texto ?? '').trim();
  if (!bruto) return null;
  if (detectarCifraOuProgressao(bruto)) return 'acordes';
  const s = norm(bruto);
  const pontos = { reforma: 0, acordes: 0, quimica: 0, llms: 0, eleicoes: 0, achavagaia: 0 };
  for (const r of REGRAS_DOMINIO) {
    for (const rx of r.padroes) {
      if (rx.test(s) || rx.test(bruto)) pontos[r.dominio] += 1;
    }
  }
  const ordenado = Object.entries(pontos).sort((a, b) => b[1] - a[1]);
  return ordenado[0][1] > 0 ? ordenado[0][0] : null;
}

/** Constrói o deep link do Mini App correspondente à consulta do usuário. */
export function urlMiniAppConsulta(dominio, texto) {
  const app = APPS_BOT[dominio];
  if (!app) return 'https://saibatudo.net/';
  const q = String(texto ?? '').trim().slice(0, 180);
  if (!q) return app.appUrl;
  if (dominio === 'acordes') {
    const mus = detectarCifraOuProgressao(q);
    if (mus?.tipo === 'progressao') return `https://saibatudo.net/acordes/progressao?p=${encodeURIComponent(mus.valor)}`;
    if (mus?.tipo === 'acorde') return `https://saibatudo.net/acordes/?c=${encodeURIComponent(mus.valor)}`;
    return app.appUrl;
  }
  if (dominio === 'reforma' || dominio === 'quimica' || dominio === 'llms') {
    return `${app.appUrl}?q=${encodeURIComponent(q)}`;
  }
  return app.appUrl;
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
    '<b>Pergunte direto aqui</b> (eu encaminho automaticamente para o app certo) ou abra um dos nossos aplicativos:',
    '• 🧾 <b>Reforma Tributária</b> — simulador IBS/CBS/IS (2026–2033), NCM/NBS e regras oficiais',
    '• 🧪 <b>Química</b> (@SaibaTudoQuimicaNetBot) — tabela periódica, compostos, cálculos e GHS',
    '• 🧠 <b>LLMs</b> (@SaibaTudoLLMNetBot) — embeddings GloVe, tokens BPE, atenção e analogias',
    '• 🎸 <b>Acordes</b> — diagramas otimizados por conforto/transição, progressões e afinações',
    '• 🗳️ <b>Eleições 2026</b> (@SaibaTudoEleicoesNetBot) — dados oficiais do TSE, 100% apartidário',
    '• 💼 <b>AchaVagaAI</b> (@AchaVagaAibot) — vagas oficiais, /entrevista e currículo privado',
    '',
    '💡 <i>Experimente perguntar: "IBS 2027", "massa molar da água", "C - G - Am - F", "king - man + woman" ou "vagas python remoto".</i>',
  ].join('\n');
  const botoes = [
    { rotulo: '🌐 Abrir Portal SaibaTudo (Mini App)', webApp: 'https://saibatudo.net/' },
    [
      { rotulo: '🧾 Reforma Tributária', webApp: APPS_BOT.reforma.appUrl },
      { rotulo: '🎸 Acordes', webApp: APPS_BOT.acordes.appUrl },
    ],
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

async function chamarUpstash(comando, { env, fetchFn, pipeline = false }) {
  const e = env();
  const base = String(e.UPSTASH_REDIS_REST_URL ?? '').trim().replace(/\/+$/, '');
  const token = String(e.UPSTASH_REDIS_REST_TOKEN ?? '').trim();
  if (!base || !token || !base.startsWith('https://')) return { disponivel: false };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), REDIS_TIMEOUT_MS);
  try {
    const r = await fetchFn(pipeline ? `${base}/pipeline` : base, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(comando),
      signal: ctl.signal,
    });
    if (!r.ok) return { disponivel: false };
    const dados = await r.json();
    return { disponivel: true, dados };
  } catch {
    return { disponivel: false };
  } finally {
    clearTimeout(timer);
  }
}

const hashCurto = (v) => createHash('sha256').update(String(v ?? '')).digest('hex').slice(0, 16);

export function criarRoteadorPortal({ env = () => process.env, agora = () => Date.now(), fetchFn = (...a) => globalThis.fetch(...a), autorizado }) {
  const vistos = new Map();
  const janela = new Map();

  async function ehDuplicado(eventoId) {
    const r = await chamarUpstash(['SET', `st:portal:dedup:${hashCurto(eventoId)}`, '1', 'EX', '1800', 'NX'], { env, fetchFn });
    if (r.disponivel && !r.dados?.error && (r.dados?.result === 'OK' || r.dados?.result === null)) {
      return r.dados.result === null;
    }
    const t = agora();
    for (const [k, ts] of vistos) if (t - ts > 30 * 60_000) vistos.delete(k);
    if (vistos.has(eventoId)) return true;
    vistos.set(eventoId, t);
    return false;
  }

  async function limiteExcedido(id) {
    const chave = `st:portal:rl:${hashCurto(id)}`;
    const r = await chamarUpstash([['INCR', chave], ['EXPIRE', chave, '60', 'NX']], { env, fetchFn, pipeline: true });
    if (r.disponivel && Array.isArray(r.dados)) {
      const contagem = Number(r.dados[0]?.result ?? 0);
      if (Number.isFinite(contagem) && contagem > 0) return contagem > 12;
    }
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
      if (await ehDuplicado(msg.eventoId)) return { silencio: true, motivo: 'duplicado' };

      if (await limiteExcedido(msg.conversaId)) {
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
          partes: ['Não identifiquei de qual aplicativo é a sua pergunta. Escolha abaixo o assunto ou pergunte citando o tema (Reforma Tributária, Química, LLMs, Acordes, Eleições 2026 ou Vagas/Carreira):\n\n' + menu.partes[0]],
          botoes: menu.botoes,
          motivo: 'ambiguo',
        };
      }

      const app = APPS_BOT[dominio];
      const deepUrl = urlMiniAppConsulta(dominio, texto);
      const botoes = [];
      if (app.bot && app.botUrl) botoes.push({ rotulo: `Continuar em ${app.bot}`, url: app.botUrl });
      botoes.push({ rotulo: `Abrir ${app.nome} (Mini App)`, webApp: deepUrl });

      const partes = await consultarEspecialista(dominio, { texto: texto.slice(0, 300), conversaId: msg.conversaId, idioma: msg.idioma }, { env, fetchFn });
      if (partes) {
        return { partes, botoes, motivo: `rota_${dominio}` };
      }
      const orientacao = app.bot
        ? `<b>${app.nome}</b>\n\nPara esta consulta, fale diretamente com o bot especialista <b>${app.bot}</b> ou abra o Mini App abaixo:`
        : `<b>${app.nome}</b>\n\nAbra sua consulta diretamente no Mini App abaixo (cálculo e diagramas 100% no seu aparelho):`;
      return {
        partes: [orientacao],
        botoes,
        motivo: `indica_${dominio}`,
      };
    },
  };
}
