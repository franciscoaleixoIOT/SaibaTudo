// AchaVagaAI: passa cada caso pelo handler REAL de /api/ia (api/ia.js) no caminho "nuvem SaibaTudo" e captura o que iria ao Space:
// data = [prompt, idioma, systemPrompt, '[]']. O fetch é capturado: nada sai da máquina.
// Uso: node proxy_achavaga.mjs <SaibaTudoAchaVagaIA>   (stdin: [{id, tarefa, idioma, entrada, vaga, campo?, objetivo?}])
import { escrever, importarDoApp, lerStdin } from './comum.mjs';

const appDir = process.argv[2];
const itens = JSON.parse(await lerStdin());
const { createIaHandler } = await importarDoApp(appDir, 'api/ia.js');

const env = { IA_ENABLED: '1', HF_ASK_SPACE_URL: 'https://bancada-professores.invalid', HF_TOKEN: 'bancada', IA_DAILY_BUDGET: '1000000' };
const saida = [];
for (const it of itens) {
  let enviado = null;
  const kvNulo = { hash: () => null, incrementar: async () => null };
  // um handler por caso: janela de rate limit e orçamento diário novos
  const handle = createIaHandler({
    env: () => env,
    log: () => {},
    kv: kvNulo,
    fetch: async (url, init = {}) => {
      enviado = JSON.parse(init.body)?.data ?? null;
      return new Response('{}', { status: 500 });
    },
  });
  const req = new Request('https://bancada-professores.invalid/achavagaia/api/ia', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tarefa: it.tarefa, idioma: it.idioma, entrada: it.entrada, vaga: it.vaga ?? '', ...(it.campo ? { campo: it.campo } : {}), ...(it.objetivo ? { objetivo: it.objetivo } : {}) }),
  });
  let status = 0;
  let erroProxy = null;
  try {
    const resp = await handle(req);
    status = resp.status;
    try { erroProxy = (await resp.json())?.error ?? null; } catch { /* sem corpo */ }
  } catch (e) {
    erroProxy = `excecao: ${e?.message ?? e}`;
  }
  saida.push({ id: it.id, status, erroProxy, enviado: enviado ? { prompt: enviado[0], idioma: enviado[1], systemPrompt: enviado[2], trechos: enviado[3] } : null });
}
escrever(saida);
