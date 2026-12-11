// Reforma Tributária: monta, com o CÓDIGO VIVO do app, o que o /ask enviaria ao modelo para cada pergunta.
//   cliente  web/src/reforma-tributaria/js/answers.js  (responderLocal + selecionarTrechosAsk: quais trechoIds o botão "Explicar com IA" manda)
//   proxy    api/ask.js (handler real: regra de fraude fiscal, resolução dos trechos no pacote assinado, contexto)
// O fetch é capturado: nada sai da máquina. Uso: node proxy_reforma.mjs <apps/reforma-tributaria>  (stdin: [{id, q, idioma}])
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { escrever, importarDoApp, instalarFetchCapturador, lerStdin } from './comum.mjs';

const appDir = process.argv[2];
const itens = JSON.parse(await lerStdin());

// Mesmos arquivos que carregarPacote() do site lê (web/src/reforma-tributaria/js/app.js).
const ler = (rel) => JSON.parse(readFileSync(path.join(appDir, 'data/reforma-tributaria', rel), 'utf8'));
const dados = {
  regras: ler('regras.json'), csts: ler('tabelas/csts.json'), cClassTrib: ler('tabelas/cclasstrib.json'), anexos: ler('tabelas/anexos.json'),
  ncmBeneficios: ler('tabelas/ncm_beneficios.json'), impostoSeletivoNcm: ler('tabelas/imposto_seletivo_ncm.json'),
  nbsServicos: ler('tabelas/nbs_servicos.json'), novidades: ler('novidades.json'), textos: ler('textos/oficial/lote-001.json'),
};

for (const k of ['HF_ASK_SPACE_URL', 'HF_TOKEN', 'MODAL_ASK_KEY', 'MODAL_ASK_SECRET', 'MODAL_ASK_BEARER']) delete process.env[k];
process.env.ASK_ENABLED = '1';
process.env.MODAL_ASK_URL = 'http://bancada-professores.invalid/ask';
const captura = instalarFetchCapturador();

const { responderLocal, selecionarTrechosAsk } = await importarDoApp(appDir, 'web/src/reforma-tributaria/js/answers.js');
const { default: handler } = await importarDoApp(appDir, 'api/ask.js');

const saida = [];
for (const it of itens) {
  let trechoIds = [];
  let pergunta = it.q;
  let intent = null;
  try {
    const r = responderLocal(it.q, dados, { idioma: it.idioma });
    intent = r?.intent ?? null;
    pergunta = r?.pergunta ?? it.q;
    trechoIds = selecionarTrechosAsk(dados, pergunta, r).map((t) => t.id);
  } catch (e) {
    saida.push({ id: it.id, erro: `cliente: ${e?.message ?? e}` });
    continue;
  }
  captura.limpar();
  const res = { codigo: 0, corpo: null, setHeader() {}, status(n) { this.codigo = n; return this; }, json(o) { this.corpo = o; }, end() {} };
  await handler({ method: 'POST', body: { q: pergunta, trechoIds, idioma: it.idioma, v: 1 } }, res);
  const env = captura.ultimo();
  saida.push({
    id: it.id, intent, trechoIds, status: res.codigo, erroProxy: res.corpo?.error ?? null,
    // o que o proxy mandou ao Modal: { q, context, trechos, idioma } (null quando a regra recusou antes do modelo)
    enviado: env ? env.corpo : null,
  });
}
escrever(saida);
