// Configuração lida das variáveis de ambiente A CADA requisição (o "kill switch" — esvaziar ASK_ENABLED na Vercel — e os testes funcionam sem
// reiniciar nada). Segredos (HF_TOKEN, MODAL_KEY, MODAL_SECRET, MODAL_ASK_BEARER, UPSTASH_*) só existem nas variáveis de ambiente da Vercel.
// Neste app só há a explicação gerada (/api/ask): Space do Hugging Face como provedor principal e, desde 10/12/2026, um endpoint no Modal
// como RESERVA opcional (desligada enquanto MODAL_ASK_ENDPOINT estiver vazio). Não há NLU na nuvem.

const ORIGENS_PADRAO = ['https://saibatudo.net', 'https://www.saibatudo.net', 'https://saibatudo-llms.vercel.app'];

function inteiro(valor, padrao, min, max) {
  if (valor === undefined || valor === null || String(valor).trim() === '') return padrao;
  const n = Number(valor);
  if (!Number.isFinite(n)) return padrao;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/** Aceita https:// (e http://localhost/127.0.0.1 para desenvolvimento). Devolve a URL ou ''. */
function urlSegura(valor) {
  const s = (valor ?? '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol === 'https:' || (u.protocol === 'http:' && local)) return u.toString();
  } catch { /* inválida */ }
  return '';
}

export function parseOrigins(valor) {
  const lista = String(valor ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return lista.length ? lista : [...ORIGENS_PADRAO];
}

export function readConfig(env = process.env) {
  return {
    // --- Explicação gerada (/api/ask). DESLIGADA por padrão: só liga com ASK_ENABLED=1 E o Space configurado (URL https + token).
    askEnabled: (env.ASK_ENABLED ?? '').trim() === '1',
    askModelVersion: (env.ASK_MODEL_VERSION ?? '').trim() || 'dev',
    hfAskUrl: urlSegura(env.HF_ASK_SPACE_URL),
    hfToken: (env.HF_TOKEN ?? '').trim(),
    askHfDailyBudget: inteiro(env.HF_ASK_DAILY_BUDGET, 200, 0, 100_000),
    askHfTimeoutMs: inteiro(env.HF_ASK_TIMEOUT_MS, 25000, 1000, 60000),
    // RESERVA: endpoint de texto no Modal (backend/modal/ask_app.py; a GPU cobra o contêiner inteiro), com orçamento diário próprio e baixo.
    // Autenticação: Modal-Key + Modal-Secret (proxy auth do Modal) e/ou Authorization: Bearer (MODAL_ASK_BEARER). Esvaziar o endpoint
    // ou zerar o orçamento desliga só a reserva; ASK_ENABLED vazio desliga tudo.
    modalAskEndpoint: urlSegura(env.MODAL_ASK_ENDPOINT),
    modalKey: (env.MODAL_KEY ?? '').trim(),
    modalSecret: (env.MODAL_SECRET ?? '').trim(),
    modalAskBearer: (env.MODAL_ASK_BEARER ?? '').trim(),
    askModalDailyBudget: inteiro(env.MODAL_ASK_DAILY_BUDGET, 15, 0, 100_000),
    askModalTimeoutMs: inteiro(env.MODAL_ASK_TIMEOUT_MS, 30000, 1000, 45000),
    // Prazo da requisição inteira (principal + reserva): a função da Vercel tem maxDuration 50 s (api/ask.js).
    askTotalTimeoutMs: inteiro(env.ASK_TOTAL_TIMEOUT_MS, 45000, 5000, 48000),

    // --- limites por cliente
    rateIpPerMin: inteiro(env.RATE_IP_PER_MIN, 20, 1, 10_000),
    rateIidPerDay: inteiro(env.RATE_IID_PER_DAY, 60, 1, 100_000),
    cacheTtlMs: inteiro(env.CACHE_TTL_SECONDS, 3600, 1, 86_400) * 1000,
    cacheMax: inteiro(env.CACHE_MAX_ENTRIES, 500, 10, 5000),

    // --- CORS
    allowedOrigins: parseOrigins(env.ALLOWED_ORIGINS),

    // --- saúde
    version: (env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 7) || 'dev',
  };
}

/** Space do Hugging Face configurado (URL https + token)? */
export const askTemHf = (cfg) => Boolean(cfg.hfAskUrl && cfg.hfToken);

/** Endpoint de texto do Modal configurado (URL https explícita + credencial: par Modal-Key/Modal-Secret ou Bearer)? */
export const askTemModal = (cfg) => Boolean(cfg.modalAskEndpoint && ((cfg.modalKey && cfg.modalSecret) || cfg.modalAskBearer));

/** O /api/ask está ligado? O kill switch tem de ser inequívoco: chave + pelo menos um provedor. */
export const askAtivo = (cfg) => Boolean(cfg.askEnabled && (askTemHf(cfg) || askTemModal(cfg)));
