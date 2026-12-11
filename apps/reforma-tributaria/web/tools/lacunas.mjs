// Relatório de lacunas do assistente, gerado a cada build (web/build.mjs) e resumido no workflow de atualização.
// Responde três perguntas de melhoria contínua, sem coletar nada de usuários:
//   1. que perguntas do conjunto de avaliação não são entendidas, caem na intenção errada ou têm resposta fraca;
//   2. que temas do pacote assinado não têm pergunta sugerida na tela (nem a um clique, pelos botões relacionados);
//   3. que novidades/atos coletados não ganham botão de tema.
// Saída: relatorios/lacunas.json e relatorios/lacunas.md — fora de data/ (pacote assinado) e fora de web/dist (não é publicado).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { responderLocal } from '../src/reforma-tributaria/js/answers.js';
import { catalogo } from '../src/reforma-tributaria/js/i18n.js';
import { PERFIS } from '../src/reforma-tributaria/js/perfis.js';
import { temasDaNovidade } from '../src/reforma-tributaria/js/relacionadas.js';
import { RAIZ, avaliar, carregarDados } from './avaliacao.mjs';

export const SAIDA_PADRAO = resolve(RAIZ, 'relatorios');

/** Temas que o pacote traz: cada texto oficial, cada tabela consultável, cada anexo e os blocos de regras. */
function temasDoPacote(dados) {
  const temas = (dados.textos || []).map((t) => ({ id: t.id, tipo: 'texto oficial', nome: t.titulo, coberto: (r) => (r.trechoIds || []).includes(t.id) }));
  const porIntent = [
    ['tabela-ncm', 'tabela', 'Benefícios por NCM', ['CONSULTA_NCM', 'BUSCA_PRODUTO']],
    ['tabela-nbs', 'tabela', 'Serviços por NBS', ['CONSULTA_NBS']],
    ['tabela-cclasstrib', 'tabela', 'cClassTrib', ['CONSULTA_CCLASSTRIB']],
    ['tabela-cst', 'tabela', 'CST', ['CONSULTA_CST']],
    ['regras-simulador', 'regras', 'Simulador IBS/CBS', ['SIMULAR_CALCULO']],
    ['regras-aliquota-referencia', 'regras', 'Alíquota de referência', ['ALIQUOTA_REFERENCIA']],
    ['regras-marcos-legais', 'regras', 'Marcos legais', ['MARCOS_LEGAIS']],
    ['novidades', 'coleta', 'Tramitação e atos oficiais', ['NOVIDADES']],
  ];
  for (const [id, tipo, nome, intents] of porIntent) temas.push({ id, tipo, nome, coberto: (r) => intents.includes(r.intent) });
  for (const a of dados.anexos || []) temas.push({ id: `anexo-${a.numero}`, tipo: 'anexo LC 214', nome: `Anexo ${a.numero} — ${a.descricao}`, coberto: (r) => r.intent === 'CONSULTA_ANEXO' && r.entidades?.anexo === a.numero });
  return temas;
}

export function gerarLacunas(dados, { hoje = new Date() } = {}) {
  const av = avaliar(dados, { hoje });
  const sugeridas = [...new Set([...catalogo('pt-BR').sugestoes, ...PERFIS.flatMap((p) => p.sugestoes || [])])];
  const respostas = sugeridas.map((q) => responderLocal(q, dados, { idioma: 'pt-BR', hoje }));
  const umClique = respostas.flatMap((r) => r.relacionadas.map((b) => responderLocal(b.q, dados, { idioma: 'pt-BR', hoje })));
  const temas = temasDoPacote(dados).map((t) => ({
    id: t.id, tipo: t.tipo, nome: t.nome,
    sugestaoDireta: respostas.some(t.coberto),
    aUmClique: umClique.some(t.coberto),
  }));
  const coletados = [
    ...(dados.novidades?.itens || []).map((i) => ({ id: i.id, origem: i.orgao, titulo: i.identificacao, resumo: i.resumo, url: i.url })),
    ...(dados.novidades?.atos || []).map((a) => ({ id: a.id, origem: a.orgao, titulo: a.titulo, resumo: a.resumo, url: a.url })),
  ];
  const semBotao = coletados.filter((c) => temasDaNovidade(c).length === 0).map(({ id, origem, titulo, url }) => ({ id, origem, titulo, url }));
  return {
    geradoEm: hoje.toISOString(),
    pacote: dados.manifest?.version || null,
    avaliacao: { total: av.total, respondiveis: av.respondiveis, ...av.resumo },
    naoEntendidas: av.naoEntendidas,
    intencaoErrada: av.intencaoErrada,
    respostasFracas: av.fracas,
    temasSemSugestao: temas.filter((t) => !t.sugestaoDireta),
    novidades: { coletadas: coletados.length, semBotao },
    fontesAtos: dados.novidades?.fontesAtos || [],
  };
}

export function lacunasEmMarkdown(l) {
  const a = l.avaliacao;
  const lista = (itens, f, max = 12) => (itens.length ? [...itens.slice(0, max).map((x) => `- ${f(x)}`), ...(itens.length > max ? [`- … e mais ${itens.length - max}`] : [])] : ['- nenhuma']);
  const semNada = l.temasSemSugestao.filter((t) => !t.aUmClique);
  return [
    '## Reforma Tributária — lacunas do assistente',
    '',
    `Pacote \`${l.pacote}\` · ${a.total} perguntas no conjunto de avaliação (${a.respondiveis} respondíveis; perguntas escritas pela equipe e sugestões da tela, nenhuma de usuário).`,
    '',
    '| Medida | Valor |',
    '| :-- | --: |',
    `| Entendidas | ${a.entendidasPct}% |`,
    `| Intenção certa | ${a.intencaoCertaPct}% |`,
    `| Com fonte | ${a.comFontePct}% |`,
    `| Com base legal | ${a.comBaseLegalPct}% |`,
    `| Com vigência/fase | ${a.comVigenciaPct}% |`,
    `| Com exemplo numérico | ${a.comExemploPct}% |`,
    `| Com 3+ botões relacionados | ${a.comBotoesPct}% |`,
    `| Respostas fracas | ${a.fracasPct}% |`,
    `| Tamanho médio (caracteres) | ${a.mediaCaracteres} |`,
    '',
    `### Perguntas não entendidas (${l.naoEntendidas.length})`,
    ...lista(l.naoEntendidas, (x) => `[${x.idioma}] ${x.q}`),
    '',
    `### Intenção errada (${l.intencaoErrada.length})`,
    ...lista(l.intencaoErrada, (x) => `[${x.idioma}] ${x.q} — esperada ${x.esperada}, obtida ${x.obtida}`),
    '',
    `### Respostas fracas (${l.respostasFracas.length})`,
    ...lista(l.respostasFracas, (x) => `[${x.idioma}] ${x.q} — ${x.motivos.join(', ')}`),
    '',
    `### Temas do pacote sem pergunta sugerida na tela (${l.temasSemSugestao.length}; ${semNada.length} nem a um clique)`,
    ...lista(l.temasSemSugestao, (t) => `${t.nome} (${t.tipo})${t.aUmClique ? ' — alcançável por botão relacionado' : ' — **sem caminho pela tela**'}`, 30),
    '',
    `### Novidades e atos coletados sem botão de tema (${l.novidades.semBotao.length} de ${l.novidades.coletadas})`,
    ...lista(l.novidades.semBotao, (n) => `${n.origem}: ${n.titulo}`),
    ...(l.fontesAtos.length ? ['', '### Fontes de atos oficiais nesta coleta', ...l.fontesAtos.map((f) => `- ${f.orgao} — ${f.tipo}: ${f.itens} item(ns)`)] : []),
    '',
  ].join('\n');
}

export function gravarLacunas({ dados = carregarDados(), saida = SAIDA_PADRAO, hoje = new Date() } = {}) {
  const l = gerarLacunas(dados, { hoje });
  mkdirSync(saida, { recursive: true });
  writeFileSync(resolve(saida, 'lacunas.json'), `${JSON.stringify(l, null, 1)}\n`);
  writeFileSync(resolve(saida, 'lacunas.md'), lacunasEmMarkdown(l));
  return l;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--dados');
  const dados = i > 0 ? carregarDados(resolve(process.argv[i + 1])) : carregarDados();
  const l = gravarLacunas({ dados });
  console.log(readFileSync(resolve(SAIDA_PADRAO, 'lacunas.md'), 'utf8'));
  console.error(`Relatório gravado em relatorios/ (${l.naoEntendidas.length} não entendidas, ${l.respostasFracas.length} fracas, ${l.temasSemSugestao.length} temas sem sugestão, ${l.novidades.semBotao.length} novidades sem botão)`);
}
