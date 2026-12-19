// Núcleo puro do POST /acordes/api/explicar (Professor de Harmonia IA opt-in).
// Recebe APENAS estrutura musical determinística (cifra, afinação, intervalos, posições ou progressão/graus).
// Rejeita qualquer campo fora da whitelist (nunca aceita letra de música nem áudio).
import crypto from 'node:crypto';

export const MAX_BODY_BYTES = 8192;
export const IDIOMAS = new Set(['pt-BR', 'en', 'es', 'de', 'fr']);
export const MODOS = new Set(['simples', 'detalhado', 'tecnico']);
export const MAX_TOKENS_MODO = Object.freeze({ simples: 420, detalhado: 680, tecnico: 820 });

const CHAVES_RAIZ = new Set(['v', 'tipo', 'idioma', 'modo', 'dados']);
const CHAVES_ACORDE = new Set(['instrumento', 'afinacao', 'capo', 'acorde', 'intervalos', 'fatos', 'posicoes']);
const CHAVES_MUSICA = new Set(['instrumento', 'afinacao', 'capo', 'tom', 'campo', 'acordes', 'progressao', 'capoSugerido']);
const RX_CONTROLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const limpar = (s, max) => String(s ?? '').replace(RX_CONTROLE, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const listaLimpa = (arr, maxItens, maxChars) => {
  if (arr === undefined || arr === null) return [];
  if (!Array.isArray(arr) || arr.length > maxItens) return null;
  const out = [];
  for (const x of arr) {
    if (typeof x !== 'string') return null;
    const s = limpar(x, maxChars);
    if (s) out.push(s);
  }
  return out;
};

const textoOpcional = (v, max) => {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v !== 'string') return null;
  return limpar(v, max);
};

/** Valida e normaliza estritamente o pedido. Qualquer campo extra (ex.: letra/áudio) é rejeitado com 400. */
export function validarPedidoExplicar(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'bad_request' };
  for (const k of Object.keys(body)) if (!CHAVES_RAIZ.has(k)) return { ok: false, error: 'unexpected_field' };
  if (body.v !== 1) return { ok: false, error: 'bad_version' };
  const tipo = body.tipo;
  if (tipo !== 'acorde' && tipo !== 'musica') return { ok: false, error: 'bad_type' };
  const idioma = IDIOMAS.has(body.idioma) ? body.idioma : 'pt-BR';
  const modo = MODOS.has(body.modo) ? body.modo : 'detalhado';
  const d = body.dados;
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { ok: false, error: 'bad_dados' };

  const permitidas = tipo === 'acorde' ? CHAVES_ACORDE : CHAVES_MUSICA;
  for (const k of Object.keys(d)) if (!permitidas.has(k)) return { ok: false, error: 'unexpected_dados_field' };

  const capo = d.capo === undefined ? 0 : d.capo;
  if (typeof capo !== 'number' || !Number.isInteger(capo) || capo < 0 || capo > 12) return { ok: false, error: 'bad_capo' };
  const instrumento = textoOpcional(d.instrumento, 60);
  const afinacao = textoOpcional(d.afinacao, 120);
  if (instrumento === null || afinacao === null) return { ok: false, error: 'bad_string' };

  if (tipo === 'acorde') {
    const acorde = textoOpcional(d.acorde, 40);
    if (!acorde) return { ok: false, error: 'missing_acorde' };
    const intervalos = listaLimpa(d.intervalos, 12, 48);
    const fatos = listaLimpa(d.fatos, 8, 180);
    const posicoes = listaLimpa(d.posicoes, 4, 140);
    if (!intervalos || !fatos || !posicoes) return { ok: false, error: 'bad_list' };
    return { ok: true, value: { tipo, idioma, modo, dados: { instrumento, afinacao, capo, acorde, intervalos, fatos, posicoes } } };
  }

  const acordes = listaLimpa(d.acordes, 32, 40);
  const progressao = listaLimpa(d.progressao, 64, 40);
  const campo = listaLimpa(d.campo, 10, 32);
  if (!acordes || !progressao || !campo || (!acordes.length && !progressao.length)) return { ok: false, error: 'bad_musica' };
  const tom = textoOpcional(d.tom, 48);
  const capoSugerido = textoOpcional(d.capoSugerido, 180);
  if (tom === null || capoSugerido === null) return { ok: false, error: 'bad_string' };
  return { ok: true, value: { tipo, idioma, modo, dados: { instrumento, afinacao, capo, tom, campo, acordes, progressao, capoSugerido } } };
}

const NOME_IDIOMA = { 'pt-BR': 'português do Brasil', en: 'English', es: 'español', de: 'Deutsch', fr: 'français' };
const INSTRUCAO_MODO = {
  simples: 'Modo simples: explique de forma direta e prática para iniciantes, em 3–5 tópicos curtos, focando em sonoridade e dicas práticas de mão esquerda.',
  detalhado: 'Modo passo a passo: explique de forma clara e estruturada (sonoridade/função harmônica, como tocar com conforto ou transições entre acordes, e uma dica prática de estudo).',
  tecnico: 'Modo técnico: aprofunde em teoria harmônica (intervalos, condução de vozes, tensões, substituições diatônicas/modais ou cadências) usando somente os dados musicais fornecidos.',
};

/** Monta mensagens [system, user] a partir dos dados determinísticos já calculados no aparelho. */
export function montarMensagens(pedido) {
  const { tipo, idioma, modo, dados: d } = pedido;
  const system = [
    `Você é o Professor de Harmonia do SaibaTudo Acordes (aplicativo aberto, sem anúncios).`,
    `Responda EXCLUSIVAMENTE em ${NOME_IDIOMA[idioma] || 'português do Brasil'}.`,
    INSTRUCAO_MODO[modo] || INSTRUCAO_MODO.detalhado,
    'Use SOMENTE os dados musicais determinísticos recebidos (não invente letras, não cite sites externos, não recomende compras).',
    'Formate em parágrafos curtos ou tópicos simples com marcador "-".',
  ].join('\n');

  const linhas = [
    `Instrumento: ${d.instrumento || 'cordas'}`,
    d.afinacao ? `Afinação: ${d.afinacao}` : null,
    d.capo > 0 ? `Capotraste: casa ${d.capo}` : null,
  ].filter(Boolean);

  if (tipo === 'acorde') {
    linhas.push(`Acorde: ${d.acorde}`);
    if (d.intervalos.length) linhas.push(`Intervalos: ${d.intervalos.join(', ')}`);
    if (d.fatos.length) linhas.push(`Anatomia: ${d.fatos.join(' | ')}`);
    if (d.posicoes.length) linhas.push(`Melhores digitações calculadas:\n${d.posicoes.map((p, i) => `${i + 1}. ${p}`).join('\n')}`);
    linhas.push('\nExplique este acorde, sua sonoridade e como tocar as posições sugeridas com mais conforto.');
  } else {
    if (d.tom) linhas.push(`Tom estimado: ${d.tom}`);
    if (d.campo.length) linhas.push(`Campo harmônico: ${d.campo.join(' · ')}`);
    if (d.acordes.length) linhas.push(`Acordes únicos: ${d.acordes.join(', ')}`);
    if (d.progressao.length) linhas.push(`Progressão (sem letra): ${d.progressao.join(' | ')}`);
    if (d.capoSugerido) linhas.push(`Sugestão de capotraste: ${d.capoSugerido}`);
    linhas.push('\nExplique a harmonia desta progressão, as funções dos acordes, possíveis pontos de atenção nas trocas e como estudar.');
  }

  return [
    { role: 'system', content: system },
    { role: 'user', content: linhas.join('\n') },
  ];
}

export function limparResposta(texto) {
  const s = String(texto ?? '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\/?(?:script|style|iframe|object)[^>]*>/gi, '')
    .trim();
  if (s.length < 12 || s.length > 4200) return null;
  return s;
}

function criarRateLimit(maxPorMin = 20) {
  const mapa = new Map();
  return (chave, agora = Date.now()) => {
    const limite = agora - 60_000;
    const arr = (mapa.get(chave) || []).filter((t) => t > limite);
    if (arr.length >= maxPorMin) { mapa.set(chave, arr); return false; }
    arr.push(agora);
    mapa.set(chave, arr);
    if (mapa.size > 2000) {
      for (const [k, v] of mapa) if (!v.some((t) => t > limite)) mapa.delete(k);
    }
    return true;
  };
}

export function criarHandlerExplicar({ fetchFn = globalThis.fetch, env = process.env, now = Date.now } = {}) {
  const rateOk = criarRateLimit(20);
  const cache = new Map();
  const inflight = new Map();

  return async function handler(req, res) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') { res.status(204).end(); return; }
    if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method_not_allowed' }); return; }

    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
    if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
      res.status(413).json({ ok: false, error: 'payload_too_large' });
      return;
    }
    let body;
    try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body; } catch {
      res.status(400).json({ ok: false, error: 'invalid_json' });
      return;
    }

    const val = validarPedidoExplicar(body);
    if (!val.ok) { res.status(400).json({ ok: false, error: val.error }); return; }

    const ip = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'anon').split(',')[0].trim();
    if (!rateOk(ip, now())) { res.status(429).json({ ok: false, error: 'rate_limited' }); return; }

    const ativo = String(env.ACORDES_IA_ENABLED || '') === '1';
    const apiUrl = String(env.ACORDES_IA_URL || '').trim();
    const apiToken = String(env.ACORDES_IA_TOKEN || '').trim();
    const apiModel = String(env.ACORDES_IA_MODEL || 'SaibaTudo-Acordes-IA').trim();
    if (!ativo || !apiUrl) {
      res.status(503).json({ ok: false, error: 'disabled' });
      return;
    }

    const pedido = val.value;
    const chave = crypto.createHash('sha256').update(JSON.stringify(pedido)).digest('hex');
    const hit = cache.get(chave);
    if (hit && hit.exp > now()) {
      res.status(200).json({ ok: true, answer: hit.answer, model: hit.model, modo: pedido.modo, cached: true });
      return;
    }

    const executar = async () => {
      const messages = montarMensagens(pedido);
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 24_000);
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (apiToken) headers.Authorization = `Bearer ${apiToken}`;
        const resp = await fetchFn(apiUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: apiModel,
            messages,
            temperature: 0.25,
            max_tokens: MAX_TOKENS_MODO[pedido.modo] || 680,
          }),
          signal: ctrl.signal,
        });
        if (!resp.ok) return { ok: false, status: 502, error: 'upstream_failed' };
        const j = await resp.json().catch(() => null);
        const bruto = j?.choices?.[0]?.message?.content ?? j?.answer ?? '';
        const answer = limparResposta(bruto);
        if (!answer) return { ok: false, status: 422, error: 'rejected' };
        const model = String(j?.model || apiModel);
        cache.set(chave, { answer, model, exp: now() + 3600_000 });
        if (cache.size > 300) cache.delete(cache.keys().next().value);
        return { ok: true, answer, model, modo: pedido.modo, cached: false };
      } catch (e) {
        return { ok: false, status: e?.name === 'AbortError' ? 504 : 502, error: e?.name === 'AbortError' ? 'timeout' : 'upstream_failed' };
      } finally {
        clearTimeout(timer);
      }
    };

    let p = inflight.get(chave);
    if (!p) {
      p = executar().finally(() => inflight.delete(chave));
      inflight.set(chave, p);
    }
    const r = await p;
    if (!r.ok) { res.status(r.status).json({ ok: false, error: r.error }); return; }
    res.status(200).json(r);
  };
}
