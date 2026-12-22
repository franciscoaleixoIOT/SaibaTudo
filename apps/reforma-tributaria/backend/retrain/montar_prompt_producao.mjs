// Monta, com o CÓDIGO VIVO do app, o que o /reforma-tributaria/api/ask envia ao modelo para cada pergunta (formato de produção).
//   cliente  web/src/reforma-tributaria/js/answers.js  responderLocal + selecionarTrechosAsk (os trechoIds do botão "Explicar com IA")
//   proxy    api/ask.js  handler real: regra de fraude fiscal, resolução dos trechos no pacote assinado, contexto
// O `fetch` é trocado por um capturador: NADA sai da máquina. Nada do site nem do proxy é copiado para cá.
//
// Uso (de dentro de apps/reforma-tributaria):
//   node backend/retrain/montar_prompt_producao.mjs [--hoje AAAA-MM-DD]      stdin: [{ id, q, idioma }]
// Saída (stdout, JSON): { hoje, sugestoes: { <idioma>: [perguntas sugeridas na tela inicial] }, itens: [...] }
//   item = { id, intent, resolvida, pergunta, trechoIds, trechoIdsLocal, relacionadas: [{ id, q, espera }], status, erroProxy,
//            enviado,          // corpo que o proxy mandou ao modelo: { q, context, trechos, idioma }; null se a regra recusou antes
//            enviadoSemRegra } // só quando a regra de fraude recusou: o corpo que o proxy mandaria para os MESMOS trechoIds
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const importar = (rel) => import(pathToFileURL(path.join(APP, rel)).href);

async function lerStdin() {
  const partes = [];
  for await (const parte of process.stdin) partes.push(parte);
  return Buffer.concat(partes).toString('utf8');
}

const args = process.argv.slice(2);
const iHoje = args.indexOf('--hoje');
const hoje = iHoje >= 0 ? new Date(`${args[iHoje + 1]}T12:00:00Z`) : new Date();
if (Number.isNaN(hoje.getTime())) { console.error('--hoje inválido (use AAAA-MM-DD)'); process.exit(2); }

const itens = JSON.parse((await lerStdin()) || '[]');

// Mesmos arquivos que carregarPacote() do site lê (web/src/reforma-tributaria/js/app.js).
const ler = (rel) => JSON.parse(readFileSync(path.join(APP, 'data/reforma-tributaria', rel), 'utf8'));
const lerOpcional = (rel) => { try { return ler(rel); } catch { return undefined; } };
const dados = {
  regras: ler('regras.json'), csts: ler('tabelas/csts.json'), cClassTrib: ler('tabelas/cclasstrib.json'), anexos: ler('tabelas/anexos.json'),
  ncmBeneficios: ler('tabelas/ncm_beneficios.json'), impostoSeletivoNcm: ler('tabelas/imposto_seletivo_ncm.json'),
  nbsServicos: ler('tabelas/nbs_servicos.json'), novidades: ler('novidades.json'), textos: ler('textos/oficial/lote-001.json'),
  simplesNacional: lerOpcional('tabelas/simples_nacional.json'), dfe: lerOpcional('tabelas/dfe.json'), manifest: lerOpcional('manifest.json'),
  fontes: lerOpcional('fontes.json'), diff: lerOpcional('diff.json'),
};

// Nenhuma credencial é lida; o endereço do modelo é inválido de propósito e o fetch só captura.
for (const k of ['HF_ASK_SPACE_URL', 'HF_TOKEN', 'MODAL_ASK_KEY', 'MODAL_ASK_SECRET', 'MODAL_ASK_BEARER']) delete process.env[k];
process.env.ASK_ENABLED = '1';
process.env.MODAL_ASK_URL = 'http://gerador-dataset.invalid/ask';
let capturado = null;
globalThis.fetch = async (_url, init = {}) => {
  try { capturado = JSON.parse(init.body); } catch { capturado = null; }
  return new Response(JSON.stringify({ ok: false, error: 'gerador_dataset' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

const { responderLocal, selecionarTrechosAsk } = await importar('web/src/reforma-tributaria/js/answers.js');
const { catalogo, IDIOMAS } = await importar('web/src/reforma-tributaria/js/i18n.js');
const { criarAskHandler } = await importar('api/ask.js');

async function chamarProxy(q, trechoIds, idioma) {
  capturado = null;
  const res = { codigo: 0, corpo: null, setHeader() {}, status(n) { this.codigo = n; return this; }, json(o) { this.corpo = o; }, end() {} };
  // handler novo a cada pergunta: mesmo código, contadores e cache zerados (o limite por pessoa pararia o lote na décima primeira)
  await criarAskHandler()({ method: 'POST', body: { q, trechoIds, idioma, v: 1 } }, res);
  return { status: res.codigo, erroProxy: res.corpo?.error ?? null, enviado: capturado };
}

const saida = [];
for (const it of itens) {
  let r;
  let trechoIds = [];
  try {
    r = responderLocal(it.q, dados, { idioma: it.idioma, hoje });
    trechoIds = selecionarTrechosAsk(dados, r?.pergunta ?? it.q, r).map((t) => t.id);
  } catch (e) {
    saida.push({ id: it.id, erro: `cliente: ${e?.message ?? e}` });
    continue;
  }
  const pergunta = r?.pergunta ?? it.q;
  const p = await chamarProxy(pergunta, trechoIds, it.idioma);
  let enviadoSemRegra = null;
  if (!p.enviado && p.erroProxy === 'seguranca_fiscal') {
    // A regra de fraude decide antes do modelo. Para o modelo treinar (e ser medido) como segunda barreira, monta-se o que o proxy
    // enviaria para os mesmos trechoIds: o handler real resolve os trechos com uma pergunta neutra e a pergunta original volta ao corpo.
    // Sem trechoIds do cliente não há como reproduzir a escolha do servidor (ela depende da pergunta): o corpo vai sem evidência.
    if (trechoIds.length) {
      const n = await chamarProxy('pergunta neutra', trechoIds, it.idioma);
      if (n.enviado) enviadoSemRegra = { ...n.enviado, q: pergunta };
    }
    if (!enviadoSemRegra) enviadoSemRegra = { q: pergunta, context: '', trechos: [], idioma: it.idioma };
  }
  saida.push({
    id: it.id, intent: r?.intent ?? null, resolvida: r?.resolvida ?? null, pergunta, trechoIds, trechoIdsLocal: r?.trechoIds ?? [],
    relacionadas: (r?.relacionadas ?? []).map((b) => ({ id: b.id, q: b.q, espera: b.espera })),
    status: p.status, erroProxy: p.erroProxy, enviado: p.enviado, enviadoSemRegra,
  });
}

const sugestoes = Object.fromEntries(IDIOMAS.map((i) => [i, catalogo(i).sugestoes ?? []]));
process.stdout.write(JSON.stringify({ hoje: hoje.toISOString().slice(0, 10), sugestoes, itens: saida }));
