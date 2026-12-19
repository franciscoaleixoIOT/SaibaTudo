// Colhe e resume perguntas opt-in gravadas em Upstash Redis pelo botão "Ajudar a melhorar o app" (quimica:melhoria:*).
// Nunca imprime tokens nem dados pessoais; dedupica e ordena por recorrência para alimentar o backlog de treino/NLU.
// Uso (de apps/quimica): node tools/colher_melhoria.mjs [--limit 200] [--out relatorios/melhoria_resumo.json]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const URL_REDIS = (process.env.UPSTASH_REDIS_REST_URL ?? '').trim().replace(/\/+$/, '');
const TOKEN_REDIS = (process.env.UPSTASH_REDIS_REST_TOKEN ?? '').trim();

function argValor(nome, padrao = null) {
  const i = process.argv.indexOf(nome);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : padrao;
}

const limite = Math.max(1, Math.min(2000, Number(argValor('--limit', '200')) || 200));
const saida = argValor('--out', null);

if (!URL_REDIS || !TOKEN_REDIS) {
  console.log('UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN não definidos; nada a colher.');
  process.exit(0);
}

async function redisCmd(args) {
  const r = await fetch(URL_REDIS, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN_REDIS}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`Upstash HTTP ${r.status}`);
  const j = await r.json();
  if (j.error) throw new Error(String(j.error));
  return j.result;
}

function norm(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const chaves = [];
let cursor = '0';
do {
  const res = await redisCmd(['SCAN', cursor, 'MATCH', 'quimica:melhoria:*', 'COUNT', '100']);
  cursor = String(res?.[0] ?? '0');
  const lote = Array.isArray(res?.[1]) ? res[1] : [];
  for (const k of lote) {
    chaves.push(k);
    if (chaves.length >= limite) break;
  }
} while (cursor !== '0' && chaves.length < limite);

const grupos = new Map();
let totalItens = 0;

for (const k of chaves) {
  const bruto = await redisCmd(['GET', k]).catch(() => null);
  if (!bruto) continue;
  let doc;
  try {
    doc = typeof bruto === 'string' ? JSON.parse(bruto) : bruto;
  } catch {
    continue;
  }
  const lista = Array.isArray(doc?.perguntas) ? doc.perguntas : Array.isArray(doc) ? doc : [doc];
  for (const item of lista) {
    const texto = String(item?.q ?? item?.pergunta ?? '').replace(/\s+/g, ' ').trim();
    if (texto.length < 3 || texto.length > 300) continue;
    totalItens++;
    const ch = norm(texto);
    const atual = grupos.get(ch) ?? { exemplo: texto, contagem: 0, intents: {} };
    atual.contagem++;
    const intent = String(item?.intent ?? 'DESCONHECIDA');
    atual.intents[intent] = (atual.intents[intent] ?? 0) + 1;
    grupos.set(ch, atual);
  }
}

const ranking = [...grupos.values()].sort((a, b) => b.contagem - a.contagem).slice(0, 100);
const resumo = {
  geradoEm: new Date().toISOString(),
  chavesLidas: chaves.length,
  totalPerguntas: totalItens,
  unicas: grupos.size,
  topRecorrentes: ranking,
};

if (saida) {
  const dest = resolve(saida);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, JSON.stringify(resumo, null, 2), 'utf-8');
  console.log(`Resumo salvo em ${dest} (${resumo.totalPerguntas} perguntas, ${resumo.unicas} únicas).`);
} else {
  console.log(JSON.stringify(resumo, null, 2));
}
