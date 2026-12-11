// Empacota `web/src/reforma-tributaria/` + cópia fiel byte-a-byte de `data/reforma-tributaria/` em `web/dist/reforma-tributaria/`.
// Versiona `sw.js` pelo hash SHA-256 de TODOS os arquivos do frontend (CSS/JS/HTML/assets), garantindo atualização imediata de tema e UI.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(fileURLToPath(new URL('..', import.meta.url)));
const SRC = resolve(RAIZ, 'web/src/reforma-tributaria');
const DADOS = resolve(RAIZ, 'data/reforma-tributaria');
const DIST = resolve(RAIZ, 'web/dist/reforma-tributaria');

function sha256(p) {
  return createHash('sha256').update(readFileSync(p)).digest('hex');
}

function* listarArquivos(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* listarArquivos(p);
    else yield p;
  }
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

// Hash reproduzível de TODOS os arquivos do frontend (exceto sw.js) + versão do manifesto de dados
const hashShell = createHash('sha256');
const arquivosFrontend = [...listarArquivos(SRC)]
  .map((f) => relative(SRC, f).replace(/\\/g, '/'))
  .filter((r) => r !== 'sw.js')
  .sort();
for (const r of arquivosFrontend) {
  hashShell.update(r).update('\0').update(readFileSync(join(SRC, r))).update('\0');
}
hashShell.update(String(manifest.version || ''));
const versaoSw = hashShell.digest('hex').slice(0, 12);

const swDist = resolve(DIST, 'sw.js');
if (existsSync(swDist)) {
  const sw = readFileSync(swDist, 'utf8').replace(/\/\*__BUILD__\*\/\s*'dev'/, JSON.stringify(versaoSw));
  writeFileSync(swDist, sw);
}
// Relatório de lacunas do assistente (melhoria contínua): fica em relatorios/, fora do pacote assinado e fora do dist.
// Nunca derruba o build; na Vercel não é gerado (lá só interessa o site).
if (!process.env.VERCEL) {
  try {
    const { gravarLacunas } = await import('./tools/lacunas.mjs');
    const l = gravarLacunas();
    console.log(`Lacunas -> relatorios/lacunas.md (${l.naoEntendidas.length} não entendidas · ${l.respostasFracas.length} fracas · ${l.temasSemSugestao.length} temas sem sugestão · ${l.novidades.semBotao.length} novidades sem botão)`);
  } catch (e) {
    console.warn(`Aviso: relatório de lacunas não gerado (${e.message})`);
  }
}
console.log(`Build concluído -> web/dist/reforma-tributaria (shell ${versaoSw} · pacote ${manifest.version})`);
