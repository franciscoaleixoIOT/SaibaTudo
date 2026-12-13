// Veredito do verificador de PRODUÇÃO (api/_lib/fidelidade.js) para uma lista de respostas, com os mesmos argumentos de api/ask.js:
//   verificarFidelidade({ pergunta: q, contexto: context, trechos, resposta, idioma })
// `idioma` é o idioma pedido (pt-BR, en, es, de, fr): com ele o verificador rejeita resposta em outro idioma (`idioma_errado`), como em
// produção. Item sem `idioma` é erro de quem chama: o veredito sai `erro_verificador`, nunca aprovado sem conferir o idioma.
// Nada é reimplementado aqui. Uso (de dentro de apps/reforma-tributaria):
//   node backend/retrain/verificar_producao.mjs      stdin: [{ chave, q, context, trechos, idioma, resposta }]
// Saída: [{ chave, ok, motivo, detalhe, fontes }] na mesma ordem.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { verificarFidelidade } = await import(pathToFileURL(path.join(APP, 'api/_lib/fidelidade.js')).href);
const IDIOMAS = ['pt-BR', 'en', 'es', 'de', 'fr']; // os mesmos de api/ask.js

const partes = [];
for await (const parte of process.stdin) partes.push(parte);
const itens = JSON.parse(Buffer.concat(partes).toString('utf8') || '[]');

process.stdout.write(JSON.stringify(itens.map((it) => {
  try {
    if (!IDIOMAS.includes(it.idioma)) throw new Error(`idioma ausente ou inválido: ${it.idioma}`);
    const r = verificarFidelidade({ pergunta: it.q, contexto: it.context, trechos: it.trechos ?? [], resposta: String(it.resposta ?? ''), idioma: it.idioma });
    return r.ok
      ? { chave: it.chave, ok: true, motivo: null, detalhe: null, fontes: r.fontes ?? [] }
      : { chave: it.chave, ok: false, motivo: r.motivo ?? 'rejected', detalhe: r.detalhe ?? null, fontes: [] };
  } catch (e) {
    return { chave: it.chave, ok: false, motivo: 'erro_verificador', detalhe: String(e?.message ?? e), fontes: [] };
  }
})));
