// Medição do assistente local sobre o conjunto de avaliação (sugestões da tela + perguntas escritas pela equipe).
// Não lê nem grava nada de usuários: as perguntas vêm de web/avaliacao/perguntas.json, do catálogo i18n e dos perfis.
// Uso: node web/tools/avaliacao.mjs [--json arquivo]   (roda de dentro de apps/reforma-tributaria)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { responderLocal } from '../src/reforma-tributaria/js/answers.js';
import { IDIOMAS, catalogo } from '../src/reforma-tributaria/js/i18n.js';
import { PERFIS } from '../src/reforma-tributaria/js/perfis.js';

export const RAIZ = resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const HOJE_PADRAO = new Date();

export function carregarDados(dir = resolve(RAIZ, 'data/reforma-tributaria')) {
  const ler = (rel) => JSON.parse(readFileSync(resolve(dir, rel), 'utf8'));
  const opcional = (rel) => { try { return ler(rel); } catch { return null; } };
  return {
    manifest: ler('manifest.json'),
    regras: ler('regras.json'),
    fontes: ler('fontes.json'),
    csts: ler('tabelas/csts.json'),
    cClassTrib: ler('tabelas/cclasstrib.json'),
    anexos: ler('tabelas/anexos.json'),
    ncmBeneficios: ler('tabelas/ncm_beneficios.json'),
    impostoSeletivoNcm: ler('tabelas/imposto_seletivo_ncm.json'),
    nbsServicos: ler('tabelas/nbs_servicos.json'),
    simplesNacional: opcional('tabelas/simples_nacional.json'),
    dfe: opcional('tabelas/dfe.json'),
    novidades: ler('novidades.json'),
    textos: ler('textos/oficial/lote-001.json'),
  };
}

/** Conjunto de avaliação: perguntas do arquivo + sugestões da tela (5 idiomas) + sugestões de cada perfil. */
export function conjuntoAvaliacao() {
  const arq = JSON.parse(readFileSync(resolve(RAIZ, 'web/avaliacao/perguntas.json'), 'utf8'));
  const itens = arq.perguntas.map((p) => ({ idioma: 'pt-BR', ...p, origem: 'avaliacao' }));
  for (const idioma of IDIOMAS) {
    for (const q of catalogo(idioma).sugestoes) itens.push({ perfil: 'tela', idioma, q, origem: 'sugestao-tela' });
  }
  for (const p of PERFIS) {
    for (const q of p.sugestoes || []) itens.push({ perfil: p.id, idioma: 'pt-BR', q, origem: 'sugestao-perfil' });
  }
  const vistos = new Set();
  return itens.filter((x) => { const k = `${x.idioma}|${x.q}`; if (vistos.has(k)) return false; vistos.add(k); return true; });
}

export function textoDaResposta(r) {
  return [r.titulo, ...(r.blocos || []).map((b) => {
    if (b.tipo === 'kv') return (b.itens || []).map((i) => `${i.rotulo}: ${i.valor}`).join('\n');
    if (b.tipo === 'lista') return [b.titulo, ...(b.itens || [])].filter(Boolean).join('\n');
    return b.texto || '';
  })].filter(Boolean).join('\n');
}

const RE_BASE_LEGAL = /\b(LC|EC|Lei Complementar|Emenda Constitucional|Decreto|Portaria)\s*(n[ºo.]*\s*)?\d|\barts?\.\s*\d/i;
const RE_VIGENCIA = /vig[êe]ncia|fase atual|em vigor|a partir de|ano-teste|\b20(2[6-9]|3[0-3])\b/i;
const RE_EXEMPLO = /R\$\s?\d/;
export const MIN_CARACTERES = 400;

/** Mede uma resposta: resolvida, intenção, tamanho e presença de fonte, base legal, vigência, exemplo e botões relacionados. */
export function medirResposta(r, esperado) {
  const texto = textoDaResposta(r);
  const m = {
    intent: r.intent,
    resolvida: Boolean(r.resolvida),
    intentOk: esperado ? r.intent === esperado : null,
    caracteres: texto.length,
    blocos: (r.blocos || []).length,
    fontes: (r.fontes || []).length,
    temFonte: (r.fontes || []).length > 0,
    temBaseLegal: RE_BASE_LEGAL.test(texto),
    temVigencia: RE_VIGENCIA.test(texto),
    temExemplo: RE_EXEMPLO.test(texto),
    relacionadas: (r.relacionadas || []).length,
  };
  const motivos = [];
  if (m.resolvida && r.intent !== 'RECUSA_FRAUDE') {
    if (m.caracteres < MIN_CARACTERES) motivos.push('curta');
    if (!m.temBaseLegal) motivos.push('sem-base-legal');
    if (!m.temVigencia) motivos.push('sem-vigencia');
    if (m.relacionadas < 3) motivos.push('poucos-botoes');
    if (!m.temFonte) motivos.push('sem-fonte');
  }
  m.fraca = motivos;
  return m;
}

export function avaliar(dados, { hoje = HOJE_PADRAO, responder = responderLocal } = {}) {
  const itens = conjuntoAvaliacao().map((item) => {
    const r = responder(item.q, dados, { idioma: item.idioma, hoje });
    return { ...item, esperada: item.intent || null, ...medirResposta(r, item.intent) };
  });
  // Recusas de fraude e perguntas fora de escopo contam só na taxa de intenção certa: não se espera resposta para elas.
  const NAO_RESPONDER = ['DESCONHECIDA', 'RECUSA_FRAUDE'];
  const respondiveis = itens.filter((x) => !NAO_RESPONDER.includes(x.esperada));
  const n = respondiveis.length;
  const media = (f) => Math.round(respondiveis.reduce((a, x) => a + f(x), 0) / Math.max(1, n));
  const pct = (f) => Math.round((respondiveis.filter(f).length / Math.max(1, n)) * 1000) / 10;
  const comIntent = itens.filter((x) => x.intentOk !== null);
  return {
    geradoEm: hoje.toISOString(),
    total: itens.length,
    respondiveis: n,
    naoEntendidas: respondiveis.filter((x) => !x.resolvida).map((x) => ({ idioma: x.idioma, perfil: x.perfil, q: x.q })),
    intencaoErrada: comIntent.filter((x) => !x.intentOk).map((x) => ({ idioma: x.idioma, q: x.q, esperada: x.esperada, obtida: x.intent })),
    fracas: respondiveis.filter((x) => x.resolvida && x.fraca.length).map((x) => ({ idioma: x.idioma, perfil: x.perfil, q: x.q, motivos: x.fraca })),
    resumo: {
      entendidasPct: pct((x) => x.resolvida),
      intencaoCertaPct: Math.round((comIntent.filter((x) => x.intentOk).length / Math.max(1, comIntent.length)) * 1000) / 10,
      comFontePct: pct((x) => x.temFonte),
      comBaseLegalPct: pct((x) => x.temBaseLegal),
      comVigenciaPct: pct((x) => x.temVigencia),
      comExemploPct: pct((x) => x.temExemplo),
      comBotoesPct: pct((x) => x.relacionadas >= 3),
      fracasPct: pct((x) => x.resolvida && x.fraca.length > 0),
      mediaCaracteres: media((x) => x.caracteres),
      mediaBlocos: Math.round((respondiveis.reduce((a, x) => a + x.blocos, 0) / Math.max(1, n)) * 10) / 10,
      mediaBotoes: Math.round((respondiveis.reduce((a, x) => a + x.relacionadas, 0) / Math.max(1, n)) * 10) / 10,
    },
    itens,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rel = avaliar(carregarDados());
  const i = process.argv.indexOf('--json');
  if (i > 0 && process.argv[i + 1]) writeFileSync(process.argv[i + 1], JSON.stringify(rel, null, 1));
  console.log(JSON.stringify({ total: rel.total, respondiveis: rel.respondiveis, ...rel.resumo, naoEntendidas: rel.naoEntendidas.length, intencaoErrada: rel.intencaoErrada.length }, null, 1));
}
