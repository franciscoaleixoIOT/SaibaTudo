// Núcleo do bot @SaibaTudoEleicoesNetBot: carrega o pacote oficial assinado do TSE (data/eleicoes2026/) do disco da função sob demanda,
// executa o motor determinístico do site (engine.js) com neutralidade estrita (Res. TSE 23.755/2026 — pedidos de recomendação são recusados
// e nunca vão à nuvem) e oferece o Mini App oficial (https://saibatudo.net/eleicoes2026/).
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { DataStore } from '../../../web/src/eleicoes2026/js/data.js';
import { Engine } from '../../../web/src/eleicoes2026/js/engine.js';
import { SUGESTOES_PADRAO } from '../../../web/src/eleicoes2026/js/answers.js';
import { AVISO_NEUTRALIDADE } from '../../../web/src/eleicoes2026/js/model.js';
import { formatarBr } from '../../../web/src/eleicoes2026/js/phase.js';
import { criarConversas } from './telegram.js';

export const DIR_PADRAO = new URL('../../../data/eleicoes2026/', import.meta.url);
export const BASE_BOT = 'https://bot.local/data/eleicoes2026/';
export const URL_APP = 'https://saibatudo.net/eleicoes2026/';
export const ACAO_SUGESTOES = 'sugestoes';
export const PREFIXO_SUGESTAO = 'sug:';
const MAX_Q = 300;
const MAX_BOTOES_SUG = 4;

export const TEXTOS = Object.freeze({
  start: [
    '🗳️ Olá! Eu sou o SaibaTudo Eleições 2026 (@SaibaTudoEleicoesNetBot).',
    '',
    'Consulte dados oficiais assinados do TSE com transparência:',
    '• Resultados de Presidência e Governos estaduais',
    '• Candidaturas por cargo, partido ou número de urna',
    '• Pesquisas eleitorais registradas e regras de votação',
    '',
    '⚖️ Independente, apartidário e em conformidade com a Res. TSE 23.755/2026: nunca recomendo candidatos. Comandos: /ajuda, /sobre, /limpar.',
  ].join('\n'),
  abrirApp: '🗳️ Abrir Eleições 2026 (Mini App)',
  limpar: 'Contexto da conversa apagado.',
  limite: 'Muitas mensagens em pouco tempo. Aguarde um minuto e tente de novo.',
  dados: 'Dados indisponíveis no momento. Tente de novo em alguns minutos.',
  sugestoesRotulo: '💡 Sugestões',
  sugestoesTitulo: 'Sugestões de perguntas',
});

const cleanText = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();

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

const memoStore = new Map();
export function storeDoDisco({ dir = DIR_PADRAO } = {}) {
  const chave = String(paraDirUrl(dir));
  if (!memoStore.has(chave)) {
    const store = new DataStore({ baseUrl: BASE_BOT, fetchFn: fetchDoDisco(dir) });
    const p = store.iniciar().then(() => {
      if (store.sig?.estado !== 'verificada') throw new Error('assinatura do pacote não verificada');
      return store;
    });
    p.catch(() => memoStore.delete(chave));
    memoStore.set(chave, p);
  }
  return memoStore.get(chave);
}

export function criarNucleo({
  obterStore = () => storeDoDisco(),
  env = () => process.env,
  agora = () => Date.now(),
  log = () => {},
  autorizado,
  conversas = criarConversas({ now: agora }),
}) {
  let engine = null;
  let fila = Promise.resolve();
  const serial = (fn) => { const p = fila.then(fn, fn); fila = p.catch(() => {}); return p; };
  const botaoSug = { rotulo: TEXTOS.sugestoesRotulo, acao: ACAO_SUGESTOES };
  const botaoApp = { rotulo: TEXTOS.abrirApp, webApp: URL_APP };
  const seqDe = (ctx) => (Number.isInteger(ctx?.seq) ? ctx.seq : 0);
  const botoesSug = (lista, seq) => lista.slice(0, MAX_BOTOES_SUG).map((s, i) => ({ rotulo: s, acao: `${PREFIXO_SUGESTAO}${seq}:${i}` }));
  const dataPacote = (store) => (store.manifest?.generatedAt ? formatarBr(store.manifest.generatedAt.slice(0, 10)) : '—');

  async function comando(cmd, msg, store, ctx) {
    if (cmd === '/limpar') {
      await conversas.apagar(msg.conversaId);
      return { resposta: { titulo: null, texto: TEXTOS.limpar, rodape: '' }, botoes: [] };
    }
    const seq = seqDe(ctx);
    await conversas.guardar(msg.conversaId, { ...(ctx ?? {}), sugestoes: SUGESTOES_PADRAO, seq });
    if (cmd === '/start') {
      return { resposta: { titulo: 'SaibaTudo — Eleições 2026', texto: TEXTOS.start, rodape: AVISO_NEUTRALIDADE }, botoes: [botaoApp, botaoSug] };
    }
    if (cmd === '/sobre') {
      const m = store.manifest;
      const r = store.regras;
      const texto = [
        `Pacote: ${m?.dataVersion ?? '—'}`,
        `Assinatura: ${store.sig?.estado === 'verificada' ? 'verificada (ECDSA P-256)' : store.sig?.estado}`,
        `Dados de: ${dataPacote(store)}`,
        `Candidaturas oficiais: ${r?.estatisticas?.totalRegistros ?? '—'}`,
        `Pesquisas registradas: ${r?.estatisticas?.pesquisasRegistradas ?? '—'}`,
        '',
        AVISO_NEUTRALIDADE,
      ].join('\n');
      return { resposta: { titulo: 'Sobre os dados — Eleições 2026', texto, rodape: 'Fonte: TSE – Dados Abertos (CC BY 4.0)' }, botoes: [botaoApp, botaoSug] };
    }
    const texto = [
      'Você pode perguntar sobre:',
      '• Quem venceu a Presidência ou o Governo de um estado (ex.: "quem venceu em SP?")',
      '• Candidaturas por cargo, partido ou número de urna',
      '• Pesquisas eleitorais registradas no TSE',
      '• Regras de votação, calendário e justificativa',
      '',
      'Comandos: /sobre, /limpar',
    ].join('\n');
    return { resposta: { titulo: 'Como usar o SaibaTudo Eleições 2026', texto, rodape: AVISO_NEUTRALIDADE }, botoes: [botaoApp, botaoSug] };
  }

  async function responder(texto, msg, store, ctx) {
    engine ??= new Engine({ store });
    const r = await serial(async () => {
      engine._ultimoContexto = ctx?.ultimoContexto ?? null;
      const resp = await engine.responder(texto);
      return { resp, ultimoContexto: engine._ultimoContexto };
    });
    const resp = r.resp;
    const recusa = resp.intent === 'RECOMENDACAO';
    const sugestoes = Array.isArray(resp.suggestedQuestions) && resp.suggestedQuestions.length ? resp.suggestedQuestions : SUGESTOES_PADRAO;
    const seq = seqDe(ctx) + 1;
    if (!recusa) {
      await conversas.guardar(msg.conversaId, { ultimoContexto: r.ultimoContexto, sugestoes, seq });
    }
    const rodape = [resp.fonte ? `Fonte: ${resp.fonte}` : 'Fonte: TSE – Dados Abertos', `Dados de ${dataPacote(store)}`].join(' · ');
    const botoes = recusa ? [botaoApp] : resp.resolvida ? [botaoSug, botaoApp] : botoesSug(sugestoes, seq);
    return {
      resposta: { titulo: null, texto: resp.directAnswer || 'Não encontrei uma resposta nos dados oficiais para essa pergunta.', rodape },
      botoes,
      interpretacao: { intent: resp.intent },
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
        return fim({ resposta: { titulo: null, texto: TEXTOS.limite, rodape: '' }, botoes: [], motivo: 'limite' });
      }
      let store;
      try { store = await obterStore(); } catch { return fim({ resposta: { titulo: null, texto: TEXTOS.dados, rodape: '' }, botoes: [], motivo: 'dados' }); }
      const ctx = await conversas.obter(msg.conversaId);
      let texto = typeof msg.texto === 'string' ? cleanText(msg.texto).slice(0, MAX_Q) : '';
      if (msg.acao != null) {
        const acao = String(msg.acao);
        const seqAtual = seqDe(ctx);
        const sugs = Array.isArray(ctx?.sugestoes) && ctx.sugestoes.length ? ctx.sugestoes : SUGESTOES_PADRAO;
        if (acao === ACAO_SUGESTOES) {
          return fim({ resposta: { titulo: TEXTOS.sugestoesTitulo, texto: sugs.slice(0, MAX_BOTOES_SUG).map((s) => `• ${s}`).join('\n'), rodape: '' }, botoes: botoesSug(sugs, seqAtual) });
        }
        const mSug = acao.match(/^sug:(?:(\d{1,9}):)?(\d)$/);
        if (!mSug) return fim({ silencio: true, motivo: 'acao_invalida' });
        const idx = Number(mSug[2]);
        if (idx >= Math.min(sugs.length, MAX_BOTOES_SUG)) return fim({ silencio: true, motivo: 'acao_invalida' });
        texto = cleanText(sugs[idx]).slice(0, MAX_Q);
      }
      if (!texto) return fim(await comando('/ajuda', msg, store, ctx));
      if (texto.startsWith('/')) return fim(await comando(texto.split(/\s+/)[0].toLowerCase(), msg, store, ctx));
      return fim(await responder(texto, msg, store, ctx));
    } catch {
      return fim({ resposta: { titulo: null, texto: TEXTOS.dados, rodape: '' }, botoes: [], motivo: 'erro' });
    }
  }

  return { processar };
}
