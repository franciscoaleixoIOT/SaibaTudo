// GET /reforma-tributaria/api/health
import { readFile } from 'node:fs/promises';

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

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ ok: false, error: 'method_not_allowed' });
    return;
  }
  const askOn = process.env.ASK_ENABLED === '1' && Boolean(process.env.HF_ASK_SPACE_URL && process.env.HF_TOKEN);
  res.status(200).json({
    ok: true,
    app: 'reforma-tributaria',
    version: (process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7),
    model: process.env.ASK_MODEL_VERSION || 'reforma-tributaria-v1',
    ask: askOn ? 'on' : 'off',
    data: await lerResumoDados(),
    time: new Date().toISOString(),
  });
}
