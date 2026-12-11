// Fonte única dos dados REAIS do corpus de treino do explicador (backend/treino/gerar_dataset.py). Roda no Node com os MESMOS módulos do
// site, para que o prompt de treino seja o de produção:
//   - contexto do gráfico: web/src/llms/js/nuvem.js → contextoDoEstado (números do pacote GloVe assinado em data/llms/, com a assinatura
//     conferida pela chave pública do pipeline);
//   - trechos: web/src/llms/js/conteudo/index.js → trechosPara (título + parágrafos, cortado em 2 000 caracteres);
//   - seções: os parágrafos didáticos de cada idioma (sem a marcação de negrito).
// Entrada (stdin, JSON): { cenarios: [{ id, palavras: [..], modo?: 'dimensoes'|'pca', destaque?: 'king', analogia?: [a, b, c],
//                          direcao?: { w1, w2, lista: [..] } }] }
// Saída (stdout, JSON): { pacote, idiomas, secoes: { <idioma>: [{ id, titulo, resumo, paragrafos, trecho }] },
//                         cenarios: [{ id, ok, faltando: [..], contextos: { <idioma>: "..." } }] }
// Uso: node backend/treino/contextos_reais.mjs < cenarios.json   (de dentro de apps/llms)
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Vetores } from '../../web/src/llms/js/data.js';
import { adicionar, alternarModo, criarEstado, definirAnalogia, definirDirecao } from '../../web/src/llms/js/explorador.js';
import { contextoDoEstado } from '../../web/src/llms/js/nuvem.js';
import { CONTEUDOS, trechosPara } from '../../web/src/llms/js/conteudo/index.js';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DADOS = resolve(APP, 'data/llms');
const BASE = 'https://treino.local/llms/data/';
const IDIOMAS = Object.keys(CONTEUDOS);

const fetchDoDisco = async (url) => {
  const rel = decodeURIComponent(new URL(String(url)).pathname.slice(new URL(BASE).pathname.length));
  const caminho = resolve(DADOS, ...rel.split('/'));
  if (!existsSync(caminho)) return new Response(null, { status: 404 });
  return new Response(readFileSync(caminho), { status: 200 });
};

const blocos = [];
for await (const c of process.stdin) blocos.push(c);
const pedido = JSON.parse(Buffer.concat(blocos).toString('utf8') || '{}');

const chave = readFileSync(resolve(APP, 'pipeline/data_signing_public.b64'), 'utf8').trim();
const V = await Vetores.carregar({ fetch: fetchDoDisco, base: BASE, chavePublicaB64: chave });
if (V.sig?.estado !== 'verificada') throw new Error('assinatura do pacote de dados não verificada');

const limpo = (s) => String(s).replace(/\*\*?/g, '');
const secoes = {};
for (const idioma of IDIOMAS) {
  secoes[idioma] = CONTEUDOS[idioma].secoes.map((s) => ({
    id: s.id,
    titulo: s.titulo,
    resumo: limpo(s.resumo),
    paragrafos: s.paragrafos.map(limpo),
    trecho: trechosPara(idioma, [s.id])[0],
  }));
}

const cenarios = [];
for (const c of pedido.cenarios ?? []) {
  const nomes = [...(c.palavras ?? []), ...(c.analogia ?? []), ...(c.direcao ? [c.direcao.w1, c.direcao.w2, ...(c.direcao.lista ?? [])] : []), ...(c.destaque ? [c.destaque] : [])];
  const faltando = [...new Set(nomes.filter((w) => V.indice(w) < 0))];
  if (faltando.length) { cenarios.push({ id: c.id, ok: false, faltando, contextos: {} }); continue; }
  const i = (w) => V.indice(w);
  let e = adicionar(criarEstado(), (c.palavras ?? []).map(i)).estado;
  if (c.modo === 'pca') e = alternarModo(e);
  if (c.destaque) e = { ...e, destaque: i(c.destaque) };
  if (c.analogia) e = definirAnalogia(e, ...c.analogia.map(i));
  if (c.direcao) e = definirDirecao(e, i(c.direcao.w1), i(c.direcao.w2), (c.direcao.lista ?? []).map(i));
  const contextos = {};
  for (const idioma of IDIOMAS) contextos[idioma] = contextoDoEstado(e, V, idioma);
  cenarios.push({ id: c.id, ok: true, faltando: [], contextos });
}

process.stdout.write(JSON.stringify({ pacote: V.manifesto?.version ?? null, idiomas: IDIOMAS, secoes, cenarios }));
