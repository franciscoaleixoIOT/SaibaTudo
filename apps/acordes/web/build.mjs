#!/usr/bin/env node
// Gera web/dist (site estático + PWA em /acordes/) sem dependências npm. Mesmo desenho do build dos outros apps SaibaTudo.
//
//   node web/build.mjs
//
// Variáveis de ambiente (opcionais):
//   OUT_DIR       pasta de saída (padrão: web/dist)
//   NO_MINIFY=1   não minifica JS/CSS
//
// O que faz: (1) copia web/src/acordes/** para dist/acordes/ e minifica JS/CSS; (2) copia ícones/marca e converte a fonte Poppins (OFL)
// para WOFF; (3) calcula o hash do conteúdo do app e gera build-info.js e o service worker versionado (pré-cache do app inteiro: o
// Acordes não tem pacote de dados nem API, tudo é calculado no aparelho).
// Todos os caminhos publicados começam em /acordes/ (o projeto é servido assim, direto ou por rewrite de saibatudo.net).
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, gzipSync } from 'node:zlib';
import { minifyCss, minifyJs } from './tools/minify.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(aqui, '..');
const SRC = join(aqui, 'src');
const OUT_RAIZ = resolve(process.env.OUT_DIR ?? join(aqui, 'dist'));
const OUT = join(OUT_RAIZ, 'acordes');
const BRAND = join(RAIZ, 'brand');

const posix = (p) => p.split(sep).join('/');
const falhar = (msg) => { console.error(`\nERRO: ${msg}`); process.exit(1); };
const log = (msg) => console.log(msg);

function* arquivos(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* arquivos(p);
    else yield p;
  }
}
const copiar = (de, para) => { mkdirSync(dirname(para), { recursive: true }); copyFileSync(de, para); };

// ---------------------------------------------------------------------------------------------------- 1. limpeza e src
rmSync(OUT_RAIZ, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(SRC, 'acordes'), OUT, { recursive: true });
log(`✔ web/src/acordes → ${relative(RAIZ, OUT)}`);

// minificação conservadora de JS/CSS (NO_MINIFY=1 desliga). sw.js, build-info.js e theme-init.js não passam por aqui.
if (process.env.NO_MINIFY !== '1') {
  let antes = 0;
  let depois = 0;
  for (const f of arquivos(OUT)) {
    const r = posix(relative(OUT, f));
    if (!/^(js|css)\/.*\.(js|css)$/.test(r) || r === 'js/build-info.js') continue;
    const bruto = readFileSync(f, 'utf8');
    const min = r.endsWith('.css') ? minifyCss(bruto) : minifyJs(bruto);
    antes += Buffer.byteLength(bruto);
    depois += Buffer.byteLength(min);
    writeFileSync(f, min);
  }
  log(`✔ minificação JS/CSS: ${(antes / 1024).toFixed(0)} KB → ${(depois / 1024).toFixed(0)} KB`);
}

// ---------------------------------------------------------------------------------------------------- 2. marca e fontes
const pngs = join(BRAND, 'png');
let nBrand = 0;
if (existsSync(pngs)) {
  for (const f of readdirSync(pngs)) {
    if (/^(pwa-acordes-|favicon-|apple-touch-icon-180\.png$|og-acordes-)/.test(f)) { copiar(join(pngs, f), join(OUT, 'brand', f)); nBrand++; }
  }
}
if (existsSync(join(BRAND, 'acordes-icon.svg'))) { copiar(join(BRAND, 'acordes-icon.svg'), join(OUT, 'brand', 'acordes-icon.svg')); nBrand++; }
log(`✔ brand: ${nBrand} arquivos`);
if (!existsSync(join(OUT, 'brand', 'pwa-acordes-512.png'))) falhar('brand/png/pwa-acordes-512.png ausente: rode node web/tools/gerar_icones.mjs');

/** TTF → WOFF 1.0 (cada tabela comprimida com zlib). Sem dependências. */
function ttfParaWoff(ttf) {
  const numTables = ttf.readUInt16BE(4);
  const tabelas = [];
  for (let i = 0; i < numTables; i++) {
    const o = 12 + i * 16;
    const tag = ttf.subarray(o, o + 4);
    const checksum = ttf.readUInt32BE(o + 4);
    const offset = ttf.readUInt32BE(o + 8);
    const length = ttf.readUInt32BE(o + 12);
    const dados = ttf.subarray(offset, offset + length);
    const comp = deflateSync(dados, { level: 9 });
    tabelas.push({ tag, checksum, length, dados: comp.length < length ? comp : dados, compLength: Math.min(comp.length, length) });
  }
  tabelas.sort((a, b) => Buffer.compare(a.tag, b.tag));
  const pad4 = (n) => (n + 3) & ~3;
  let off = 44 + numTables * 20;
  const dir = Buffer.alloc(numTables * 20);
  const partes = [];
  let totalSfnt = 12 + numTables * 16;
  tabelas.forEach((t, i) => {
    t.tag.copy(dir, i * 20);
    dir.writeUInt32BE(off, i * 20 + 4);
    dir.writeUInt32BE(t.compLength, i * 20 + 8);
    dir.writeUInt32BE(t.length, i * 20 + 12);
    dir.writeUInt32BE(t.checksum, i * 20 + 16);
    const bloco = Buffer.alloc(pad4(t.compLength));
    t.dados.copy(bloco);
    partes.push(bloco);
    off += bloco.length;
    totalSfnt += pad4(t.length);
  });
  const cab = Buffer.alloc(44);
  cab.write('wOFF', 0, 'latin1');
  ttf.copy(cab, 4, 0, 4); // flavor (versão do sfnt)
  cab.writeUInt32BE(off, 8); // tamanho total do WOFF
  cab.writeUInt16BE(numTables, 12);
  cab.writeUInt32BE(totalSfnt, 16);
  return Buffer.concat([cab, dir, ...partes]);
}
const fonteTtf = join(BRAND, 'fonts', 'Poppins-SemiBold.ttf');
if (existsSync(fonteTtf)) {
  mkdirSync(join(OUT, 'fonts'), { recursive: true });
  const woff = ttfParaWoff(readFileSync(fonteTtf));
  writeFileSync(join(OUT, 'fonts', 'poppins-semibold.woff'), woff);
  if (existsSync(join(BRAND, 'fonts', 'OFL.txt'))) copiar(join(BRAND, 'fonts', 'OFL.txt'), join(OUT, 'fonts', 'OFL.txt'));
  log(`✔ fonte Poppins SemiBold (OFL) → WOFF (${(woff.length / 1024).toFixed(0)} KB)`);
} else {
  log('! brand/fonts/Poppins-SemiBold.ttf ausente: o site usará a fonte do sistema');
}

// ---------------------------------------------------------------------------------------------------- 3. versão e service worker
const SEM_HASH = new Set(['sw.js', 'js/build-info.js']);
const hash = createHash('sha256');
const lista = [...arquivos(OUT)].map((f) => posix(relative(OUT, f))).filter((r) => !SEM_HASH.has(r)).sort();
for (const r of lista) hash.update(r).update('\0').update(readFileSync(join(OUT, ...r.split('/')))).update('\0');
const BUILD = hash.digest('hex').slice(0, 12);

writeFileSync(join(OUT, 'js', 'build-info.js'),
  `// Gerado por web/build.mjs — hash do conteúdo do app (sem timestamp: a build é reproduzível).\nexport const BUILD = ${JSON.stringify(BUILD)};\n`);

/** URL "limpa" (cleanUrls): index.html → /acordes/ ; x/index.html → /acordes/x ; x.html → /acordes/x. */
const url = (r) => {
  if (r === 'index.html') return '/acordes/';
  if (r.endsWith('/index.html')) return `/acordes/${r.slice(0, -'/index.html'.length)}`;
  if (r.endsWith('.html')) return `/acordes/${r.slice(0, -'.html'.length)}`;
  return `/acordes/${r}`;
};
const shell = [...lista.filter((r) => !/^brand\/og-/.test(r) && !r.endsWith('.map')).map(url), '/acordes/js/build-info.js'].filter((u, i, a) => a.indexOf(u) === i);

{
  const f = join(OUT, 'sw.js');
  let s = readFileSync(f, 'utf8');
  s = s.replace(/\/\*__BUILD__\*\/\s*'dev'/, JSON.stringify(BUILD));
  const rx = /\/\*__PRECACHE__\*\/\s*\[\]/;
  if (!rx.test(s)) falhar('marcador PRECACHE ausente em sw.js');
  s = s.replace(rx, JSON.stringify(shell));
  if (s.includes('/*__BUILD__*/')) falhar('marcador BUILD não substituído em sw.js');
  if (process.env.NO_MINIFY !== '1') {
    s = minifyJs(s).replace(/^const VERSAO=/m, 'const VERSAO = ').replace(/const PRECACHE=/, 'const PRECACHE = ');
  }
  writeFileSync(f, s);
}

// ---------------------------------------------------------------------------------------------------- resumo
const soma = (filtro) => {
  let bruto = 0; let gz = 0;
  for (const r of lista) if (filtro(r)) { const b = readFileSync(join(OUT, ...r.split('/'))); bruto += b.length; gz += gzipSync(b).length; }
  return `${(bruto / 1024).toFixed(1)} KB (gzip ${(gz / 1024).toFixed(1)} KB)`;
};
log(`\nBuild ${BUILD} concluída em ${relative(RAIZ, OUT_RAIZ) || '.'}`);
log(`  JS+CSS do app: ${soma((r) => /^(js|css)\//.test(r) && /\.(js|css)$/.test(r))}`);
let total = 0;
for (const f of arquivos(OUT_RAIZ)) total += statSync(f).size;
log(`  Tamanho total de dist: ${(total / 1024).toFixed(0)} KB (${shell.length} URLs no pré-cache)`);
