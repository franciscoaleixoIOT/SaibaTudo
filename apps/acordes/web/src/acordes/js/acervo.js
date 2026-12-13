// Acervo de músicas em domínio público que vem com o app (acervo/dados.js, gerado de apps/acordes/acervo/ por web/tools/gerar_acervo.mjs).
// O pacote é carregado só quando a tela Música precisa (import dinâmico de um arquivo do próprio site, que está no pré-cache): não
// há busca em rede nem em site de cifras. Aqui ficam a carga e a busca por título e autor; nenhum texto para a pessoa.

let promessa = null;

/** Carrega o pacote (uma vez) e devolve a lista de músicas: [{ id, titulo, ano, musica, letra, versao, tom, origem, fonte, texto }]. */
export function carregarAcervo() {
  promessa ??= import('./acervo/dados.js').then((m) => m.ACERVO).catch((e) => { promessa = null; throw e; });
  return promessa;
}

/** Texto para comparar: sem acento, sem caixa, sem pontuação, espaços simples ("Ó Abre Alas" → "o abre alas"). */
export function normalizarBusca(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Identificador válido de música do acervo (o nome do arquivo sem extensão), ou ''. */
export const idDeAcervo = (s) => (typeof s === 'string' && /^[a-z0-9-]{1,60}$/.test(s) ? s : '');

/**
 * Procura por título e por autor: todas as palavras da consulta têm de aparecer (em qualquer ordem, como começo de palavra ou no meio).
 * Ordem: título que começa pela consulta, palavra do título que começa por ela, o resto do título, e por fim só autor.
 * Consulta com menos de 2 letras não procura.
 */
export function buscarNoAcervo(lista, consulta, max = 8) {
  const q = normalizarBusca(consulta);
  if (q.length < 2) return [];
  const palavras = q.split(' ');
  const achados = [];
  for (const m of Array.isArray(lista) ? lista : []) {
    const titulo = normalizarBusca(m.titulo);
    const autores = normalizarBusca([m.musica, m.letra, m.versao].filter(Boolean).join(' '));
    if (!palavras.every((p) => titulo.includes(p) || autores.includes(p))) continue;
    const peso = titulo.startsWith(q) ? 0 : palavras.every((p) => ` ${titulo}`.includes(` ${p}`)) ? 1 : palavras.every((p) => titulo.includes(p)) ? 2 : 3;
    achados.push({ m, peso });
  }
  return achados.sort((a, b) => a.peso - b.peso).slice(0, Math.max(0, max)).map((x) => x.m);
}
