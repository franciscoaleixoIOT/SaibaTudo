// GET /reforma-tributaria/api/health
import { readFile } from 'node:fs/promises';
import { criarProntidao } from './_lib/prontidao.js';

const MANIFESTO = new URL('../data/reforma-tributaria/manifest.json', import.meta.url);

export async function lerResumoDados() {
  try {
    const m = JSON.parse(await readFile(MANIFESTO, 'utf8'));
    const ts = Date.parse(m.generatedAt);
    return {
      version: m.version ?? null,
      generatedAt: m.generatedAt ?? null,
      packageAgeDays: Number.isNaN(ts) ? null : Math.max(0, Math.floor((Date.now() - ts) / 86_400_000)),
      baseRfb: m.baseRfb ?? null,
      contagens: m.contagens ?? null,
    };
  } catch {
    return null;
  }
}

// ?ia=1 devolve também ia: 'pronta' | 'ligando' | 'desligada': visita leve ao Space, sem GPU nem cota, que o acorda se estiver dormindo.
export const criarHealth = ({ prontidao = criarProntidao() } = {}) => async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ ok: false, error: 'method_not_allowed' });
    return;
  }
  const temSpace = Boolean(process.env.HF_ASK_SPACE_URL && process.env.HF_TOKEN);
  const temModal = Boolean(process.env.MODAL_ASK_URL);
  const askOn = process.env.ASK_ENABLED === '1' && (temSpace || temModal);
  // a ordem do rótulo é a ordem real das tentativas em api/ask.js (ASK_PRIMARY=hf_space põe o Space na frente)
  const spacePrimeiro = temSpace && String(process.env.ASK_PRIMARY || '').trim() === 'hf_space';
  const provider = !askOn ? 'none' : temSpace && temModal ? (spacePrimeiro ? 'hf_space+modal' : 'modal+hf_space') : temSpace ? 'hf_space' : 'modal';
  const querIa = new URL(req.url || '/', 'http://x').searchParams.get('ia') === '1';
  const [data, ia] = await Promise.all([lerResumoDados(), querIa ? (askOn && temSpace ? prontidao(process.env.HF_ASK_SPACE_URL, process.env.HF_TOKEN) : 'desligada') : undefined]);
  res.status(200).json({
    ok: true,
    app: 'reforma-tributaria',
    version: (process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7),
    model: process.env.ASK_MODEL_VERSION || 'Qwen3-30B-A3B-Instruct-2507',
    ask: askOn ? 'on' : 'off',
    provider,
    ...(ia ? { ia } : {}),
    data,
    time: new Date().toISOString(),
  });
};

export default criarHealth();
