// Núcleo do bot @SaibaTudoLLMNetBot: carrega o pacote assinado de vetores (data/llms/) do disco da função, interpreta com nlu.js nos
// seis idiomas do app (pt-BR, en, es, de, fr, zh), monta respostas determinísticas com answers.js e oferece o botão "Explicar com IA"
// via chamarAsk (mesmos provedores — Space e reserva no Modal —, orçamentos diários e verificador de fidelidade do /api/ask).
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { Vetores } from '../../../web/src/llms/js/data.js';
import { parse } from '../../../web/src/llms/js/nlu.js';
import { responder as responderMotor, rotuloOrigem, textoParaCopiar } from '../../../web/src/llms/js/answers.js';
import { lexico } from '../../../web/src/llms/js/nlu/lex/index.js';
import { definirIdioma, normalizarIdioma, t, tl } from '../../../web/src/llms/js/i18n/index.js';
import { secao } from '../../../web/src/llms/js/conteudo/index.js';
import { askAtivo, readConfig } from '../config.js';
import { chamarAsk, createAskState } from '../ask-handler.js';
import { cleanText } from '../validate.js';
import { criarConversas } from './telegram.js';

export const DIR_PADRAO = new URL('../../../data/llms/', import.meta.url);
export const CHAVE_PUB_PADRAO = new URL('../../../pipeline/data_signing_public.b64', import.meta.url);
export const BASE_BOT = 'https://bot.local/llms/data/';
export const URL_APP = 'https://saibatudo.net/llms/';
export const ACAO_EXPLICAR = 'explicar';
export const ACAO_SUGESTOES = 'sugestoes';
export const PREFIXO_SUGESTAO = 'sug:';
const MAX_Q = 300;
const MAX_BOTOES_SUG = 4;

export const TEXTOS = Object.freeze({
  start: [
    '🧠 Olá! Eu sou o SaibaTudo LLMs (@SaibaTudoLLMNetBot).',
    '',
    'Explore como modelos de linguagem funcionam usando o pacote assinado do GloVe (100 mil palavras):',
    '• Analogias reais: "king - man + woman"',
    '• Vizinhos semânticos: "vizinhos de python"',
    '• Conceitos: tokens, embeddings, atenção, softmax e Transformers',
    '',
    'Funciona em 6 idiomas (pt-BR, en, es, de, fr, zh). Comandos: /ajuda, /sobre, /limpar.',
  ].join('\n'),
  abrirApp: '🌌 Abrir Explorador 3D (Mini App)',
  limpar: 'Contexto da conversa apagado.',
  semResposta: 'Não há resposta recente para explicar. Faça uma pergunta primeiro.',
  limite: 'Muitas mensagens em pouco tempo. Aguarde um minuto e tente de novo.',
  dados: 'Dados indisponíveis no momento. Tente de novo em alguns minutos.',
  gerando: 'Gerando a explicação…',
  explicarRotulo: '✨ Explicar com IA',
  sugestoesRotulo: '💡 Sugestões',
  sugestoesTitulo: 'Sugestões de perguntas',
  tituloIa: 'Explicação gerada por IA',
  avisoIa: 'Texto gerado por IA ({modelo}); pode conter erros. Os números que valem são os da resposta anterior.',
  falhaIa: Object.freeze({
    disabled: 'A IA na nuvem está desligada no momento.',
    budget: 'A cota diária da IA na nuvem acabou. A resposta anterior continua valendo.',
    rejected: 'A IA gerou um texto que não passou na verificação do servidor; a resposta anterior continua valendo.',
    timeout: 'A IA na nuvem demorou demais. Tente de novo em instantes.',
    upstream: 'A IA na nuvem está indisponível agora. Tente de novo em instantes.',
    auth: 'A IA na nuvem recusou a credencial do servidor.',
    bad_output: 'A IA na nuvem devolveu uma resposta inválida. Tente de novo em instantes.',
  }),
});

function inteiro(valor, padrao, min, max) {
  if (valor === undefined || valor === null || String(valor).trim() === '') return padrao;
  const n = Number(valor);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : padrao;
}

export function lerConfigBot(env = process.env) {
  return {
    ativo: (env.BOT_ENABLED ?? '').trim() === '1',
    ratePorMin: inteiro(env.BOT_RATE_POR_MIN, 10, 1, 1000),
    ratePorDia: inteiro(env.BOT_RATE_POR_DIA, 200, 1, 100_000),
  };
}

function paraDirUrl(dir) {
  if (dir instanceof URL) return dir.href.endsWith('/') ? dir : new URL(`${dir.href}/`);
  const s = String(dir);
  return pathToFileURL(s.endsWith('/') || s.endsWith('\\') ? s : `${s}/`);
}

export function fetchDoDisco(dir = DIR_PADRAO, base = BASE_BOT) {
  const dirUrl = paraDirUrl(dir);
  return async (url) => {
    const u = String(url).split('?')[0];
    if (!u.startsWith(base)) return new Response('not found', { status: 404 });
    const rel = u.slice(base.length).replace(/^\/+/, '');
    if (!rel || rel.includes('..')) return new Response('not found', { status: 404 });
    try {
      const bytes = await readFile(new URL(rel, dirUrl));
      return new Response(bytes, { status: 200 });
    } catch {
      return new Response('not found', { status: 404 });
    }
  };
}

const memoVetores = new Map();
export function vetoresDoDisco({ dir = DIR_PADRAO, chavePubUrl = CHAVE_PUB_PADRAO } = {}) {
  const chave = String(paraDirUrl(dir));
  if (!memoVetores.has(chave)) {
    const p = readFile(chavePubUrl, 'utf8').then((b64) =>
      Vetores.carregar({ fetch: fetchDoDisco(dir), base: BASE_BOT, chavePublicaB64: b64.trim() })
    ).then((v) => {
      if (v.sig?.estado !== 'verificada') throw new Error('assinatura do pacote não verificada');
      return v;
    });
    p.catch(() => memoVetores.delete(chave));
    memoVetores.set(chave, p);
  }
  return memoVetores.get(chave);
}

const idiomaDoMsg = (codigo) => normalizarIdioma(codigo) ?? 'pt-BR';

export function criarNucleo({
  obterVetores = () => vetoresDoDisco(),
  env = () => process.env,
  agora = () => Date.now(),
  fetchFn = (...a) => globalThis.fetch(...a),
  log = () => {},
  autorizado,
  conversas = criarConversas({ now: agora }),
  estadoAsk = createAskState({ now: agora }),
}) {
  const botaoSug = { rotulo: TEXTOS.sugestoesRotulo, acao: ACAO_SUGESTOES };
  const botaoApp = { rotulo: TEXTOS.abrirApp, webApp: URL_APP };
  const seqDe = (ctx) => (Number.isInteger(ctx?.seq) ? ctx.seq : 0);
  const botoesSug = (lista, seq) => lista.slice(0, MAX_BOTOES_SUG).map((s, i) => ({ rotulo: s, acao: `${PREFIXO_SUGESTAO}${seq}:${i}` }));

  async function comando(cmd, msg, vetores, ctx, idioma) {
    definirIdioma(idioma);
    const padrao = tl('respostas.sugestoes.padrao');
    if (cmd === '/limpar') {
      await conversas.apagar(msg.conversaId);
      return { resposta: { titulo: null, blocos: [{ tipo: 'texto', texto: TEXTOS.limpar }] }, botoes: [] };
    }
    const seq = seqDe(ctx);
    await conversas.guardar(msg.conversaId, { ...(ctx ?? {}), sugestoes: padrao, seq });
    if (cmd === '/start') {
      return { resposta: { titulo: 'SaibaTudo LLMs', blocos: [{ tipo: 'texto', texto: TEXTOS.start }] }, botoes: [botaoApp, botaoSug] };
    }
    if (cmd === '/sobre') {
      const r = responderMotor({ intencao: 'SOBRE_DADOS', palavras: [], desconhecidas: [] }, { vetores, estado: {}, idioma });
      return { resposta: { titulo: r.titulo, blocos: r.blocos, rodape: rotuloOrigem(r) }, botoes: [botaoApp, botaoSug] };
    }
    const r = responderMotor({ intencao: 'AJUDA', palavras: [], desconhecidas: [] }, { vetores, estado: {}, idioma });
    return { resposta: { titulo: r.titulo, blocos: r.blocos }, botoes: [botaoApp, botaoSug] };
  }

  async function responder(texto, msg, vetores, ctx, idioma) {
    definirIdioma(idioma);
    const parsed = parse(texto, lexico(idioma), { vetores, idioma, contexto: ctx?.contexto ?? null });
    const r = responderMotor(parsed, { vetores, estado: {}, idioma });
    const sugestoes = Array.isArray(r.sugestoes) && r.sugestoes.length ? r.sugestoes : tl('respostas.sugestoes.padrao');
    const seq = seqDe(ctx) + 1;
    const proxCtx = ['DESCONHECIDA', 'SAUDACAO', 'AJUDA', 'SOBRE_DADOS', 'FONTES', 'LIMPAR'].includes(parsed.intencao) ? null : parsed;
    const directAnswer = textoParaCopiar(r, texto).slice(0, 1200);
    await conversas.guardar(msg.conversaId, {
      contexto: proxCtx,
      ultima: { q: texto, directAnswer, intencao: parsed.intencao, conceito: parsed.conceito ?? null, idioma },
      sugestoes,
      seq,
    });
    const botoes = [];
    const resolvida = parsed.intencao !== 'DESCONHECIDA';
    if (resolvida && askAtivo(readConfig(env()))) botoes.push({ rotulo: TEXTOS.explicarRotulo, acao: `${ACAO_EXPLICAR}:${seq}` });
    if (resolvida) botoes.push(botaoSug, botaoApp);
    else botoes.push(...botoesSug(sugestoes, seq));
    return {
      resposta: { titulo: r.titulo, blocos: r.blocos, rodape: rotuloOrigem(r) },
      botoes,
      interpretacao: { intencao: parsed.intencao },
    };
  }

  async function explicar(ctx) {
    const cfg = readConfig(env());
    if (!askAtivo(cfg)) return { resposta: { titulo: null, blocos: [{ tipo: 'texto', texto: TEXTOS.falhaIa.disabled }] }, botoes: [], motivo: 'ia_disabled' };
    const u = ctx?.ultima;
    if (!u?.q) return { resposta: { titulo: null, blocos: [{ tipo: 'texto', texto: TEXTOS.semResposta }] }, botoes: [], motivo: 'sem_resposta' };
    const idioma = u.idioma || 'pt-BR';
    const sec = secao(idioma, { embedding: 'embeddings', vetor: 'embeddings', token: 'tokens', atencao: 'atencao', transformer: 'atencao', mlp: 'camadas', softmax: 'softmax', temperatura: 'softmax', proximoToken: 'modelo' }[u.conceito] ?? 'embeddings');
    const trechos = sec ? [{ id: sec.id, texto: `${sec.resumo} ${sec.paragrafos?.[0] ?? ''}`.replace(/\*\*/g, '').slice(0, 900) }] : [];
    const dados = { q: cleanText(u.q).slice(0, MAX_Q), lang: idioma, context: cleanText(u.directAnswer).slice(0, 900), trechos };
    const r = await chamarAsk(cfg, dados, { doFetch: fetchFn, now: agora, state: estadoAsk });
    if (!r.ok) return { resposta: { titulo: null, blocos: [{ tipo: 'texto', texto: TEXTOS.falhaIa[r.kind] ?? TEXTOS.falhaIa.upstream }] }, botoes: [], motivo: `ia_${r.kind}` };
    return {
      resposta: { titulo: TEXTOS.tituloIa, blocos: [{ tipo: 'texto', texto: r.answer }, { tipo: 'aviso', texto: TEXTOS.avisoIa.replace('{modelo}', r.model) }], rodape: `Modelo: ${r.model}` },
      botoes: [],
    };
  }

  async function processar(msg) {
    const t0 = agora();
    const fim = (s) => { log({ evt: 'bot_nucleo', motivo: s.motivo ?? (s.silencio ? 'silencio' : 'ok'), ms: agora() - t0 }); return s; };
    try {
      if (!autorizado(msg)) return fim({ silencio: true, motivo: 'nao_autorizado' });
      if (await conversas.jaVisto(msg.eventoId)) return fim({ silencio: true, motivo: 'duplicado' });
      const cfg = lerConfigBot(env());
      if (await conversas.limiteExcedido(msg.conversaId, { porMin: cfg.ratePorMin, porDia: cfg.ratePorDia })) {
        return fim({ resposta: { titulo: null, blocos: [{ tipo: 'texto', texto: TEXTOS.limite }] }, botoes: [], motivo: 'limite' });
      }
      let vetores;
      try { vetores = await obterVetores(); } catch { return fim({ resposta: { titulo: null, blocos: [{ tipo: 'texto', texto: TEXTOS.dados }] }, botoes: [], motivo: 'dados' }); }
      const idioma = idiomaDoMsg(msg.idioma);
      const ctx = await conversas.obter(msg.conversaId);
      let texto = typeof msg.texto === 'string' ? cleanText(msg.texto).slice(0, MAX_Q) : '';
      if (msg.acao != null) {
        const acao = String(msg.acao);
        const seqAtual = seqDe(ctx);
        if (/^explicar(?::\d{1,9})?$/.test(acao)) return fim(await explicar(ctx));
        if (acao === ACAO_SUGESTOES) {
          definirIdioma(idioma);
          const sugs = Array.isArray(ctx?.sugestoes) && ctx.sugestoes.length ? ctx.sugestoes : tl('respostas.sugestoes.padrao');
          return fim({ resposta: { titulo: TEXTOS.sugestoesTitulo, blocos: [{ tipo: 'lista', itens: sugs.slice(0, MAX_BOTOES_SUG) }] }, botoes: botoesSug(sugs, seqAtual) });
        }
        const mSug = acao.match(/^sug:(?:(\d{1,9}):)?(\d)$/);
        if (!mSug) return fim({ silencio: true, motivo: 'acao_invalida' });
        definirIdioma(idioma);
        const sugs = Array.isArray(ctx?.sugestoes) && ctx.sugestoes.length ? ctx.sugestoes : tl('respostas.sugestoes.padrao');
        const idx = Number(mSug[2]);
        if (idx >= Math.min(sugs.length, MAX_BOTOES_SUG)) return fim({ silencio: true, motivo: 'acao_invalida' });
        texto = cleanText(sugs[idx]).slice(0, MAX_Q);
      }
      if (!texto) return fim(await comando('/ajuda', msg, vetores, ctx, idioma));
      if (texto.startsWith('/')) return fim(await comando(texto.split(/\s+/)[0].toLowerCase(), msg, vetores, ctx, idioma));
      return fim(await responder(texto, msg, vetores, ctx, idioma));
    } catch {
      return fim({ resposta: { titulo: null, blocos: [{ tipo: 'texto', texto: TEXTOS.dados }] }, botoes: [], motivo: 'erro' });
    }
  }

  return { processar };
}
