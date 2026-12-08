// Empacota `web/src/reforma-tributaria/` + cópia fiel byte-a-byte de `data/reforma-tributaria/` em `web/dist/reforma-tributaria/`.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(fileURLToPath(new URL('..', import.meta.url)));
const SRC = resolve(RAIZ, 'web/src/reforma-tributaria');
const DADOS = resolve(RAIZ, 'data/reforma-tributaria');
const DIST = resolve(RAIZ, 'web/dist/reforma-tributaria');

function sha256(p) {
  return createHash('sha256').update(readFileSync(p)).digest('hex');
}

// Gate de integridade antes de publicar (mesmo padrão de Eleições 2026 e Química)
const manifestPath = resolve(DADOS, 'manifest.json');
const sigPath = resolve(DADOS, 'manifest.sig');
if (!existsSync(manifestPath) || !existsSync(sigPath)) {
  throw new Error('Pacote assinado ausente em data/reforma-tributaria/ (manifest.json / manifest.sig)');
}
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
for (const [rel, info] of Object.entries(manifest.files || {})) {
  const f = resolve(DADOS, rel);
  if (!existsSync(f)) throw new Error(`Arquivo do manifesto ausente: ${rel}`);
  if (sha256(f) !== info.sha256) throw new Error(`Checksum divergente em ${rel}`);
}

rmSync(resolve(RAIZ, 'web/dist'), { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
cpSync(SRC, DIST, { recursive: true });
cpSync(DADOS, resolve(DIST, 'data'), { recursive: true });
const swDist = resolve(DIST, 'sw.js');
if (existsSync(swDist)) {
  const sw = readFileSync(swDist, 'utf8').replace(/\/\*__BUILD__\*\/\s*'dev'/, JSON.stringify(String(manifest.version).slice(0, 24)));
  writeFileSync(swDist, sw);
}
console.log(`Build concluído -> web/dist/reforma-tributaria (pacote ${manifest.version})`);
