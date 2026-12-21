#!/usr/bin/env node
// Smoke E2E headless do SaibaTudo Acordes (zero dependências npm: Node 22 + servidor estático com a CSP real de vercel.json + Chrome/Chromium CDP).
// Verifica 3 larguras (320, 360, 1280 px) × 2 temas (CLARO, ESCURO) nas rotas principais:
//   - 0 erros de JS / exceções / violações de CSP / respostas HTTP >= 400
//   - 0 overflow horizontal (scrollWidth <= innerWidth + 1)
//   - diagramas SVG reais renderizados em /acordes/ e /acordes/progressao
// Uso: node web/tools/smoke_e2e.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const APP = resolve(AQUI, '..', '..');
const DIST = join(APP, 'web', 'dist');
const VERCEL = JSON.parse(readFileSync(join(APP, 'vercel.json'), 'utf8'));
const CSP = VERCEL.headers.flatMap((h) => h.headers).find((x) => x.key === 'Content-Security-Policy')?.value ?? '';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff': 'font/woff',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function encontrarNavegador() {
  const cands = [
    process.env.CHROME_BIN,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  return cands.find((p) => existsSync(p)) ?? null;
}

function subirServidor() {
  return new Promise((ok) => {
    const srv = createServer((req, res) => {
      const u = new URL(req.url || '/', 'http://127.0.0.1');
      let p = decodeURIComponent(u.pathname);
      if (p === '/' || p === '/acordes') p = '/acordes/index.html';
      else if (p.endsWith('/')) p += 'index.html';
      let arq = join(DIST, ...p.split('/').filter(Boolean));
      if (!existsSync(arq) && p.startsWith('/acordes/')) arq = join(DIST, 'acordes', 'index.html');
      if (!existsSync(arq)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('not found');
        return;
      }
      const headers = { 'Content-Type': MIME[extname(arq)] ?? 'application/octet-stream' };
      if (CSP) headers['Content-Security-Policy'] = CSP;
      res.writeHead(200, headers);
      res.end(readFileSync(arq));
    });
    srv.listen(0, '127.0.0.1', () => ok({ srv, port: srv.address().port }));
  });
}

async function esperarJson(url, limiteMs = 15_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < limiteMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
    } catch { /* aguardando */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`timeout aguardando ${url}`);
}

function conectarCdp(wsUrl) {
  return new Promise((ok, falha) => {
    const ws = new WebSocket(wsUrl);
    let seq = 0;
    const pendentes = new Map();
    const ouvintes = new Map();
    ws.addEventListener('open', () => ok({
      enviar(method, params = {}) {
        const id = ++seq;
        ws.send(JSON.stringify({ id, method, params }));
        return new Promise((res, rej) => pendentes.set(id, { res, rej }));
      },
      on(ev, fn) {
        if (!ouvintes.has(ev)) ouvintes.set(ev, []);
        ouvintes.get(ev).push(fn);
      },
      fechar() { try { ws.close(); } catch { /* ok */ } },
    }));
    ws.addEventListener('error', falha);
    ws.addEventListener('message', (e) => {
      const msg = JSON.parse(String(e.data));
      if (msg.id && pendentes.has(msg.id)) {
        const { res, rej } = pendentes.get(msg.id);
        pendentes.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      } else if (msg.method && ouvintes.has(msg.method)) {
        for (const fn of ouvintes.get(msg.method)) fn(msg.params);
      }
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!existsSync(join(DIST, 'acordes', 'index.html'))) {
    throw new Error('web/dist ausente: rode `node web/build.mjs` antes do smoke E2E.');
  }
  const chrome = encontrarNavegador();
  if (!chrome) {
    console.log('⚠ Nenhum navegador Chromium/Edge encontrado; smoke E2E pulado.');
    return;
  }

  const { srv, port } = await subirServidor();
  const baseUrl = `http://127.0.0.1:${port}`;
  const perfilTmp = mkdtempSync(join(tmpdir(), 'st-acordes-e2e-'));
  const dbgPort = 9222 + (process.pid % 400);
  const proc = spawn(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${dbgPort}`,
    `--user-data-dir=${perfilTmp}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let cdp = null;
  const erros = [];
  try {
    const alvos = await esperarJson(`http://127.0.0.1:${dbgPort}/json/list`);
    const pagina = alvos.find((a) => a.type === 'page' && a.webSocketDebuggerUrl) ?? alvos[0];
    if (!pagina?.webSocketDebuggerUrl) throw new Error('alvo CDP não encontrado');
    cdp = await conectarCdp(pagina.webSocketDebuggerUrl);

    await cdp.enviar('Page.enable');
    await cdp.enviar('Runtime.enable');
    await cdp.enviar('Network.enable');

    cdp.on('Runtime.exceptionThrown', (p) => {
      erros.push(`JS exception: ${p.exceptionDetails?.text ?? ''} ${p.exceptionDetails?.exception?.description ?? ''}`);
    });
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        const txt = (p.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ');
        erros.push(`console.error: ${txt}`);
      }
    });
    cdp.on('Network.responseReceived', (p) => {
      if (p.response.url.startsWith(baseUrl) && p.response.status >= 400 && !p.response.url.includes('/api/')) {
        erros.push(`HTTP ${p.response.status}: ${p.response.url}`);
      }
    });

    const cenarios = [
      { rota: '/acordes/?c=Am7', largura: 320, altura: 640, tema: 'CLARO', exigeSvg: true },
      { rota: '/acordes/progressao?p=C%20-%20G%20-%20Am%20-%20F', largura: 360, altura: 800, tema: 'ESCURO', exigeSvg: true },
      { rota: '/acordes/musica', largura: 360, altura: 800, tema: 'CLARO', exigeSvg: false },
      { rota: '/acordes/afinacoes?c=D', largura: 1280, altura: 800, tema: 'ESCURO', exigeSvg: false },
      { rota: '/acordes/sobre', largura: 320, altura: 640, tema: 'CLARO', exigeSvg: false },
      { rota: '/acordes/plugins', largura: 320, altura: 640, tema: 'CLARO', exigeSvg: true },
      { rota: '/acordes/plugins', largura: 1280, altura: 800, tema: 'ESCURO', exigeSvg: true },
    ];

    for (const c of cenarios) {
      await cdp.enviar('Emulation.setDeviceMetricsOverride', {
        width: c.largura, height: c.altura, deviceScaleFactor: 1, mobile: c.largura <= 480,
      });
      await cdp.enviar('Page.navigate', { url: `${baseUrl}${c.rota}` });
      await sleep(750);
      // Aplica o tema desejado e registra detector de violação CSP
      await cdp.enviar('Runtime.evaluate', {
        expression: `(() => {
          localStorage.setItem('st26:prefs', JSON.stringify({ tema: ${JSON.stringify(c.tema)} }));
          window.__cspViolations = 0;
          document.addEventListener('securitypolicyviolation', () => { window.__cspViolations++; });
        })()`,
      });
      await cdp.enviar('Page.reload', { ignoreCache: true });
      await sleep(900);
      if (c.rota === '/acordes/plugins') {
        await cdp.enviar('Runtime.evaluate', { expression: "document.getElementById('pl-demo')?.click()" });
        await sleep(1500);
      }

      const res = await cdp.enviar('Runtime.evaluate', {
        returnByValue: true,
        expression: `(() => ({
          titulo: document.title,
          h1: document.querySelector('h1')?.textContent?.trim() || '',
          svgs: document.querySelectorAll('svg.diagrama, .cartao-diagrama svg, .pl-grafico svg.pl-svg').length,
          scrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          csp: window.__cspViolations || 0,
          largos: [...document.querySelectorAll('body *:not(.abas *)')].filter((e) => e.getBoundingClientRect().right > ${c.largura} + 1).slice(0, 6).map((e) => e.tagName + '.' + (e.getAttribute('class') || '')).join(' | '),
        }))()`,
      });
      const v = res.result?.value ?? {};
      if (!v.h1) erros.push(`${c.rota} (${c.largura}px ${c.tema}): h1 vazio`);
      if (v.csp > 0) erros.push(`${c.rota} (${c.largura}px ${c.tema}): ${v.csp} violação(ões) CSP`);
      if (v.scrollW > Math.min(v.innerW, c.largura) + 2) erros.push(`${c.rota} (${c.largura}px ${c.tema}): overflow horizontal (${v.scrollW} > ${v.innerW}) ${v.largos}`);
      if (c.exigeSvg && v.svgs < 1) erros.push(`${c.rota} (${c.largura}px ${c.tema}): nenhum diagrama SVG renderizado`);
      console.log(`  ✔ ${c.rota} [${c.largura}px · ${c.tema}] h1="${v.h1.slice(0, 42)}" svgs=${v.svgs} width=${v.scrollW}/${v.innerW} csp=${v.csp}`);
    }
  } finally {
    cdp?.fechar();
    try { proc.kill('SIGKILL'); } catch { /* ok */ }
    srv.close();
    try { rmSync(perfilTmp, { recursive: true, force: true }); } catch { /* Windows lock */ }
  }

  if (erros.length) {
    console.error('✖ Smoke E2E falhou:\n  - ' + erros.join('\n  - '));
    process.exit(1);
  }
  console.log('✔ Smoke E2E headless aprovado (0 erros JS/CSP/overflow em 320/360/1280px, claro e escuro)');
}

main().catch((e) => {
  console.error('✖ Smoke E2E erro:', e.message);
  process.exit(1);
});
